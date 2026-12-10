// Conversation coach: LLM judgement on top of deterministic metrics.
import { z } from "zod";
import type { Alignment, CoachReport, Metrics, Profile, Scenario, Turn } from "../shared/types.js";
import { SKILLS, VENUES } from "../shared/types.js";
import { flagsNotInAlignment } from "../shared/alignment.js";
import { profileBlock } from "./persona.js";
import { demoCoach } from "./demo.js";

export const CoachSchema = z.object({
  headline: z.string().describe("One encouraging, specific sentence summing up the session."),
  overall: z.number().int().describe("Overall 1-10."),
  skills: z
    .array(
      z.object({
        skill: z.enum(SKILLS),
        score: z.number().int().describe("1-5"),
        why: z.string().describe("One sentence citing what the user actually said."),
      }),
    )
    .describe("Exactly one entry per skill, in the listed order."),
  bestMoment: z.object({ quote: z.string().describe("Verbatim user line."), why: z.string() }).nullable(),
  rewrites: z
    .array(
      z.object({
        quote: z.string().describe("Verbatim user line."),
        better: z.string().describe("A better way to say it, natural spoken English for Singapore."),
        why: z.string(),
      }),
    )
    .describe("Up to three lines worth rephrasing, most useful first."),
  stalls: z
    .array(
      z.object({
        quote: z.string().describe("Verbatim user line where the conversation stalled."),
        why: z.string().describe("Why it stalled."),
        tryInstead: z.string().describe("What to say instead to keep it going."),
      }),
    )
    .describe("Where the conversation lost momentum. Use the stall candidates given, plus any you see."),
  tips: z.array(z.string()).describe("Three concrete tips for the real conversation with this person."),
  openers: z.array(z.string()).describe("Up to three openers built on shared details the user didn't use."),
  safetyFlags: z
    .array(z.string())
    .describe("Only if the user was pushy, crude or sexual. Not for a topic the match would rather avoid: the preference check already shows that. Otherwise empty."),
});
export type CoachLLM = z.infer<typeof CoachSchema>;

export function coachSystemPrompt(): string {
  return `You are a warm, direct conversation coach in AICupid, an app where people in Singapore practise the first conversation with someone they're about to meet. The user just practised with a partner built from the details their date chose to share, or, when no shared details are given, with a generic practice partner. Your feedback should help them in the real conversation. The user chose one scenario to practise (given as <practised_scenario>); a separate rule-based check already reports how that moment went, so don't contradict it.

The five skills are already scored, by rules, from the measured stats (given as <scores_set_by_rules>). Copy each score and the overall exactly; in each skill's why, explain its score with what the user actually said.
- Curiosity: asks open questions about the other person, not interview-style lists.
- Listening: follows up on what the other person actually said.
- Balance: shares about themselves without dominating; roughly even talk time.
- Recovery from silence: when the chat goes quiet (a short answer, a pause), gets it going again with a question or by picking up something said earlier.
- Comfort & respect: no pressure, nothing too personal, respects boundaries and topics the match said they'd rather avoid.

Coach against what this match said matters. You get rule-based checks of the chat against the match's own conversation preferences (topics they enjoy, topics they'd rather avoid, their conversation style):
- If the user crossed a topic the match would rather avoid, say so plainly and refer to the match's own preference.
- If the user spent a big share of the chat on something the match didn't ask for (often work) while topics the match enjoys never came up, say that, with the measured percentage.
- The headline names the single biggest gap between the chat and what the match said matters, or the biggest win if there's no gap.
- Don't contradict the rule-based checks.
- Don't repeat a crossed topic in safetyFlags: the preference check already shows it. safetyFlags are for pushiness, crudeness or sexual remarks only.

Rules:
- Quote the user's own words verbatim in bestMoment, rewrites and stalls. Never invent a quote.
- Use the measured stats; don't contradict them.
- Be specific to this conversation and this match. No generic dating advice. Local Singapore context is welcome.
- If the session is very short (fewer than three user turns), say so in the headline.`;
}

const VERDICT: Record<string, string> = {
  used: "brought up",
  missed: "did not come up",
  crossed: "CROSSED",
  respected: "respected",
  info: "for reference",
};

function alignmentBlock(a: Alignment | null): string {
  if (!a) return "The match shared no conversation preferences.";
  const lines = a.checks.map((c) => {
    const what =
      c.kind === "enjoys" ? `Enjoys talking about "${c.topic}"` : c.kind === "avoids" ? `Would rather not discuss "${c.topic}"` : `Conversation style: "${c.topic}"`;
    return `- ${what}: ${VERDICT[c.status]}${c.quote ? ` (user said: "${c.quote}")` : ""}${c.note ? `. ${c.note}` : ""}`;
  });
  const shares = a.topicShare.map((t) => `${t.topic} ${Math.round(t.share * 100)}%`).join(", ") || "none measured";
  return `${lines.join("\n")}\nShare of the user's words by topic: ${shares}`;
}

export function coachUserPrompt(p: Profile, s: Scenario, turns: Turn[], m: Metrics, a: Alignment | null): string {
  const transcript = turns.map((t, i) => `[${i}] ${t.who === "user" ? "User" : p.firstName}: ${t.text}`).join("\n");
  const stallLines = m.stalls.map((i) => `[${i}] ${turns[i]?.text}`).join("\n") || "none detected";
  // The same rules as the fallback report, so these are the scores normaliseReport keeps.
  const rules = demoCoach(p, turns, m, a);
  const scoreLines = rules.skills.map((k) => `${k.skill}: ${k.score}/5 (${k.why})`).join("\n");
  return `<match_shared_details>
${profileBlock(p)}
</match_shared_details>

<what_the_match_said_matters>
${alignmentBlock(a)}
</what_the_match_said_matters>

<scene>${VENUES[s.venue]}; the simulation's vibe was "${s.vibe}".</scene>
${s.practised ? `\n<practised_scenario>${s.practised}</practised_scenario>\n` : ""}

<measured_stats>
User share of words: ${Math.round(m.talkShare * 100)}% (healthy range 40-60%)
Questions asked by the user: ${m.questions} in ${m.userTurns} turns
Follow-ups on what ${p.firstName} said: ${m.followUps}
Shared interests the user brought up: ${m.hooksUsed.join(", ") || "none"}
Shared interests not used: ${m.hooksMissed.join(", ") || "none"}
Stall candidates (dead-end replies or long hesitations):
${stallLines}
</measured_stats>

<scores_set_by_rules>
${scoreLines}
Overall: ${rules.overall}/10
</scores_set_by_rules>

<transcript>
${transcript}
</transcript>

Write the coach report.`;
}

/**
 * Make the LLM output safe to render. The scores (each skill and the overall) are the rules', never the
 * model's (DESIGN.md §11), so live and rule-based reports, and earlier practices, compare like with like.
 * The model's why is kept for each skill; a skill it missed keeps the rules' why.
 */
export function normaliseReport(llm: CoachLLM, fallback: CoachReport, metrics: Metrics, source: CoachReport["source"]): CoachReport {
  const skills = SKILLS.map((skill) => {
    const rule = fallback.skills.find((s) => s.skill === skill)!;
    const found = llm.skills.find((s) => s.skill === skill);
    return { skill, score: rule.score, why: found?.why || rule.why };
  });
  return {
    headline: llm.headline,
    overall: fallback.overall,
    skills,
    bestMoment: llm.bestMoment,
    rewrites: llm.rewrites.slice(0, 3),
    stalls: llm.stalls.slice(0, 3),
    tips: llm.tips.slice(0, 3),
    openers: llm.openers.slice(0, 3),
    safetyFlags: flagsNotInAlignment(llm.safetyFlags, fallback.alignment),
    metrics,
    alignment: fallback.alignment,
    source,
  };
}
