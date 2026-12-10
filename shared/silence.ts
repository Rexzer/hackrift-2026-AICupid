// One rule for silences, shared by the "Recovery from silence" skill score (server/demo.ts) and the
// "Awkward silences" scenario check (server/v2/scenario-check.ts), so a report can't score a recovery
// 5/5 while its headline says the chat didn't reopen (learning-design review, 9 Dec).

/** A reply this short leaves a silence: "Mm, yeah." */
export const QUIET_REPLY_WORDS = 3;

const OPEN_START = /^(?:so,? |and |oh,? |hmm,? |okay,? |ok,? )?(?:what|how|why|which|where|who|tell me|describe|any)\b/i;
const OPEN_INSIDE = /\b(?:what|how|why|which|where|tell me about|what'?s|how'?s)\b[^.?!]*\?/i;
const CLOSED_START = /^(?:so,? )?(?:do|does|did|are|is|was|were|have|has|can|could|would|will|should) (?:you|it|they|we)\b/i;

const wordCount = (t: string) => (t.toLowerCase().match(/[a-z']+/g) ?? []).length;

/** A question that can't be answered with yes or no: what, how, why, tell me about… */
export function openQuestion(text: string): boolean {
  const t = text.trim();
  return !CLOSED_START.test(t) && (OPEN_START.test(t) || OPEN_INSIDE.test(t));
}

/** Their reply was short enough to leave a silence for the user to recover from. */
export function quietReply(text: string): boolean {
  return wordCount(text) <= QUIET_REPLY_WORDS;
}

/** The user got the conversation going again: an open question, the same test in both places. */
export function recoversSilence(text: string): boolean {
  return openQuestion(text);
}
