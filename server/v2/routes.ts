// HTTP routes for v2 under /api/v2 (DESIGN.md §12). Who is asking always comes from the bearer
// token, never from the request body.
import express, { type NextFunction, type Request, type Response, type Router } from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { FIELD_KINDS, SCENARIOS, SCENES, type ConsentReceipt, type MeResponse } from "../../shared/v2/types.js";
import { expiresAt, systemClock, type Clock } from "./clock.js";
import { Store, type ParticipantRow } from "./db.js";
import { AnthropicCoach, AnthropicProvider, Budget, COACH_MAX_TOKENS, PARTNER_MAX_TOKENS, type CoachProvider, type LlmProvider } from "./providers.js";
import { hasPrice, maxCallUsd } from "./pricing.js";
import { profileToFields, type SamplePerson } from "../../shared/v2/samples.js";
import { STAND_IN_FACES } from "../../shared/standIns.js";
import type { Profile } from "../../shared/types.js";
import { avatarOf, HttpError, PracticeService, type ServiceConfig } from "./service.js";
import { NAME_PATTERN, unsafeDetail } from "./safety.js";

// ---------- input schemas ----------

// Names reach the practice partner's instructions, so they are letters only (any script).
const Name = z.string().trim().min(1).max(40).regex(NAME_PATTERN);
/** Each person confirms they are 18 or over, for themselves, when they create or join a pair (tier 2). */
const Adult = z.literal(true);
const CreatePairIn = z.object({
  scheduledAt: z.number().int().positive(),
  displayName: Name,
  partnerName: Name,
  adult: Adult,
});
const ClaimIn = z.object({ invite: z.string().min(20).max(100), adult: Adult });
const NameIn = z.object({ displayName: Name });
/** A library avatar and a stock voice, or null to clear. Ids are checked against the library. */
const AvatarIn = z.object({
  avatar: z
    .object({
      faceId: z.enum(STAND_IN_FACES.map((f) => f.id) as [string, ...string[]]),
      voice: z.enum(["warm", "bright", "calm"]),
    })
    .strict()
    .nullable(),
});
const FieldIn = z.object({
  kind: z.enum(FIELD_KINDS),
  value: z.string().trim().min(1).max(200),
  partnerPractice: z.boolean(),
  mutualBrief: z.boolean(),
});
const FieldsIn = z.object({ fields: z.array(FieldIn).max(40) });
const CoachIn = z.object({ fidelity: z.array(z.number().int().min(1).max(5)).max(20).optional() });
const SessionIn = z.object({
  scenario: z.enum(SCENARIOS),
  scene: z.enum(SCENES),
  mode: z.enum(["generic", "personalised"]),
  replaces: z.string().max(60).optional(),
});
const TurnIn = z.object({
  utteranceId: z.string().min(8).max(64),
  text: z.string().trim().min(1).max(500),
  fallback: z.boolean().optional(),
});

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const r = schema.safeParse(body);
  if (!r.success) throw new HttpError(400, "bad_request", { detail: r.error.issues.slice(0, 3).map((i) => ({ path: i.path, message: i.message })) });
  return r.data;
}

/** An open date with nothing said for this long counts as abandoned. */
const UNUSED_AFTER_MS = 5 * 60_000;

// ---------- factory ----------


/** A whole number from the environment: the default when unset, empty or not a number; 0 stays 0. */
export const envInt = (v: string | undefined, fallback: number) => Math.floor(envNum(v, fallback));

/** Like envInt, keeping fractions (dollar amounts). */
export const envNum = (v: string | undefined, fallback: number) => {
  if (v === undefined || v.trim() === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

export interface V2 {
  router: Router;
  service: PracticeService;
  store: Store;
  /** Deletes expired pairs and clears idle transcripts now; also runs every minute. Returns how many pairs were deleted. */
  sweep: () => number;
  /** Stops the sweep timer (tests, shutdown). */
  stop: () => void;
}

/** How often expired pairs are deleted and idle transcripts cleared (DESIGN.md §7). Access already ends at expiry. */
const SWEEP_EVERY_MS = 60_000;
/** A transcript nobody coached is cleared this long after its last turn (DESIGN.md §7). */
export const IDLE_TRANSCRIPT_MS = 30 * 60_000;

/** Same length and constant time, so the key can't be guessed one character at a time. */
function sameKey(given: string, key: string): boolean {
  const h = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(h(given), h(key));
}

/**
 * `pairKey` (J5): when set, creating a pair needs it in the `X-Pair-Key` header, so a public link can't be
 * used by strangers to spend the live key. Joining by invite never needs it: the invite is the secret.
 */
export function createV2(cfg: ServiceConfig, extras: { samples?: SamplePerson[]; pairKey?: string; resets?: boolean } = {}): V2 {
  const { store, clock } = cfg;
  const service = new PracticeService(cfg);
  // On the memory-only public demo, an unknown login most likely means the demo restarted: say so.
  const resetsHint = extras.resets ? { resets: true } : {};
  const router = express.Router();

  // Per-token (or per-IP before auth) rate limit. Entries whose minute has passed are pruned by the
  // sweep, so the map doesn't grow for as long as the server runs.
  const hits = new Map<string, { n: number; reset: number }>();
  const pruneHits = () => {
    const now = Date.now();
    for (const [k, h] of hits) if (now > h.reset) hits.delete(k);
  };

  const sweep = () => {
    pruneHits();
    const n = store.sweepExpired(clock.now());
    if (n) cfg.log?.("pairs_deleted", { n });
    const cleared = store.clearIdleTranscripts(clock.now(), IDLE_TRANSCRIPT_MS);
    if (cleared) cfg.log?.("transcripts_cleared", { n: cleared });
    return n;
  };
  sweep();
  const timer = setInterval(sweep, SWEEP_EVERY_MS);
  timer.unref();

  const limit = (key: string, max = 90) => {
    const now = Date.now();
    const h = hits.get(key);
    // A flood of new keys between sweeps (many source IPs): prune early rather than grow without bound.
    if (!h && hits.size >= 50_000) pruneHits();
    if (!h || now > h.reset) hits.set(key, { n: 1, reset: now + 60_000 });
    else if (++h.n > max) throw new HttpError(429, "rate_limited");
  };

  type Authed = Request & { participant: ParticipantRow };
  const auth = (req: Request, _res: Response, next: NextFunction) => {
    const m = /^Bearer\s+(\S+)$/.exec(req.get("authorization") ?? "");
    const p = m ? store.participantByToken(m[1]) : undefined;
    // A pair the sweep deleted: "it closed", for 7 days (tombstone), rather than "not signed in".
    if (!p) return next(m && store.isTombstoned(m[1]) ? new HttpError(410, "expired") : new HttpError(401, "unauthorized", resetsHint));
    limit(`t:${p.id}`);
    if (service.isExpired(p.pair_id)) return next(new HttpError(410, "expired"));
    (req as Authed).participant = p;
    next();
  };
  const who = (req: Request) => (req as Authed).participant;

  const receipt = (p: ParticipantRow): ConsentReceipt => {
    const c = store.consent(p.id);
    return {
      status: c.status,
      version: c.version,
      updatedAt: c.updated_at,
      expiresAt: store.pair(p.pair_id)!.expires_at,
      shared: store.ownFields(p.id).map((f) => ({ kind: f.kind, value: f.value, partnerPractice: !!f.partner_practice, mutualBrief: !!f.mutual_brief })),
    };
  };

  router.get("/health", (_req, res) => {
    const b = cfg.budget.status();
    res.json({
      mode: cfg.provider ? "live" : "demo",
      provider: cfg.provider?.name ?? "scripted",
      model: cfg.provider?.model ?? null,
      coachModel: cfg.coach?.model ?? null,
      budgetLeft: cfg.budget.left,
      ...(cfg.provider ? { budget: { state: b.state, capUsd: b.capUsd, spentUsd: b.spentUsd, liveRepliesPerPractice: cfg.liveRepliesPerPractice ?? null } } : {}),
      pairKeyRequired: !!extras.pairKey,
      ...(extras.resets ? { resets: true } : {}),
    });
  });

  router.post("/pairs", (req, res) => {
    limit(`ip:${req.ip}`, 20);
    if (extras.pairKey && !sameKey(req.get("x-pair-key") ?? "", extras.pairKey)) throw new HttpError(403, "pair_key_required");
    const b = parse(CreatePairIn, req.body);
    for (const name of [b.displayName, b.partnerName]) if (unsafeDetail(name)) throw new HttpError(400, "unsafe_detail", { detail: { name } });
    const now = clock.now();
    const exp = expiresAt(now, b.scheduledAt);
    if (exp <= now) throw new HttpError(400, "bad_request", { detail: "the date is already over" });
    const r = store.createPair({ scheduledAt: b.scheduledAt, now, expiresAt: exp, aName: b.displayName, bName: b.partnerName });
    res.status(201).json({ pairId: r.pairId, participantId: r.aId, token: r.token, invite: r.invite, expiresAt: exp });
  });

  router.post("/invites/claim", (req, res) => {
    limit(`ip:${req.ip}`, 20);
    const b = parse(ClaimIn, req.body);
    const r = store.claimInvite(b.invite, clock.now(), (pairId) => service.isExpired(pairId));
    if (r === null) throw store.isTombstoned(b.invite) ? new HttpError(410, "expired") : new HttpError(401, "unauthorized", resetsHint);
    if (r === "claimed") throw new HttpError(409, "invite_claimed");
    if (r === "expired") throw new HttpError(410, "expired");
    res.json({ pairId: r.participant.pair_id, participantId: r.participant.id, token: r.token, expiresAt: store.pair(r.participant.pair_id)!.expires_at });
  });

  router.get("/me", auth, (req, res) => {
    const p = who(req);
    // A date opened and left without a word (reload, closed tab) is given back after a few minutes.
    if (service.reclaimUnused(p, UNUSED_AFTER_MS)) Object.assign(p, store.participant(p.id));
    const pair = store.pair(p.pair_id)!;
    const other = store.other(p);
    const c = store.consent(p.id);
    const body: MeResponse = {
      participant: { id: p.id, role: p.role, displayName: p.display_name },
      pair: { id: pair.id, scheduledAt: pair.scheduled_at, expiresAt: pair.expires_at },
      partner: { displayName: other.display_name, personalisedAvailable: service.personalisedAvailable(p), joined: other.role === "A" || other.invite_claimed_at !== null },
      consent: { status: c.status, version: c.version },
      sessionsUsed: p.sessions_used,
      sessionCap: cfg.sessionCap,
      avatar: avatarOf(p),
    };
    const locked = service.lockReason(p);
    if (locked) body.practiceLocked = locked;
    res.json(body);
  });

  // Each person can correct their own first name: the creator typed the other's (judges, 9 Dec). Same
  // rules as at creation. The name isn't a shared detail, so consent and practices carry on unchanged.
  router.put("/me/name", auth, (req, res) => {
    const p = who(req);
    const b = parse(NameIn, req.body);
    if (unsafeDetail(b.displayName)) throw new HttpError(400, "unsafe_detail", { detail: { name: b.displayName } });
    store.setDisplayName(p.id, b.displayName);
    store.audit(p.pair_id, clock.now(), "name_corrected", { role: p.role });
    res.json({ displayName: b.displayName });
  });

  // The avatar that stands in for you in your date's personalised practice. It's only shown, never sent
  // to the AI, and it isn't a shared detail, so picking one changes no consent and ends no practice.
  router.put("/me/avatar", auth, (req, res) => {
    const p = who(req);
    const b = parse(AvatarIn, req.body);
    store.setAvatar(p.id, b.avatar);
    res.json({ avatar: b.avatar });
  });

  router.get("/me/fields", auth, (req, res) => {
    res.json({ fields: store.ownFields(who(req).id).map((f) => ({ id: f.id, kind: f.kind, value: f.value, partnerPractice: !!f.partner_practice, mutualBrief: !!f.mutual_brief })) });
  });

  router.put("/me/fields", auth, (req, res) => {
    const p = who(req);
    const b = parse(FieldsIn, req.body);
    // Text someone writes about themselves is screened with the same rules as speech (no AI), so the
    // partner can't be instructed, or handed something unsafe to repeat, through a profile.
    const bad = b.fields.findIndex((f) => unsafeDetail(f.value));
    if (bad >= 0) {
      // "contact": an NRIC, phone number, email, handle, link or address. Said so, so it can be removed.
      const reason = unsafeDetail(b.fields[bad].value) === "contact" ? "contact" : "unsafe";
      throw new HttpError(400, "unsafe_detail", { detail: { index: bad, reason } });
    }
    // Edit, version bump and discard of what the other person derived from it: one transaction.
    store.replaceFieldsAndBump(p.id, b.fields, clock.now());
    res.json(receipt(p));
  });

  router.get("/me/consent", auth, (req, res) => res.json(receipt(who(req))));
  router.post("/me/consent", auth, (req, res) => {
    store.changeConsent(who(req).id, "granted", clock.now(), "granted");
    res.json(receipt(who(req)));
  });
  router.post("/me/consent/revoke", auth, (req, res) => {
    store.changeConsent(who(req).id, "revoked", clock.now(), "revoked");
    res.json(receipt(who(req)));
  });
  // G: close the pair now. Deletes everything in it for both people; their logins then get "expired".
  router.post("/pair/close", auth, (req, res) => {
    if (req.body?.confirm !== true) throw new HttpError(400, "confirm_required");
    store.closePair(who(req).pair_id, clock.now());
    res.json({ closed: true });
  });
  router.post("/me/consent/decline", auth, (req, res) => {
    store.changeConsent(who(req).id, "declined", clock.now(), "declined");
    res.json(receipt(who(req)));
  });

  router.post("/sessions", auth, (req, res) => {
    res.status(201).json(service.startSession(who(req), parse(SessionIn, req.body)));
  });

  router.post("/sessions/:id/turns", auth, async (req, res) => {
    res.json(await service.turn(who(req), String(req.params.id), parse(TurnIn, req.body)));
  });

  router.post("/sessions/:id/end", auth, (req, res) => {
    res.json(service.endSession(who(req), String(req.params.id)));
  });

  // The brief: talking points you both marked that match (DESIGN.md §12). Rules only.
  router.get("/pair/brief", auth, (req, res) => res.json(service.brief(who(req))));

  // Bug #2: the rules-only scenario check at once, for the wait while the coach writes. Reads only.
  router.get("/sessions/:id/check", auth, (req, res) => {
    limit(`check:${who(req).id}`, 20);
    res.json(service.quickCheck(who(req), String(req.params.id)));
  });

  router.post("/sessions/:id/coach", auth, async (req, res) => {
    limit(`coach:${who(req).id}`, 6);
    res.json(await service.coach(who(req), String(req.params.id), parse(CoachIn, req.body ?? {}).fidelity));
  });

  // Invented sample people for the "fill with sample details" button. No real data.
  router.get("/samples", (_req, res) => res.json({ people: extras.samples ?? [] }));

  router.use((_req, _res, next) => next(new HttpError(404, "not_found")));
  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.code, ...err.extra });
    if ((err as { type?: string })?.type === "entity.parse.failed") return res.status(400).json({ error: "bad_request" });
    console.error("v2 error:", (err as Error)?.message);
    res.status(500).json({ error: "server_error" });
  });

  return { router, service, store, sweep, stop: () => clearInterval(timer) };
}

// ---------- config from the environment ----------

/**
 * Live AI only when AI_MODE=live is set on purpose (DESIGN.md §8). A key alone never switches it on.
 * Gemini is refused for v2: the pilot and demo use Anthropic only (DESIGN.md §8, §10).
 */
export function createV2FromEnv(root: string, clock: Clock = systemClock): V2 | null {
  const env = process.env;
  // Serverless instances each get their own store, so pairs, tokens and sessions don't survive a
  // fresh instance: the pilot and the real demo run on one long-running host (DESIGN.md §14). On
  // Vercel only a scripted public demo runs (decided 10 Dec): never live AI, whatever AI_MODE says,
  // and a memory-only database (any database path is ignored), so nothing is written to disk and the
  // app says practice data can reset.
  const serverless = !!env.VERCEL;
  if (serverless && env.AI_MODE?.toLowerCase() === "live")
    console.warn("[v2] AI_MODE=live is ignored on Vercel: the public demo there is scripted only.");
  const live = !serverless && env.AI_MODE?.toLowerCase() === "live";
  let provider: LlmProvider | null = null;
  let coach: CoachProvider | null = null;
  if (live) {
    if (env.AI_PROVIDER?.toLowerCase() === "gemini" || env.GEMINI_API_KEY || env.GOOGLE_API_KEY) {
      throw new Error("AI_MODE=live with Gemini configured: Gemini is not allowed for v2 (pilot and demo use Anthropic only). Remove GEMINI_API_KEY / AI_PROVIDER=gemini.");
    }
    if (!env.ANTHROPIC_API_KEY && !env.ANTHROPIC_AUTH_TOKEN) throw new Error("AI_MODE=live needs ANTHROPIC_API_KEY.");
    // Sonnet at medium effort for the partner (decided 9 Dec): faster and cheaper than Opus.
    const effort = (["low", "medium", "high"] as const).find((e) => e === env.PERSONA_EFFORT) ?? "medium";
    provider = new AnthropicProvider(env.PERSONA_MODEL || "claude-sonnet-5-5", effort);
    coach = new AnthropicCoach(env.COACH_MODEL || "claude-sonnet-5-5");
    for (const m of [provider.model, coach.model])
      if (!hasPrice(m)) console.warn(`[v2] No price listed for ${m} (server/v2/pricing.ts): the spend cap charges it at the highest listed price.`);
  }
  const dbPath = serverless ? ":memory:" : env.V2_DB_PATH || path.join(root, "data/private/aicupid-v2.db");
  const store = new Store(dbPath);
  const pairKey = env.PAIR_CREATE_KEY?.trim() || undefined;
  if (live && !pairKey)
    console.warn("[v2] AI_MODE=live with no PAIR_CREATE_KEY: anyone who can reach this server can create pairs and spend the key. Set it before sharing a public link.");
  // Held against the dollar cap while a call runs, so calls at the same time can't overspend it.
  const reserveUsd =
    provider && coach ? { partner: maxCallUsd(provider.model, PARTNER_MAX_TOKENS), coach: maxCallUsd(coach.model, COACH_MAX_TOKENS) } : undefined;
  return createV2({
    store,
    clock,
    provider,
    coach,
    // The public demo runs on the team's key, so live AI is rationed (J5). All of these are kept in the
    // database, so a restart doesn't refill them, and 0 is a real setting ("no live calls"), not
    // "unset": only an empty or invalid value uses the default.
    // - AI_DAILY_USD: dollars of model use per Singapore day, priced from the recorded token counts.
    // - AI_MAX_CALLS: model calls per Singapore day (a second guard if prices are ever wrong).
    // - AI_MAX_CALLS_PER_PAIR: calls over a pair's life, so one visitor can't spend the whole day.
    budget: new Budget(envInt(env.AI_MAX_CALLS, 300), {
      perPair: envInt(env.AI_MAX_CALLS_PER_PAIR, 80),
      ledger: store,
      now: () => clock.now(),
      // Each call is priced when recorded, at the rates of the model that ran it (store.spentOn).
      spend: reserveUsd ? { capUsd: envNum(env.AI_DAILY_USD, 2), spentOn: (day) => store.spentOn(day), minReserveUsd: reserveUsd.partner } : undefined,
    }),
    reserveUsd,
    // AI_LIVE_REPLIES_PER_PRACTICE: live partner replies per practice; the rest are scripted.
    liveRepliesPerPractice: envInt(env.AI_LIVE_REPLIES_PER_PRACTICE, 12),
    deadlineMs: envInt(env.TURN_DEADLINE_MS, 10_000) || 10_000,
    sessionCap: 3,
    turnCap: 40,
    log: (event, detail) => console.warn(`[v2] ${event}`, detail),
  }, { samples: loadSamples(root), pairKey, resets: serverless });
}

/** The invented sample people in data/: the user's sample and the sample matches. */
function loadSamples(root: string): SamplePerson[] {
  const read = (f: string) => JSON.parse(readFileSync(f, "utf8")) as Profile;
  const files = [path.join(root, "data/sample-me.json")];
  const dir = path.join(root, "data/sample-profiles");
  if (existsSync(dir)) files.push(...readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => path.join(dir, f)));
  return files.flatMap((f) => {
    try {
      const p = read(f);
      // Every detail is offered as shareable; the person decides with the switches.
      return [{ id: p.id, name: p.firstName, fields: profileToFields({ ...p, practicePass: true }) }];
    } catch {
      return [];
    }
  });
}
