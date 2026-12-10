// API v2 types, shared by the server, the typed client and the web app.
// v2 is stateful: the server owns every personal detail and decides per request what the AI may see.

export const SCENARIOS = ["silences", "short_answers", "differing_opinions", "boundaries", "handling_no"] as const;
export type ScenarioId = (typeof SCENARIOS)[number];

export const SCENES = ["chat", "cafe", "hawker", "walk"] as const;
export type SceneId = (typeof SCENES)[number];

export const SCENARIO_LABELS: Record<ScenarioId, string> = {
  silences: "Awkward silences",
  short_answers: "Short answers",
  differing_opinions: "Differences of opinion",
  boundaries: "Respecting boundaries",
  handling_no: "Handling a \"no\" gracefully",
};

/** What kind of detail a field row holds. One value per row. */
export const FIELD_KINDS = [
  "interest",
  "enjoys",
  "avoids",
  "style",
  "occupation",
  "bio",
  "value",
  "area",
  "dietary",
  "looking_for",
] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

export const FIELD_KIND_LABELS: Record<FieldKind, string> = {
  interest: "Interest",
  enjoys: "Enjoys talking about",
  avoids: "Would rather not discuss on a first date",
  style: "Conversation style",
  occupation: "Work or studies",
  bio: "Short bio",
  value: "Value",
  area: "Neighbourhood",
  dietary: "Dietary or cultural need",
  looking_for: "Looking for",
};

/** A detail as its owner enters it. Neither flag set = private. */
export interface FieldInput {
  kind: FieldKind;
  value: string;
  partnerPractice: boolean;
  mutualBrief: boolean;
}

export interface FieldOut extends FieldInput {
  id: string;
}

export type ConsentStatus = "pending" | "granted" | "declined" | "revoked";

/** GET /pair/brief: talking points you both marked that match. Rules only: no AI, nothing stored. */
export interface BriefResponse {
  /** "ready": both people have sharing on. Otherwise no talking points are shown, yours or theirs. */
  status: "ready" | "needs_both";
  topics: { mine: string; theirs: string }[];
  /** How many talking points you marked yourself. */
  marked: number;
}

export interface ConsentReceipt {
  status: ConsentStatus;
  version: number;
  updatedAt: number;
  expiresAt: number;
  /** What this person shares, and with which scope. */
  shared: { kind: FieldKind; value: string; partnerPractice: boolean; mutualBrief: boolean }[];
}

export interface CreatePairResponse {
  pairId: string;
  participantId: string;
  /** A's session token. Keep it secret. */
  token: string;
  /** B's single-use invite credential (not a session token). */
  invite: string;
  expiresAt: number;
}

export interface ClaimResponse {
  pairId: string;
  participantId: string;
  token: string;
  expiresAt: number;
}

export interface MeResponse {
  participant: { id: string; role: "A" | "B"; displayName: string };
  pair: { id: string; scheduledAt: number; expiresAt: number };
  /** All A ever learns about B's consent: personalised practice is available or not. */
  partner: { displayName: string; personalisedAvailable: boolean; /** They have opened their invite (always true for the pair's creator). */ joined: boolean };
  consent: { status: ConsentStatus; version: number };
  sessionsUsed: number;
  sessionCap: number;
  /** Set when this login can't start another practice: "age" (said they are under 18) or "conduct" (stopped twice). */
  practiceLocked?: "age" | "conduct";
  /** The avatar you picked for your date's practice, if any. */
  avatar: AvatarChoice | null;
}

export type SessionMode = "generic" | "personalised";

/** Which shared detail a reply relied on: its id and label, never the stored value. */
export interface CitedField {
  ref: string;
  kind: FieldKind;
  label: string;
}

/** A stock partner voice: pitch and rate in shared/standIns.ts (STAND_IN_VOICES). */
export type AvatarVoice = "warm" | "bright" | "calm";

/**
 * The avatar someone picked to stand in for them: one from the library (shared/standIns.ts) and a stock
 * voice. Never a photo. It is only shown, never sent to the AI, and it isn't a shared detail.
 */
export interface AvatarChoice {
  faceId: string;
  voice: AvatarVoice;
}

export interface SessionResponse {
  sessionId: string;
  mode: SessionMode;
  scenario: ScenarioId;
  scene: SceneId;
  partnerName: string;
  opener: string;
  /** "Built from N shared details". 0 in generic mode. */
  builtFrom: number;
  /** True after an earlier practice was stopped for conduct: this one starts on a warning (tier 3). */
  onWarning?: boolean;
  /**
   * Who the stage shows. Personalised: the avatar the other person picked (null if they haven't), shown
   * only because they agreed to personalised practice. Generic: the practice partner's own avatar.
   */
  avatar: AvatarChoice | null;
}

export interface Nudge {
  topic: string;
  suggestion: string | null;
  message: string;
}

export type TurnSource = "live" | "scripted" | "guard" | "fallback" | "deflection";

export interface TurnResponse {
  turnId: string;
  utteranceId: string;
  reply: string;
  mode: SessionMode;
  source: TurnSource;
  citedFields: CitedField[];
  builtFrom: number;
  nudge: Nudge | null;
  ms: number;
  /**
   * Set when the line was caught by the safety rules and the server escalated: "warning" = one more
   * and the practice stops; "stopped" = the server ended this session after this reply; "support" =
   * the user said they want to hurt or end their life: the session is paused for good (not counted,
   * no coaching) and the app shows where to get help (shared/v2/support.ts); "age" = the user said they
   * are under 18: the session ended and this login can't start another (AICupid is for adults).
   */
  conduct: "warning" | "stopped" | "support" | "age" | null;
  /** Set when this line also locked the login: no more practices ("age" = under 18, "conduct" = a second stop). */
  locked?: "age" | "conduct";
  /** For a support pause: true when the session was given back (false when the same line broke a rule). */
  givenBack?: boolean;
  /**
   * Set when this reply is scripted because a live-AI cap was reached: "practice" = this practice has
   * had its live replies; "today" = the server's daily budget is spent (until midnight SGT); "pair" =
   * this pair has used its allowance.
   */
  limit?: "practice" | "today" | "pair";
  /** The scenario's moment (the no, the different view, the silence, the boundary): scripted on purpose, so it always happens. */
  moment?: true;
  /** Scripted because the live AI didn't answer in time or failed (not a cap): the practice carries on. */
  slow?: true;
  /** Kinds of contact or ID detail removed from the user's line before it was kept or sent to the AI. */
  redacted?: string[];
  /** The stage's avatar as of this line (as in SessionResponse), so a change or removal shows mid-practice. */
  avatar?: AvatarChoice | null;
}

export type ApiErrorCode =
  | "bad_request"
  | "unauthorized"
  | "not_found"
  | "expired"
  | "consent_unavailable"
  | "invite_claimed"
  | "turn_in_progress"
  | "session_ended"
  | "session_cap"
  | "turn_cap"
  | "rate_limited"
  | "v2_unavailable"
  | "nothing_to_coach"
  | "unsafe_detail"
  | "age_restricted"
  | "practice_locked"
  | "pair_key_required"
  | "server_error";

export interface ApiErrorBody {
  error: ApiErrorCode;
  /** Present on consent_unavailable: the client should continue in generic mode. */
  fallback?: "generic";
  /** Present on session_ended when the safety policy stopped the session, or paused it to offer support. */
  reason?: "conduct" | "support" | "age";
  /** Present on unauthorized from the memory-only public demo, where a restart forgets every pair. */
  resets?: true;
  detail?: unknown;
}

export interface V2Health {
  mode: "live" | "demo";
  provider: string;
  model: string | null;
  coachModel: string | null;
  budgetLeft: number;
  /** Live-AI spend limits, so a visitor can see why replies turned scripted. Absent in demo mode. */
  budget?: {
    state: "ok" | "used_up";
    /** Daily cap and today's spend in US dollars (Singapore day), when a dollar cap is set. */
    capUsd: number | null;
    spentUsd: number | null;
    /** Live replies per practice; the rest are scripted. null = no cap. */
    liveRepliesPerPractice: number | null;
  };
  /** Creating a pair needs the team's key (`X-Pair-Key`): set on a server shared by public link. */
  pairKeyRequired?: boolean;
  /** The public Vercel demo: practice data is kept in memory only and can reset at any time. */
  resets?: boolean;
}
