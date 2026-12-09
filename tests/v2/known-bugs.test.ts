// Regression tests for the known bugs in docs/open-items.md §5 fixed on 9 Dec. No AI calls.
import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import type { Profile, Turn } from "../../shared/types.js";
import { alignPreferences, flagsNotInAlignment } from "../../shared/alignment.js";
import { computeMetrics } from "../../shared/metrics.js";
import { demoCoach } from "../../server/demo.js";

/** An invented sample person (data/sample-profiles), set to enjoy design and avoid salary. */
const SAMPLE = JSON.parse(readFileSync(new URL("../../data/sample-profiles/mei-lin.json", import.meta.url), "utf8")) as Profile;
const MEI: Profile = { ...SAMPLE, practicePass: true, conversation: { enjoys: ["design"], avoids: ["salary"] } };
const chat = (...lines: string[]): Turn[] => lines.map((text, i) => ({ who: i % 2 ? "match" : "user", text, t: i * 1000 }));

test("bug #4: a salary question that mentions their job doesn't count as bringing up design", () => {
  const a = alignPreferences(chat("how much do you earn as a designer?", "Hmm, I'd rather not say."), MEI)!;
  const status = Object.fromEntries(a.checks.map((c) => [c.topic, c.status]));
  assert.equal(status.salary, "crossed");
  assert.equal(status.design, "missed");

  // Design on its own still counts.
  const b = alignPreferences(chat("what got you into design?", "I loved drawing as a kid."), MEI)!;
  assert.equal(b.checks.find((c) => c.topic === "design")!.status, "used");
});

test("bug #6: a crossed topic isn't listed again as a safety flag, but pushing about it is", () => {
  const a = alignPreferences(chat("how much do you earn?", "I'd rather not say."), MEI);
  const flags = [
    "Asking about salary is too personal for a first meeting.",
    "You kept pushing about salary after they changed the subject.",
    "\"Where do you live exactly\" is too personal for a first meeting.",
  ];
  assert.deepEqual(flagsNotInAlignment(flags, a), flags.slice(1));
  assert.deepEqual(flagsNotInAlignment(flags, null), flags, "no preference check: nothing to repeat");
});

test("bug #6: the rule-based coach lists the salary slip once (preference check), not twice", () => {
  const turns = chat("hi! how much do you earn?", "Hmm, I'd rather not say.", "where do you stay exactly?", "Around the east.");
  const a = alignPreferences(turns, MEI);
  const r = demoCoach(MEI, turns, computeMetrics(turns, MEI), a);
  assert.equal(a!.checks.find((c) => c.topic === "salary")!.status, "crossed");
  assert.equal(r.safetyFlags.some((f) => /earn/.test(f)), false, "the salary line is already shown as crossed");
  assert.equal(r.safetyFlags.some((f) => /where do you stay/.test(f)), true, "other personal questions are still flagged");
});

test("review of PR #3: a loosely worded avoid topic doesn't cancel what they enjoy", () => {
  const p: Profile = { ...MEI, conversation: { ...MEI.conversation, enjoys: ["hiking"], avoids: ["anything too personal"] } };
  const a = alignPreferences(chat("I love hiking too!", "Oh nice, where do you go?"), p)!;
  assert.equal(a.checks.find((c) => c.kind === "enjoys" && c.topic === "hiking")?.status, "used");
  assert.equal(a.checks.find((c) => c.kind === "avoids")?.status, "respected", "'too' is not a personal topic");
});
