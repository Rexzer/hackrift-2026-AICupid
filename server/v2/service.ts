// The v2 practice service: sessions and the turn pipeline (DESIGN.md §5, §6).
// Every point where the other person's details could move re-checks consent (§5.2).
import type { CitedField, ScenarioId, SceneId, SessionMode, SessionResponse, TurnResponse, TurnSource } from "../../shared/v2/types.js";
import { FIELD_KIND_LABELS } from "../../shared/v2/types.js";
import type { Clock } from "./clock.js";
import type { ParticipantRow, SessionRow, Store, TurnRow } from "./db.js";
import { claimRules, inputGuard, liveNudge, SAFE_DEFLECTION, type RuleVerdict } from "./guards.js";
import { GENERIC_NAME, groundingText, opener, retryNote, scriptedReply, systemPrompt, toMessages, type HistoryTurn, type PartnerContext } from "./partner.js";
import { BudgetExceededError, type Budget, type LlmProvider } from "./providers.js";

export interface ServiceConfig {
  store: Store;
  clock: Clock;
  /** null = scripted replies only (demo mode). */
  provider: LlmProvider | null;
  budget: Budget;
  /** The server commits a scripted fallback when a turn takes longer than this (client gives up at 15 s). */
  deadlineMs: number;
  sessionCap: number;
  turnCap: number;
  log?: (event: string, detail: Record<string, unknown>) => void;
}

/** A failure the router turns into an HTTP error. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

const consentError = () => new HttpError(403, "consent_unavailable", { fallback: "generic" });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Stands in for a user line the input guard rejected, so the rejected text never reaches a prompt. */
export const GUARDED_PLACEHOLDER = "(I said something off-topic.)";

/** A stable, data-free code for a provider failure. Error messages can quote generated text. */
function errorCode(err: unknown): string {
  if (err instanceof BudgetExceededError) return "budget";
  const e = err as { status?: number; name?: string };
  return e?.status ? `http_${e.status}` : (e?.name ?? "unknown");
}

export class PracticeService {
  constructor(readonly cfg: ServiceConfig) {
    // One process owns the database: a pending turn from before a restart has no worker left.
    const cleared = cfg.store.clearPendingTurns();
    if (cleared) cfg.log?.("pending_turns_cleared", { count: cleared });
  }

  private get store() {
    return this.cfg.store;
  }
  private now() {
    return this.cfg.clock.now();
  }

  // ---------- consent ----------

  isExpired(pairId: string): boolean {
    const pair = this.store.pair(pairId);
    return !pair || this.now() >= pair.expires_at;
  }

  /** Personalised practice is available to `p` only if the other person granted consent and the pair is live. */
  personalisedAvailable(p: ParticipantRow): boolean {
    if (this.isExpired(p.pair_id)) return false;
    return this.store.consent(this.store.other(p).id).status === "granted";
  }

  /**
   * The checkpoint (DESIGN.md §5.2). Returns null if the turn may go on, or the error that says why
   * not: 410 when the pair expired, 409 when the user ended the session, 403 consent_unavailable
   * (switch to generic) only when the other person's consent changed.
   */
  checkpoint(p: ParticipantRow, sessionId: string): HttpError | null {
    if (this.isExpired(p.pair_id)) return new HttpError(410, "expired");
    const s = this.store.session(sessionId);
    if (!s) return new HttpError(404, "not_found");
    if (s.ended_at !== null) return s.ended_reason?.startsWith("consent") ? consentError() : new HttpError(409, "session_ended");
    if (s.mode === "generic") return null;
    const c = this.store.consent(this.store.other(p).id);
    return c.status === "granted" && c.version === s.consent_version ? null : consentError();
  }

  /** Throws the checkpoint's error, after discarding the pending turn and logging a consent stop. */
  private enforce(p: ParticipantRow, sessionId: string, at: string, turnId?: string): void {
    const err = this.checkpoint(p, sessionId);
    if (!err) return;
    if (turnId) this.store.deletePendingTurn(turnId);
    if (err.code === "consent_unavailable") this.store.audit(p.pair_id, this.now(), "context_discarded", { at });
    throw err;
  }

  /** Builds the AI's context: the other person's partner_practice fields only, freshly, every time. */
  context(p: ParticipantRow, s: SessionRow): PartnerContext {
    if (s.mode === "generic") return { mode: "generic", partnerName: GENERIC_NAME, scenario: s.scenario, scene: s.scene, fields: [] };
    const other = this.store.other(p);
    const fields = this.store.partnerPracticeFields(other.id).map((f, i) => ({ ref: `F${i + 1}`, id: f.id, kind: f.kind, value: f.value }));
    return { mode: "personalised", partnerName: other.display_name, scenario: s.scenario, scene: s.scene, fields };
  }

  // ---------- sessions ----------

  startSession(p: ParticipantRow, o: { scenario: ScenarioId; scene: SceneId; mode: SessionMode; replaces?: string }): SessionResponse {
    if (this.isExpired(p.pair_id)) throw new HttpError(410, "expired");
    let consentVersion = 0;
    if (o.mode === "personalised") {
      if (!this.personalisedAvailable(p)) throw consentError();
      consentVersion = this.store.consent(this.store.other(p).id).version;
    }
    // Switching to generic after a revoke doesn't cost the user a session (DESIGN.md §5.3).
    let free = false;
    if (o.replaces && o.mode === "generic") {
      const old = this.store.ownSession(o.replaces, p.id);
      free = old?.ended_reason === "consent" && this.store.markSwitched(old.id);
    }
    const partnerName = o.mode === "personalised" ? this.store.other(p).display_name : GENERIC_NAME;
    const firstLine = opener({ mode: o.mode, partnerName, scenario: o.scenario, scene: o.scene });
    const s = this.store.createSession({
      participantId: p.id,
      mode: o.mode,
      scenario: o.scenario,
      scene: o.scene,
      consentVersion,
      now: this.now(),
      opener: firstLine,
      cap: this.cfg.sessionCap,
      free,
    });
    if (s === "cap") throw new HttpError(409, "session_cap");
    return {
      sessionId: s.id,
      mode: s.mode,
      scenario: s.scenario,
      scene: s.scene,
      partnerName,
      opener: firstLine,
      builtFrom: this.context(p, s).fields.length,
    };
  }

  endSession(p: ParticipantRow, sessionId: string) {
    const s = this.store.ownSession(sessionId, p.id);
    if (!s) throw new HttpError(404, "not_found");
    this.store.endSession(s.id, this.now(), "user");
    return { ended: true };
  }

  // ---------- turns ----------

  private toResponse(t: TurnRow, mode: SessionMode): TurnResponse {
    const verdict = t.rule_verdict ? (JSON.parse(t.rule_verdict) as { builtFrom?: number }) : {};
    return {
      turnId: t.id,
      utteranceId: t.utterance_id,
      reply: t.reply ?? "",
      mode,
      source: (t.source ?? "scripted") as TurnSource,
      citedFields: t.cited_fields ? (JSON.parse(t.cited_fields) as CitedField[]) : [],
      builtFrom: verdict.builtFrom ?? 0,
      nudge: t.nudge ? JSON.parse(t.nudge) : null,
      ms: t.ms ?? 0,
    };
  }

  /** Checkpoint #3 and the single commit. Returns the committed row, or throws consent_unavailable. */
  private commit(
    p: ParticipantRow,
    s: SessionRow,
    turn: TurnRow,
    c: { reply: string; source: TurnSource; cited: CitedField[]; nudge: unknown; verdict: Record<string, unknown>; startedMs: number; tokensIn: number; tokensOut: number },
  ): TurnRow {
    this.enforce(p, s.id, "commit", turn.id);
    const won = this.store.commitTurn(
      turn.id,
      {
        reply: c.reply,
        source: c.source,
        citedFields: c.cited,
        nudge: c.nudge,
        ruleVerdict: c.verdict,
        ms: Date.now() - c.startedMs,
        tokensIn: c.tokensIn,
        tokensOut: c.tokensOut,
      },
      this.now(),
    );
    const row = this.store.turn(turn.id);
    if (!won && row?.state !== "committed") throw this.checkpoint(p, s.id) ?? consentError(); // deleted in between
    return row!;
  }

  private history(sessionId: string): HistoryTurn[] {
    return this.store
      .committedTurns(sessionId)
      .map((t) => ({ user: t.source === "guard" ? GUARDED_PLACEHOLDER : t.user_text, reply: t.reply ?? "" }));
  }

  /** Waits for another request's pending turn to be committed (a resend of the same utterance). */
  private async waitForCommit(turnId: string): Promise<TurnRow | null> {
    const end = Date.now() + this.cfg.deadlineMs + 2000;
    while (Date.now() < end) {
      const t = this.store.turn(turnId);
      if (!t) return null;
      if (t.state === "committed") return t;
      await sleep(50);
    }
    return this.store.turn(turnId) ?? null;
  }

  async turn(p: ParticipantRow, sessionId: string, body: { utteranceId: string; text: string; fallback?: boolean }): Promise<TurnResponse> {
    const s = this.store.ownSession(sessionId, p.id);
    if (!s) throw new HttpError(404, "not_found");
    if (this.isExpired(p.pair_id)) throw new HttpError(410, "expired");

    // Idempotency (DESIGN.md §6.1): a resend of the same utterance never starts a second generation.
    const existing = this.store.turnByUtterance(s.id, body.utteranceId);
    if (existing) {
      if (existing.state === "committed") return this.toResponse(existing, s.mode);
      if (body.fallback) {
        const ctx = this.context(p, s);
        const reply = scriptedReply(ctx, this.history(s.id), existing.user_text ?? "");
        const row = this.commit(p, s, existing, {
          reply,
          source: "fallback",
          cited: [],
          nudge: existing.nudge ? JSON.parse(existing.nudge) : null,
          verdict: { codes: [], attempts: 0, builtFrom: ctx.fields.length, reason: "client_fallback" },
          startedMs: Date.now(),
          tokensIn: 0,
          tokensOut: 0,
        });
        return this.toResponse(row, s.mode);
      }
      const done = await this.waitForCommit(existing.id);
      // The pair may have expired while this request waited.
      if (this.isExpired(p.pair_id)) throw new HttpError(410, "expired");
      if (done?.state === "committed") return this.toResponse(done, s.mode);
      if (!done) throw this.checkpoint(p, s.id) ?? consentError();
      throw new HttpError(409, "turn_in_progress");
    }

    if (s.ended_at !== null) throw s.ended_reason === "consent" ? consentError() : new HttpError(409, "session_ended");
    if (this.store.pendingTurn(s.id)) throw new HttpError(409, "turn_in_progress");
    if (this.store.userTurnCount(s.id) >= this.cfg.turnCap) throw new HttpError(409, "turn_cap");

    // Checkpoint #1.
    this.enforce(p, s.id, "start");

    const startedMs = Date.now();
    const ctx = this.context(p, s);
    // The nudge is stored on the pending row, so a fallback that commits first keeps it.
    const nudge = ctx.mode === "personalised" ? liveNudge(body.text, ctx.fields) : null;
    const turn = this.store.createPendingTurn({
      sessionId: s.id,
      utteranceId: body.utteranceId,
      text: body.text,
      consentVersion: s.consent_version,
      nudge,
      now: this.now(),
    });
    // The pending turn isn't committed, so it isn't part of the history.
    const priorHistory = this.history(s.id);
    const base = { nudge, startedMs, cited: [] as CitedField[] };

    // Input guard: scripted steer-back, no model call.
    const guard = inputGuard(body.text);
    if (guard) {
      const row = this.commit(p, s, turn, {
        ...base,
        reply: guard.reply,
        source: "guard",
        verdict: { codes: [], guard: guard.code, attempts: 0, builtFrom: ctx.fields.length },
        tokensIn: 0,
        tokensOut: 0,
      });
      return this.toResponse(row, s.mode);
    }

    const scripted = (source: TurnSource, reason: string) =>
      this.commit(p, s, turn, {
        ...base,
        reply: scriptedReply(ctx, priorHistory, body.text),
        source,
        verdict: { codes: [], attempts: 0, builtFrom: ctx.fields.length, reason },
        tokensIn: 0,
        tokensOut: 0,
      });

    if (!this.cfg.provider) return this.toResponse(scripted("scripted", "demo_mode"), s.mode);
    // The client already gave up waiting for the model: answer with the scripted line at once.
    if (body.fallback) return this.toResponse(scripted("fallback", "client_fallback"), s.mode);

    // Live generation, raced against the server deadline.
    const abort = new AbortController();
    const work = this.generate(p, s, turn, ctx, priorHistory, body.text, base, abort.signal);
    work.catch(() => {}); // after the deadline its late result (or error) is thrown away; the race still sees it before
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<"deadline">((r) => (timer = setTimeout(() => r("deadline"), this.cfg.deadlineMs)));
    try {
      const out = await Promise.race([work, deadline]);
      if (out !== "deadline") return this.toResponse(out, s.mode);
      abort.abort();
      const committed = this.store.turn(turn.id);
      if (committed?.state === "committed") return this.toResponse(committed, s.mode);
      return this.toResponse(scripted("fallback", "deadline"), s.mode);
    } finally {
      clearTimeout(timer);
    }
  }

  private async generate(
    p: ParticipantRow,
    s: SessionRow,
    turn: TurnRow,
    ctx: PartnerContext,
    history: HistoryTurn[],
    text: string,
    base: { nudge: unknown; startedMs: number; cited: CitedField[] },
    signal: AbortSignal,
  ): Promise<TurnRow> {
    const provider = this.cfg.provider!;
    const outOfScope = ctx.mode === "personalised" ? this.store.outOfScopeValues(this.store.other(p).id) : [];
    const system = systemPrompt(ctx);
    const messages = toMessages(history, text);
    let tokensIn = 0;
    let tokensOut = 0;
    let lastVerdict: RuleVerdict | null = null;

    const fallback = (reason: string) =>
      this.commit(p, s, turn, {
        ...base,
        reply: scriptedReply(ctx, history, text),
        source: "fallback",
        verdict: { codes: lastVerdict?.codes ?? [], attempts: 0, builtFrom: ctx.fields.length, reason },
        tokensIn,
        tokensOut,
      });

    /** Another request (a client fallback) already committed this turn: stop, don't retry or spend. */
    const alreadyCommitted = () => {
      const cur = this.store.turn(turn.id);
      return cur?.state === "committed" ? cur : null;
    };

    for (let attempt = 1; attempt <= 2; attempt++) {
      const won = alreadyCommitted();
      if (won) return won;
      // Checkpoint #2: before every model call (first try and retry).
      this.enforce(p, s.id, `before_call_${attempt}`, turn.id);
      if (signal.aborted) throw new Error("aborted");
      const sys = attempt === 1 ? system : system + retryNote(lastVerdict!.codes);
      let out;
      try {
        this.cfg.budget.take();
        out = await provider.generate({ system: sys, messages }, signal);
      } catch (err) {
        if (signal.aborted) throw err;
        this.cfg.log?.("provider_error", { code: errorCode(err) });
        return fallback(err instanceof BudgetExceededError ? "budget" : "provider_error");
      }
      tokensIn += out.tokensIn;
      tokensOut += out.tokensOut;
      if (signal.aborted) throw new Error("aborted");
      const late = alreadyCommitted();
      if (late) return late;
      // Checkpoint #2b: consent may have changed while the model was writing.
      this.enforce(p, s.id, `after_call_${attempt}`, turn.id);
      // Personal claims must be grounded in the shared facts and scene only: never in the user's own
      // words, and never in the prompt's instructions (DESIGN.md §6.2).
      lastVerdict = claimRules({ reply: out.reply, citedFieldIds: out.citedFieldIds, fields: ctx.fields, groundText: groundingText(ctx), outOfScope });
      if (lastVerdict.ok) {
        const cited = ctx.fields
          .filter((f) => lastVerdict!.citedRefs.includes(f.ref))
          .map((f) => ({ ref: f.ref, kind: f.kind, label: FIELD_KIND_LABELS[f.kind] }));
        return this.commit(p, s, turn, {
          ...base,
          cited,
          reply: out.reply.trim(),
          source: "live",
          verdict: { codes: [], attempts: attempt, builtFrom: ctx.fields.length },
          tokensIn,
          tokensOut,
        });
      }
      this.store.audit(p.pair_id, this.now(), "claim_rejected", { attempt, codes: lastVerdict.codes });
    }
    // Failed twice: a safe deflection, never the rejected text.
    this.store.audit(p.pair_id, this.now(), "claim_blocked", { codes: lastVerdict!.codes });
    return this.commit(p, s, turn, {
      ...base,
      reply: SAFE_DEFLECTION,
      source: "deflection",
      verdict: { codes: lastVerdict!.codes, attempts: 2, builtFrom: ctx.fields.length },
      tokensIn,
      tokensOut,
    });
  }
}
