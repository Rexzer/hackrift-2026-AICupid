// Deterministic conversation metrics [R7.2]. No LLM involved, so the numbers are repeatable.
import type { Metrics, Profile, Turn } from "./types.js";

const STOPWORDS = new Set(
  `about above after again against because been before being below between could didn't doesn't
  don't during every going having here hers herself himself itself just like maybe might mostly
  never other ourselves really should something sometimes still their theirs them themselves then
  there these they thing things think those through today under until very wasn't were what when
  where which while would yeah your yours yourself always actually pretty quite usually kinda sorta`
    .split(/\s+/)
    .filter(Boolean),
);

const QUESTION_STARTS =
  /^(what|why|how|when|where|who|which|do|does|did|are|is|was|were|have|has|can|could|would|will|should|so what|tell me)\b/i;

export function words(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9']+/g) ?? [];
}

function contentWords(text: string): Set<string> {
  return new Set(words(text).filter((w) => w.length >= 5 && !STOPWORDS.has(w)));
}

/**
 * A reply that follows up on their line: it reuses one of their content words, or says "you said /
 * you mentioned". The one rule for "follow-up" in the coach's counts and in the scenario check, so a
 * report can't praise follow-ups while counting none (10 Dec: "nice" in "Nice to meet you" counted).
 */
export function followsUp(you: string, them: string): boolean {
  const theirs = contentWords(them);
  return [...contentWords(you)].some((w) => theirs.has(w)) || /\byou (said|mentioned|were saying)\b/i.test(you);
}

export function isQuestion(text: string): boolean {
  const t = text.trim();
  return t.includes("?") || QUESTION_STARTS.test(t);
}

/** A hook counts as used if any 4+ letter word of it (or its singular) appears in the user's words. */
export function hookMentioned(hook: string, userText: string): boolean {
  const said = new Set(words(userText).flatMap((w) => [w, w.replace(/s$/, "")]));
  return words(hook)
    .filter((w) => w.length >= 4)
    .some((w) => said.has(w) || said.has(w.replace(/s$/, "")));
}

export function computeMetrics(turns: Turn[], profile: Profile): Metrics {
  let userWords = 0;
  let matchWords = 0;
  let questions = 0;
  let followUps = 0;
  let userTurns = 0;
  let prevMatch: string | null = null;
  let prevMatchAt = 0;
  const stalls: number[] = [];

  for (const [i, turn] of turns.entries()) {
    const n = words(turn.text).length;
    if (turn.who === "match") {
      matchWords += n;
      prevMatch = turn.text;
      prevMatchAt = turn.t;
      continue;
    }
    userTurns++;
    userWords += n;
    if (isQuestion(turn.text)) questions++;
    // A stall: a dead-end reply (very short, no question back) or a long hesitation before answering.
    const deadEnd = n <= 3 && !isQuestion(turn.text);
    const hesitated = prevMatch !== null && turn.t - prevMatchAt > 25_000;
    if (deadEnd || hesitated) stalls.push(i);
    if (prevMatch) {
      if (followsUp(turn.text, prevMatch)) followUps++;
    }
  }

  const userText = turns.filter((t) => t.who === "user").map((t) => t.text).join(" ");
  const hooksUsed = profile.interests.filter((h) => hookMentioned(h, userText));
  const hooksMissed = profile.interests.filter((h) => !hooksUsed.includes(h));
  const total = userWords + matchWords;
  const last = turns.at(-1);

  return {
    userWords,
    matchWords,
    talkShare: total ? userWords / total : 0,
    questions,
    followUps,
    hooksUsed,
    hooksMissed,
    userTurns,
    durationSec: last ? Math.round(last.t / 1000) : 0,
    stalls,
  };
}
