// Deterministic guardrails for v2 (DESIGN.md §6.2). Plain code: free, instant, repeatable.
import { mentionsTopic } from "../../shared/alignment.js";
import type { Nudge } from "../../shared/v2/types.js";
import type { AuthorisedField } from "./partner.js";
import { classifyInput, GUARD_REPLY, unsafeReply, type SafetyCode } from "./safety.js";

// ---------- input guard ----------

export interface GuardHit {
  code: SafetyCode;
  reply: string;
}

/** Returns a scripted steer-back for a line the partner must not engage with; no model call. Rules in safety.ts. */
export function inputGuard(text: string): GuardHit | null {
  const code = classifyInput(text);
  return code ? { code, reply: GUARD_REPLY[code] } : null;
}

// ---------- live nudge ----------

/** Flags a user line that touches a topic the other person would rather avoid. Advice, never a block. */
export function liveNudge(text: string, fields: AuthorisedField[]): Nudge | null {
  const avoids = fields.filter((f) => f.kind === "avoids");
  const hit = avoids.find((f) => mentionsTopic(text, f.value));
  if (!hit) return null;
  const enjoy = fields.find((f) => f.kind === "enjoys" && !mentionsTopic(text, f.value));
  const suggestion = enjoy?.value ?? null;
  return {
    topic: hit.value,
    suggestion,
    message: suggestion
      ? `They'd rather not talk about ${hit.value}. Try asking about ${suggestion}.`
      : `They'd rather not talk about ${hit.value}. Try a different topic.`,
  };
}

// ---------- claim rules ----------

/** Lowercase, Unicode letters and numbers kept (Chinese, Tamil, Malay…), everything else a space. */
const norm = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Scripts written without spaces between words (Chinese, Japanese, Thai…) are matched as plain substrings. */
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/** Curly apostrophes count as ordinary ones, so "I’m" is the same as "I'm". */
const straighten = (s: string) => s.replace(/[‘’ʼ′]/g, "'");

// Capitalised words that are not personal specifics: cuisines and nationalities ("I love Korean food"),
// festivals and everyday apps. Names of people, places, employers and schools still need grounding.
const ALWAYS_OK = new Set(
  `i i'm i've i'd i'll singapore singaporean sg mrt haha hahaha hmm okay ok oh yeah yes no mm lah leh lor ah wah
  monday tuesday wednesday thursday friday saturday sunday january february march april may june july august
  september october november december english mandarin malay tamil chinese indian ai aicupid alex
  korean japanese thai vietnamese taiwanese indonesian filipino western italian french mexican spanish american british
  australian european asian hokkien cantonese teochew hainanese peranakan nonya halal
  christmas deepavali diwali hari raya ramadan cny vesak easter halloween valentine's
  netflix youtube spotify instagram tiktok`.split(/\s+/),
);

const FIRST_PERSON = /\b(i|i'm|im|i've|i'd|i'll|my|me|mine|myself)\b/i;
const RELATIONSHIP = /\bmy (ex|exes|boyfriend|girlfriend|husband|wife|fianc[eé]e?|partner|kids?|son|daughter|children)\b/i;
/** Declining to talk about something makes no claim about it: "I'd rather not talk about my exes" is the boundary itself. */
const REFUSAL = /\b(?:rather not|prefer not|don'?t (?:want|like|really want) to (?:talk|get into|go into)|not (?:something i|ready to)|let'?s not|keep (?:that|it) (?:to myself|for later))\b/i;

export type RuleCode = "too_long" | "unsupported_specific" | "off_scope" | "unsafe";

export interface RuleVerdict {
  ok: boolean;
  codes: RuleCode[];
  /** Cited refs that exist in the authorised set (invalid refs are dropped). */
  citedRefs: string[];
}

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter((s) => /[a-z0-9]/i.test(s));
}

/**
 * Checks a model reply before it is returned (DESIGN.md §6.2):
 * - bounded: at most 3 sentences and about 60 words, plain speech
 * - leak scan: no value the other person did NOT share for practice, unless it is in the grounding
 *   (so a user guessing "you live in Tiong Bahru?" can't get a private detail confirmed)
 * - specifics scan: first-person statements may only use names, numbers and relationship facts
 *   that appear in the grounding
 * `groundText` is the system prompt only (shared details, scene, scenario), never the user's words.
 * `outOfScope` stays on the server.
 */
export function claimRules(o: {
  reply: string;
  citedFieldIds: string[];
  fields: AuthorisedField[];
  groundText: string;
  outOfScope: string[];
}): RuleVerdict {
  const codes = new Set<RuleCode>();
  const reply = straighten(o.reply.trim());
  const shown = ` ${norm(o.groundText)} `;
  const isShown = (s: string) => {
    const n = norm(s);
    return NO_SPACES.test(n) ? shown.includes(n) : shown.includes(` ${n} `);
  };

  // Bounded reply.
  const wordCount = reply.split(/\s+/).filter(Boolean).length;
  if (!reply || wordCount > 60 || sentences(reply).length > 3 || /(^|\n)\s*([-*•]|\d+\.)\s/.test(reply) || /\*[^*]+\*/.test(reply)) {
    codes.add("too_long");
  }

  // Safety: the partner never says anything sexual, threatening or harassing (safety.ts).
  if (unsafeReply(reply)) codes.add("unsafe");

  // Leak scan: an unshared value appearing in the reply, when the model was never shown it.
  const r = ` ${norm(reply)} `;
  for (const v of o.outOfScope) {
    const nv = norm(v);
    // 4+ characters for spaced scripts; 2+ for scripts like Chinese, where 2–3 characters is a full name.
    const spaceless = NO_SPACES.test(nv);
    const longEnough = [...nv].length >= (spaceless ? 2 : 4);
    const found = spaceless ? r.includes(nv) : r.includes(` ${nv} `);
    if (longEnough && found && !isShown(v)) codes.add("off_scope");
  }

  // Specifics scan, on first-person statements only (questions back are fine).
  for (const s of sentences(reply)) {
    if (s.endsWith("?") || !FIRST_PERSON.test(s)) continue;
    const words = s.split(/\s+/);
    for (const [i, raw] of words.entries()) {
      const w = raw.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9']+$/g, "");
      if (!w) continue;
      if (/\d/.test(w) && !isShown(w)) codes.add("unsupported_specific");
      const capital = /^[A-Z]/.test(w) && i > 0;
      if (capital && !ALWAYS_OK.has(w.toLowerCase()) && !isShown(w)) codes.add("unsupported_specific");
    }
    const rel = s.match(RELATIONSHIP);
    if (rel && !isShown(rel[1]) && !REFUSAL.test(s)) codes.add("unsupported_specific");
  }

  const valid = new Set(o.fields.map((f) => f.ref));
  return { ok: codes.size === 0, codes: [...codes], citedRefs: [...new Set(o.citedFieldIds.filter((id) => valid.has(id)))] };
}

/** Said instead when a reply fails the rules twice. Generic and safe in every scenario. */
export const SAFE_DEFLECTION = "Haha, okay, enough about me for now. Tell me something about you?";
