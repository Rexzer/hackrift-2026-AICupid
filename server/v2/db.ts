// SQLite store for v2 (Node's built-in node:sqlite, no native build).
// One long-running server process owns this file (DESIGN.md §14). Every query that touches the
// other person's details filters by scope in SQL, so private rows never leave this module by accident.
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { AvatarChoice, ConsentStatus, FieldInput, FieldKind, SessionMode, ScenarioId, SceneId, TurnSource } from "../../shared/v2/types.js";
import { sgDay, type BudgetLedger, type Usage } from "./providers.js";
import { costUsd } from "./pricing.js";
import { BRIEF_KINDS } from "../../shared/v2/brief.js";

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS pairs (
  id TEXT PRIMARY KEY,
  scheduled_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS participants (
  id TEXT PRIMARY KEY,
  pair_id TEXT NOT NULL REFERENCES pairs(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('A','B')),
  display_name TEXT NOT NULL,
  invite_hash TEXT UNIQUE,
  invite_claimed_at INTEGER,
  token_hash TEXT UNIQUE,
  sessions_used INTEGER NOT NULL DEFAULT 0,
  avatar TEXT
);
CREATE TABLE IF NOT EXISTS fields (
  id TEXT PRIMARY KEY,
  participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  pos INTEGER NOT NULL,
  kind TEXT NOT NULL,
  value TEXT NOT NULL,
  partner_practice INTEGER NOT NULL DEFAULT 0,
  mutual_brief INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS consents (
  participant_id TEXT PRIMARY KEY REFERENCES participants(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  mode TEXT NOT NULL,
  scenario TEXT NOT NULL,
  scene TEXT NOT NULL,
  consent_version INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  ended_reason TEXT,
  counted INTEGER NOT NULL DEFAULT 1,
  flags TEXT,
  model_turns INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS turns (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  utterance_id TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending','committed')),
  consent_version INTEGER NOT NULL,
  user_text TEXT,
  reply TEXT,
  source TEXT,
  cited_fields TEXT,
  nudge TEXT,
  rule_verdict TEXT,
  ms INTEGER,
  tokens_in INTEGER,
  tokens_out INTEGER,
  created_at INTEGER NOT NULL,
  UNIQUE (session_id, utterance_id)
);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pair_id TEXT,
  at INTEGER NOT NULL,
  event TEXT NOT NULL,
  detail TEXT
);
CREATE TABLE IF NOT EXISTS stats (
  day TEXT PRIMARY KEY,
  pairs_created INTEGER NOT NULL DEFAULT 0,
  sessions INTEGER NOT NULL DEFAULT 0,
  turns INTEGER NOT NULL DEFAULT 0,
  fallbacks INTEGER NOT NULL DEFAULT 0,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0
);
-- Live model calls per Singapore day, for the call budget (J5): stored so a restart doesn't refill it.
CREATE TABLE IF NOT EXISTS ai_budget (
  day TEXT PRIMARY KEY,
  used INTEGER NOT NULL DEFAULT 0
);
-- US dollars of model use per Singapore day, for the daily spend cap. Each call is priced when it is
-- recorded, at the price of the model that ran it, so changing models later doesn't reprice the day.
CREATE TABLE IF NOT EXISTS ai_spend (
  day TEXT PRIMARY KEY,
  usd REAL NOT NULL DEFAULT 0
);
-- Live model calls per pair, for the per-pair cap (J5). Goes with the pair.
CREATE TABLE IF NOT EXISTS pair_ai_calls (
  pair_id TEXT PRIMARY KEY REFERENCES pairs(id) ON DELETE CASCADE,
  n INTEGER NOT NULL DEFAULT 0
);
-- B1 (DESIGN.md §7): hashes of a deleted pair's login tokens and unused invites, so for 7 days they get
-- 410 "expired" rather than 401. A hash and a time: no ids, names or words.
CREATE TABLE IF NOT EXISTS tombstones (
  hash TEXT PRIMARY KEY,
  expired_at INTEGER NOT NULL
);

`;

/** How long a deleted pair's tokens answer 410 before they are simply unknown (401). */
export const TOMBSTONE_MS = 7 * 24 * 3_600_000;

/** Anonymous per-day counters: no ids, no text. Partner model calls, then the coach's. */
export const STAT_COLS = [
  "pairs_created",
  "sessions",
  "turns",
  "fallbacks",
  "turns_without_model",
  "calls",
  "tokens_in",
  "cache_read",
  "cache_write",
  "tokens_out",
  "coach_calls",
  "coach_tokens_in",
  "coach_cache_read",
  "coach_cache_write",
  "coach_tokens_out",
  "aborted_calls",
] as const;
type StatCol = (typeof STAT_COLS)[number];

export const hashSecret = (s: string) => createHash("sha256").update(s).digest("hex");
export const newSecret = () => randomBytes(32).toString("base64url");

export interface PairRow {
  id: string;
  scheduled_at: number;
  created_at: number;
  expires_at: number;
}
export interface ParticipantRow {
  id: string;
  pair_id: string;
  role: "A" | "B";
  display_name: string;
  invite_claimed_at: number | null;
  sessions_used: number;
  /** JSON AvatarChoice ({ faceId, voice }), or null if none picked. Never sent to the AI. */
  avatar: string | null;
}
export interface FieldRow {
  id: string;
  participant_id: string;
  pos: number;
  kind: FieldKind;
  value: string;
  partner_practice: number;
  mutual_brief: number;
}
export interface ConsentRow {
  participant_id: string;
  status: ConsentStatus;
  version: number;
  updated_at: number;
}
export interface SessionRow {
  id: string;
  participant_id: string;
  mode: SessionMode;
  scenario: ScenarioId;
  scene: SceneId;
  consent_version: number;
  started_at: number;
  ended_at: number | null;
  ended_reason: string | null;
  /** 1 if this session used one of the participant's capped sessions. */
  counted: number;
  /** Comma-separated lock signals from the line that ended it: "threat", "underage". */
  flags: string | null;
  /** Turns that were let through to the model (the per-practice live-reply cap). */
  model_turns: number;
}
export interface TurnRow {
  id: string;
  session_id: string;
  idx: number;
  utterance_id: string;
  state: "pending" | "committed";
  consent_version: number;
  user_text: string | null;
  reply: string | null;
  source: TurnSource | null;
  cited_fields: string | null;
  nudge: string | null;
  rule_verdict: string | null;
  ms: number | null;
  tokens_in: number | null;
  tokens_out: number | null;
  created_at: number;
}

export interface CommitInput {
  reply: string;
  source: TurnSource;
  citedFields: unknown;
  nudge: unknown;
  ruleVerdict: unknown;
  ms: number;
  tokensIn: number;
  tokensOut: number;
}

const PARTICIPANT_COLS = "id, pair_id, role, display_name, invite_claimed_at, sessions_used, avatar";

export class Store implements BudgetLedger {
  readonly db: DatabaseSync;

  constructor(path = ":memory:") {
    this.db = new DatabaseSync(path);
    // Deleted rows are overwritten with zeros, not just unlinked, so cleared words and expired pairs
    // can't be read back from the file's free pages (retention, DESIGN.md §7).
    this.db.exec("PRAGMA secure_delete = ON");
    this.db.exec(SCHEMA);
    // Worries were collected but nothing used them (9 Dec): the kind is gone, and any old rows with it.
    this.db.exec("DELETE FROM fields WHERE kind = 'worry'");
    // Stats columns added on 9 Dec (cost per session).
    const statCols = new Set((this.db.prepare("PRAGMA table_info(stats)").all() as { name: string }[]).map((c) => c.name));
    for (const c of STAT_COLS) if (!statCols.has(c)) this.db.exec(`ALTER TABLE stats ADD COLUMN ${c} INTEGER NOT NULL DEFAULT 0`);
    // Databases made before 9 Dec lack sessions.counted.
    const cols = this.db.prepare("PRAGMA table_info(sessions)").all() as { name: string }[];
    if (!cols.some((c) => c.name === "counted")) this.db.exec("ALTER TABLE sessions ADD COLUMN counted INTEGER NOT NULL DEFAULT 1");
    // Lock signals on the session row (9 Dec): turns can be deleted when the other person's consent
    // changes, so a lock must not live only in a turn's verdict.
    if (!cols.some((c) => c.name === "flags")) this.db.exec("ALTER TABLE sessions ADD COLUMN flags TEXT");
    // The avatar each person picks (9 Dec, avatars branch).
    const pcols = this.db.prepare("PRAGMA table_info(participants)").all() as { name: string }[];
    if (!pcols.some((c) => c.name === "avatar")) this.db.exec("ALTER TABLE participants ADD COLUMN avatar TEXT");
    // B2 (9 Dec): numbers from the coach report (no words), so the next report can compare. Goes with the pair.
    if (!cols.some((c) => c.name === "coach_summary")) this.db.exec("ALTER TABLE sessions ADD COLUMN coach_summary TEXT");
    // Live-AI demo budget (9 Dec): turns that used the model, kept on the session (turns can be deleted).
    if (!cols.some((c) => c.name === "model_turns")) this.db.exec("ALTER TABLE sessions ADD COLUMN model_turns INTEGER NOT NULL DEFAULT 0");
  }

  close() {
    this.db.close();
  }

  /** Runs fn in one transaction. node:sqlite is synchronous, so nothing interleaves inside it. */
  tx<T>(fn: () => T): T {
    // Already inside a transaction (one store call made from another's tx): join it.
    if (this.db.isTransaction) return fn();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const out = fn();
      this.db.exec("COMMIT");
      return out;
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  private get<T>(sql: string, ...args: (string | number | null)[]): T | undefined {
    return this.db.prepare(sql).get(...args) as T | undefined;
  }
  private all<T>(sql: string, ...args: (string | number | null)[]): T[] {
    return this.db.prepare(sql).all(...args) as T[];
  }
  private run(sql: string, ...args: (string | number | null)[]) {
    return this.db.prepare(sql).run(...args);
  }

  // ---------- pairs and identity ----------

  createPair(o: { scheduledAt: number; now: number; expiresAt: number; aName: string; bName: string }) {
    const pairId = randomUUID();
    const aId = randomUUID();
    const bId = randomUUID();
    const token = newSecret();
    const invite = newSecret();
    this.tx(() => {
      this.run("INSERT INTO pairs (id, scheduled_at, created_at, expires_at) VALUES (?,?,?,?)", pairId, o.scheduledAt, o.now, o.expiresAt);
      this.run(
        "INSERT INTO participants (id, pair_id, role, display_name, token_hash) VALUES (?,?,?,?,?)",
        aId,
        pairId,
        "A",
        o.aName,
        hashSecret(token),
      );
      this.run(
        "INSERT INTO participants (id, pair_id, role, display_name, invite_hash) VALUES (?,?,?,?,?)",
        bId,
        pairId,
        "B",
        o.bName,
        hashSecret(invite),
      );
      for (const id of [aId, bId]) {
        this.run("INSERT INTO consents (participant_id, status, version, updated_at) VALUES (?,?,1,?)", id, "pending", o.now);
      }
      this.bumpStat("pairs_created", 1, o.now);
    });
    return { pairId, aId, bId, token, invite };
  }

  /** Spends the invite: returns B's new session token, or null if unknown or already claimed. */
  claimInvite(
    invite: string,
    now: number,
    isExpired: (pairId: string) => boolean = () => false,
  ): { participant: ParticipantRow; token: string } | null | "claimed" | "expired" {
    const h = hashSecret(invite);
    const row = this.get<ParticipantRow & { invite_claimed_at: number | null }>(
      `SELECT ${PARTICIPANT_COLS} FROM participants WHERE invite_hash = ?`,
      h,
    );
    if (!row) return null;
    if (row.invite_claimed_at !== null) return "claimed";
    // Checked before claiming: an invite to a closed pair is not used up, and no token is made for it.
    if (isExpired(row.pair_id)) return "expired";
    const token = newSecret();
    const res = this.run(
      "UPDATE participants SET invite_claimed_at = ?, token_hash = ? WHERE id = ? AND invite_claimed_at IS NULL",
      now,
      hashSecret(token),
      row.id,
    );
    if (Number(res.changes) !== 1) return "claimed";
    return { participant: { ...row, invite_claimed_at: now }, token };
  }

  /** A login token or invite of a pair the sweep deleted in the last 7 days. */
  isTombstoned(secret: string): boolean {
    return this.get<{ n: number }>("SELECT 1 AS n FROM tombstones WHERE hash = ?", hashSecret(secret)) !== undefined;
  }

  participantByToken(token: string): ParticipantRow | undefined {
    return this.get<ParticipantRow>(`SELECT ${PARTICIPANT_COLS} FROM participants WHERE token_hash = ?`, hashSecret(token));
  }

  participant(id: string): ParticipantRow | undefined {
    return this.get<ParticipantRow>(`SELECT ${PARTICIPANT_COLS} FROM participants WHERE id = ?`, id);
  }

  /** The other person in the pair. */
  other(p: ParticipantRow): ParticipantRow {
    const o = this.get<ParticipantRow>(`SELECT ${PARTICIPANT_COLS} FROM participants WHERE pair_id = ? AND id <> ?`, p.pair_id, p.id);
    if (!o) throw new Error("pair has no second participant");
    return o;
  }

  pair(id: string): PairRow | undefined {
    return this.get<PairRow>("SELECT * FROM pairs WHERE id = ?", id);
  }

  // ---------- fields ----------

  /** Replaces all of a participant's fields. The caller bumps the consent version. */
  replaceFields(participantId: string, fields: FieldInput[]) {
    this.run("DELETE FROM fields WHERE participant_id = ?", participantId);
    fields.forEach((f, i) => {
      this.run(
        "INSERT INTO fields (id, participant_id, pos, kind, value, partner_practice, mutual_brief) VALUES (?,?,?,?,?,?,?)",
        randomUUID(),
        participantId,
        i,
        f.kind,
        f.value,
        f.partnerPractice ? 1 : 0,
        f.mutualBrief ? 1 : 0,
      );
    });
  }

  /** A participant's own fields, all scopes. Only ever returned to that participant. */
  ownFields(participantId: string): FieldRow[] {
    return this.all<FieldRow>("SELECT * FROM fields WHERE participant_id = ? ORDER BY pos", participantId);
  }

  /** Talking points (the brief): mutual_brief rows of the kinds a talking point can be, filtered in SQL. */
  briefFields(participantId: string): FieldRow[] {
    return this.all<FieldRow>(
      `SELECT * FROM fields WHERE participant_id = ? AND mutual_brief = 1 AND kind IN (${BRIEF_KINDS.map(() => "?").join(",")}) ORDER BY pos`,
      participantId,
      ...BRIEF_KINDS,
    );
  }

  /** The only way to read another person's details for practice: partner_practice rows, filtered in SQL. */
  partnerPracticeFields(otherId: string): FieldRow[] {
    return this.all<FieldRow>("SELECT * FROM fields WHERE participant_id = ? AND partner_practice = 1 ORDER BY pos", otherId);
  }

  /**
   * Values the other person did NOT share for practice. Used only by the server-side leak scan after
   * a reply comes back. Never passed to a prompt.
   */
  outOfScopeValues(otherId: string): string[] {
    return this.all<{ value: string }>("SELECT value FROM fields WHERE participant_id = ? AND partner_practice = 0", otherId).map(
      (r) => r.value,
    );
  }

  // ---------- consent ----------

  consent(participantId: string): ConsentRow {
    const c = this.get<ConsentRow>("SELECT * FROM consents WHERE participant_id = ?", participantId);
    if (!c) throw new Error("missing consent row");
    return c;
  }

  /**
   * Sets a status and bumps the version (DESIGN.md §5.2), and in the same transaction discards
   * everything the other person derived from this person's details (§5.3): their personalised
   * sessions with this person end, and those sessions' turns (replies, nudges) are deleted.
   */
  changeConsent(participantId: string, status: ConsentStatus | null, now: number, reason: string) {
    return this.tx(() => {
      // Saying the same thing again (granting when already granted) changes nothing, so it doesn't end
      // the other person's practice or tell them anything.
      if (status && this.consent(participantId).status === status) return this.consent(participantId);
      return this.bumpAndPurge(participantId, status, now, reason);
    });
  }

  /** Field edit, version bump and purge of derived data, all in one transaction. */
  replaceFieldsAndBump(participantId: string, fields: FieldInput[], now: number) {
    return this.tx(() => {
      // Saving the details unchanged is not an edit: no bump, no purge.
      const old = this.ownFields(participantId);
      const same =
        old.length === fields.length &&
        old.every((o, i) => o.kind === fields[i].kind && o.value === fields[i].value && !!o.partner_practice === !!fields[i].partnerPractice && !!o.mutual_brief === !!fields[i].mutualBrief);
      if (same) return this.consent(participantId);
      // Only talking points (mutual_brief) changed: they never feed practice, and the brief re-checks
      // consent on every read, so save them in place with no bump and no purge of the other person's practice.
      const onlyBrief =
        old.length === fields.length &&
        old.every((o, i) => o.kind === fields[i].kind && o.value === fields[i].value && !!o.partner_practice === !!fields[i].partnerPractice);
      if (onlyBrief) {
        old.forEach((o, i) => this.run("UPDATE fields SET mutual_brief = ? WHERE id = ?", fields[i].mutualBrief ? 1 : 0, o.id));
        return this.consent(participantId);
      }
      this.replaceFields(participantId, fields);
      return this.bumpAndPurge(participantId, null, now, "fields_changed");
    });
  }

  /** Must run inside tx(). */
  private bumpAndPurge(participantId: string, status: ConsentStatus | null, now: number, reason: string) {
    {
      const me = this.participant(participantId);
      if (!me) throw new Error("unknown participant");
      if (status) this.run("UPDATE consents SET status = ?, version = version + 1, updated_at = ? WHERE participant_id = ?", status, now, participantId);
      else this.run("UPDATE consents SET version = version + 1, updated_at = ? WHERE participant_id = ?", now, participantId);
      const other = this.other(me);
      const sessions = this.all<{ id: string }>(
        "SELECT id FROM sessions WHERE participant_id = ? AND mode = 'personalised'",
        other.id,
      );
      for (const s of sessions) this.run("DELETE FROM turns WHERE session_id = ?", s.id);
      const ended = this.run(
        "UPDATE sessions SET ended_at = ?, ended_reason = 'consent' WHERE participant_id = ? AND mode = 'personalised' AND ended_at IS NULL",
        now,
        other.id,
      );
      if (sessions.length) {
        this.audit(me.pair_id, now, "context_discarded", { reason, sessions: sessions.length, active: Number(ended.changes) });
      }
      this.audit(me.pair_id, now, `consent_${status ?? "version_bump"}`, { reason });
      return this.consent(participantId);
    }
  }

  /**
   * A pending turn only lives while its request is running in this process. After a restart none
   * are running, so leftovers would block the session (409) forever: remove them at startup.
   */
  clearPendingTurns(): number {
    return Number(this.run("DELETE FROM turns WHERE state = 'pending'").changes);
  }

  // ---------- sessions and turns ----------

  createSession(o: {
    participantId: string;
    mode: SessionMode;
    scenario: ScenarioId;
    scene: SceneId;
    consentVersion: number;
    now: number;
    opener: string;
    cap: number;
    /** A generic session that replaces one ended by a revoke doesn't count against the cap. */
    free?: boolean;
    /** Live replies already used by the session this one replaces (a number only: no words carry over). */
    modelTurns?: number;
  }): SessionRow | "cap" {
    return this.tx(() => {
      if (!o.free) {
        const used = this.run(
          "UPDATE participants SET sessions_used = sessions_used + 1 WHERE id = ? AND sessions_used < ?",
          o.participantId,
          o.cap,
        );
        if (Number(used.changes) !== 1) return "cap";
      }
      const id = randomUUID();
      this.run(
        "INSERT INTO sessions (id, participant_id, mode, scenario, scene, consent_version, started_at, counted, model_turns) VALUES (?,?,?,?,?,?,?,?,?)",
        id,
        o.participantId,
        o.mode,
        o.scenario,
        o.scene,
        o.consentVersion,
        o.now,
        o.free ? 0 : 1,
        o.modelTurns ?? 0,
      );
      // The partner's opener is turn 0, so history and idempotency work the same for it.
      this.run(
        `INSERT INTO turns (id, session_id, idx, utterance_id, state, consent_version, user_text, reply, source, cited_fields, nudge, rule_verdict, ms, tokens_in, tokens_out, created_at)
         VALUES (?,?,0,'opener','committed',?,NULL,?,'scripted','[]','null','{}',0,0,0,?)`,
        randomUUID(),
        id,
        o.consentVersion,
        o.opener,
        o.now,
      );
      this.bumpStat("sessions", 1, o.now);
      return this.session(id)!;
    });
  }

  session(id: string): SessionRow | undefined {
    return this.get<SessionRow>("SELECT * FROM sessions WHERE id = ?", id);
  }

  /** Owner-scoped lookup: another participant's session is simply not found (404). */
  ownSession(id: string, participantId: string): SessionRow | undefined {
    return this.get<SessionRow>("SELECT * FROM sessions WHERE id = ? AND participant_id = ?", id, participantId);
  }

  /** Returns true if this call ended the session (false if it had already ended). */
  endSession(id: string, now: number, reason: string): boolean {
    return Number(this.run("UPDATE sessions SET ended_at = ?, ended_reason = ? WHERE id = ? AND ended_at IS NULL", now, reason, id).changes) === 1;
  }

  /** Own open sessions where nothing was said yet (no user line, not even one in flight). */
  silentOpenSessions(participantId: string): SessionRow[] {
    return this.all<SessionRow>(
      `SELECT s.* FROM sessions s WHERE s.participant_id = ? AND s.ended_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM turns t WHERE t.session_id = s.id AND t.user_text IS NOT NULL)`,
      participantId,
    );
  }

  /** Gives back a capped session that was never used (nothing said). Once per session. */
  refundSession(sessionId: string, participantId: string): boolean {
    return this.tx(() => {
      const r = this.run("UPDATE sessions SET counted = 0 WHERE id = ? AND counted = 1", sessionId);
      if (Number(r.changes) !== 1) return false;
      this.run("UPDATE participants SET sessions_used = MAX(0, sessions_used - 1) WHERE id = ?", participantId);
      return true;
    });
  }

  /** A consent-ended session can be swapped for a generic one once. Returns false if already swapped. */
  markSwitched(id: string): boolean {
    return Number(this.run("UPDATE sessions SET ended_reason = 'consent_switched' WHERE id = ? AND ended_reason = 'consent'", id).changes) === 1;
  }

  turnByUtterance(sessionId: string, utteranceId: string): TurnRow | undefined {
    return this.get<TurnRow>("SELECT * FROM turns WHERE session_id = ? AND utterance_id = ?", sessionId, utteranceId);
  }

  turn(id: string): TurnRow | undefined {
    return this.get<TurnRow>("SELECT * FROM turns WHERE id = ?", id);
  }

  pendingTurn(sessionId: string): TurnRow | undefined {
    return this.get<TurnRow>("SELECT * FROM turns WHERE session_id = ? AND state = 'pending'", sessionId);
  }

  committedTurns(sessionId: string): TurnRow[] {
    return this.all<TurnRow>("SELECT * FROM turns WHERE session_id = ? AND state = 'committed' ORDER BY idx", sessionId);
  }

  /** How many of this person's sessions ended for one reason (e.g. 'conduct', 'age'). */
  endedFor(participantId: string, reason: string): number {
    return this.get<{ n: number }>("SELECT COUNT(*) AS n FROM sessions WHERE participant_id = ? AND ended_reason = ?", participantId, reason)!.n;
  }

  /** Records a lock signal ("threat", "underage") on the session the line ended. Must run inside tx(). */
  flagSession(sessionId: string, flags: string[]) {
    if (flags.length) this.run("UPDATE sessions SET flags = ? WHERE id = ?", flags.join(","), sessionId);
  }

  /**
   * Sessions paused for support (distress) whose last line also carried a lock signal. Read from the
   * session row, which outlives the turns; databases from before 9 Dec kept it only in the turn's
   * verdict (e.g. '"underage":true'), which is still read.
   */
  supportFlagged(participantId: string, flag: "threat" | "underage", oldVerdictFragment: string): number {
    return this.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM sessions s WHERE s.participant_id = ? AND s.ended_reason = 'support'
         AND (instr(',' || COALESCE(s.flags, '') || ',', ?) > 0
              OR EXISTS (SELECT 1 FROM turns t WHERE t.session_id = s.id AND instr(t.rule_verdict, ?) > 0))`,
      participantId,
      `,${flag},`,
      oldVerdictFragment,
    )!.n;
  }

  userTurnCount(sessionId: string): number {
    return this.get<{ n: number }>("SELECT COUNT(*) AS n FROM turns WHERE session_id = ? AND user_text IS NOT NULL", sessionId)!.n;
  }

  /** Inserts the pending turn. One pending turn per session is checked by the caller in the same tick. */
  createPendingTurn(o: { sessionId: string; utteranceId: string; text: string; consentVersion: number; nudge?: unknown; now: number }): TurnRow {
    const id = randomUUID();
    const idx = this.get<{ n: number }>("SELECT COALESCE(MAX(idx), 0) + 1 AS n FROM turns WHERE session_id = ?", o.sessionId)!.n;
    this.run(
      "INSERT INTO turns (id, session_id, idx, utterance_id, state, consent_version, user_text, nudge, created_at) VALUES (?,?,?,?, 'pending', ?,?,?,?)",
      id,
      o.sessionId,
      idx,
      o.utteranceId,
      o.consentVersion,
      o.text,
      JSON.stringify(o.nudge ?? null),
      o.now,
    );
    return this.turn(id)!;
  }

  /** Commits exactly once: the first writer wins. Returns false if already committed or deleted. */
  commitTurn(turnId: string, c: CommitInput, now: number): boolean {
    const res = this.run(
      `UPDATE turns SET state = 'committed', reply = ?, source = ?, cited_fields = ?, nudge = ?, rule_verdict = ?, ms = ?, tokens_in = ?, tokens_out = ?
       WHERE id = ? AND state = 'pending'`,
      c.reply,
      c.source,
      JSON.stringify(c.citedFields),
      JSON.stringify(c.nudge),
      JSON.stringify(c.ruleVerdict),
      c.ms,
      c.tokensIn,
      c.tokensOut,
      turnId,
    );
    const ok = Number(res.changes) === 1;
    if (ok) {
      this.bumpStat("turns", 1, now);
      if (c.source === "fallback") this.bumpStat("fallbacks", 1, now);
      // Token counts are recorded per model call (recordUsage); here only whether the turn needed one.
      if (!c.tokensOut) this.bumpStat("turns_without_model", 1, now);
    }
    return ok;
  }

  deletePendingTurn(turnId: string) {
    this.run("DELETE FROM turns WHERE id = ? AND state = 'pending'", turnId);
  }

  // ---------- audit and anonymous stats ----------

  /** Ids, codes and counts only: never field values or utterances. */
  /**
   * Deletes every pair past its expiry, with everything in it (participants, details, consent,
   * sessions, turns: ON DELETE CASCADE) and its audit lines. One line is left that names no pair.
   */
  sweepExpired(now: number): number {
    this.run("DELETE FROM tombstones WHERE expired_at <= ?", now - TOMBSTONE_MS);
    const gone = this.all<{ id: string }>("SELECT id FROM pairs WHERE expires_at <= ?", now);
    if (!gone.length) return 0;
    this.tx(() => {
      for (const { id } of gone) this.removePair(id, now);
      this.audit(null, now, "pairs_deleted", { n: gone.length, reason: "expired" });
    });
    return gone.length;
  }

  /**
   * Either person closes the pair now instead of waiting for expiry: everything in it is deleted for
   * both, exactly as the sweep would. Withdrawing consent stops use; closing deletes.
   */
  closePair(pairId: string, now: number) {
    this.tx(() => {
      this.removePair(pairId, now);
      this.audit(null, now, "pairs_deleted", { n: 1, reason: "closed" });
    });
  }

  /** One pair and everything in it, inside the caller's transaction. Leaves login and invite hashes only. */
  private removePair(id: string, now: number) {
    // Kept: the hashes only, so the app can say the pair closed rather than "not signed in".
    this.run(
      `INSERT OR IGNORE INTO tombstones (hash, expired_at)
         SELECT token_hash, ? FROM participants WHERE pair_id = ? AND token_hash IS NOT NULL
         UNION SELECT invite_hash, ? FROM participants WHERE pair_id = ? AND invite_hash IS NOT NULL AND invite_claimed_at IS NULL`,
      now,
      id,
      now,
      id,
    );
    this.run("DELETE FROM pairs WHERE id = ?", id);
    this.run("DELETE FROM audit WHERE pair_id = ?", id);
  }

  /**
   * Retention (DESIGN.md §7): a transcript is kept until coaching, or 30 minutes after its last turn,
   * whichever comes first. This clears the words of every session idle for `idleMs` where something
   * was said, and ends it if still open. A date where nothing was said is left for the refund rule.
   */
  clearIdleTranscripts(now: number, idleMs: number): number {
    const stale = this.all<{ id: string; open: number }>(
      `SELECT s.id, s.ended_at IS NULL AS open FROM sessions s
        WHERE COALESCE((SELECT MAX(t.created_at) FROM turns t WHERE t.session_id = s.id), s.started_at) <= ?
          AND EXISTS (SELECT 1 FROM turns t WHERE t.session_id = s.id AND COALESCE(t.user_text, '') <> '')`,
      now - idleMs,
    );
    if (!stale.length) return 0;
    this.tx(() => {
      for (const s of stale) {
        if (s.open) this.run("UPDATE sessions SET ended_at = ?, ended_reason = 'idle' WHERE id = ? AND ended_at IS NULL", now, s.id);
        this.run("DELETE FROM turns WHERE session_id = ? AND state = 'pending'", s.id);
        this.clearTranscript(s.id);
      }
    });
    return stale.length;
  }

  /**
   * After coaching, the words are no longer needed (retention, 8 Dec): blank them, keeping the row so
   * the session still counts as used. Nudges and citations go too, as they describe the other person.
   */
  clearTranscript(sessionId: string) {
    this.run("UPDATE turns SET user_text = CASE WHEN user_text IS NULL THEN NULL ELSE '' END, reply = '', cited_fields = NULL, nudge = NULL WHERE session_id = ?", sessionId);
  }

  audit(pairId: string | null, at: number, event: string, detail?: unknown) {
    this.run("INSERT INTO audit (pair_id, at, event, detail) VALUES (?,?,?,?)", pairId, at, event, detail === undefined ? null : JSON.stringify(detail));
  }

  auditEvents(pairId: string): { event: string; detail: string | null }[] {
    return this.all("SELECT event, detail FROM audit WHERE pair_id = ? ORDER BY id", pairId);
  }

  /**
   * Anonymous per-day token use for one model call (cost per session, `npm run stats`), and its price
   * for the daily spend cap, at the rates of `model`, the model that ran it.
   */
  recordUsage(kind: "partner" | "coach", u: Usage, now: number, model: string) {
    const usd = costUsd(model, u);
    if (usd > 0) this.run("INSERT INTO ai_spend (day, usd) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET usd = usd + excluded.usd", sgDay(now), usd);
    const p = kind === "partner" ? "" : "coach_";
    this.bumpStat(`${p}calls` as StatCol, 1, now);
    this.bumpStat(`${p}tokens_in` as StatCol, u.tokensIn, now);
    this.bumpStat(`${p}cache_read` as StatCol, u.cacheRead, now);
    this.bumpStat(`${p}cache_write` as StatCol, u.cacheWrite, now);
    this.bumpStat(`${p}tokens_out` as StatCol, u.tokensOut, now);
  }

  /**
   * A model call cut off by the server deadline or the coach timeout. Its usage never comes back, but
   * Anthropic may still bill it, so the money held for it is charged to the day instead of released:
   * the spend cap errs on the safe side.
   */
  chargeAborted(usd: number, now: number) {
    if (usd > 0) this.run("INSERT INTO ai_spend (day, usd) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET usd = usd + excluded.usd", sgDay(now), usd);
    this.bumpStat("aborted_calls", 1, now);
  }

  private bumpStat(col: StatCol, n: number, now: number) {
    if (!n) return;
    // A Singapore day (UTC+8), like `safety:report --since`.
    const day = new Date(now + 8 * 3_600_000).toISOString().slice(0, 10);
    this.run(`INSERT INTO stats (day, ${col}) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET ${col} = ${col} + excluded.${col}`, day, n);
  }

  /** Row counts for one pair, per table (for tests and `db:inspect`). */
  countsForPair(pairId: string): Record<string, number> {
    const n = (sql: string) => this.get<{ n: number }>(sql, pairId)!.n;
    return {
      pairs: n("SELECT COUNT(*) AS n FROM pairs WHERE id = ?"),
      participants: n("SELECT COUNT(*) AS n FROM participants WHERE pair_id = ?"),
      fields: n("SELECT COUNT(*) AS n FROM fields f JOIN participants p ON p.id = f.participant_id WHERE p.pair_id = ?"),
      consents: n("SELECT COUNT(*) AS n FROM consents c JOIN participants p ON p.id = c.participant_id WHERE p.pair_id = ?"),
      sessions: n("SELECT COUNT(*) AS n FROM sessions s JOIN participants p ON p.id = s.participant_id WHERE p.pair_id = ?"),
      turns: n(
        "SELECT COUNT(*) AS n FROM turns t JOIN sessions s ON s.id = t.session_id JOIN participants p ON p.id = s.participant_id WHERE p.pair_id = ?",
      ),
      audit: n("SELECT COUNT(*) AS n FROM audit WHERE pair_id = ?"),
      ai_calls: n("SELECT COUNT(*) AS n FROM pair_ai_calls WHERE pair_id = ?"),
    };
  }

  /** A person correcting their own first name. */
  setDisplayName(participantId: string, name: string) {
    this.run("UPDATE participants SET display_name = ? WHERE id = ?", name, participantId);
  }

  /** The avatar this person picked for their date's practice (null clears it). Not a detail: no consent bump. */
  setAvatar(participantId: string, avatar: AvatarChoice | null) {
    this.run("UPDATE participants SET avatar = ? WHERE id = ?", avatar ? JSON.stringify(avatar) : null, participantId);
  }

  // ---------- progress between practices (B2) ----------

  /** Numbers only (a PracticeSummary as JSON): never words. */
  saveCoachSummary(sessionId: string, summary: string) {
    this.run("UPDATE sessions SET coach_summary = ? WHERE id = ?", summary, sessionId);
  }

  /** This person's coached practices in this pair, oldest first. */
  coachSummaries(participantId: string): { id: string; summary: string }[] {
    return this.all<{ id: string; summary: string }>(
      "SELECT id, coach_summary AS summary FROM sessions WHERE participant_id = ? AND coach_summary IS NOT NULL ORDER BY started_at, rowid",
      participantId,
    );
  }

  // ---------- the call budget (J5) ----------

  /** What one Singapore day's recorded model calls cost, in US dollars (the daily spend cap). */
  spentOn(day: string): number {
    return this.get<{ usd: number }>("SELECT usd FROM ai_spend WHERE day = ?", day)?.usd ?? 0;
  }

  /** Turns of a session that were let through to the model, whichever reply was committed in the end. */
  modelTurns(sessionId: string): number {
    return this.get<{ n: number }>("SELECT model_turns AS n FROM sessions WHERE id = ?", sessionId)?.n ?? 0;
  }

  /** Counts one turn against the session's live-reply cap, when its first model call is let through. */
  addModelTurn(sessionId: string) {
    this.run("UPDATE sessions SET model_turns = model_turns + 1 WHERE id = ?", sessionId);
  }

  aiCallsOn(day: string): number {
    return this.get<{ used: number }>("SELECT used FROM ai_budget WHERE day = ?", day)?.used ?? 0;
  }

  aiCallsForPair(pairId: string): number {
    return this.get<{ n: number }>("SELECT n FROM pair_ai_calls WHERE pair_id = ?", pairId)?.n ?? 0;
  }

  /** One live call, counted for the day and (if it belongs to one that still exists) the pair. */
  addAiCall(day: string, pairId: string | undefined) {
    this.run("INSERT INTO ai_budget (day, used) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET used = used + 1", day);
    if (pairId)
      this.run(
        "INSERT INTO pair_ai_calls (pair_id, n) SELECT id, 1 FROM pairs WHERE id = ? ON CONFLICT(pair_id) DO UPDATE SET n = n + 1",
        pairId,
      );
  }
}
