// Anthropic list prices per million tokens (Claude API, checked 9 Dec 2026). Used by the daily spend
// cap (Budget) and by `npm run stats`. Cache writes are the 5-minute kind, 1.25 x input. Thinking
// tokens are billed as output, and the API counts them in output_tokens, so the Usage totals cover them.
import type { Usage } from "./providers.js";

export const PRICES: Record<string, { in: number; out: number; cacheRead: number; cacheWrite: number }> = {
  "claude-sonnet-5-5": { in: 2, out: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-opus-5-5": { in: 4, out: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

/** Prompt size assumed when reserving the most one call can cost (an estimate: set above the longest prompt expected). */
export const MAX_INPUT_TOKENS = 12_000;

/**
 * The most one call can cost, held against the daily cap while it runs: MAX_INPUT_TOKENS of prompt at
 * the cache-write price (the dearest input) plus a full `maxOut` of output.
 */
export const maxCallUsd = (model: string, maxOut: number) =>
  costUsd(model, { tokensIn: 0, cacheRead: 0, cacheWrite: MAX_INPUT_TOKENS, tokensOut: maxOut });

/** True when the spend cap can price this model. A model with no price fails closed (see costUsd). */
export const hasPrice = (model: string) => model in PRICES;

/**
 * US dollars for this much use of `model`. A model with no listed price is charged as the most
 * expensive listed one, so a typo in PERSONA_MODEL / COACH_MODEL can only make the cap stricter.
 */
export function costUsd(model: string, u: Usage): number {
  const p = PRICES[model] ?? Object.values(PRICES).reduce((a, b) => (b.out > a.out ? b : a));
  return (u.tokensIn * p.in + u.cacheRead * p.cacheRead + u.cacheWrite * p.cacheWrite + u.tokensOut * p.out) / 1e6;
}
