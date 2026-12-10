// B2: the improvement loop between practices. Numbers only are kept; the report compares with the last
// two practices and suggests the next scenario. No AI calls (scripted partner, rule-based coach).
import { test } from "node:test";
import assert from "node:assert/strict";
import type { PracticeSummary } from "../../shared/types.js";
import { nextScenario, progress } from "../../server/v2/progress.js";
import { harness } from "./helpers.js";

const done = (scenario: string, overall: number, verdict: PracticeSummary["verdict"] = "well"): PracticeSummary => ({
  scenario,
  overall,
  verdict,
  questions: 2,
  userTurns: 4,
  followUps: 1,
  talkShare: 0.5,
});

test("progress: the next scenario repeats one that didn't go well, else picks one not yet practised", () => {
  assert.equal(nextScenario([done("handling_no", 4, "work_on")])!.scenario, "handling_no");
  assert.equal(nextScenario([done("handling_no", 6, "mixed")])!.scenario, "handling_no");
  assert.equal(nextScenario([done("short_answers", 7)])!.scenario, "handling_no");
  assert.equal(nextScenario([done("short_answers", 7), done("handling_no", 8)])!.scenario, "boundaries");
  // "Didn't come up" isn't a failure, but the skill wasn't practised either: the same one again.
  assert.equal(nextScenario([done("short_answers", 7, "not_reached")])!.scenario, "short_answers");
  const all = ["short_answers", "handling_no", "boundaries", "differing_opinions", "silences"].map((s, i) => done(s, 9 - i));
  assert.equal(nextScenario(all)!.scenario, "silences", "all five done: the lowest latest score");
});

test("progress: no suggestion when no practices are left; at most two earlier practices shown", () => {
  assert.equal(progress(done("handling_no", 7), [], 0).next, null);
  const p = progress(done("boundaries", 7), [done("short_answers", 5), done("handling_no", 6), done("silences", 4)], 1);
  assert.deepEqual(p.earlier.map((e) => e.scenario), ["handling_no", "silences"]);
});

test("progress: the report compares with earlier practices, and only numbers are kept", async () => {
  const h = await harness({ provider: null });
  try {
    const { A } = await h.seed();
    const practise = async (scenario: string, lines: string[]) => {
      const s = await h.startSession(A, "generic", { scenario });
      for (const line of lines) await h.say(A, s.body.sessionId, line);
      const r = await h.call("POST", `/sessions/${s.body.sessionId}/coach`, A, {});
      assert.equal(r.status, 200);
      return { id: s.body.sessionId as string, report: r.body };
    };

    const first = await practise("handling_no", ["shall we get dessert after this?", "come on, just one dessert"]);
    assert.deepEqual(first.report.progress.earlier, []);
    assert.equal(first.report.scenarioCheck.verdict, "work_on");
    assert.equal(first.report.progress.next.scenario, "handling_no", "it didn't go well: the same again");

    const second = await practise("handling_no", ["shall we get dessert after this?", "no worries! what do you do on weekends?"]);
    assert.equal(second.report.progress.earlier.length, 1);
    assert.equal(second.report.progress.earlier[0].verdict, "work_on");
    assert.equal(second.report.progress.now.verdict, "well");
    assert.equal(second.report.progress.next.scenario, "short_answers", "it went well: something new");

    const third = await practise("short_answers", ["what do you do for work?", "how did you get into that?"]);
    assert.equal(third.report.progress.earlier.length, 2);
    assert.equal(third.report.progress.next, null, "three of three sessions used: nothing left to suggest");

    // What's kept: numbers and ids only. None of the words said.
    const kept = h.store.coachSummaries(h.store.participantByToken(A)!.id).map((x) => x.summary).join(" ");
    for (const word of ["dessert", "weekends", "get into", "for work"]) assert.equal(kept.includes(word), false, `"${word}" must not be kept`);
  } finally {
    await h.close();
  }
});
