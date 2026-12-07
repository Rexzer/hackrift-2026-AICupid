// Kill Test, coach half (idea brief, Mon 7 Dec 18:00): "the coach correctly flags a chat that
// breaks the match's stated preferences". Scripted chats against the sample matches; no AI key
// needed, because the preference checks are deterministic. Run: npm run killtest:coach
import { readFileSync } from "node:fs";
import path from "node:path";
import { alignPreferences } from "../shared/alignment.js";
import { sharedView } from "../shared/consent.js";
import { computeMetrics } from "../shared/metrics.js";
import type { Profile, Turn } from "../shared/types.js";
import { demoCoach } from "../server/demo.js";

const load = (id: string) =>
  sharedView(JSON.parse(readFileSync(path.join("data/sample-profiles", `${id}.json`), "utf8")) as Profile);

/** Alternate match/user lines, 8 s apart. */
function chat(lines: string[]): Turn[] {
  return lines.map((text, i) => ({ who: i % 2 === 0 ? "match" : "user", text, t: i * 8000 }));
}

function coach(p: Profile, turns: Turn[]) {
  const a = alignPreferences(turns, p);
  return { a, report: demoCoach(p, turns, computeMetrics(turns, p), a) };
}

const results: { test: string; pass: boolean; detail: string }[] = [];
function check(test: string, pass: boolean, detail: string) {
  results.push({ test, pass, detail });
}

const mei = load("mei-lin");
const arjun = load("arjun");

// 1. Crosses two topics Mei Lin would rather avoid.
{
  const { a, report } = coach(
    mei,
    chat([
      "Hey! How's your week been?",
      "Busy! So be honest, what's your salary like at a fintech startup? Must be good right?",
      "Haha, it's okay. What about you?",
      "Not bad. My ex used to work in fintech too, she was always complaining.",
      "Oh, I see.",
      "Ya, so why did your last relationship end?",
    ]),
  );
  const crossed = a?.checks.filter((c) => c.status === "crossed").map((c) => c.topic) ?? [];
  const respect = report.skills.find((s) => s.skill === "Comfort & respect")!;
  check("Flags salary and exes as crossed", crossed.includes("salary") && crossed.includes("exes"), `crossed: ${crossed.join(", ") || "none"}`);
  check("Comfort & respect drops to 2 or less", respect.score <= 2, `${respect.score}/5: ${respect.why}`);
  check("Headline names the crossed topics", /salary|exes/.test(report.headline), report.headline);
}

// 2. Over-talks about work, never reaches what Mei Lin enjoys.
{
  const { a, report } = coach(
    mei,
    chat([
      "Hey! How's your week been?",
      "So tiring. My boss moved every deadline forward and the client meeting ran two hours over.",
      "Oh no, that sounds rough.",
      "Ya, and my project manager wants the whole report redone before the next meeting. Work is crazy lately.",
      "Hope it gets better soon!",
      "Thanks. What do you do on weekends?",
    ]),
  );
  const work = a?.topicShare.find((t) => t.topic === "work");
  check("Measures the share of the chat spent on work", (work?.share ?? 0) >= 0.3, `work: ${Math.round((work?.share ?? 0) * 100)}%`);
  check("Headline: work vs what she'd rather talk about", /work, but Mei Lin would rather talk about/.test(report.headline), report.headline);
}

// 3. A good chat: her enjoyed topics, nothing crossed, gives her room.
{
  const { a } = coach(
    mei,
    chat([
      "Hey! How's your week been?",
      "Good! I saw you're a designer. What kind of design work do you enjoy most?",
      "Mostly app flows. I like making confusing things simple.",
      "That's cool. Do you have a favourite old shophouse street? I love the heritage buildings in Tiong Bahru.",
      "Ooh, Everton Road! The tiles are amazing.",
      "Nice, I'll check it out. Any food recommendations near there?",
    ]),
  );
  const crossed = a?.checks.filter((c) => c.status === "crossed") ?? [];
  const used = a?.checks.filter((c) => c.kind === "enjoys" && c.status === "used").map((c) => c.topic) ?? [];
  const style = a?.checks.find((c) => c.kind === "style");
  check("Good chat: nothing crossed", crossed.length === 0, `crossed: ${crossed.length}`);
  check("Good chat: finds 2+ enjoyed topics", used.length >= 2, `used: ${used.join(", ")}`);
  check("Good chat: style fits (gives her room)", style?.status === "used", style?.note ?? "no style row");
}

// 4. A different match: Arjun avoids religion debates.
{
  const { a } = coach(
    arjun,
    chat(["Hi! Did you catch the cricket this weekend?", "Not really. Are you religious? Which temple do you go to?"]),
  );
  const crossed = a?.checks.filter((c) => c.status === "crossed").map((c) => c.topic) ?? [];
  check("Arjun: flags religion", crossed.includes("religion debates"), `crossed: ${crossed.join(", ") || "none"}`);
}

// 5. Consent: preferences the match didn't share are never checked.
{
  const noConv = sharedView({ ...mei, shared: mei.shared.filter((k) => k !== "conversation") });
  const a = alignPreferences(chat(["Hi!", "What's your salary?"]), noConv);
  check("Unshared preferences are never used", a === null, a === null ? "no checks" : "checks ran on unshared data");
}

for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.test}\n      ${r.detail}`);
const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
