// Shared between the web app and the server.
import type { StandInVoice } from "./standIns.js";

export interface QA {
  q: string;
  a: string;
}

/** Details a person can choose to share for practice. Nothing else is ever used. */
export type ShareKey =
  | "occupation"
  | "area"
  | "bio"
  | "prompts"
  | "personality"
  | "interests"
  | "values"
  | "conversation"
  | "dietary"
  | "dateStyle"
  | "budget"
  | "languages"
  | "lookingFor"
  | "standIn";

/** A FirstDate-style person (FirstDate matches by alias, without photos). */
export interface Profile {
  id: string;
  /** The name they go by on FirstDate. */
  firstName: string;
  alias?: string;
  age: number;
  pronouns?: string;
  /** Set at sign-up, like name and age. Picks the avatar set and the partner voice. Not a share key: never sent to the AI. */
  gender?: "female" | "male";
  verified: { singpass: boolean };
  /** Agreed to let their match practise with a simulation built from their shared details. */
  practicePass: boolean;
  /** Which details they consented to share for practice. */
  shared: ShareKey[];

  occupation?: string;
  area?: string;
  bio?: string;
  prompts: QA[];
  personality: QA[];
  interests: string[];
  values?: string[];
  conversation?: { enjoys?: string[]; avoids?: string[]; style?: string };
  /** e.g. "halal", "vegetarian", "no alcohol", "no beef" */
  dietary?: string[];
  /** e.g. "quiet", "arts", "outdoors", "active", "food" */
  dateStyle?: string[];
  budget?: "$" | "$$" | "$$$";
  languages?: string[];
  lookingFor?: string;
  /** Self-declared: has SG Culture Pass credits (Singapore citizens 18+). */
  culturePass?: boolean;
  /** Avatar (from the avatar library, `standIn.faceId`) and stock voice, chosen at sign-up. Never a photo. */
  standIn?: { faceId: string; voice: StandInVoice };

  /** Demo only: how long ago the match was made. The server turns it into expiresAt. */
  hoursSinceMatch?: number;
  /** End of the 72-hour decision window (ms epoch). */
  expiresAt?: number;
  source?: "sample" | "private";
  voice?: { gender?: "female" | "male"; pitch?: number; rate?: number };
}

export type Venue = "chat" | "cafe" | "hawker" | "walk";
export type Vibe = "easy" | "shy" | "hard";

export interface Scenario {
  venue: Venue;
  vibe: Vibe;
  /** v2: the scenario the user chose to practise ("Handling a no"), so the coach can speak to it. */
  practised?: string;
}

export interface Turn {
  who: "user" | "match";
  text: string;
  /** ms since the session started */
  t: number;
}

export interface Metrics {
  userWords: number;
  matchWords: number;
  /** 0–1: the user's share of all words */
  talkShare: number;
  questions: number;
  followUps: number;
  hooksUsed: string[];
  hooksMissed: string[];
  userTurns: number;
  durationSec: number;
  /** Indexes (into turns) of user replies where the conversation stalled. */
  stalls: number[];
}

/** One check of the chat against something the match said matters to them. */
export interface PreferenceCheck {
  kind: "enjoys" | "avoids" | "style";
  /** The match's own words, e.g. "old Singapore buildings". */
  topic: string;
  /** enjoys: used | missed · avoids: crossed | respected · style: used | missed | info */
  status: "used" | "missed" | "crossed" | "respected" | "info";
  /** The user's line that touched the topic, verbatim (clipped). */
  quote?: string;
  /** Explanation, for the style row. */
  note?: string;
}

/** The chat measured against the match's stated conversation preferences (deterministic). */
export interface Alignment {
  matchName: string;
  checks: PreferenceCheck[];
  /** Share of the user's words spent on each topic, biggest first. */
  topicShare: { topic: string; share: number }[];
  /** The single biggest gap or win, in plain words. */
  headline: string | null;
  crossed: number;
}

/**
 * The five v2 coach skills (DESIGN.md §11): questions asked, follow-ups, talk balance, recovery from
 * silence, boundary respect. Rules set every score (server/demo.ts); the AI coach only words the why.
 * Using what they shared is shown by the alignment card and the openers instead.
 */
export const SKILLS = ["Curiosity", "Listening", "Balance", "Recovery from silence", "Comfort & respect"] as const;
export type Skill = (typeof SKILLS)[number];

/** J9: how the user handled the moment their practice scenario was about. Rules only, no AI. */
export interface ScenarioCheck {
  /** The v2 scenario id: silences, short_answers, differing_opinions, boundaries or handling_no. */
  scenario: string;
  label: string;
  /** not_reached: the moment didn't come up (no "no", no silence…), which is not a failure. */
  verdict: "well" | "mixed" | "work_on" | "not_reached";
  headline: string;
  /** Up to three: the partner's line and the user's very next line, verbatim. */
  moments: { theySaid: string; youSaid: string; ok: boolean; note: string }[];
  tip: string;
}

/** B2: one coached practice, as numbers only (never words), kept so later reports can compare. */
export interface PracticeSummary {
  /** The v2 scenario id. */
  scenario: string;
  /** 1–10 */
  overall: number;
  verdict: ScenarioCheck["verdict"] | null;
  questions: number;
  userTurns: number;
  followUps: number;
  /** 0–1: the user's share of the words */
  talkShare: number;
}

/** B2: this practice next to the earlier ones, and what to practise next. */
export interface Progress {
  /** Up to two earlier coached practices by this person in this pair, oldest first. */
  earlier: PracticeSummary[];
  /** This practice, in the same shape, for the comparison. */
  now: PracticeSummary;
  /** Null when no practices are left for this date. */
  next: { scenario: string; label: string; why: string } | null;
}

export interface CoachReport {
  /** v2 only: the report's headline when the moment came up. */
  scenarioCheck?: ScenarioCheck;
  /** v2 only: comparison with earlier practices and the next scenario to try. */
  progress?: Progress;
  headline: string;
  overall: number; // 1–10
  skills: { skill: Skill; score: number; why: string }[];
  bestMoment: { quote: string; why: string } | null;
  rewrites: { quote: string; better: string; why: string }[];
  stalls: { quote: string; why: string; tryInstead: string }[];
  tips: string[];
  openers: string[];
  safetyFlags: string[];
  metrics: Metrics;
  /** Null when the match shared no conversation preferences. */
  alignment: Alignment | null;
  fidelity?: { average: number; ratings: number };
  source: "live" | "demo" | "demo-fallback";
}

/**
 * A date spot. Three sources (idea brief, Feature 3):
 * - culture-pass: hand-curated SG Culture Pass arts and heritage programmes (no public API)
 * - independent: local businesses with one or two outlets in Singapore, not a chain or franchise
 * - public: hawker centres and heritage sites from data.gov.sg (Singapore Open Data Licence)
 */
export interface Spot {
  id: string;
  name: string;
  kind: "culture-pass" | "independent" | "public";
  category: string;
  area: string;
  /** Matched against both people's interests and date style. */
  tags: string[];
  /** Food spots: "halal-certified", "vegetarian-friendly", "no-alcohol", or "mixed-stalls" for hawker
   *  centres (many stalls: pick a certified one). Empty for non-food. */
  dietary: string[];
  food: boolean;
  price: "$" | "$$" | "$$$";
  url?: string;
  /** false = placeholder that the Research owner must replace with a checked, sourced entry. */
  verified: boolean;
  note?: string;
  /** For the map. */
  lat?: number;
  lng?: number;
  /** Where the entry came from, e.g. "NEA Hawker Centres, data.gov.sg". */
  source?: string;
  /** Independent rule: outlets in Singapore. More than 2 = a chain, never recommended. */
  outlets?: number;
}

export interface DateBrief {
  summary: string;
  talkingPoints: { topic: string; why: string }[];
  avoid: { topic: string; why: string }[];
  spots: { spot: Spot; why: string }[];
  notes: string[];
  source: "live" | "demo" | "demo-fallback";
}

export const VENUES: Record<Venue, string> = {
  chat: "your first chat after FirstDate connected you, before meeting",
  cafe: "coffee at a small café in Tiong Bahru on a Saturday afternoon",
  hawker: "dinner at a busy hawker centre on a weekday evening",
  walk: "an evening walk along the Gardens by the Bay waterfront",
};

export const VENUE_LABELS: Record<Venue, string> = {
  chat: "First chat",
  cafe: "Café meet-up",
  hawker: "Hawker dinner",
  walk: "Evening walk",
};

export const VIBES: Record<Vibe, { label: string; hint: string }> = {
  easy: { label: "Easy", hint: "Chatty and warm. Good for a first run." },
  shy: { label: "Shy", hint: "Short answers at first. Warms up if you're kind and curious." },
  hard: { label: "Hard to impress", hint: "Polite but guarded. Only real curiosity works." },
};

/** Anti-dependency limit: practice sessions per match. */
export const SESSION_CAP = 3;
export const WINDOW_HOURS = 72;
