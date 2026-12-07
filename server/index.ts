import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import type { CoachReport, DateBrief, Profile, Spot } from "../shared/types";
import { WINDOW_HOURS } from "../shared/types";
import { computeMetrics } from "../shared/metrics";
import { sharedView } from "../shared/consent";
import { aiMode, briefAnalysis, coachAnalysis, coachModel, personaModel, personaReply } from "./llm";
import { demoCoach, demoReply } from "./demo";
import { normaliseReport } from "./coach";
import { briefNotes, candidateSpots, demoBrief } from "./brief";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT) || 8787;

// ---------- input validation (keeps cost and abuse bounded) ----------
const SHARE_KEYS = ["occupation", "area", "bio", "prompts", "personality", "interests", "values", "conversation", "dietary", "dateStyle", "budget", "languages", "lookingFor"] as const;
const str = (n: number) => z.string().max(n);
const list = (n: number, len = 60) => z.array(str(len)).max(n);
const QA = z.object({ q: str(200), a: str(600) });
const ProfileIn = z.object({
  id: str(60),
  firstName: z.string().min(1).max(40),
  alias: str(40).optional(),
  age: z.number().int().min(18).max(99),
  pronouns: str(30).optional(),
  verified: z.object({ singpass: z.boolean() }),
  practicePass: z.boolean(),
  shared: z.array(z.enum(SHARE_KEYS)).max(SHARE_KEYS.length),
  occupation: str(120).optional(),
  area: str(60).optional(),
  bio: str(600).optional(),
  prompts: z.array(QA).max(10),
  personality: z.array(QA).max(15),
  interests: list(12),
  values: list(8).optional(),
  conversation: z.object({ enjoys: list(8).optional(), avoids: list(8).optional(), style: str(200).optional() }).optional(),
  dietary: list(6).optional(),
  dateStyle: list(6).optional(),
  budget: z.enum(["$", "$$", "$$$"]).optional(),
  languages: list(6).optional(),
  lookingFor: str(200).optional(),
  culturePass: z.boolean().optional(),
  hoursSinceMatch: z.number().min(0).max(1000).optional(),
  expiresAt: z.number().optional(),
  source: z.enum(["sample", "private"]).optional(),
  voice: z.object({ gender: z.enum(["female", "male"]).optional(), pitch: z.number().optional(), rate: z.number().optional() }).optional(),
});
const ScenarioIn = z.object({ venue: z.enum(["chat", "cafe", "hawker", "walk"]), vibe: z.enum(["easy", "shy", "hard"]) });
const TurnIn = z.object({ who: z.enum(["user", "match"]), text: str(1500), t: z.number().min(0) });
const ChatIn = z.object({ profile: ProfileIn, scenario: ScenarioIn, turns: z.array(TurnIn).min(1).max(120) });
const CoachIn = ChatIn.extend({ fidelity: z.array(z.number().int().min(1).max(5)).max(120).optional() });
const BriefIn = z.object({ me: ProfileIn, match: ProfileIn, turns: z.array(TurnIn).max(120) });

// ---------- tiny per-IP rate limit ----------
const hits = new Map<string, { n: number; reset: number }>();
function rateLimit(req: Request, res: Response, next: NextFunction) {
  const key = req.ip ?? "local";
  const now = Date.now();
  const h = hits.get(key);
  if (!h || now > h.reset) hits.set(key, { n: 1, reset: now + 60_000 });
  else if (++h.n > 60) return res.status(429).json({ error: "Too many requests, wait a minute." });
  next();
}

// ---------- data (mock FirstDate) ----------
function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}
function loadProfiles(dir: string, source: Profile["source"]): Profile[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => {
      try {
        const p = ProfileIn.parse(readJson(path.join(dir, f)));
        // Demo: the 72-hour window is counted from "hoursSinceMatch" ago.
        const expiresAt = Date.now() + (WINDOW_HOURS - (p.hoursSinceMatch ?? 0)) * 3_600_000;
        return [{ ...p, source, expiresAt }];
      } catch (err) {
        console.warn(`Skipping ${f}: ${(err as Error).message.slice(0, 200)}`);
        return [];
      }
    });
}
function loadMe(): Profile {
  const priv = path.join(ROOT, "data/private/me.json");
  const file = existsSync(priv) ? priv : path.join(ROOT, "data/sample-me.json");
  return { ...ProfileIn.parse(readJson(file)), source: file === priv ? "private" : "sample" };
}
function loadSpots(): Spot[] {
  const priv = path.join(ROOT, "data/private/date-spots.json");
  return readJson(existsSync(priv) ? priv : path.join(ROOT, "data/date-spots.json")) as Spot[];
}
const expired = (p: Profile) => p.expiresAt !== undefined && p.expiresAt < Date.now();

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "256kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ mode: aiMode(), personaModel: personaModel(), coachModel: coachModel() });
});

app.get("/api/me", (_req, res) => res.json(loadMe()));

app.get("/api/matches", (_req, res) => {
  res.json([
    ...loadProfiles(path.join(ROOT, "data/private/profiles"), "private"),
    ...loadProfiles(path.join(ROOT, "data/sample-profiles"), "sample"),
  ]);
});

app.post("/api/chat", rateLimit, async (req, res) => {
  const body = ChatIn.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Bad request", detail: body.error.issues.slice(0, 3) });
  const { scenario, turns } = body.data;
  if (expired(body.data.profile)) return res.status(410).json({ error: "The 72-hour window has ended; shared details are deleted." });
  // Consent is enforced here: only shared details go any further.
  const profile = sharedView(body.data.profile);
  const started = Date.now();
  if (aiMode() === "demo") {
    return res.json({ reply: demoReply(profile, scenario, turns), source: "demo", ms: Date.now() - started });
  }
  try {
    const reply = await personaReply(profile, scenario, turns);
    res.json({ reply, source: "live", ms: Date.now() - started });
  } catch (err) {
    console.error("persona call failed, using demo reply:", (err as Error).message);
    res.json({ reply: demoReply(profile, scenario, turns), source: "demo-fallback", ms: Date.now() - started });
  }
});

app.post("/api/coach", rateLimit, async (req, res) => {
  const body = CoachIn.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Bad request", detail: body.error.issues.slice(0, 3) });
  const { scenario, turns, fidelity } = body.data;
  const profile = sharedView(body.data.profile);
  const metrics = computeMetrics(turns, profile);
  const fallback = demoCoach(profile, turns, metrics);
  let report: CoachReport = fallback;
  if (aiMode() === "live") {
    try {
      report = normaliseReport(await coachAnalysis(profile, scenario, turns, metrics), fallback, metrics, "live");
    } catch (err) {
      console.error("coach call failed, using rule-based report:", (err as Error).message);
      report = { ...fallback, source: "demo-fallback" };
    }
  }
  if (fidelity?.length) {
    report.fidelity = { average: fidelity.reduce((a, b) => a + b, 0) / fidelity.length, ratings: fidelity.length };
  }
  res.json(report);
});

app.post("/api/brief", rateLimit, async (req, res) => {
  const body = BriefIn.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Bad request", detail: body.error.issues.slice(0, 3) });
  const me = sharedView(body.data.me);
  const match = sharedView(body.data.match);
  const cands = candidateSpots(me, match, loadSpots()).slice(0, 8);
  const fallback = demoBrief(me, match, cands);
  let brief: DateBrief = fallback;
  if (aiMode() === "live" && cands.length >= 3) {
    try {
      const llm = await briefAnalysis(me, match, cands, body.data.turns);
      const seen = new Set<string>();
      const spots = llm.spots
        .filter((s) => !seen.has(s.id) && seen.add(s.id))
        .flatMap((s) => {
          const c = cands.find((x) => x.spot.id === s.id);
          return c ? [{ spot: c.spot, why: s.why }] : [];
        })
        .slice(0, 3);
      brief = {
        summary: llm.summary,
        talkingPoints: llm.talkingPoints.slice(0, 4),
        avoid: llm.avoid.slice(0, 4),
        spots: spots.length ? spots : fallback.spots,
        notes: briefNotes(me, match, (spots.length ? spots : fallback.spots).map((s) => s.spot)),
        source: "live",
      };
    } catch (err) {
      console.error("brief call failed, using rule-based brief:", (err as Error).message);
      brief = { ...fallback, source: "demo-fallback" };
    }
  }
  res.json(brief);
});

// Production: serve the built web app from dist/.
const dist = path.join(ROOT, "dist");
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.use((req, res, next) => (req.method === "GET" && !req.path.startsWith("/api") ? res.sendFile(path.join(dist, "index.html")) : next()));
}

// Express 5 passes listen errors (e.g. port already in use) to this callback.
app.listen(PORT, (err?: Error) => {
  if (err) {
    console.error(`Could not start on port ${PORT}: ${err.message}`);
    process.exit(1);
  }
  console.log(`Warm-Up API on http://localhost:${PORT}  (AI mode: ${aiMode()}, model: ${personaModel()})`);
});
