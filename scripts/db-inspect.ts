// Deletion proof for the demo (DESIGN.md §7): what the v2 database holds, as counts only. Never prints
// a name, a detail or a word that was said.
//
//   npm run db:inspect                        every pair: rows per table, and how many lines still hold words
//   npm run db:inspect -- <pairId>            one pair
//   npm run db:inspect -- --sweep-at +73h     run the retention sweep as if it were 73 h from now, then show
//                                             what is left (also +30m, +2d or an ISO time). This really
//                                             deletes: every pair that would have expired by then goes.
//   npm run db:inspect -- --find "Tiong Bahru"  search the raw database file (free pages included) for a
//                                             value; says only whether it is still in there
//
// Uses V2_DB_PATH from .env, or data/private/aicupid-v2.db.
import "dotenv/config";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Store } from "../server/v2/db.js";
import { IDLE_TRANSCRIPT_MS } from "../server/v2/routes.js";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};
const sweepAt = flag("--sweep-at");
const find = flag("--find");
const pairArg = args.find((a) => !a.startsWith("--"));

const dbPath = process.env.V2_DB_PATH || path.join(process.cwd(), "data/private/aicupid-v2.db");
if (!existsSync(dbPath)) {
  console.error(`No database at ${dbPath}. Start the server once (AI_MODE=demo is fine), or set V2_DB_PATH.`);
  process.exit(1);
}
const store = new Store(dbPath);
const count = (sql: string, ...a: string[]) => (store.db.prepare(sql).get(...a) as { n: number }).n;

function when(spec: string): number {
  const rel = /^\+(\d+(?:\.\d+)?)([mhd])$/.exec(spec);
  if (rel) return Date.now() + Number(rel[1]) * { m: 60_000, h: 3_600_000, d: 86_400_000 }[rel[2] as "m" | "h" | "d"];
  const t = Date.parse(spec);
  if (Number.isNaN(t)) throw new Error(`--sweep-at: use +30m, +73h, +2d or an ISO time, not "${spec}"`);
  return t;
}

function report(title: string) {
  console.log(`\n${title}`);
  const pairs = store.db.prepare("SELECT id, expires_at FROM pairs ORDER BY created_at").all() as { id: string; expires_at: number }[];
  const shown = pairArg ? pairs.filter((p) => p.id === pairArg) : pairs;
  if (pairArg && !shown.length) console.log(`  pair ${pairArg}: gone (no rows in any table)`);
  if (!pairArg) console.log(`  pairs: ${pairs.length}`);
  for (const p of shown) {
    const c = store.countsForPair(p.id);
    const words = count(
      `SELECT COUNT(*) AS n FROM turns t JOIN sessions s ON s.id = t.session_id JOIN participants pa ON pa.id = s.participant_id
        WHERE pa.pair_id = ? AND (COALESCE(t.user_text, '') <> '' OR COALESCE(t.reply, '') <> '')`,
      p.id,
    );
    const hours = (p.expires_at - Date.now()) / 3_600_000;
    console.log(`  pair ${p.id}  (${hours > 0 ? `closes in ${hours.toFixed(1)} h` : "past expiry"})`);
    console.log(`    ${Object.entries(c).map(([k, v]) => `${k} ${v}`).join(" · ")} · lines still holding words ${words}`);
  }
  const unlinked = count("SELECT COUNT(*) AS n FROM audit WHERE pair_id IS NULL");
  console.log(`  audit lines naming no pair: ${unlinked}`);
  console.log(`  tombstones (hashes of closed pairs' logins, kept 7 days): ${count("SELECT COUNT(*) AS n FROM tombstones")}`);
}

if (sweepAt) {
  const at = when(sweepAt);
  report("Before the sweep");
  const pairs = store.sweepExpired(at);
  const cleared = store.clearIdleTranscripts(at, IDLE_TRANSCRIPT_MS);
  console.log(`\nSweep as at ${new Date(at).toISOString()}: ${pairs} pair(s) deleted, ${cleared} idle transcript(s) cleared.`);
  report("After the sweep");
} else {
  report("Now");
}

if (find) {
  // secure_delete overwrites deleted rows, so a deleted value should not be found anywhere in the file.
  const needle = Buffer.from(find, "utf8");
  const files = [dbPath, `${dbPath}-wal`, `${dbPath}-journal`].filter(existsSync);
  const hits = files.filter((f) => readFileSync(f).includes(needle));
  console.log(`\nRaw file search for the value you gave: ${hits.length ? `STILL PRESENT in ${hits.map((f) => path.basename(f)).join(", ")}` : "not found in the database file"}.`);
}

store.close();
