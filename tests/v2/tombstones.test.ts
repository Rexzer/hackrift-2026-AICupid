// B1 tombstones (DESIGN.md §7): for 7 days after the sweep deletes a pair, its login tokens and unused
// invite get 410 "expired" rather than 401; then they are just unknown. Only hashes are kept.
import { test } from "node:test";
import assert from "node:assert/strict";
import { harness } from "./helpers.js";

const HOUR = 3_600_000;

test("tombstones: a deleted pair's tokens and unused invite get 410 for 7 days, then 401", async () => {
  const h = await harness();
  try {
    const { A, B } = await h.seed();
    // A second pair whose invite was never used.
    const other = await h.call("POST", "/pairs", undefined, { scheduledAt: h.clock.now() + 48 * HOUR, displayName: "Wei", partnerName: "Siti", adult: true });
    assert.equal(other.status, 201);

    h.clock.advance(73 * HOUR);
    assert.equal(h.store.sweepExpired(h.clock.now()), 2);
    assert.equal((await h.call("GET", "/me", A)).status, 410);
    assert.equal((await h.call("GET", "/me", B)).body.error, "expired");
    assert.equal((await h.call("GET", "/me", other.body.token)).status, 410);
    assert.equal((await h.call("POST", "/invites/claim", undefined, { invite: other.body.invite, adult: true })).status, 410);
    assert.equal((await h.call("GET", "/me", "not-a-real-token-at-all")).status, 401, "an unknown token is still 401");

    // What's kept: a hash and a time per token. No ids, names or tokens.
    const rows = h.store.db.prepare("SELECT * FROM tombstones").all() as Record<string, unknown>[];
    assert.equal(rows.length, 4, "A, B, the other pair's A, and its unused invite");
    const dump = JSON.stringify(rows);
    for (const s of [A, B, other.body.token, other.body.invite, other.body.pairId, "Jun", "Mei Lin", "Wei", "Siti"]) assert.equal(dump.includes(s), false);
    assert.deepEqual(Object.keys(rows[0]).sort(), ["expired_at", "hash"]);

    h.clock.advance(7 * 24 * HOUR + 60_000);
    h.store.sweepExpired(h.clock.now());
    assert.equal((h.store.db.prepare("SELECT COUNT(*) AS n FROM tombstones").get() as { n: number }).n, 0);
    assert.equal((await h.call("GET", "/me", A)).status, 401, "after 7 days the token is just unknown");
  } finally {
    await h.close();
  }
});
