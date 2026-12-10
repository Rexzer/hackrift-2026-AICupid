// B2: the improvement loop between practices. Each coached practice leaves a summary of numbers (no
// words); the next report compares with the last two and suggests what to practise next. Rules only.
import type { CoachReport, PracticeSummary, Progress } from "../../shared/types.js";
import { SCENARIO_LABELS, SCENARIOS, type ScenarioId } from "../../shared/v2/types.js";

/** The order to suggest scenarios in when none needs repeating: the most common first-date moments first. */
const SUGGEST_ORDER: ScenarioId[] = ["short_answers", "handling_no", "boundaries", "differing_opinions", "silences"];

const isScenario = (s: string): s is ScenarioId => (SCENARIOS as readonly string[]).includes(s);

export function summarise(scenario: ScenarioId, report: CoachReport): PracticeSummary {
  const m = report.metrics;
  return {
    scenario,
    overall: report.overall,
    verdict: report.scenarioCheck?.verdict ?? null,
    questions: m.questions,
    userTurns: m.userTurns,
    followUps: m.followUps,
    talkShare: Math.round(m.talkShare * 100) / 100,
  };
}

/** What to practise next, from every coached practice so far (this one last). */
export function nextScenario(history: PracticeSummary[]): Progress["next"] {
  const now = history.at(-1);
  if (!now || !isScenario(now.scenario)) return null;
  const label = (s: ScenarioId) => SCENARIO_LABELS[s];
  // The moment came up and didn't go well: the same scenario again.
  if (now.verdict === "work_on" || now.verdict === "mixed")
    return { scenario: now.scenario, label: label(now.scenario), why: "Have another go at the same moment, using the tip above." };
  // The moment never came up: the skill wasn't practised, so suggest it again rather than moving on.
  if (now.verdict === "not_reached")
    return { scenario: now.scenario, label: label(now.scenario), why: "The moment didn't come up last time. Give it another go." };
  const done = new Set(history.map((h) => h.scenario));
  const fresh = SUGGEST_ORDER.find((s) => !done.has(s));
  if (fresh) return { scenario: fresh, label: label(fresh), why: "You haven't practised this one yet." };
  // All five practised: the one with the lowest latest score.
  const latest = new Map<string, number>();
  for (const h of history) latest.set(h.scenario, h.overall);
  const weakest = SUGGEST_ORDER.reduce((a, b) => ((latest.get(b) ?? 10) < (latest.get(a) ?? 10) ? b : a));
  return { scenario: weakest, label: label(weakest), why: "Your lowest score so far was in this one." };
}

/**
 * `earlier`: this person's earlier summaries in this pair, oldest first. `practicesLeft`: sessions they
 * can still start (none left: no suggestion).
 */
export function progress(now: PracticeSummary, earlier: PracticeSummary[], practicesLeft: number): Progress {
  return { earlier: earlier.slice(-2), now, next: practicesLeft > 0 ? nextScenario([...earlier, now]) : null };
}
