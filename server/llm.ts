// Claude API access. The key never leaves the server [R9.1].
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Profile, Scenario, Turn } from "../shared/types.js";
import { personaSystemPrompt, toMessages } from "./persona.js";
import { CoachSchema, coachSystemPrompt, coachUserPrompt, type CoachLLM } from "./coach.js";
import type { Alignment, Metrics } from "../shared/types.js";
import { briefSchema, briefSystemPrompt, briefUserPrompt, type Candidate } from "./brief.js";

export const personaModel = () => process.env.PERSONA_MODEL || "claude-opus-5-5";
export const coachModel = () => process.env.COACH_MODEL || "claude-opus-5-5";

/** live = call Claude; demo = scripted fallback. AI_MODE overrides the auto-detection. */
export function aiMode(): "live" | "demo" {
  const forced = process.env.AI_MODE?.toLowerCase();
  if (forced === "demo" || forced === "live") return forced;
  return process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN ? "live" : "demo";
}

let client: Anthropic | null = null;
export function getClient(): Anthropic {
  // Short timeout and one retry: in a live demo a fast fallback beats a long hang.
  client ??= new Anthropic({ timeout: 30_000, maxRetries: 1 });
  return client;
}

export class RefusedError extends Error {}

/** One short spoken reply from the persona. */
export async function personaReply(profile: Profile, scenario: Scenario, turns: Turn[]): Promise<string> {
  const res = await getClient().beta.messages.create({
    model: personaModel(),
    max_tokens: 4000,
    // If a safety classifier declines, the API retries on a fallback model in the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    // Low effort keeps the conversation snappy; the persona prompt does the heavy lifting.
    output_config: { effort: "low" },
    system: [
      // The persona prompt is identical for every turn of a rehearsal, so cache it.
      { type: "text", text: personaSystemPrompt(profile, scenario), cache_control: { type: "ephemeral" } },
    ],
    messages: toMessages(turns),
  });
  if (res.stop_reason === "refusal") throw new RefusedError("persona reply refused");
  const text = res.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join(" ")
    .replace(/\*[^*]+\*/g, "") // drop any *stage directions*
    .replace(/\s+/g, " ")
    .trim();
  if (!text) throw new Error("empty persona reply");
  return text;
}

/** The LLM half of the coach report (the metrics half is deterministic). */
export async function coachAnalysis(
  profile: Profile,
  scenario: Scenario,
  turns: Turn[],
  metrics: Metrics,
  alignment: Alignment | null,
): Promise<CoachLLM> {
  const res = await getClient().beta.messages.parse({
    model: coachModel(),
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(CoachSchema) },
    system: coachSystemPrompt(),
    messages: [{ role: "user", content: coachUserPrompt(profile, scenario, turns, metrics, alignment) }],
  });
  if (res.stop_reason === "refusal") throw new RefusedError("coach refused");
  if (!res.parsed_output) throw new Error("coach output did not parse");
  return res.parsed_output;
}

/** The LLM half of the date-ready brief: picks spots by id from the pre-filtered candidates. */
export async function briefAnalysis(me: Profile, match: Profile, cands: Candidate[], turns: Turn[]) {
  const res = await getClient().beta.messages.parse({
    model: coachModel(),
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(briefSchema(cands.map((c) => c.spot.id))) },
    system: briefSystemPrompt(),
    messages: [{ role: "user", content: briefUserPrompt(me, match, cands, turns) }],
  });
  if (res.stop_reason === "refusal") throw new RefusedError("brief refused");
  if (!res.parsed_output) throw new Error("brief output did not parse");
  return res.parsed_output;
}
