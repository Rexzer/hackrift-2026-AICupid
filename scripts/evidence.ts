// Generic vs personalised, from the coached practices in the database (J1): `npm run evidence`.
// Reads only the numbers-only practice summaries (sessions.coach_summary, B2) and each session's mode:
// no words, names or ids are read or printed. Read-only.
//
//   npm run evidence                  every coached practice in the database
//   npm run evidence -- --since 2026-12-09T10:00   only practices started from then (Singapore time)
//
// Run it BEFORE the pairs expire: the sweep deletes a pair's sessions, and these numbers with them.
// Paste the table it prints into docs/evidence.md, with how many people took part and any caveats.
import "dotenv/config";
import { existsSync } from "node:fs";
import path from "node:path";
import { Store } from "../server/v2/db.js";
import type { PracticeSummary } from "../shared/types.js";

const dbPath = process.env.V2_DB_PATH || path.join(process.cwd(), "data/private/aicupid-v2.db");
if (!existsSync(dbPath)) {
  console.error(`No database at ${dbPath}. Run the server once, or set V2_DB_PATH.`);
  process.exit(1);
}
const sinceArg = process.argv.indexOf("--since");
const sinceText = sinceArg >= 0 ? process.argv[sinceArg + 1] : null;
// A time without a zone is read as Singapore time (UTC+8).
const since = sinceText ? Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(sinceText) ? sinceText : `${sinceText}+08:00`) : 0;
if (Number.isNaN(since)) {
  console.error(`Can't read --since "${sinceText}". Use e.g. 2026-12-09T10:00`);
  process.exit(1);
}

const store = new Store(dbPath);
const rows = store.db
  .prepare("SELECT mode, coach_summary AS summary FROM sessions WHERE coach_summary IS NOT NULL AND started_at >= ?")
  .all(since) as { mode: string; summary: string }[];
const people = (
  store.db
    .prepare("SELECT COUNT(DISTINCT participant_id) AS n FROM sessions WHERE coach_summary IS NOT NULL AND started_at >= ?")
    .get(since) as { n: number }
).n;
store.close();

const groups = new Map<string, PracticeSummary[]>();
for (const r of rows) {
  try {
    const s = JSON.parse(r.summary) as PracticeSummary;
    groups.set(r.mode, [...(groups.get(r.mode) ?? []), s]);
  } catch {
    // An unreadable summary is skipped, not guessed.
  }
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const median = (xs: number[]) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const f1 = (n: number) => (Number.isNaN(n) ? "–" : n.toFixed(1));
const pct = (n: number) => (Number.isNaN(n) ? "–" : `${Math.round(n * 100)}%`);

const MODES = ["generic", "personalised"];
const line = (mode: string) => {
  const g = groups.get(mode) ?? [];
  const perTurn = (pick: (s: PracticeSummary) => number) => mean(g.filter((s) => s.userTurns > 0).map((s) => pick(s) / s.userTurns));
  // "not_reached" (the moment never came up) is not a miss, so it's left out of the count.
  const reached = g.filter((s) => s.verdict && s.verdict !== "not_reached").length;
  const well = g.filter((s) => s.verdict === "well").length;
  return `| ${mode} | ${g.length} | ${f1(mean(g.map((s) => s.overall)))} | ${f1(median(g.map((s) => s.overall)))} | ${reached ? `${well} of ${reached}` : "–"} | ${f1(mean(g.map((s) => s.questions)))} | ${pct(perTurn((s) => s.followUps))} | ${pct(mean(g.map((s) => s.talkShare)))} |`;
};

console.log(`AICupid evidence: coached practices ${sinceText ? `since ${sinceText} SGT` : "in the database"}, ${rows.length} from ${people} ${people === 1 ? "person" : "people"}\n`);
console.log("| Mode | Practices | Overall (mean /10) | Overall (median) | Practised moment went well | Questions asked (mean) | Turns that followed up | Your share of the words |");
console.log("|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|");
for (const m of MODES) console.log(line(m));
for (const m of groups.keys()) if (!MODES.includes(m)) console.log(line(m));
console.log(`
How to read it: scores come from the rules, not the AI, so they're comparable between modes. With fewer
than about 5 practices in a mode, report the numbers as they are and say the sample is small.
Practices without a coach report (ended early, or the coach never opened) aren't counted.`);
