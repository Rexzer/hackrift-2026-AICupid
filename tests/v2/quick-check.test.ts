// Bug #2: the rules-only scenario check at once, while the coach writes. No AI calls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { harness } from "./helpers.js";

test("quick check: matches the report's card, reads only, own sessions only", async () => {
  const h = await harness({ provider: null });
  try {
    const { A, B } = await h.seed();
    const s = await h.startSession(A, "generic", { scenario: "handling_no" });
    const id = s.body.sessionId as string;
    assert.equal((await h.call("GET", `/sessions/${id}/check`, A)).status, 409, "nothing said yet");
    await h.say(A, id, "shall we get dessert after this?");
    await h.say(A, id, "no worries! what do you do on weekends?");

    const quick = await h.call("GET", `/sessions/${id}/check`, A);
    assert.equal(quick.status, 200);
    assert.equal(quick.body.verdict, "well");
    assert.equal((await h.call("GET", `/sessions/${id}/check`, B)).status, 404, "not someone else's");

    // It read only: the coach still has the words, and opens with the same card.
    const report = await h.call("POST", `/sessions/${id}/coach`, A, {});
    assert.equal(report.status, 200);
    assert.deepEqual(report.body.scenarioCheck, quick.body);
    assert.equal((await h.call("GET", `/sessions/${id}/check`, A)).status, 409, "words cleared after coaching");
  } finally {
    await h.close();
  }
});
