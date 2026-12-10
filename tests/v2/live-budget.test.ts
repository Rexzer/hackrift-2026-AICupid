// The public demo's live-AI limits: a dollar cap per Singapore day (with money held for calls in
// flight), a cap on live replies per practice, and the app being told which limit turned replies
// scripted. No AI calls: the model is a fake.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TestClock } from "../../server/v2/clock.js";
import { Store } from "../../server/v2/db.js";
import { Budget, BudgetExceededError, FakeProvider, sgDay, UnusableReplyError } from "../../server/v2/providers.js";
import { costUsd, maxCallUsd, PRICES } from "../../server/v2/pricing.js";
import { envInt, envNum } from "../../server/v2/routes.js";
import { harness } from "./helpers.js";

const SONNET = "claude-sonnet-5-5";
const spendCap = (store: Store, capUsd: number) => ({ capUsd, spentOn: (day: string) => store.spentOn(day) });

test("spend cap: once the day's recorded calls cost the cap, live calls stop until the next Singapore day", () => {
  const clock = new TestClock(Date.UTC(2026, 11, 9, 4, 0, 0)); // 12:00 in Singapore
  const store = new Store(":memory:");
  const budget = new Budget(1000, { ledger: store, now: () => clock.now(), spend: spendCap(store, 0.05) });
  budget.take()();
  // A coach report's worth of use: 3,000 in + 4,000 out on Sonnet = US$0.046.
  store.recordUsage("coach", { tokensIn: 3000, cacheRead: 0, cacheWrite: 0, tokensOut: 4000 }, clock.now(), SONNET);
  assert.equal(budget.status().state, "ok");
  budget.take()();
  store.recordUsage("partner", { tokensIn: 500, cacheRead: 2000, cacheWrite: 0, tokensOut: 400 }, clock.now(), SONNET);
  assert.throws(
    () => budget.take(),
    (e: unknown) => e instanceof BudgetExceededError && e.limit === "today",
  );
  const s = budget.status();
  assert.equal(s.state, "used_up");
  assert.equal(s.capUsd, 0.05);
  assert.equal(s.spentUsd, 0.0512);
  // Midnight in Singapore: a new day, a new budget.
  clock.advance(12 * 3_600_000);
  assert.notEqual(sgDay(clock.now()), "2026-12-09");
  assert.equal(budget.status().state, "ok");
  budget.take()();
});

test("spend cap: calls in flight hold their most-possible cost, so overlapping calls can't overspend", () => {
  const store = new Store(":memory:");
  const budget = new Budget(1000, { ledger: store, spend: spendCap(store, 0.05) });
  const first = budget.take(undefined, 0.03);
  // A second call at the same time would need 0.03 more: 0.06 is over the cap, so it waits its turn.
  assert.throws(() => budget.take(undefined, 0.03), BudgetExceededError);
  assert.equal(budget.status().spentUsd, 0.03, "held money shows as spent while the call runs");
  // The first call settles: its real cost is recorded, then its hold is released.
  store.recordUsage("partner", { tokensIn: 1000, cacheRead: 0, cacheWrite: 0, tokensOut: 500 }, Date.now(), SONNET); // US$0.007
  first();
  first(); // releasing twice is harmless
  budget.take(undefined, 0.03)();
});

test("spend cap: 0 means no live calls at all", () => {
  const store = new Store(":memory:");
  const budget = new Budget(1000, { ledger: store, spend: spendCap(store, 0) });
  assert.throws(() => budget.take(), BudgetExceededError);
  assert.equal(budget.status().state, "used_up");
});

test("pricing: each call is charged at the model that ran it, and later model changes don't reprice the day", () => {
  const store = new Store(":memory:");
  const now = Date.now();
  const u = { tokensIn: 10_000, cacheRead: 0, cacheWrite: 0, tokensOut: 2_000 };
  store.recordUsage("partner", u, now, "claude-opus-5-5"); // 0.04 + 0.04
  store.recordUsage("partner", u, now, "claude-haiku-5-5"); // 0.001 + 0.001
  assert.equal(Math.round(store.spentOn(sgDay(now)) * 1e6) / 1e6, 0.082);
});

test("pricing: a model with no listed price is charged at the highest listed price", () => {
  const u = { tokensIn: 1_000_000, cacheRead: 0, cacheWrite: 0, tokensOut: 1_000_000 };
  const top = Math.max(...Object.values(PRICES).map((p) => p.in + p.out));
  assert.equal(costUsd("claude-made-up-model", u), top);
  assert.equal(costUsd(SONNET, u), 12);
  // The most a Sonnet partner call (1,000 out) and coach report (16,000 out) can cost.
  assert.equal(maxCallUsd(SONNET, 1000), 0.04);
  assert.equal(maxCallUsd(SONNET, 16000), 0.19);
});

test("env: dollar amounts keep their fractions, 0 stays 0, and empty or invalid values use the default", () => {
  assert.equal(envNum("0.5", 2), 0.5);
  assert.equal(envNum("0", 2), 0);
  assert.equal(envNum("", 2), 2);
  assert.equal(envNum("lots", 2), 2);
  assert.equal(envNum("-1", 2), 2);
  assert.equal(envInt("12.9", 3), 12);
});

test("a refused or malformed reply is still billed: its usage counts towards the spend cap and the stats", async () => {
  const usage = { tokensIn: 2000, cacheRead: 0, cacheWrite: 0, tokensOut: 300, model: SONNET };
  const provider = new FakeProvider(() => new UnusableReplyError("reply refused", usage));
  const h = await harness({ provider });
  try {
    const { A } = await h.seed();
    const s = await h.startSession(A, "generic");
    const r = await h.say(A, s.body.sessionId, "Hi!");
    assert.equal(r.body.source, "fallback");
    assert.equal(Math.round(h.store.spentOn(sgDay(h.clock.now())) * 1e6) / 1e6, 0.007);
    const calls = h.store.db.prepare("SELECT calls FROM stats").get() as { calls: number };
    assert.equal(calls.calls, 1);
  } finally {
    await h.close();
  }
});

test("practice cap: past it the partner's replies are scripted and say why; the next practice is live again", async () => {
  const provider = new FakeProvider();
  const h = await harness({ provider, liveRepliesPerPractice: 2 });
  try {
    const { A } = await h.seed();
    const s = await h.startSession(A, "generic");
    assert.equal((await h.say(A, s.body.sessionId, "Hi!")).body.source, "live");
    const second = await h.say(A, s.body.sessionId, "How was your week?");
    assert.equal(second.body.source, "live");
    assert.equal(second.body.limit, undefined);
    const third = await h.say(A, s.body.sessionId, "Any plans this weekend?");
    assert.equal(third.body.source, "fallback");
    assert.equal(third.body.limit, "practice");
    assert.equal(provider.calls.length, 2, "no model call past the cap");

    const next = await h.startSession(A, "generic");
    assert.equal((await h.say(A, next.body.sessionId, "Hello again")).body.source, "live");
  } finally {
    await h.close();
  }
});

test("practice cap: a turn whose model call lost to the deadline still counts", async () => {
  const provider = new FakeProvider();
  const h = await harness({ provider, liveRepliesPerPractice: 1, deadlineMs: 50 });
  try {
    const { A } = await h.seed();
    const s = await h.startSession(A, "generic");
    provider.pause();
    const slow = await h.say(A, s.body.sessionId, "Hi!");
    assert.equal(slow.body.source, "fallback", "the deadline's scripted reply won");
    provider.resume();
    const next = await h.say(A, s.body.sessionId, "How are you?");
    assert.equal(next.body.limit, "practice");
    assert.equal(provider.calls.length, 1);
  } finally {
    await h.close();
  }
});

test("practice cap: the generic practice that replaces a withdrawn one keeps its count, and only the count", async () => {
  const provider = new FakeProvider();
  const h = await harness({ provider, liveRepliesPerPractice: 2 });
  try {
    const { A, B } = await h.seed();
    const s = await h.startSession(A, "personalised");
    await h.say(A, s.body.sessionId, "Hi!");
    await h.say(A, s.body.sessionId, "What do you do for fun?");
    await h.call("POST", "/me/consent/revoke", B);
    const swapped = await h.startSession(A, "generic", { replaces: s.body.sessionId });
    assert.equal(swapped.status, 201);
    assert.equal(h.store.committedTurns(swapped.body.sessionId).length, 1, "only the new opener: no history carried over");
    const r = await h.say(A, swapped.body.sessionId, "Hello?");
    assert.equal(r.body.limit, "practice");
    assert.equal(provider.calls.length, 2);
  } finally {
    await h.close();
  }
});

test("limits reach the app: a spent day says 'today', a spent pair says 'pair'", async () => {
  const provider = new FakeProvider();
  const h = await harness({ provider, budget: (store, clock) => new Budget(100, { perPair: 1, ledger: store, now: () => clock.now() }) });
  try {
    const { A } = await h.seed();
    const s = await h.startSession(A, "generic");
    await h.say(A, s.body.sessionId, "Hi!");
    assert.equal((await h.say(A, s.body.sessionId, "How are you?")).body.limit, "pair");
  } finally {
    await h.close();
  }
  const day = await harness({ provider: new FakeProvider(), budget: (store, clock) => new Budget(0, { ledger: store, now: () => clock.now() }) });
  try {
    const { A } = await day.seed();
    const s = await day.startSession(A, "generic");
    const r = await day.say(A, s.body.sessionId, "Hi!");
    assert.equal(r.body.source, "fallback");
    assert.equal(r.body.limit, "today");
  } finally {
    await day.close();
  }
});

test("health: a live server shows its limits; a demo server has none to show", async () => {
  const live = await harness({
    liveRepliesPerPractice: 12,
    budget: (store, clock) => new Budget(300, { ledger: store, now: () => clock.now(), spend: spendCap(store, 2) }),
  });
  try {
    const health = (await live.call("GET", "/health")).body;
    assert.deepEqual(health.budget, { state: "ok", capUsd: 2, spentUsd: 0, liveRepliesPerPractice: 12 });
  } finally {
    await live.close();
  }
  const demo = await harness({ provider: null });
  try {
    assert.equal((await demo.call("GET", "/health")).body.budget, undefined);
  } finally {
    await demo.close();
  }
});

test("spend cap: status says used up once less is left than one call holds, matching what take() refuses", () => {
  const store = new Store(":memory:");
  const budget = new Budget(1000, { ledger: store, spend: { ...spendCap(store, 0.05), minReserveUsd: 0.04 } });
  store.recordUsage("partner", { tokensIn: 10_000, cacheRead: 0, cacheWrite: 0, tokensOut: 0 }, Date.now(), SONNET); // US$0.02
  assert.equal(budget.status().state, "used_up");
  assert.throws(() => budget.take(undefined, 0.04), BudgetExceededError);
});
