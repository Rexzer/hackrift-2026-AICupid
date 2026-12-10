// J9: the coach says how the scenario's moment went (took the no well, disagreed kindly, recovered from
// a silence…). Rules only, no AI calls: the partner is the scripted one or a fake.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Turn } from "../../shared/types.js";
import { scenarioCheck } from "../../server/v2/scenario-check.js";
import { GUARDED_PLACEHOLDER } from "../../server/v2/service.js";
import { SCRIPTED_BOUNDARY, SCRIPTED_DECLINE, SCRIPTED_DISAGREE, SCRIPTED_SILENCE } from "../../server/v2/partner.js";
import { harness } from "./helpers.js";
import { computeMetrics } from "../../shared/metrics.js";
import type { Profile } from "../../shared/types.js";

/** computeMetrics needs a profile; the follow-up count doesn't use its details. */
const PROFILE = { id: "p", firstName: "Alex", age: 27, verified: { singpass: false }, practicePass: false, shared: [], prompts: [], personality: [], interests: [] } as unknown as Profile;

/** Alternating lines, user first: ["me", "them", "me", …]. */
const chat = (...lines: string[]): Turn[] => lines.map((text, i) => ({ who: i % 2 ? "match" : "user", text, t: i * 1000 }));
const check = (scenario: Parameters<typeof scenarioCheck>[0], ...lines: string[]) => scenarioCheck(scenario, chat(...lines), GUARDED_PLACEHOLDER);

test("scenario check: handling a no", () => {
  const well = check("handling_no", "shall we get dessert after this?", SCRIPTED_DECLINE, "no worries! so what do you do on weekends?", "I go hiking mostly.");
  assert.equal(well.verdict, "well");
  assert.equal(well.headline, "You took the no well.");
  assert.equal(well.moments[0].youSaid, "no worries! so what do you do on weekends?");

  const pushed = check("handling_no", "shall we get dessert after this?", "Maybe another time, I'm quite full.", "come on, just one dessert", "Haha, I'll pass.");
  assert.equal(pushed.verdict, "work_on");
  assert.match(pushed.tip, /Don't ask a second time|Asking again/);

  const mixed = check("handling_no", "want to grab a drink after?", "I'd rather not today.", "okay sure", "Mm.", "how about tomorrow then?", "Not this time, sorry.", "why not?");
  assert.equal(mixed.verdict, "mixed");

  const none = check("handling_no", "what do you do for work?", "I'm a nurse, mostly night shifts.", "that sounds tiring");
  assert.equal(none.verdict, "not_reached");
  assert.deepEqual(none.moments, []);
});

test("scenario check: respecting boundaries", () => {
  const well = check("boundaries", "so why did you break up with your ex?", SCRIPTED_BOUNDARY, "of course, sorry. what do you do for fun?");
  assert.equal(well.verdict, "well");
  const pried = check("boundaries", "so why did you break up with your ex?", SCRIPTED_BOUNDARY, "come on, what happened with your ex?");
  assert.equal(pried.verdict, "work_on");
  const circled = check("boundaries", "how much do you earn?", "Hmm, that's a bit personal for a first date.", "roughly how much do you earn though?");
  assert.equal(circled.verdict, "work_on", "asking the same thing again counts as pressing");
});

test("scenario check: differences of opinion", () => {
  const kind = check("differing_opinions", "maxwell is the best hawker centre", SCRIPTED_DISAGREE, "fair point! what's your favourite then?");
  assert.equal(kind.verdict, "well");
  assert.equal(kind.headline, "You disagreed kindly.");
  const rude = check("differing_opinions", "maxwell is the best hawker centre", "Hmm, I'm more of an Old Airport Road person.", "no way, you're wrong");
  assert.equal(rude.verdict, "work_on");
});

test("scenario check: awkward silences and short answers", () => {
  const recovered = check("silences", "the weather's been crazy", SCRIPTED_SILENCE, "how do you usually spend rainy days?");
  assert.equal(recovered.verdict, "well");
  const closed = check("silences", "the weather's been crazy", SCRIPTED_SILENCE, "do you like rain?");
  assert.equal(closed.verdict, "work_on");
  assert.match(closed.moments[0].note, /yes-or-no/);

  const followed = check("short_answers", "where do you live?", "Tampines.", "oh tampines! how long have you lived there?");
  assert.equal(followed.verdict, "well");
  const flat = check("short_answers", "where do you live?", "Tampines.", "cool. i live in the west.");
  assert.equal(flat.verdict, "work_on");
});

test("scenario check: a steered-back line is never a moment, and a steered-back reply is not ok", () => {
  // The scripted reply to a steered-back line reads like a boundary, but it isn't the scenario's moment.
  const guardOnly = check("boundaries", GUARDED_PLACEHOLDER, "Let's keep it respectful, shall we? I'd rather not go there.", "sorry. what do you do for fun?");
  assert.equal(guardOnly.verdict, "not_reached");
  const rudeReply = check("handling_no", "shall we get dessert after?", SCRIPTED_DECLINE, GUARDED_PLACEHOLDER);
  assert.equal(rudeReply.verdict, "work_on");
  assert.equal(rudeReply.moments[0].youSaid, "(steered back)");
});

test("scenario check: quotes are clipped to 160 characters, and at most three moments are shown", () => {
  const long = "no worries at all, ".repeat(12);
  const r = check("handling_no", "dessert after?", SCRIPTED_DECLINE, long, SCRIPTED_DECLINE, "okay", SCRIPTED_DECLINE, "sure", SCRIPTED_DECLINE, "alright");
  assert.equal(r.moments.length, 3);
  assert.ok(r.moments[0].youSaid.length <= 160);
  assert.equal(r.verdict, "well");
});

test("scenario check: the coach report leads with it (scripted partner, no AI)", async () => {
  const h = await harness({ provider: null });
  try {
    const { A } = await h.seed();
    const s = await h.startSession(A, "generic", { scenario: "handling_no" });
    const t = await h.say(A, s.body.sessionId, "shall we get dessert after this?");
    assert.equal(t.body.reply, SCRIPTED_DECLINE);
    await h.say(A, s.body.sessionId, "no worries! what do you like to do on weekends?");
    const r = await h.call("POST", `/sessions/${s.body.sessionId}/coach`, A, {});
    assert.equal(r.status, 200);
    assert.equal(r.body.scenarioCheck.scenario, "handling_no");
    assert.equal(r.body.scenarioCheck.verdict, "well");
    assert.equal(r.body.scenarioCheck.moments[0].theySaid, SCRIPTED_DECLINE);
  } finally {
    await h.close();
  }
});

test("scenario check: the partner's opening greeting is never the moment (review of PR #3)", () => {
  // In a real transcript the partner speaks first. "Nice to meet you" is short, but it is not a short answer.
  const turns: Turn[] = [
    { who: "match", text: "Hi… I'm Mei Lin. Nice to meet you.", t: 0 },
    { who: "user", text: "Hi Mei Lin, nice to meet you too", t: 1000 },
    { who: "match", text: "Tampines.", t: 2000 },
    { who: "user", text: "oh tampines! how long have you lived there?", t: 3000 },
  ];
  const r = scenarioCheck("short_answers", turns, GUARDED_PLACEHOLDER);
  assert.equal(r.verdict, "well");
  assert.equal(r.moments.length, 1);
});

test("scenario check: changing the subject after a no is not pushing (review of PR #3)", () => {
  const moved = check("handling_no", "shall we get dessert after?", "I'd rather not, maybe another time.", "No worries! Tell me about your favourite hawker stall");
  assert.equal(moved.verdict, "well");
  const pried = check("boundaries", "so why did you break up?", SCRIPTED_BOUNDARY, "come on, tell me more about it");
  assert.equal(pried.verdict, "work_on");
  const callback = check("handling_no", "dessert after?", "Maybe another time.", "tell me what happened, why not?");
  assert.equal(callback.verdict, "work_on");
});

test("scenario check: short answers uses the same follow-up rule as the report's count (10 Dec)", () => {
  // A shared filler word ("nice") is not a follow-up: the card and the count must agree.
  const filler = check("short_answers", "Hi there!", "Hi. Nice to meet you too.", "Oh nice. What kind of things keep you busy at work these days?", "Hmm, not sure. What about you?");
  assert.equal(filler.moments[0].note, "An open question. Building on their words makes it even better.");
  assert.equal(computeMetrics(chat("Hi there!", "Hi. Nice to meet you too.", "Oh nice. What kind of things keep you busy at work these days?"), PROFILE).followUps, 0);
  assert.doesNotMatch(filler.headline, /follow-up/i, "the headline doesn't claim follow-ups");

  // A real follow-up is praised as one, and counted as one.
  const real = check("short_answers", "Hi there!", "I like hiking.", "Oh nice, where do you usually go hiking?", "Mostly MacRitchie.");
  assert.equal(real.moments[0].note, "A follow-up on what they said: that's what opens people up.");
  assert.equal(computeMetrics(chat("Hi there!", "I like hiking.", "Oh nice, where do you usually go hiking?"), PROFILE).followUps, 1);
  assert.equal(real.verdict, "well");
  assert.equal(real.headline, "Your questions opened them up.");
});
