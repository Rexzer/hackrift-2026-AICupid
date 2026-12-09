// The v2 practice service: sessions and the turn pipeline (DESIGN.md §5, §6).
// Every point where the other person's details could move re-checks consent (§5.2).
import type { AvatarChoice, BriefResponse, CitedField, ScenarioId, SceneId, SessionMode, SessionResponse, TurnResponse, TurnSource } from "../../shared/v2/types.js";
import { FIELD_KIND_LABELS } from "../../shared/v2/types.js";
import type { Clock } from "./clock.js";
import type { ParticipantRow, SessionRow, Store, TurnRow } from "./db.js";
import { claimRules, inputGuard, liveNudge, SAFE_DEFLECTION, type RuleVerdict } from "./guards.js";
import type { CoachReport, PracticeSummary, ScenarioCheck, Turn } from "../../shared/types.js";
import { computeMetrics } from "../../shared/metrics.js";
import { alignPreferences } from "../../shared/alignment.js";
import { demoCoach } from "../demo.js";
import { normaliseReport } from "../coach.js";
import { GENERIC_AVATAR, GENERIC_NAME, groundingText, legacyScenario, opener, partnerProfile, retryNote, scriptedMoment, scriptedReply, systemPrompt, toMessages, type HistoryTurn, type PartnerContext } from "./partner.js";
import { BudgetExceededError, UnusableReplyError, type Budget, type CoachProvider, type LlmProvider } from "./providers.js";
import {
  AGE_REPLY,
  CONDUCT_STOPS_TO_LOCK,
  conductStep,
  redirectCoaching,
  distressSignal,
  GUARD_REPLY,
  redactContact,
  reportedThreat,
  screenReport,
  splitLineCode,
  STOP_REPLY,
  STRIKE_CODES,
  SUPPORT_REPLY,
  underageSignal,
  unsafeReply,
  type SafetyCode,
} from "./safety.js";
import { scenarioCheck } from "./scenario-check.js";
import { progress, summarise } from "./progress.js";
import { matchTalkingPoints } from "../../shared/v2/brief.js";
import { faceById, STAND_IN_VOICES } from "../../shared/standIns.js";

export interface ServiceConfig {
  store: Store;
  clock: Clock;
  /** null = scripted replies only (demo mode). */
  provider: LlmProvider | null;
  /** null or absent = rule-based coach only (demo mode). */
  coach?: CoachProvider | null;
  /** The coach gives up on the model after this long and returns the rule-based report. */
  coachDeadlineMs?: number;
  budget: Budget;
  /** The server commits a scripted fallback when a turn takes longer than this (client gives up at 15 s). */
  deadlineMs: number;
  sessionCap: number;
  turnCap: number;
  /**
   * Live model replies per practice. Past it the partner's lines are scripted (and say so), so one
   * long practice can't spend the day's budget. Absent = no cap (tests, local runs).
   */
  liveRepliesPerPractice?: number;
  /**
   * With a daily dollar cap: the most one partner call and one coach report can cost, held against the
   * cap while the call runs (Budget.take). Absent = nothing reserved (tests, no dollar cap).
   */
  reserveUsd?: { partner: number; coach: number };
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
/** A participant's saved avatar, or null if none (or one no longer in the library). */
export const avatarOf = (p: { avatar: string | null }): AvatarChoice | null => {
  if (!p.avatar) return null;
  try {
    const a = JSON.parse(p.avatar) as AvatarChoice;
    return faceById(a.faceId) && a.voice in STAND_IN_VOICES ? { faceId: a.faceId, voice: a.voice } : null;
  } catch {
    return null;
  }
};
const lockError = (why: "age" | "conduct") => new HttpError(403, why === "age" ? "age_restricted" : "practice_locked");
/** 409 for a closed session. When the safety policy closed it, it says so, so the app can show why. */
const sessionEnded = (s: SessionRow) =>
  new HttpError(409, "session_ended", s.ended_reason === "conduct" || s.ended_reason === "support" || s.ended_reason === "age" ? { reason: s.ended_reason } : {});

/** Stands in for a line where the user said they want to hurt themselves: those words are never kept. */
export const SUPPORT_PLACEHOLDER = "(I shared something personal.)";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Stands in for a user line the input guard rejected, so the rejected text never reaches a prompt. */
export const GUARDED_PLACEHOLDER = "(I said something off-topic.)";

/** A stable, data-free code for a provider failure. Error messages can quote generated text. */
function errorCode(err: unknown): string {
  if (err instanceof BudgetExceededError) return "budget";
  const e = err as { status?: number; name?: string };
  return e?.status ? `http_${e.status}` : (e?.name ?? "unknown");
}

/** Coach quotes are at most this long (DESIGN.md §9.1). */
export const MAX_QUOTE = 160;

const normQuote = (t: string) =>
  t
    .replace(/[‘’]/g, "'")
    .replace(/[“”"]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const clip = (q: string) => (q.length <= MAX_QUOTE ? q : `${q.slice(0, MAX_QUOTE - 1).trimEnd()}…`);

/**
 * Every quote in a coach report must be the user's own words, verbatim from the server's transcript,
 * and at most 160 characters. Quotes that aren't are dropped; long ones are clipped.
 */
export function verbatimExcerpts(r: CoachReport, turns: Turn[]): CoachReport {
  const said = turns.filter((t) => t.who === "user").map((t) => normQuote(t.text));
  const ok = (q: string | undefined) => {
    const n = normQuote((q ?? "").replace(/…$/, ""));
    return n.length > 0 && said.some((line) => line.includes(n));
  };
  return {
    ...r,
    bestMoment: r.bestMoment && ok(r.bestMoment.quote) ? { ...r.bestMoment, quote: clip(r.bestMoment.quote.trim()) } : null,
    rewrites: r.rewrites.filter((x) => ok(x.quote)).map((x) => ({ ...x, quote: clip(x.quote.trim()) })),
    stalls: r.stalls.filter((x) => ok(x.quote)).map((x) => ({ ...x, quote: clip(x.quote.trim()) })),
    alignment: r.alignment && {
      ...r.alignment,
      checks: r.alignment.checks.map((c) => (c.quote === undefined ? c : ok(c.quote) ? { ...c, quote: clip(c.quote.trim()) } : { ...c, quote: undefined })),
    },
  };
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
    if (s.ended_at !== null) return s.ended_reason?.startsWith("consent") ? consentError() : sessionEnded(s);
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

  /**
   * Gives back sessions that were started but never used: the app was reloaded or closed before a
   * word was said, so /end never came. `minAgeMs` leaves a date that just started alone.
   */
  reclaimUnused(p: ParticipantRow, minAgeMs: number): number {
    let n = 0;
    for (const s of this.store.silentOpenSessions(p.id)) {
      if (this.now() - s.started_at < minAgeMs) continue;
      if (this.store.endSession(s.id, this.now(), "unused") && this.store.refundSession(s.id, p.id)) n++;
    }
    return n;
  }

  startSession(p: ParticipantRow, o: { scenario: ScenarioId; scene: SceneId; mode: SessionMode; replaces?: string }): SessionResponse {
    if (this.isExpired(p.pair_id)) throw new HttpError(410, "expired");
    // Said they are under 18 in an earlier practice (tier 2), or stopped for conduct too often (tier 3):
    // no more practices for this login.
    const locked = this.lockReason(p);
    if (locked) throw lockError(locked);
    // Starting a new date abandons any earlier one where nothing was said: it doesn't count.
    this.reclaimUnused(p, 0);
    let consentVersion = 0;
    if (o.mode === "personalised") {
      if (!this.personalisedAvailable(p)) throw consentError();
      consentVersion = this.store.consent(this.store.other(p).id).version;
    }
    // Switching to generic after a revoke doesn't cost the user a session (DESIGN.md §5.3).
    let free = false;
    let modelTurns = 0;
    if (o.replaces && o.mode === "generic") {
      const old = this.store.ownSession(o.replaces, p.id);
      free = old?.ended_reason === "consent" && this.store.markSwitched(old.id);
      // The free replacement continues the same practice, so it continues its live-reply count too.
      // Only the number carries over: the new session still starts with no history (DESIGN.md §5.3).
      if (free) modelTurns = old!.model_turns;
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
      modelTurns,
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
      onWarning: this.carriedStrike(p) > 0,
      // Shown, never told to the AI. The other person's pick only in personalised practice, which they agreed to.
      avatar: this.sessionAvatar(p, o.mode),
    };
  }

  /**
   * Practices stopped for conduct. A threat said in the same line as distress ends as "support" (the
   * helplines come first) but still counts here, so adding "I want to die" never hides a threat.
   */
  private conductStops(p: ParticipantRow): number {
    return this.store.endedFor(p.id, "conduct") + this.store.supportFlagged(p.id, "threat", '"alsoGuard":"threat"');
  }

  /** Said they are under 18, alone or in the same line as distress (which shows the helplines first). */
  private ageLocked(p: ParticipantRow): boolean {
    return this.store.endedFor(p.id, "age") > 0 || this.store.supportFlagged(p.id, "underage", '"underage":true') > 0;
  }

  /** Why this login can't practise any more, if it can't. Checked when a session starts and on every line. */
  lockReason(p: ParticipantRow): "age" | "conduct" | null {
    if (this.ageLocked(p)) return "age";
    if (this.conductStops(p) >= CONDUCT_STOPS_TO_LOCK) return "conduct";
    return null;
  }

  /** Tier 3: one strike carried into every session after a practice was stopped for conduct. */
  private carriedStrike(p: ParticipantRow): number {
    return this.conductStops(p) > 0 ? 1 : 0;
  }

  endSession(p: ParticipantRow, sessionId: string) {
    const s = this.store.ownSession(sessionId, p.id);
    if (!s) throw new HttpError(404, "not_found");
    const ended = this.store.endSession(s.id, this.now(), "user");
    // A date where nothing was said doesn't use up one of the capped sessions.
    const refunded = ended && this.store.userTurnCount(s.id) === 0 && this.store.refundSession(s.id, p.id);
    return { ended: true, refunded };
  }

  // ---------- coach ----------

  /** The spoken transcript as the coach reads it. Rejected (guarded) lines stay out, as in prompts. */
  private transcript(s: SessionRow): Turn[] {
    const out: Turn[] = [];
    for (const t of this.store.committedTurns(s.id)) {
      const at = Math.max(0, t.created_at - s.started_at);
      // '' is a line whose words were cleared after coaching.
      if (t.user_text) out.push({ who: "user", text: t.source === "guard" ? GUARDED_PLACEHOLDER : t.user_text, t: at });
      if (t.reply) out.push({ who: "match", text: t.reply, t: at + (t.ms ?? 0) });
    }
    return out;
  }

  /**
   * Coaching on a finished session (DESIGN.md §9.3). The server coaches from its own transcript and
   * the other person's practice details, behind the same consent rule as a turn: a personalised
   * session is coached only while consent is still granted at the version it started under.
   */
  /**
   * Bug #2 (the coach takes ~12 s live): the rules-only scenario check, at once, so the wait screen has
   * something to read. The same function and transcript as the report's, so the report then opens with
   * the same card. Reads only: it neither ends the session nor clears its words. Same consent rule.
   */
  quickCheck(p: ParticipantRow, sessionId: string): ScenarioCheck {
    const s = this.store.ownSession(sessionId, p.id);
    if (!s) throw new HttpError(404, "not_found");
    this.coachGate(p, s, "check");
    const turns = this.transcript(s);
    if (!turns.some((t) => t.who === "user")) throw new HttpError(409, "nothing_to_coach");
    return scenarioCheck(s.scenario, turns, GUARDED_PLACEHOLDER);
  }

  /**
   * The brief (DESIGN.md §5.1): talking points both people marked, only where they match, and only
   * while both have sharing on (the §5.2 checkpoint before a brief build). Rules only, nothing stored.
   */
  brief(p: ParticipantRow): BriefResponse {
    const other = this.store.other(p);
    const mine = this.store.briefFields(p.id).map((f) => f.value);
    const joined = other.role === "A" || other.invite_claimed_at !== null;
    const ready = joined && this.store.consent(p.id).status === "granted" && this.store.consent(other.id).status === "granted";
    if (!ready) return { status: "needs_both", topics: [], marked: mine.length };
    const theirs = this.store.briefFields(other.id).map((f) => f.value);
    return { status: "ready", topics: matchTalkingPoints(mine, theirs), marked: mine.length };
  }

  /** A personalised session is coached only while consent is still granted at the version it started under. */
  private coachGate(p: ParticipantRow, s: SessionRow, at: string) {
    if (this.isExpired(p.pair_id)) throw new HttpError(410, "expired");
    if (s.mode === "generic") return;
    const c = this.store.consent(this.store.other(p).id);
    if (c.status === "granted" && c.version === s.consent_version) return;
    this.store.audit(p.pair_id, this.now(), "context_discarded", { at });
    throw consentError();
  }

  async coach(p: ParticipantRow, sessionId: string, fidelity?: number[]): Promise<CoachReport> {
    const s = this.store.ownSession(sessionId, p.id);
    if (!s) throw new HttpError(404, "not_found");
    const gate = (at: string) => this.coachGate(p, s, at);
    gate("coach_start");
    const ctx = this.context(p, s);
    const turns = this.transcript(s);
    // Checked before closing the session, so an empty date can still be given back by /end.
    if (!turns.some((t) => t.who === "user")) throw new HttpError(409, "nothing_to_coach");
    // Coaching closes the date if the app didn't.
    this.store.endSession(s.id, this.now(), "user");
    const profile = partnerProfile(ctx);
    const scenario = legacyScenario(ctx);
    const metrics = computeMetrics(turns, profile);
    const alignment = alignPreferences(turns, profile);
    const fallback = demoCoach(profile, turns, metrics, alignment);
    let report: CoachReport = fallback;

    const coach = this.cfg.coach;
    if (coach) {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), this.cfg.coachDeadlineMs ?? 45_000);
      // Released after the call's real cost is recorded (or it failed), on every path.
      let release = () => {};
      try {
        release = this.cfg.budget.take(p.pair_id, this.cfg.reserveUsd?.coach);
        const { llm, usage } = await coach.analyse({ profile, scenario, turns, metrics, alignment }, abort.signal);
        this.store.recordUsage("coach", usage, this.now(), usage.model ?? coach.model);
        gate("coach_after_call"); // consent may have changed while the coach was writing
        report = normaliseReport(llm, fallback, metrics, "live");
      } catch (err) {
        // A refused or malformed report was still billed: it counts towards the spend cap.
        if (err instanceof UnusableReplyError) this.store.recordUsage("coach", err.usage, this.now(), err.usage.model ?? coach.model);
        // Cut off at the timeout: no usage comes back, but it may still be billed, so its hold is charged.
        else if (abort.signal.aborted && !(err instanceof BudgetExceededError)) this.store.chargeAborted(this.cfg.reserveUsd?.coach ?? 0, this.now());
        if (err instanceof HttpError) throw err;
        this.cfg.log?.("coach_error", { code: errorCode(err) });
        report = { ...fallback, source: "demo-fallback" };
      } finally {
        release();
        clearTimeout(timer);
      }
    }
    // Last checkpoint, on every path (live, rule-based, fallback after a failed call): a report built
    // under consent that has since changed is never returned.
    gate("coach_end");
    report = verbatimExcerpts(report, turns);
    // J9: how the scenario's moment went (rules only), the report's headline. Built after the last
    // checkpoint with no await in between, so consent can't change under it.
    report = { ...report, scenarioCheck: scenarioCheck(ctx.scenario, turns, GUARDED_PLACEHOLDER) };
    // Tier 3: lines the rules steered back become coaching (by reason, never the words), first in the
    // "careful on the real date" list.
    const steered = this.store
      .committedTurns(s.id)
      .map((t) => (t.source === "guard" && t.rule_verdict ? (JSON.parse(t.rule_verdict) as { guard?: SafetyCode }).guard : undefined))
      .filter((c): c is SafetyCode => c !== undefined);
    const advice = redirectCoaching(steered);
    if (advice.length) report = { ...report, safetyFlags: [...advice, ...report.safetyFlags.filter((f) => !advice.includes(f))] };
    // The same reply check as the partner's lines, on every piece of advice (no AI).
    const screened = screenReport(report);
    if (screened.withheld) this.store.audit(p.pair_id, this.now(), "coach_screened", { withheld: screened.withheld });
    report = screened.report;
    // Retention (8 Dec): the words are kept only until coaching. The client already has the report.
    this.store.clearTranscript(s.id);
    if (fidelity?.length) report.fidelity = { average: fidelity.reduce((a, b) => a + b, 0) / fidelity.length, ratings: fidelity.length };
    // B2: this practice as numbers only (no words), kept so later reports can compare; this report
    // compares with the last two and suggests what to practise next.
    const summary = summarise(s.scenario, report);
    const earlier = this.store
      .coachSummaries(p.id)
      .filter((x) => x.id !== s.id)
      .map((x) => JSON.parse(x.summary) as PracticeSummary);
    this.store.saveCoachSummary(s.id, JSON.stringify(summary));
    report = { ...report, progress: progress(summary, earlier, this.cfg.sessionCap - p.sessions_used) };
    return report;
  }

  // ---------- turns ----------

  private toResponse(t: TurnRow, mode: SessionMode): TurnResponse {
    const verdict = t.rule_verdict
      ? (JSON.parse(t.rule_verdict) as { builtFrom?: number; guard?: SafetyCode; conduct?: string; locked?: "age" | "conduct"; givenBack?: boolean; reason?: string })
      : {};
    // A scripted reply because a spend cap was reached: the app says which, so it doesn't look broken.
    const limit = verdict.reason === "practice_limit" ? "practice" : verdict.reason === "budget_today" ? "today" : verdict.reason === "budget_pair" ? "pair" : undefined;
    const known = ["warning", "stopped", "support", "age"] as const;
    const conduct = known.find((k) => k === verdict.conduct) ?? null;
    // A stopped session's words are cleared at once; a resend of its last line still gets the stop line.
    const stopLine =
      conduct === "support"
        ? SUPPORT_REPLY
        : conduct === "age"
          ? AGE_REPLY
          : conduct === "stopped"
            ? STOP_REPLY[verdict.guard === "threat" ? "threat" : "repeated"]
            : "";
    return {
      turnId: t.id,
      utteranceId: t.utterance_id,
      reply: t.reply || stopLine,
      conduct,
      mode,
      source: (t.source ?? "scripted") as TurnSource,
      citedFields: t.cited_fields ? (JSON.parse(t.cited_fields) as CitedField[]) : [],
      builtFrom: verdict.builtFrom ?? 0,
      nudge: t.nudge ? JSON.parse(t.nudge) : null,
      ms: t.ms ?? 0,
      ...(verdict.locked ? { locked: verdict.locked } : {}),
      ...(limit ? { limit } : {}),
      ...(verdict.reason === "scenario_moment" ? { moment: true as const } : {}),
      ...(verdict.reason === "deadline" || verdict.reason === "client_fallback" || verdict.reason === "provider_error" ? { slow: true as const } : {}),
      ...(conduct === "support" ? { givenBack: verdict.givenBack !== false } : {}),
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
    // One output check for every source (live, scripted, fallback, guard): scripted replies can reuse
    // text a participant wrote, so they are screened too. Rejected text is never stored or spoken.
    if (unsafeReply(c.reply)) {
      this.store.audit(p.pair_id, this.now(), "reply_screened", { source: c.source });
      c = { ...c, reply: SAFE_DEFLECTION, source: "deflection", cited: [] };
    }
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

  /** Lines in this session already caught for abuse aimed at the partner (safety.ts STRIKE_CODES). */
  private strikes(sessionId: string): number {
    return this.store.committedTurns(sessionId).filter((t) => {
      const guard = t.source === "guard" && t.rule_verdict ? (JSON.parse(t.rule_verdict) as { guard?: SafetyCode }).guard : undefined;
      return guard !== undefined && STRIKE_CODES.has(guard);
    }).length;
  }

  /**
   * The user's line just before this one, for the two-line check. Only the line immediately before,
   * and only if the rules let it through: a line already caught is never paired again, so one half of
   * an advance can't count twice, and lines further back are never joined.
   */
  private lastUserLine(sessionId: string): string {
    const t = this.store
      .committedTurns(sessionId)
      .filter((x) => x.user_text !== null)
      .at(-1);
    return t && t.source !== "guard" ? (t.user_text ?? "") : "";
  }

  /**
   * Ends the session on this line: its reply is the last thing said, nothing said is kept and there is
   * no coaching. The turn, the closure and the purge are one transaction (as for a conduct stop).
   */
  private endOnLine(
    p: ParticipantRow,
    s: SessionRow,
    turn: TurnRow,
    base: { nudge: unknown; startedMs: number; cited: CitedField[] },
    o: {
      reply: string;
      conduct: "support" | "age";
      reason: string;
      event: string;
      verdict: Record<string, unknown>;
      detail: Record<string, unknown>;
      /** Lock signals for the session row ("threat", "underage"). */
      flags?: string[];
      /** Give the session back (a support pause that broke no rule). */
      refund?: boolean;
    },
  ): TurnRow {
    this.enforce(p, s.id, "commit", turn.id);
    // Whether this line locks the login, so the app can say so at once (verdict.locked).
    const flags = o.flags ?? [];
    const locked =
      o.conduct === "age" || flags.includes("underage")
        ? "age"
        : flags.includes("threat") && this.conductStops(p) + 1 >= CONDUCT_STOPS_TO_LOCK
          ? "conduct"
          : undefined;
    return this.store.tx(() => {
      const r = this.commit(p, s, turn, {
        ...base,
        reply: o.reply,
        source: "guard",
        // No `guard` key: this line never counts as a strike.
        verdict: { codes: [], conduct: o.conduct, attempts: 0, ...o.verdict, givenBack: !!o.refund, ...(locked ? { locked } : {}) },
        tokensIn: 0,
        tokensOut: 0,
      });
      this.store.endSession(s.id, this.now(), o.reason);
      this.store.flagSession(s.id, flags);
      this.store.clearTranscript(s.id);
      // In the same transaction, so a crash can't leave a support pause counted.
      if (o.refund) this.store.refundSession(s.id, p.id);
      this.store.audit(p.pair_id, this.now(), o.event, o.detail);
      return r;
    });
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
    // Contact and ID details the user says are removed before the line is stored or sent anywhere
    // (data minimisation). The rules below still read the line as said.
    const said = redactContact(body.text);
    const out = await this.turnOnce(p, sessionId, body, said.text, said.removed);
    // The avatar is read again on every line, so a change (or removal) shows without ending the practice.
    const withAvatar = { ...out, avatar: this.sessionAvatar(p, out.mode) };
    return said.removed.length ? { ...withAvatar, redacted: said.removed } : withAvatar;
  }

  /** Who the stage shows: the other person's pick in personalised practice (which they agreed to), else the generic partner's. */
  private sessionAvatar(p: ParticipantRow, mode: SessionMode): AvatarChoice | null {
    return mode === "personalised" ? avatarOf(this.store.other(p)) : { ...GENERIC_AVATAR };
  }

  private async turnOnce(
    p: ParticipantRow,
    sessionId: string,
    body: { utteranceId: string; text: string; fallback?: boolean },
    spoken: string,
    redacted: string[],
  ): Promise<TurnResponse> {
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

    // "consent" or "consent_switched" (already swapped for a generic one): either way the partner
    // withdrew, so the app takes the consent path, not "this practice has ended".
    if (s.ended_at !== null) throw s.ended_reason?.startsWith("consent") ? consentError() : sessionEnded(s);
    // A lock from another session applies here too (defence in depth: starting a practice already
    // ends any open one, so this is the second line of defence, not the first).
    const locked = this.lockReason(p);
    if (locked) throw lockError(locked);
    if (this.store.pendingTurn(s.id)) throw new HttpError(409, "turn_in_progress");
    if (this.store.userTurnCount(s.id) >= this.cfg.turnCap) throw new HttpError(409, "turn_cap");

    // Checkpoint #1.
    this.enforce(p, s.id, "start");

    const startedMs = Date.now();
    const ctx = this.context(p, s);
    // The nudge is stored on the pending row, so a fallback that commits first keeps it.
    // Safety rules first (safety.ts): a rejected line is never stored and never reaches a model.
    // Only the placeholder and the reason code are kept.
    // The line before, for things said across two lines (tier 2): an advance split in half is caught on
    // the second line and counts once.
    const previous = this.lastUserLine(s.id);
    const distress = distressSignal(body.text) || (previous !== "" && distressSignal(`${previous} ${body.text}`));
    const saidUnder18 = underageSignal(body.text);
    // Distress comes first (helplines), and an under-18 line inside it still locks the login.
    const underage = !distress && saidUnder18;
    const single = inputGuard(body.text);
    const split = single ? null : splitLineCode(previous, body.text);
    const guard = single ?? (split ? { code: split, reply: GUARD_REPLY[split] } : null);
    // No live tip in "Respecting boundaries": it would give the answer away (judges, 9 Dec). The partner sets
    // the boundary, and the report's scenario check says how it went.
    const tipAllowed = ctx.mode === "personalised" && ctx.scenario !== "boundaries";
    const nudge = !guard && !distress && !underage && tipAllowed ? liveNudge(spoken, ctx.fields) : null;
    const turn = this.store.createPendingTurn({
      sessionId: s.id,
      utteranceId: body.utteranceId,
      text: distress ? SUPPORT_PLACEHOLDER : guard || underage ? GUARDED_PLACEHOLDER : spoken,
      consentVersion: s.consent_version,
      nudge,
      now: this.now(),
    });
    if (redacted.length && !guard && !distress && !underage) this.store.audit(p.pair_id, this.now(), "contact_redacted", { kinds: redacted });
    // The pending turn isn't committed, so it isn't part of the history.
    const priorHistory = this.history(s.id);
    const base = { nudge, startedMs, cited: [] as CitedField[] };

    // Distress comes before every other rule, and is never a strike: one caring line, then the practice
    // pauses for good, nothing said is kept, no coaching, and the app shows where to get help.
    if (distress) {
      // A threat they report ("my ex texted me 'I know where you live', and now I want to die") is
      // not held against them: only a threat they make is.
      const threatMade = guard?.code === "threat" && !reportedThreat(body.text);
      const heldAgainst = saidUnder18 || threatMade || (guard !== null && STRIKE_CODES.has(guard.code));
      const alsoGuard = guard ? (guard.code === "threat" && !threatMade ? "threat_reported" : guard.code) : undefined;
      const also = { ...(alsoGuard ? { alsoGuard } : {}), ...(saidUnder18 ? { underage: true } : {}) };
      const row = this.endOnLine(p, s, turn, base, {
        reply: SUPPORT_REPLY,
        conduct: "support",
        reason: "support",
        event: "support_offered",
        verdict: { builtFrom: ctx.fields.length, ...also },
        detail: also,
        flags: [...(threatMade ? ["threat"] : []), ...(saidUnder18 ? ["underage"] : [])],
        // Saying it is not held against them: the session is given back, unless the same line broke a rule.
        refund: !heldAgainst,
      });
      return this.toResponse(row, s.mode);
    }

    // Under 18 (tier 2): AICupid is for adults. The practice ends kindly, and this person can't start
    // another one; their date is not told why.
    if (underage) {
      const row = this.endOnLine(p, s, turn, base, {
        reply: AGE_REPLY,
        conduct: "age",
        reason: "age",
        event: "age_stop",
        verdict: { builtFrom: ctx.fields.length },
        detail: {},
      });
      return this.toResponse(row, s.mode);
    }

    // Input guard: scripted steer-back, no model call. Repeated abuse is warned, then stopped (safety.ts).
    if (guard) {
      const strikes = this.strikes(s.id) + this.carriedStrike(p);
      const { step, reply } = conductStep(guard.code, strikes, reportedThreat(body.text));
      this.store.audit(p.pair_id, this.now(), "input_guarded", { code: guard.code, step, ...(split ? { split: true } : {}) });
      const commitGuarded = () =>
        this.commit(p, s, turn, {
          ...base,
          reply,
          source: "guard",
          verdict: {
            codes: [],
            guard: guard.code,
            conduct: step,
            attempts: 0,
            builtFrom: ctx.fields.length,
            // This stop is the one that locks the login: the app says so instead of "next time".
            ...(step === "stopped" && this.conductStops(p) + 1 >= CONDUCT_STOPS_TO_LOCK ? { locked: "conduct" } : {}),
          },
          tokensIn: 0,
          tokensOut: 0,
        });
      if (step !== "stopped") return this.toResponse(commitGuarded(), s.mode);
      // The server ends the date, and no coaching follows, so the words are not kept either. The
      // stopping turn, the closure and the purge are one transaction: a crash leaves all or none.
      // The consent check runs first, outside it, so a refusal still discards the pending turn.
      this.enforce(p, s.id, "commit", turn.id);
      const row = this.store.tx(() => {
        const r = commitGuarded();
        this.store.endSession(s.id, this.now(), "conduct");
        this.store.clearTranscript(s.id);
        this.store.audit(p.pair_id, this.now(), "practice_stopped", { code: guard.code, strikes: strikes + (STRIKE_CODES.has(guard.code) ? 1 : 0) });
        return r;
      });
      return this.toResponse(row, s.mode);
    }

    const scripted = (source: TurnSource, reason: string) =>
      this.commit(p, s, turn, {
        ...base,
        reply: scriptedReply(ctx, priorHistory, spoken),
        source,
        verdict: { codes: [], attempts: 0, builtFrom: ctx.fields.length, reason },
        tokensIn: 0,
        tokensOut: 0,
      });

    if (!this.cfg.provider) return this.toResponse(scripted("scripted", "demo_mode"), s.mode);
    // The client already gave up waiting for the model: answer with the scripted line at once.
    if (body.fallback) return this.toResponse(scripted("fallback", "client_fallback"), s.mode);
    // This practice has had its live replies: the rest are scripted, and the app says why.
    const cap = this.cfg.liveRepliesPerPractice;
    if (cap !== undefined && this.store.modelTurns(s.id) >= cap) return this.toResponse(scripted("fallback", "practice_limit"), s.mode);
    // The scenario's moment (a no, a different view, a silence, a boundary) is scripted even in live mode,
    // so it always happens and the scenario check has something to judge. No model call.
    if (scriptedMoment(ctx, priorHistory, spoken)) return this.toResponse(scripted("scripted", "scenario_moment"), s.mode);

    // Live generation, raced against the server deadline.
    const abort = new AbortController();
    const work = this.generate(p, s, turn, ctx, priorHistory, spoken, base, abort.signal);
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
    // The model is never shown these values, so one in a reply can only be an echo of the user's own
    // words. Rejecting that echo would itself confirm a correct guess ("you live in Tiong Bahru?" gets a
    // slower, scripted answer only when it is right), so values the user said are left out of the scan.
    const plain = (v: string) => ` ${v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
    const userSaid = plain([...history.map((h) => h.user ?? ""), text].join(" "));
    const outOfScope =
      ctx.mode === "personalised"
        ? this.store.outOfScopeValues(this.store.other(p).id).filter((v) => !userSaid.includes(plain(v)) && !userSaid.includes(v.toLowerCase()))
        : [];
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
      // Released after the call's real cost is recorded (or it failed), on every path.
      let release = () => {};
      try {
        release = this.cfg.budget.take(p.pair_id, this.cfg.reserveUsd?.partner);
        // The turn counts against the practice's live replies once its first call is let through,
        // whichever reply is committed in the end (a deadline or client fallback can win the race).
        if (attempt === 1) this.store.addModelTurn(s.id);
        out = await provider.generate({ system: sys, messages }, signal);
      } catch (err) {
        // A refused or malformed reply was still billed: it counts towards the spend cap and the stats.
        if (err instanceof UnusableReplyError) {
          this.store.recordUsage("partner", err.usage, this.now(), err.usage.model ?? provider.model);
          tokensIn += err.usage.tokensIn + err.usage.cacheRead + err.usage.cacheWrite;
          tokensOut += err.usage.tokensOut;
        } else if (signal.aborted && !(err instanceof BudgetExceededError)) {
          // Cut off at the server deadline: no usage comes back, but the call may still be billed, so the
          // money held for it is charged to the day instead of released.
          this.store.chargeAborted(this.cfg.reserveUsd?.partner ?? 0, this.now());
        }
        release();
        if (signal.aborted) throw err;
        this.cfg.log?.("provider_error", { code: errorCode(err) });
        return fallback(err instanceof BudgetExceededError ? `budget_${err.limit}` : "provider_error");
      }
      // Counted per call, so calls whose reply is thrown away (late, consent changed, rejected) still count.
      this.store.recordUsage("partner", out, this.now(), out.model ?? provider.model);
      release();
      tokensIn += out.tokensIn + out.cacheRead + out.cacheWrite;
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
