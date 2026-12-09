// J5: locking down live mode before a public live link. The call budget is kept in the database
// (per Singapore day, so a restart doesn't refill it), each pair has its own cap, and creating a
// pair can require the team's key. No AI calls: the model is a fake.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { HOUR, TestClock } from "../../server/v2/clock.js";
import { Store } from "../../server/v2/db.js";
import { Budget, BudgetExceededError, FakeProvider, sgDay } from "../../server/v2/providers.js";
import { harness } from "./helpers.js";

test("budget: the daily count is kept in the database, so a restart doesn't refill it", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "aicupid-budget-"));
  const file = path.join(dir, "budget.db");
  const clock = new TestClock();
  try {
    let store = new Store(file);
    let budget = new Budget(3, { ledger: store, now: () => clock.now() });
    budget.take();
    budget.take();
    assert.equal(budget.left, 1);
    store.close();

    // "Restart": a new store on the same file and a new budget.
    store = new Store(file);
    budget = new Budget(3, { ledger: store, now: () => clock.now() });
    assert.equal(budget.left, 1, "the two calls before the restart still count");
    budget.take();
    assert.throws(() => budget.take(), BudgetExceededError);
    store.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("budget: it refills at midnight Singapore time, not UTC", () => {
  // 15:59 UTC is 23:59 in Singapore.
  const clock = new TestClock(Date.UTC(2026, 11, 9, 15, 59, 0));
  const store = new Store(":memory:");
  const budget = new Budget(1, { ledger: store, now: () => clock.now() });
  budget.take();
  assert.throws(() => budget.take(), BudgetExceededError);
  clock.advance(2 * 60_000); // 00:01 on 10 Dec in Singapore
  assert.equal(sgDay(clock.now()), "2026-12-10");
  assert.equal(budget.left, 1);
  budget.take();
});

test("budget: one pair can't spend the whole day's calls; other pairs carry on", async () => {
  const provider = new FakeProvider();
  const h = await harness({ provider, budget: (store, clock) => new Budget(100, { perPair: 2, ledger: store, now: () => clock.now() }) });
  try {
    const first = await h.seed();
    const s = await h.startSession(first.A, "generic");
    assert.equal((await h.say(first.A, s.body.sessionId, "Hi!")).body.source, "live");
    assert.equal((await h.say(first.A, s.body.sessionId, "How was your week?")).body.source, "live");
    assert.equal((await h.say(first.A, s.body.sessionId, "Any plans this weekend?")).body.source, "fallback", "past the pair's cap: scripted");
    assert.equal(provider.calls.length, 2);

    // The other person in the same pair shares the cap.
    const sb = await h.startSession(first.B, "generic");
    assert.equal((await h.say(first.B, sb.body.sessionId, "Hello there")).body.source, "fallback");

    // A different pair still gets live replies.
    const second = await h.seed();
    const s2 = await h.startSession(second.A, "generic");
    assert.equal((await h.say(second.A, s2.body.sessionId, "Hi!")).body.source, "live");
    assert.equal(provider.calls.length, 3);
  } finally {
    await h.close();
  }
});

test("budget: a pair's call count goes when the pair expires", async () => {
  const h = await harness({ budget: (store, clock) => new Budget(100, { perPair: 50, ledger: store, now: () => clock.now() }) });
  try {
    const { A, pairId } = await h.seed({ scheduledInHours: 2 });
    const s = await h.startSession(A, "generic");
    await h.say(A, s.body.sessionId, "Hi!");
    assert.equal(h.store.countsForPair(pairId).ai_calls, 1);
    h.clock.advance(30 * HOUR);
    h.v2.sweep();
    assert.deepEqual(Object.values(h.store.countsForPair(pairId)), Object.values(h.store.countsForPair(pairId)).map(() => 0));
    // The day's total stays: it names no pair.
    assert.equal(h.store.aiCallsOn(sgDay(h.clock.now() - 30 * HOUR)), 1);
  } finally {
    await h.close();
  }
});

test("pair key: creating a pair needs the team's key; joining by invite doesn't", async () => {
  const key = `test-key-${Math.random().toString(36).slice(2)}`;
  const h = await harness({ pairKey: key });
  try {
    const body = JSON.stringify({ scheduledAt: h.clock.now() + 48 * HOUR, displayName: "Jun", partnerName: "Mei Lin", adult: true });
    const create = (headers: Record<string, string>) =>
      fetch(`${h.base}/pairs`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body }).then(async (r) => ({ status: r.status, body: await r.json() }));

    const health = await h.call("GET", "/health");
    assert.equal(health.body.pairKeyRequired, true);

    const none = await create({});
    assert.equal(none.status, 403);
    assert.equal(none.body.error, "pair_key_required");
    assert.equal((await create({ "x-pair-key": `${key}x` })).status, 403, "a wrong key");
    assert.equal((await create({ "x-pair-key": "" })).status, 403, "an empty key");

    const ok = await create({ "x-pair-key": key });
    assert.equal(ok.status, 201);
    const joined = await h.call("POST", "/invites/claim", undefined, { invite: ok.body.invite, adult: true });
    assert.equal(joined.status, 200, "the invite is enough to join");
  } finally {
    await h.close();
  }
});

test("pair key: without one set, anyone can create a pair (local development)", async () => {
  const h = await harness();
  try {
    assert.equal((await h.call("GET", "/health")).body.pairKeyRequired, false);
    await h.seed();
  } finally {
    await h.close();
  }
});
