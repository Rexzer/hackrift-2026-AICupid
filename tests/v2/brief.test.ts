// The v2 brief (DESIGN.md §5.1, §12): talking points both people marked, shown only where they match,
// only while both have sharing on. Rules only. No AI calls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchTalkingPoints } from "../../shared/v2/brief.js";
import { harness } from "./helpers.js";

const HOUR = 3_600_000;
const point = (kind: string, value: string, mutualBrief = true) => ({ kind, value, partnerPractice: true, mutualBrief });

test("brief: matching is by the same words or a shared content word", () => {
  assert.deepEqual(matchTalkingPoints(["hiking", "hawker food", "jazz"], ["bouldering", "hawker centres", "hikes at MacRitchie"]), [
    { mine: "hiking", theirs: "hikes at MacRitchie" },
    { mine: "hawker food", theirs: "hawker centres" },
  ]);
  assert.deepEqual(matchTalkingPoints(["Café hopping"], ["cafe hopping"]), [{ mine: "Café hopping", theirs: "cafe hopping" }]);
  // Filler words don't make a match, and each of theirs is used once.
  assert.deepEqual(matchTalkingPoints(["really into movies"], ["really into cooking"]), []);
  assert.equal(matchTalkingPoints(["running", "running shoes"], ["running"]).length, 1);
  // Review of PR #3: common words never pair unrelated points ("time" used to stem to "tim").
  assert.deepEqual(matchTalkingPoints(["spending time outdoors"], ["time with my family"]), []);
  assert.deepEqual(matchTalkingPoints(["going to new places"], ["going to the gym"]), []);
  assert.equal(matchTalkingPoints(["hiking"], ["hikes at MacRitchie"]).length, 1);
});

test("brief: only matching talking points, only interests and enjoys, only while both share", async () => {
  const h = await harness();
  try {
    const { A, B } = await h.seed();
    await h.call("PUT", "/me/fields", A, {
      fields: [point("interest", "hiking"), point("enjoys", "hawker food"), point("interest", "jazz"), point("avoids", "salary"), point("area", "Tiong Bahru")],
    });
    await h.call("PUT", "/me/fields", B, {
      fields: [point("interest", "hikes at MacRitchie"), point("enjoys", "hawker centres"), point("interest", "bouldering"), point("interest", "jazz", false), point("avoids", "salary")],
    });

    // Only B has sharing on so far: nothing is shown to either.
    await h.call("POST", "/me/consent", B);
    const early = await h.call("GET", "/pair/brief", A);
    assert.equal(early.status, 200);
    assert.deepEqual(early.body, { status: "needs_both", topics: [], marked: 3 });

    await h.call("POST", "/me/consent", A);
    const a = (await h.call("GET", "/pair/brief", A)).body;
    assert.equal(a.status, "ready");
    assert.deepEqual(a.topics, [
      { mine: "hiking", theirs: "hikes at MacRitchie" },
      { mine: "hawker food", theirs: "hawker centres" },
    ]);
    assert.equal(a.marked, 3, "the avoided topic and the neighbourhood can't be talking points");
    const b = (await h.call("GET", "/pair/brief", B)).body;
    assert.deepEqual(b.topics, [
      { mine: "hikes at MacRitchie", theirs: "hiking" },
      { mine: "hawker centres", theirs: "hawker food" },
    ]);
    // Nothing unmatched, unmarked, avoided or private reaches the other phone.
    for (const [body, hidden] of [
      [a, ["bouldering", "jazz", "salary"]],
      [b, ["jazz", "salary", "Tiong Bahru"]],
    ] as const)
      for (const word of hidden) assert.equal(JSON.stringify(body).includes(word), false, word);

    // Either person withdrawing hides the talking points from both.
    await h.call("POST", "/me/consent/revoke", A);
    assert.deepEqual((await h.call("GET", "/pair/brief", B)).body.topics, []);
    assert.equal((await h.call("GET", "/pair/brief", A)).body.status, "needs_both");
  } finally {
    await h.close();
  }
});

test("brief: nothing before the other person joins, and nothing without a login", async () => {
  const h = await harness();
  try {
    const created = await h.call("POST", "/pairs", undefined, { scheduledAt: h.clock.now() + 48 * HOUR, displayName: "Wei", partnerName: "Siti", adult: true });
    const A = created.body.token as string;
    await h.call("PUT", "/me/fields", A, { fields: [point("interest", "hiking")] });
    await h.call("POST", "/me/consent", A);
    assert.equal((await h.call("GET", "/pair/brief", A)).body.status, "needs_both");
    assert.equal((await h.call("GET", "/pair/brief", undefined)).status, 401);
  } finally {
    await h.close();
  }
});
