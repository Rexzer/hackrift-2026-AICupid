// Creates a demo pair on a running server from the INVENTED sample profiles, and prints both
// phones' tokens. Talks to the server over HTTP, so it uses the same rules as the app.
//   npm run seed:demo                       (server on http://localhost:8787)
//   npm run seed:demo -- http://host:port
// Tokens are also written to data/private/demo-tokens.json (git-ignored) for the curl demo scripts.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AICupidClient } from "../shared/v2/client.js";
import { profileToFields as toFields } from "../shared/v2/samples.js";
import type { Profile } from "../shared/types.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.argv[2] ?? "http://localhost:8787";
const read = (f: string) => JSON.parse(readFileSync(path.join(ROOT, f), "utf8")) as Profile;

const me = read("data/sample-me.json");
const match = read("data/sample-profiles/mei-lin.json");

const a = new AICupidClient(BASE);
const b = new AICupidClient(BASE);
const pair = await a.createPair({ scheduledAt: Date.now() + 2 * 24 * 3_600_000, displayName: me.firstName, partnerName: match.firstName });
await b.claimInvite(pair.invite);
await a.setFields(toFields(me, "I freeze when there's a silence"));
await b.setFields(toFields(match, "I worry I come across as too quiet"));
await b.grant();
const receipt = await b.receipt();

const tokens = { base: BASE, pairId: pair.pairId, A: a.token, B: b.token, expiresAt: pair.expiresAt };
mkdirSync(path.join(ROOT, "data/private"), { recursive: true });
writeFileSync(path.join(ROOT, "data/private/demo-tokens.json"), JSON.stringify(tokens, null, 2));

console.log(`Demo pair ${pair.pairId} (sample data, invented people)
  Phone A (${me.firstName}):  token ${a.token}
  Phone B (${match.firstName}): token ${b.token}
  ${match.firstName} shares ${receipt.shared.filter((f) => f.partnerPractice).length} details for practice; consent ${receipt.status} (v${receipt.version})
  Expires ${new Date(pair.expiresAt).toISOString()}

For the curl demo scripts (bash):
  export BASE=${BASE} A_TOKEN=${a.token} B_TOKEN=${b.token}
Saved to data/private/demo-tokens.json`);
