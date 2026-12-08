// What the safety rules did, from the audit table: `npm run safety:report` (guardrails tier 3).
// Counts only. It reads reason codes, steps and kinds from each audit line and never prints a pair,
// a name, a time or anything anyone said (the audit table holds no words to begin with).
//
//   npm run safety:report                     every audit line still in the database
//   npm run safety:report -- --since 2026-12-09
//
// Audit lines are deleted with their pair when it expires (72 hours at most), so this covers pairs
// that are still open. Run it at the end of each test day and paste the table into the team notes.
import "dotenv/config";
import { existsSync } from "node:fs";
import path from "node:path";
import { Store } from "../server/v2/db.js";

const dbPath = process.env.V2_DB_PATH || path.join(process.cwd(), "data/private/aicupid-v2.db");
if (!existsSync(dbPath)) {
  console.error(`No database at ${dbPath}. Run the server once, or set V2_DB_PATH.`);
  process.exit(1);
}
const sinceArg = process.argv.indexOf("--since");
const since = sinceArg >= 0 ? Date.parse(`${process.argv[sinceArg + 1]}T00:00:00+08:00`) : 0;
if (Number.isNaN(since)) {
  console.error("--since takes a date like 2026-12-09 (Singapore time).");
  process.exit(1);
}

const store = new Store(dbPath);
const lines = store.db.prepare("SELECT event, detail FROM audit WHERE at >= ?").all(since) as { event: string; detail: string | null }[];
const ended = store.db
  .prepare("SELECT COALESCE(ended_reason, 'open') AS reason, COUNT(*) AS n FROM sessions WHERE started_at >= ? GROUP BY 1 ORDER BY 2 DESC")
  .all(since) as { reason: string; n: number }[];
store.close();

/** Only these keys are ever read from an audit line. */
type Detail = { code?: string; step?: string; split?: boolean; kinds?: string[]; source?: string; codes?: string[]; alsoGuard?: string; withheld?: number };
const parse = (d: string | null): Detail => {
  try {
    return d ? (JSON.parse(d) as Detail) : {};
  } catch {
    return {};
  }
};

const count = new Map<string, number>();
const add = (key: string, n = 1) => count.set(key, (count.get(key) ?? 0) + n);
for (const l of lines) {
  const d = parse(l.detail);
  switch (l.event) {
    case "input_guarded":
      add(`Line caught · ${d.code ?? "?"} · ${d.step ?? "?"}${d.split ? " (split over two lines)" : ""}`);
      break;
    case "practice_stopped":
      add(`Practice stopped · ${d.code ?? "?"}`);
      break;
    case "support_offered":
      add(`Support offered (helplines shown)${d.alsoGuard ? ` · also ${d.alsoGuard}` : ""}`);
      break;
    case "age_stop":
      add("Practice ended · said they are under 18");
      break;
    case "contact_redacted":
      for (const k of d.kinds ?? []) add(`Contact detail removed · ${k}`);
      break;
    case "reply_screened":
      add(`Partner reply replaced · ${d.source ?? "?"}`);
      break;
    case "claim_rejected":
      for (const c of d.codes ?? []) add(`Partner draft rejected · ${c}`);
      break;
    case "claim_blocked":
      add("Partner draft rejected twice (deflection said)");
      break;
    case "coach_screened":
      add("Coach feedback withheld (pieces)", d.withheld ?? 1);
      break;
    default:
      break; // consent and retention events are not safety events
  }
}

const out: string[] = [];
out.push(`# AICupid safety report${since ? ` since ${process.argv[sinceArg + 1]}` : ""}`, "");
out.push("Counts only, from the audit table (no names, no times, no words). Pairs are deleted when they expire, so older activity is gone.", "");
if (!count.size) out.push("No safety events.");
else {
  out.push("| What happened | Times |", "|---|---|");
  for (const [k, n] of [...count].sort((a, b) => a[0].localeCompare(b[0]))) out.push(`| ${k} | ${n} |`);
}
out.push("", "## How practices ended", "", "| Reason | Sessions |", "|---|---|");
for (const r of ended) out.push(`| ${r.reason} | ${r.n} |`);
console.log(out.join("\n"));
