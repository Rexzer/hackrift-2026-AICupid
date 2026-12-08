// Cost per session from the anonymous per-day counters (no ids, no text): `npm run stats`.
// Every partner and coach model call adds its token use, so the numbers come from real runs.
//
//   npm run stats                 all days in the database
//   npm run stats -- --day 2026-12-09
//
// Prices are Anthropic's list prices per million tokens (cached price list of 3 Nov 2026; check the
// pricing page before quoting). Cache writes are the 5-minute kind, 1.25 x input. USD to SGD comes
// from USD_SGD (default 1.35, an assumption: set the day's rate before quoting).
import "dotenv/config";
import { existsSync } from "node:fs";
import path from "node:path";
import { Store, STAT_COLS } from "../server/v2/db.js";

const PRICES: Record<string, { in: number; out: number; cacheRead: number; cacheWrite: number }> = {
  "claude-sonnet-5-5": { in: 2, out: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-opus-5-5": { in: 4, out: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};
const partnerModel = process.env.PERSONA_MODEL || "claude-sonnet-5-5";
const coachModel = process.env.COACH_MODEL || "claude-sonnet-5-5";
const usdSgd = Number(process.env.USD_SGD) || 1.35;
// Session and turn caps, as set in server/v2/routes.ts.
const SESSION_CAP = 3;
const TURN_CAP = 40;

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
  if (!p) throw new Error(`No price for ${model}: add it to PRICES in scripts/stats.ts`);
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
console.log(`Sessions started ${k(row.sessions)} · turns ${k(row.turns)} · turns with no model call ${k(row.turns_without_model)} (${row.turns ? Math.round((100 * row.turns_without_model) / row.turns) : 0}%) · fallbacks ${k(row.fallbacks)}`);
console.log(`Partner: ${k(row.calls)} calls · input ${k(row.tokens_in)} + cache read ${k(row.cache_read)} + cache write ${k(row.cache_write)} · output ${k(row.tokens_out)} → ${usd(partnerCost)}`);
console.log(`Coach:   ${k(row.coach_calls)} calls · input ${k(row.coach_tokens_in + row.coach_cache_read + row.coach_cache_write)} · output ${k(row.coach_tokens_out)} → ${usd(coachCost)}`);
console.log("");
console.log(`Per partner call      ${usd(perCall)}`);
console.log(`Per turn (avg)        ${usd(perTurn)}`);
console.log(`Per session, partner  ${usd(perSession)}`);
console.log(`Per coach report      ${usd(perReport)}`);
console.log(`Per coached session   ${usd(perSession + perReport)}`);
// Worst case: both people use every session, every turn needs a retry, and every session is coached.
const worstPair = 2 * SESSION_CAP * (TURN_CAP * 2 * perCall + perReport);
console.log(`Worst case per pair   ${usd(worstPair)}  (2 people × ${SESSION_CAP} sessions × ${TURN_CAP} turns, every turn retried, every session coached)`);
if (!row.calls) console.log("\nNo live model calls recorded yet: run a live session (AI_MODE=live) to get real numbers.");
