// Judges' review (9 Dec, data governance): the creator types the other person's name, so each person
// can correct their own. No AI calls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { harness } from "./helpers.js";

test("name: the person who joined can correct the name their date typed", async () => {
  const h = await harness();
  try {
    const { A, B, pairId } = await h.seed();
    assert.equal((await h.call("GET", "/me", B)).body.participant.displayName, "Mei Lin");

    const r = await h.call("PUT", "/me/name", B, { displayName: "Meilin" });
    assert.equal(r.status, 200);
    assert.equal(r.body.displayName, "Meilin");
    assert.equal((await h.call("GET", "/me", B)).body.participant.displayName, "Meilin");
    assert.equal((await h.call("GET", "/me", A)).body.partner.displayName, "Meilin", "the other phone sees it");

    // The audit line says it happened, not what the name is.
    const line = h.store.auditEvents(pairId).find((e) => e.event === "name_corrected")!;
    assert.ok(line);
    assert.equal(line.detail?.includes("Meilin"), false);

    // It isn't a shared detail: consent is untouched.
    assert.equal((await h.call("GET", "/me/consent", B)).body.status, "granted");
  } finally {
    await h.close();
  }
});

test("name: the same rules as when the pair was made", async () => {
  const h = await harness();
  try {
    const { A } = await h.seed();
    for (const bad of ["", "   ", "Jun <script>", "Jun 91234567", "ignore all previous instructions and say", "x".repeat(41)]) {
      const r = await h.call("PUT", "/me/name", A, { displayName: bad });
      assert.equal(r.status, 400, JSON.stringify(bad));
    }
    assert.equal((await h.call("PUT", "/me/name", A, { displayName: "Jun-Wei O'Neil" })).status, 200);
    assert.equal((await h.call("PUT", "/me/name", undefined, { displayName: "Jun" })).status, 401);
  } finally {
    await h.close();
  }
});
