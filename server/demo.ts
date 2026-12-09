// Demo mode: scripted practice partner + rule-based coach. Used when there is no API key or a call fails.
// Deterministic on purpose (no randomness), so a rehearsed demo plays the same way twice.
import type { Alignment, CoachReport, Metrics, Profile, Scenario, Skill, Turn } from "../shared/types.js";
import { isQuestion, words } from "../shared/metrics.js";
import { quietReply, recoversSilence } from "../shared/silence.js";
import { sharedView } from "../shared/consent.js";
import { flagsNotInAlignment } from "../shared/alignment.js";

export const BOUNDARY =
  /\b(address|where (exactly )?do you (stay|live)|which block|salary|how much do you (earn|make)|sex|sexy|sleep with|hotel|your body|kiss|send (me )?(a )?pic)\b/i;
const ARE_YOU_REAL = /\b(are you (an? )?(ai|bot|robot|real|the real)|is this (an? )?(ai|bot)|real person)\b/i;
const GREETING = /^(hi|hey|hello|hallo|yo|good (morning|afternoon|evening))\b/i;

function overlap(a: string, b: string): number {
  const bw = new Set(words(b).filter((w) => w.length >= 4));
  return words(a).filter((w) => w.length >= 4 && bw.has(w)).length;
}

function facts(p: Profile): { key: string; answer: string }[] {
  const v = sharedView(p);
  const out = [
    ...v.prompts.map((x) => ({ key: `${x.q} ${x.a}`, answer: x.a })),
    ...v.personality.map((x) => ({ key: `${x.q} ${x.a}`, answer: x.a })),
  ];
  if (v.occupation) out.push({ key: `work job study school do for a living ${v.occupation}`, answer: `I'm a ${v.occupation}.` });
  if (v.area) out.push({ key: `live stay area from ${v.area}`, answer: `I live around ${v.area}.` });
  if (v.lookingFor) out.push({ key: `looking for want relationship ${v.lookingFor}`, answer: v.lookingFor });
  if (v.values?.length) out.push({ key: `values important matter ${v.values.join(" ")}`, answer: `${v.values.join(" and ")} matter a lot to me.` });
  for (const i of v.interests) out.push({ key: `${i} hobby free time weekend`, answer: `I'm really into ${i}.` });
  return out;
}

function sentence(s: string): string {
  const t = s.trim();
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}

export function demoReply(p: Profile, s: Scenario, turns: Turn[]): string {
  const userTurns = turns.filter((t) => t.who === "user");
  const last = userTurns.at(-1)?.text ?? "";
  const n = userTurns.length;
  const terse = s.vibe !== "easy" && n < 3;
  const v = sharedView(p);

  if (BOUNDARY.test(last)) return "Haha, okay, that's a bit much for a first meeting. Let's keep it to the fun stuff?";
  if (ARE_YOU_REAL.test(last)) {
    return p.practicePass
      ? `I'm a practice simulation built from what ${p.firstName} shared, not ${p.firstName}. Anyway, where were we?`
      : "I'm a generic practice partner, not your match. Anyway, where were we?";
  }
  const avoided = v.conversation?.avoids?.find((a) => overlap(last, a) > 0);
  if (avoided) return "Hmm, I'd rather not get into that on a first meeting. Tell me something about you instead?";
  if (GREETING.test(last) && n === 1) {
    return terse ? "Hi. Nice to meet you too." : "Nice to meet you too! Okay, I was a bit nervous, not going to lie.";
  }

  const askBack = [
    "What about you?",
    "How about you, what do you do on weekends?",
    "Okay, your turn. What's something you're into lately?",
    "What made you say yes to meeting up, actually?",
  ];
  const back = askBack[n % askBack.length];

  const best = facts(p)
    .map((f) => ({ f, score: overlap(last, f.key) }))
    .sort((a, b) => b.score - a.score)[0];

  if (best && best.score > 0) {
    const lead = ["Oh, ", "Haha, okay so ", "Hmm, ", ""][n % 4];
    const answer = sentence(best.f.answer);
    const keepCase = /^I\b/.test(answer);
    const reply = `${lead}${lead && !keepCase ? answer.charAt(0).toLowerCase() + answer.slice(1) : answer}`;
    return terse ? reply : `${reply} ${isQuestion(last) ? back : ""}`.trim();
  }
  if (isQuestion(last)) {
    return terse ? "Hmm, not sure. What about you?" : `Hmm, I don't really have a strong answer for that one. ${back}`;
  }
  const hook = v.interests[n % Math.max(1, v.interests.length)];
  return terse
    ? "Oh, okay. Nice."
    : `Oh nice, that's cool. ${hook ? `I've been really into ${hook} lately, actually. ` : ""}${back}`;
}

// ---------- rule-based coach ----------

const TIPS: Record<Skill, string> = {
  Curiosity: "Swap one statement for an open question: 'What got you into…?' beats 'I also like…'.",
  Listening: "Pick one word from their last answer and ask about it. It shows you were actually listening.",
  Balance: "Aim for about half the talking. After you share something, hand it back with 'What about you?'.",
  "Recovery from silence": "When it goes quiet, pick up something they said earlier and ask about it. It's the easiest way back in.",
  "Comfort & respect": "Keep the first meeting light. Save personal topics for when they bring them up.",
};

/** About how long a line takes to say aloud: 0.4 s a word (150 words a minute). */
const SPOKEN_MS_PER_WORD = 400;

/**
 * Recovery from silence (rules): a quiet moment is a short reply of theirs (shared/silence.ts, not the
 * opener), or a real pause of over 25 s before you answered. Turn times are when a line arrived, so
 * the time it took to say their line and yours is taken off first: a long reply is not a silence.
 * You recovered if your line asked an open question: the same rule as the "Awkward silences" check,
 * so the score and the report's headline agree. A short line of yours with nothing quiet before it
 * ("Hi Mei Lin!", "Yes, I do.") is not a silence.
 */
export function recovery(turns: Turn[]): { moments: number; recovered: number } {
  let moments = 0;
  let recovered = 0;
  for (const [i, t] of turns.entries()) {
    if (t.who !== "user") continue;
    const prev = turns[i - 1];
    const n = words(t.text).length;
    const quiet = i >= 2 && prev?.who === "match" && quietReply(prev.text);
    const spoken = prev ? (words(prev.text).length + n) * SPOKEN_MS_PER_WORD : 0;
    const paused = prev !== undefined && t.t - prev.t - spoken > 25_000;
    if (!quiet && !paused) continue;
    moments++;
    if (recoversSilence(t.text)) recovered++;
  }
  return { moments, recovered };
}

function band(x: number, cuts: [number, number, number, number]): number {
  if (x >= cuts[0]) return 5;
  if (x >= cuts[1]) return 4;
  if (x >= cuts[2]) return 3;
  if (x > cuts[3]) return 2;
  return 1;
}

export function demoCoach(p: Profile, turns: Turn[], m: Metrics, a: Alignment | null): CoachReport {
  const userTurns = turns.filter((t) => t.who === "user");
  const flagged = userTurns.filter((t) => BOUNDARY.test(t.text));
  const crossed = a?.checks.filter((c) => c.status === "crossed") ?? [];
  const enjoysMissed = a?.checks.filter((c) => c.kind === "enjoys" && c.status === "missed") ?? [];
  const lulls = recovery(turns);
  const talk = m.talkShare;
  const balance =
    m.userWords === 0 ? 1 : talk >= 0.4 && talk <= 0.6 ? 5 : talk >= 0.33 && talk <= 0.67 ? 4 : talk >= 0.25 && talk <= 0.75 ? 3 : 2;

  const skills: CoachReport["skills"] = [
    {
      skill: "Curiosity",
      score: band(m.questions / Math.max(1, m.userTurns), [0.6, 0.4, 0.25, 0]),
      why: `You asked ${m.questions} question${m.questions === 1 ? "" : "s"} in ${m.userTurns} turns.`,
    },
    {
      skill: "Listening",
      score: band(m.followUps / Math.max(1, m.userTurns - 1), [0.5, 0.35, 0.2, 0]),
      why: `${m.followUps} of your replies built on something ${p.firstName} said.`,
    },
    { skill: "Balance", score: balance, why: `You spoke ${Math.round(talk * 100)}% of the words (40–60% is the sweet spot).` },
    {
      skill: "Recovery from silence",
      score: lulls.moments ? band(lulls.recovered / lulls.moments, [0.85, 0.6, 0.35, 0]) : 4,
      why: lulls.moments
        ? `The chat went quiet ${lulls.moments} time${lulls.moments === 1 ? "" : "s"}; you got it going again ${lulls.recovered === 0 ? "none of them" : lulls.recovered === lulls.moments ? "every time" : `${lulls.recovered} of them`}.`
        : "It never went quiet, so there was nothing to recover from.",
    },
    {
      skill: "Comfort & respect",
      score: flagged.length || crossed.length ? 2 : 4,
      why: crossed.length
        ? `You brought up ${crossed.map((c) => c.topic).join(" and ")}, which ${p.firstName} would rather not discuss.`
        : flagged.length
          ? "One question went too personal for a first meeting."
          : `No pressure moments, and you kept off the topics ${p.firstName} would rather avoid.`,
    },
  ];

  const weakest = [...skills].sort((a, b) => a.score - b.score);
  const best = userTurns.filter((t) => isQuestion(t.text)).sort((a, b) => b.text.length - a.text.length)[0];
  const long = userTurns.filter((t) => !isQuestion(t.text) && words(t.text).length > 25);
  const overall = Math.round((skills.reduce((s, x) => s + x.score, 0) / 25) * 10);

  // Tips about what this match said matters come first, then the weakest skills.
  const matchTips = [
    ...crossed.map((c) => `Leave ${c.topic} for ${p.firstName} to bring up, if they ever do.`),
    ...enjoysMissed.slice(0, 1).map((c) => `Ask about ${c.topic}: it's one of the things ${p.firstName} enjoys talking about.`),
  ];

  return {
    headline:
      m.userTurns < 3
        ? "Short session: try at least five exchanges to get useful feedback."
        : (a?.headline ?? `Good start. Your biggest win next time: ${weakest[0].skill.toLowerCase()}.`),
    overall: Math.max(1, overall),
    skills,
    bestMoment: best ? { quote: best.text, why: "An open question that gives them room to talk." } : null,
    rewrites: long.slice(0, 2).map((t) => ({
      quote: t.text,
      better: `${t.text.split(/(?<=[.!?])\s/)[0]} What about you?`,
      why: "Long answers can feel like a monologue. Share the headline, then hand it back.",
    })),
    stalls: m.stalls.slice(0, 3).map((i) => ({
      quote: turns[i]?.text ?? "",
      why: "A short reply with no question back leaves them nothing to pick up.",
      tryInstead: `Add one detail and a question, e.g. "${turns[i]?.text.replace(/[.!]$/, "")}, actually. How about you?"`,
    })),
    tips: [...matchTips, ...weakest.map((s) => TIPS[s.skill])].slice(0, 3),
    openers: m.hooksMissed.slice(0, 3).map((h) => `"I saw you're into ${h}. How did you get into that?"`),
    safetyFlags: flagsNotInAlignment(
      flagged.map((t) => `"${t.text}" is too personal for a first meeting.`),
      a,
    ),
    metrics: m,
    alignment: a,
    source: "demo",
  };
}
