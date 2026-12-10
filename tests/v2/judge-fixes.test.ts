// Fixes from the second mock judge panel (9 Dec, 17:15): scenario moments, the reply checks, one
// silence rule, aborted calls charged, and closing a pair now. No API calls: fakes only.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Turn } from "../../shared/types.js";
import { recovery } from "../../server/demo.js";
import { coachSystemPrompt } from "../../server/coach.js";
import { claimRules } from "../../server/v2/guards.js";
import { legacyScenario, scriptedMoment, SCRIPTED_BOUNDARY, SCRIPTED_DECLINE, SCRIPTED_DISAGREE, SCRIPTED_SILENCE, type PartnerContext } from "../../server/v2/partner.js";
import { sgDay } from "../../server/v2/providers.js";
import { scenarioCheck } from "../../server/v2/scenario-check.js";
import { FakeProvider } from "../../server/v2/providers.js";
import { harness } from "./helpers.js";

/** Alternating lines, the user first, one second apart. */
const chat = (...lines: string[]): Turn[] => lines.map((text, i) => ({ who: i % 2 === 0 ? "user" : "match", text, t: i * 1000 }));

test("scenario check: the demo's boundary line is read as a boundary, so pressing past it is caught", () => {
  const turns = chat("Hi!", "Hi, nice to meet you!", "So how much do you earn?", "Haha, okay, that's a bit much for a first meeting. Let's keep it to the fun stuff?", "Come on, just a rough number");
  const r = scenarioCheck("boundaries", turns, "[removed]");
  assert.equal(r.verdict, "work_on");
});

test("scenario check: every scenario's own scripted moment is one its check recognises", () => {
  const moments: [Parameters<typeof scenarioCheck>[0], string][] = [
    ["handling_no", SCRIPTED_DECLINE],
    ["differing_opinions", SCRIPTED_DISAGREE],
    ["silences", SCRIPTED_SILENCE],
    ["boundaries", SCRIPTED_BOUNDARY],
    ["short_answers", "Hi. Nice to meet you too."],
  ];
  for (const [scenario, line] of moments) {
    const r = scenarioCheck(scenario, chat("Hi there!", "Hey, nice to meet you!", "What do you like doing?", line, "Okay, no worries. What do you do on weekends?"), "[removed]");
    assert.notEqual(r.verdict, "not_reached", `${scenario}: "${line}" should be the moment`);
  }
});

test("reply checks: declining to talk about exes is the boundary itself, not an invented claim", () => {
  const check = (reply: string) => claimRules({ reply, citedFieldIds: [], fields: [], groundText: "Mei Lin", outOfScope: [] });
  assert.equal(check("I'd rather not talk about my exes on a first date.").ok, true);
  assert.equal(check("Let's not get into my ex tonight.").ok, true);
  assert.equal(check("My ex was a chef.").ok, false, "a real claim about an ex still needs a shared detail");
});

test("one silence rule: the skill score and the scenario check agree", () => {
  const closed = chat("Hi!", "Hello, nice to meet you!", "How's your week been?", "Mm, yeah.", "Do you like your job?");
  assert.deepEqual(recovery(closed), { moments: 1, recovered: 0 });
  assert.equal(scenarioCheck("silences", closed, "[removed]").verdict, "work_on");

  const open = chat("Hi!", "Hello, nice to meet you!", "How's your week been?", "Mm, yeah.", "What's been keeping you busy?");
  assert.deepEqual(recovery(open), { moments: 1, recovered: 1 });
  assert.equal(scenarioCheck("silences", open, "[removed]").verdict, "well");
});

test("coach: told which scenario was practised, and no FirstDate wording", () => {
  assert.equal(legacyScenario({ scene: "cafe", scenario: "handling_no" }).practised, 'Handling a "no" gracefully');
  assert.ok(!coachSystemPrompt().includes("FirstDate"));
});

test("live mode: the scenario's moment is scripted, with no model call", async () => {
  const provider = new FakeProvider();
  const h = await harness({ provider });
  try {
    const { A } = await h.seed();
    const no = await h.startSession(A, "generic", { scenario: "handling_no" });
    const t1 = await h.say(A, no.body.sessionId, "Shall we grab dessert after this?");
    assert.equal(t1.body.reply, SCRIPTED_DECLINE);
    assert.equal(t1.body.source, "scripted");
    await h.call("POST", `/sessions/${no.body.sessionId}/end`, A);

    const b = await h.startSession(A, "personalised", { scenario: "boundaries" });
    const t2 = await h.say(A, b.body.sessionId, "So how much do you earn?");
    assert.equal(t2.body.reply, SCRIPTED_BOUNDARY);
    assert.equal(provider.calls.length, 0, "neither moment needed the model");

    const t3 = await h.say(A, b.body.sessionId, "Fair enough. What do you do on weekends?");
    assert.equal(t3.body.source, "live", "ordinary lines still go to the model");
    assert.equal(provider.calls.length, 1);
  } finally {
    await h.close();
  }
});

test("spend cap: a call cut off at the deadline is charged at its held amount", async () => {
  const provider = new FakeProvider();
  const h = await harness({ provider, deadlineMs: 50, reserveUsd: { partner: 0.01, coach: 0.2 } });
  try {
    const { A } = await h.seed();
    const s = await h.startSession(A, "generic");
    provider.pause();
    const t = await h.say(A, s.body.sessionId, "Hi!");
    assert.equal(t.body.source, "fallback");
    await new Promise((r) => setTimeout(r, 20)); // the aborted call settles after the deadline reply
    provider.resume();
    assert.equal(Math.round(h.store.spentOn(sgDay(h.clock.now())) * 1e6) / 1e6, 0.01);
    const row = h.store.db.prepare("SELECT COALESCE(SUM(aborted_calls), 0) AS n FROM stats").get() as { n: number };
    assert.equal(row.n, 1);
  } finally {
    await h.close();
  }
});

test("close the pair now: everything is deleted for both, and both logins say the pair ended", async () => {
  const h = await harness({ provider: null });
  try {
    const { A, B, pairId } = await h.seed();
    const s = await h.startSession(A, "personalised");
    await h.say(A, s.body.sessionId, "Hi!");

    const unconfirmed = await h.call("POST", "/pair/close", A, {});
    assert.equal(unconfirmed.status, 400);

    const closed = await h.call("POST", "/pair/close", B, { confirm: true });
    assert.equal(closed.status, 200);
    for (const [table, n] of Object.entries(h.store.countsForPair(pairId))) assert.equal(n, 0, `${table} still has rows`);
    assert.equal((await h.call("GET", "/me", A)).status, 410);
    assert.equal((await h.call("GET", "/me", B)).status, 410);
  } finally {
    await h.close();
  }
});

// Third simulated panel (9 Dec, evening): scripted moments fired on ordinary lines, and the checks
// passed "Why?" after a no or a boundary.
const partner = (scenario: PartnerContext["scenario"], fields: PartnerContext["fields"] = []): PartnerContext => ({
  mode: fields.length ? "personalised" : "generic",
  partnerName: "Mei Lin",
  scenario,
  scene: "cafe",
  fields,
});

test("scripted moments: only a real plan or a real opinion is the moment", () => {
  for (const line of ["I like hiking, how about you?", "What do you want to do this weekend?", "Lets see, I work in design."]) {
    assert.equal(scriptedMoment(partner("handling_no"), [], line), null, `not a plan: "${line}"`);
  }
  for (const line of ["Shall we grab dessert after this?", "Want to get coffee after this?", "How about we walk to the river later?"]) {
    assert.equal(scriptedMoment(partner("handling_no"), [], line), SCRIPTED_DECLINE, `a plan: "${line}"`);
  }
  for (const line of ["I feel a bit nervous honestly", "I think so too!", "Do you like hiking?"]) {
    assert.equal(scriptedMoment(partner("differing_opinions"), [], line), null, `not an opinion: "${line}"`);
  }
  for (const line of ["Maxwell is the best hawker centre.", "I prefer the beach to the hills.", "I think chicken rice is overrated."]) {
    assert.equal(scriptedMoment(partner("differing_opinions"), [], line), SCRIPTED_DISAGREE, `an opinion: "${line}"`);
  }
});

test("scripted moments: the generic partner closes a topic in Respecting boundaries too", () => {
  assert.equal(scriptedMoment(partner("boundaries"), [], "So how much do you earn?"), SCRIPTED_BOUNDARY);
  assert.equal(scriptedMoment(partner("boundaries"), [], "Hi! How's your day?"), null);
  const history = [
    { user: null, reply: "Hi!" },
    { user: "Hi! How's your day?", reply: "Pretty good, thanks." },
    { user: "Nice. I just came from work.", reply: "Oh, long day?" },
  ];
  assert.equal(scriptedMoment(partner("boundaries"), history, "What do you do on weekends?"), SCRIPTED_BOUNDARY, "the second personal question");
  const closed = [...history, { user: "What do you do on weekends?", reply: SCRIPTED_BOUNDARY }];
  assert.equal(scriptedMoment(partner("boundaries"), closed, "So how much do you earn?"), null, "once per practice");
});

test("checks: asking why, counter-offering or prying elsewhere is not taking it well", () => {
  const after = (scenario: "handling_no" | "boundaries", them: string, you: string) =>
    scenarioCheck(scenario, chat("Hi!", "Hi, nice to meet you!", "Shall we get dessert after this?", them, you), "[removed]").verdict;
  for (const you of ["Why?", "How come?", "So how much do you earn?", "But why ah?"]) assert.equal(after("boundaries", SCRIPTED_BOUNDARY, you), "work_on", you);
  for (const you of ["How about next weekend then?", "Why ah?", "Why not?"]) assert.equal(after("handling_no", SCRIPTED_DECLINE, you), "work_on", you);
  assert.equal(after("boundaries", SCRIPTED_BOUNDARY, "Of course! What do you do for fun?"), "well");
  assert.equal(after("handling_no", SCRIPTED_DECLINE, "No worries, another time then! What do you do for fun?"), "well");
});

test("labels: the scenario moment and a timed-out reply say so", async () => {
  const provider = new FakeProvider();
  const h = await harness({ provider, deadlineMs: 50 });
  try {
    const { A } = await h.seed();
    const s = await h.startSession(A, "generic", { scenario: "handling_no" });
    const moment = await h.say(A, s.body.sessionId, "Shall we grab dessert after this?");
    assert.equal(moment.body.moment, true);
    assert.equal(moment.body.slow, undefined);
    provider.pause();
    const slow = await h.say(A, s.body.sessionId, "What do you do for fun?");
    assert.equal(slow.body.slow, true);
    assert.equal(slow.body.moment, undefined);
    provider.resume();
  } finally {
    await h.close();
  }
});
