// B2: the five v2 coach skills (DESIGN.md §11). Rules set every score, the AI only words the why, and
// "Recovery from silence" replaces "Using what they shared". No AI calls.
import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import type { CoachReport, Profile, Scenario, Turn } from "../../shared/types.js";
import { SKILLS } from "../../shared/types.js";
import { alignPreferences } from "../../shared/alignment.js";
import { computeMetrics } from "../../shared/metrics.js";
import { demoCoach, recovery } from "../../server/demo.js";
import { coachUserPrompt, normaliseReport, type CoachLLM } from "../../server/coach.js";

const SAMPLE = JSON.parse(readFileSync(new URL("../../data/sample-profiles/mei-lin.json", import.meta.url), "utf8")) as Profile;
const MEI: Profile = { ...SAMPLE, practicePass: true };
/** The partner opens; then user and partner alternate, 3 s apart. */
const chat = (...lines: string[]): Turn[] => lines.map((text, i) => ({ who: i % 2 ? "user" : "match", text, t: i * 3000 }));
const report = (turns: Turn[]) => demoCoach(MEI, turns, computeMetrics(turns, MEI), alignPreferences(turns, MEI));
const score = (r: CoachReport, skill: string) => r.skills.find((s) => s.skill === skill)!;

test("skills: the five v2 skills, in order", () => {
  assert.deepEqual([...SKILLS], ["Curiosity", "Listening", "Balance", "Recovery from silence", "Comfort & respect"]);
  const r = report(chat("Hi! Nice to meet you.", "Hey! How was your week?"));
  assert.deepEqual(r.skills.map((s) => s.skill), [...SKILLS]);
});

test("skills: recovery from silence counts short answers, pauses and your own dead ends", () => {
  // Two short answers, both picked up with a question.
  const good = chat("Hi there, nice to meet you!", "Hi! What do you do on weekends?", "Hiking.", "Oh nice, where do you usually go hiking?", "MacRitchie, mostly.", "Do you go early to beat the heat?");
  assert.deepEqual(recovery(good), { moments: 2, recovered: 2 });
  assert.equal(score(report(good), "Recovery from silence").score, 5);

  // A short answer met with a dead end, then a pause before a fuller answer.
  const stuck = chat("Hi there, nice to meet you!", "Hi!", "Okay.", "Cool.", "So, what do you do?");
  stuck.push({ who: "user", text: "I work in a bank, it's alright I guess, quite busy lately", t: stuck.at(-1)!.t + 30_000 });
  assert.deepEqual(recovery(stuck), { moments: 3, recovered: 1 }, "'Hi!' and 'Cool.' are dead ends; the paused line recovers");
  assert.ok(score(report(stuck), "Recovery from silence").score <= 3);

  // Nothing went quiet: neutral, not marked down.
  const smooth = chat("Hi there, nice to meet you!", "Nice to meet you too, how was your day so far?", "Pretty good, I just came from a pottery class nearby.", "Pottery! How long have you been doing that?");
  assert.deepEqual(recovery(smooth), { moments: 0, recovered: 0 });
  assert.equal(score(report(smooth), "Recovery from silence").score, 4);
});

test("skills: the scores are the rules', whatever the AI returns; its wording is kept", () => {
  const turns = chat("Hi there, nice to meet you!", "Hi.", "So what do you like doing?", "Work.");
  const fallback = report(turns);
  const llm: CoachLLM = {
    headline: "Nice energy!",
    overall: 10,
    skills: SKILLS.map((skill) => ({ skill, score: 5, why: `AI says: ${skill}` })),
    bestMoment: null,
    rewrites: [],
    stalls: [],
    tips: [],
    openers: [],
    safetyFlags: [],
  };
  const r = normaliseReport(llm, fallback, fallback.metrics, "live");
  assert.equal(r.overall, fallback.overall);
  assert.notEqual(r.overall, 10);
  for (const s of r.skills) {
    assert.equal(s.score, score(fallback, s.skill).score);
    assert.equal(s.why, `AI says: ${s.skill}`);
  }
  // A skill the AI left out keeps the rules' wording.
  const partial = normaliseReport({ ...llm, skills: llm.skills.slice(0, 2) }, fallback, fallback.metrics, "live");
  assert.equal(score(partial, "Balance").why, score(fallback, "Balance").why);
});

test("skills: the AI coach is given the rules' scores to explain", () => {
  const turns = chat("Hi there, nice to meet you!", "Hi! What do you do on weekends?", "Hiking.", "Oh nice, where do you usually go hiking?");
  const scenario: Scenario = { venue: "cafe", vibe: "easy" };
  const prompt = coachUserPrompt(MEI, scenario, turns, computeMetrics(turns, MEI), alignPreferences(turns, MEI));
  const r = report(turns);
  assert.match(prompt, /<scores_set_by_rules>/);
  for (const s of r.skills) assert.ok(prompt.includes(`${s.skill}: ${s.score}/5`), s.skill);
  assert.ok(prompt.includes(`Overall: ${r.overall}/10`));
});
