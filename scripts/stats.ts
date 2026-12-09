// Cost per session from the anonymous per-day counters (no ids, no text): `npm run stats`.
// Every partner and coach model call adds its token use, so the numbers come from real runs.
//
//   npm run stats                 all days in the database
//   npm run stats -- --day 2026-12-09
//
// Prices are Anthropic's list prices per million tokens, from server/v2/pricing.ts (the same list the
// daily spend cap uses; check the pricing page before quoting). USD to SGD comes from USD_SGD
// (default 1.35, an assumption: set the day's rate before quoting).
import "dotenv/config";
import { existsSync } from "node:fs";
import path from "node:path";
import { Store, STAT_COLS } from "../server/v2/db.js";
import { PRICES } from "../server/v2/pricing.js";
import { envInt, envNum } from "../server/v2/routes.js";
const partnerModel = process.env.PERSONA_MODEL || "claude-sonnet-5-5";
const coachModel = process.env.COACH_MODEL || "claude-sonnet-5-5";
const usdSgd = Number(process.env.USD_SGD) || 1.35;
// Caps, as set in server/v2/routes.ts (same env settings and defaults).
const SESSION_CAP = 3;
const LIVE_REPLIES = envInt(process.env.AI_LIVE_REPLIES_PER_PRACTICE, 12);
const PAIR_CALLS = envInt(process.env.AI_MAX_CALLS_PER_PAIR, 80);
const DAILY_USD = envNum(process.env.AI_DAILY_USD, 2);

const dbPath = process.env.V2_DB_PATH || path.join(process.cwd(), "data/private/aicupid-v2.db");
if (!existsSync(dbPath)) {
  console.error(`No database at ${dbPath}. Run the server once, or set V2_DB_PATH.`);
  process.exit(1);
}
const dayArg = process.argv.indexOf("--day");
const day = dayArg >= 0 ? process.argv[dayArg + 1] : null;

const store = new Store(dbPath);
const row = store.db
  .prepare(`SELECT ${STAT_COLS.map((c) => `COALESCE(SUM(${c}), 0) AS ${c}`).join(", ")} FROM stats ${day ? "WHERE day = ?" : ""}`)
  .get(...(day ? [day] : [])) as Record<(typeof STAT_COLS)[number], number>;
store.close();

const price = (model: string) => {
  const p = PRICES[model];
  if (!p) throw new Error(`No price for ${model}: add it to PRICES in server/v2/pricing.ts`);
  return p;
};
const cost = (model: string, i: number, cr: number, cw: number, o: number) => {
  const p = price(model);
  return (i * p.in + cr * p.cacheRead + cw * p.cacheWrite + o * p.out) / 1e6;
};
const usd = (n: number) => `US$${n.toFixed(4)} (S$${(n * usdSgd).toFixed(4)})`;
const k = (n: number) => n.toLocaleString("en-SG");

const partnerCost = cost(partnerModel, row.tokens_in, row.cache_read, row.cache_write, row.tokens_out);
const coachCost = cost(coachModel, row.coach_tokens_in, row.coach_cache_read, row.coach_cache_write, row.coach_tokens_out);
const perCall = row.calls ? partnerCost / row.calls : 0;
const perTurn = row.turns ? partnerCost / row.turns : 0;
const perReport = row.coach_calls ? coachCost / row.coach_calls : 0;
const perSession = row.sessions ? partnerCost / row.sessions : 0;

console.log(`AICupid cost from ${day ? `day ${day}` : "all recorded days"}  (partner ${partnerModel}, coach ${coachModel}, S$${usdSgd}/US$)\n`);
console.log(`Sessions started ${k(row.sessions)} · turns ${k(row.turns)} · turns with no model call ${k(row.turns_without_model)} (${row.turns ? Math.round((100 * row.turns_without_model) / row.turns) : 0}%) · fallbacks ${k(row.fallbacks)} · calls cut off at the deadline ${k(row.aborted_calls)} (charged at their held maximum)`);
console.log(`Partner: ${k(row.calls)} calls · input ${k(row.tokens_in)} + cache read ${k(row.cache_read)} + cache write ${k(row.cache_write)} · output ${k(row.tokens_out)} → ${usd(partnerCost)}`);
console.log(`Coach:   ${k(row.coach_calls)} calls · input ${k(row.coach_tokens_in + row.coach_cache_read + row.coach_cache_write)} · output ${k(row.coach_tokens_out)} → ${usd(coachCost)}`);
console.log("");
console.log(`Per partner call      ${usd(perCall)}`);
console.log(`Per turn (avg)        ${usd(perTurn)}`);
console.log(`Per session, partner  ${usd(perSession)}`);
console.log(`Per coach report      ${usd(perReport)}`);
console.log(`Per coached session   ${usd(perSession + perReport)}`);
// Worst case: both people use every session, every live reply needs a retry, and every session is
// coached. When the pair's call cap binds, it is spent on the dearer kind of call first (up to the
// number of that kind in the scenario), then the other, so raising the cap never lowers the estimate.
const reports = 2 * SESSION_CAP;
const partnerCalls = 2 * SESSION_CAP * LIVE_REPLIES * 2;
const [dear, cheap] = perReport >= perCall ? [[reports, perReport], [partnerCalls, perCall]] : [[partnerCalls, perCall], [reports, perReport]];
const nDear = Math.min(dear[0], PAIR_CALLS);
const nCheap = Math.min(cheap[0], PAIR_CALLS - nDear);
const worstPair = nDear * dear[1] + nCheap * cheap[1];
console.log(`Worst case per pair   ${usd(worstPair)}  (2 people × ${SESSION_CAP} sessions × ${LIVE_REPLIES} live replies, every reply retried, every session coached; at most ${PAIR_CALLS} calls)`);
console.log(`Daily cap             US$${DAILY_USD.toFixed(2)}${perSession + perReport > 0 ? `  (about ${Math.floor(DAILY_USD / (perSession + perReport))} coached sessions a day at today's average)` : ""}`);
if (!row.calls) console.log("\nNo live model calls recorded yet: run a live session (AI_MODE=live) to get real numbers.");
