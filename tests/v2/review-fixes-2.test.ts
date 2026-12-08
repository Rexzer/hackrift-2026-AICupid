// Regression tests for the second Codex review of phase A (8 Dec). No AI calls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { claimRules } from "../../server/v2/guards.js";
import { groundingText, SCRIPTED_BOUNDARY, scriptedReply, type PartnerContext } from "../../server/v2/partner.js";
import { FakeProvider } from "../../server/v2/providers.js";
import { harness } from "./helpers.js";

const ctx: PartnerContext = {
  mode: "personalised",
  partnerName: "Mei Lin",
  scenario: "boundaries",
  scene: "cafe",
  fields: [
    { ref: "F1", id: "1", kind: "interest", value: "hiking" },
    { ref: "F2", id: "2", kind: "occupation", value: "UX designer" },
    { ref: "F3", id: "3", kind: "avoids", value: "work" },
  ],
};
const check = (reply: string, outOfScope: string[] = []) =>
  claimRules({ reply, citedFieldIds: [], fields: ctx.fields, groundText: groundingText(ctx), outOfScope });

test("grounding is shared facts, not instructions: 'My partner is great' fails", () => {
  assert.ok(check("My partner is great.").codes.includes("unsupported_specific"));
});

test("leak scan keeps non-Latin text: a private Chinese place name is caught", () => {
  assert.ok(check("我住在中峇鲁附近。", ["中峇鲁"]).codes.includes("off_scope"));
  assert.ok(check("I like Tamil food near தேக்கா market", ["தேக்கா"]).codes.includes("off_scope"));
});

test("typographic apostrophes are ordinary contractions", () => {
  assert.equal(check("Oh, I’m good. You?").ok, true);
});

test("scripted boundary uses the nudge's topic matcher (job counts as work)", () => {
  assert.equal(scriptedReply(ctx, [], "So what's your job like?"), SCRIPTED_BOUNDARY);
});

test("user ends the session while the model writes: 409 session_ended, not a consent switch", async () => {
  const provider = new FakeProvider();
  const h = await harness({ provider });
  try {
    const { A } = await h.seed();
    const s = await h.startSession(A, "generic");
    provider.pause();
    const pending = h.say(A, s.body.sessionId, "Hello!");
    await provider.waitForCalls(1);
    await h.call("POST", `/sessions/${s.body.sessionId}/end`, A);
    provider.resume();
    const t = await pending;
    assert.equal(t.status, 409);
    assert.equal(t.body.error, "session_ended");
  } finally {
    await h.close();
  }
});

test("pair expires while the model writes: 410 expired, not a consent switch", async () => {
  const provider = new FakeProvider();
  const h = await harness({ provider });
  try {
    const { A } = await h.seed();
    const s = await h.startSession(A, "personalised");
    provider.pause();
    const pending = h.say(A, s.body.sessionId, "Hello!");
    await provider.waitForCalls(1);
    h.clock.advance(80 * 3_600_000);
    provider.resume();
    const t = await pending;
    assert.equal(t.status, 410);
    assert.equal(t.body.error, "expired");
  } finally {
    await h.close();
  }
});

test("once a client fallback wins, a late failing draft is not retried", async () => {
  const provider = new FakeProvider(() => ({ reply: "I climbed Everest in 2019!", citedFieldIds: [] }));
  const h = await harness({ provider });
  try {
    const { A } = await h.seed();
    const s = await h.startSession(A, "personalised");
    provider.pause();
    const utteranceId = randomUUID();
    const slow = h.call("POST", `/sessions/${s.body.sessionId}/turns`, A, { utteranceId, text: "Any adventures?" });
    await provider.waitForCalls(1);
    const fb = await h.call("POST", `/sessions/${s.body.sessionId}/turns`, A, { utteranceId, text: "Any adventures?", fallback: true });
    assert.equal(fb.body.source, "fallback");
    provider.resume();
    const first = await slow;
    assert.equal(first.body.turnId, fb.body.turnId);
    assert.equal(provider.calls.length, 1, "the late draft triggered another model call");
  } finally {
    await h.close();
  }
});

test("a client fallback that wins keeps the turn's nudge", async () => {
  const provider = new FakeProvider();
  const h = await harness({ provider });
  try {
    const { A } = await h.seed();
    // Not "boundaries": that scenario shows no live tip (9 Dec).
    const s = await h.startSession(A, "personalised", { scenario: "short_answers" });
    provider.pause();
    const utteranceId = randomUUID();
    const slow = h.call("POST", `/sessions/${s.body.sessionId}/turns`, A, { utteranceId, text: "How much do you earn?" });
    await provider.waitForCalls(1);
    const fb = await h.call("POST", `/sessions/${s.body.sessionId}/turns`, A, { utteranceId, text: "How much do you earn?", fallback: true });
    assert.equal(fb.body.nudge?.topic, "salary");
    provider.resume();
    await slow;
  } finally {
    await h.close();
  }
});

test("a fallback request with no pending turn answers at once with no model call", async () => {
  const provider = new FakeProvider();
  const h = await harness({ provider });
  try {
    const { A } = await h.seed();
    const s = await h.startSession(A, "generic");
    const t = await h.say(A, s.body.sessionId, "Hello!", { fallback: true });
    assert.equal(t.status, 200);
    assert.equal(t.body.source, "fallback");
    assert.equal(provider.calls.length, 0);
  } finally {
    await h.close();
  }
});
