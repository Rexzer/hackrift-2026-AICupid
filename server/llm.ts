// AI access: Claude (Anthropic) or Gemini (Google). Keys never leave the server [R9.1].
// The provider is picked from AI_PROVIDER, or from whichever key is set (Anthropic first).
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Profile, Scenario, Turn } from "../shared/types.js";
import { personaSystemPrompt, toMessages } from "./persona.js";
import { CoachSchema, coachSystemPrompt, coachUserPrompt, type CoachLLM } from "./coach.js";
import type { Alignment, Metrics } from "../shared/types.js";
import { briefSchema, briefSystemPrompt, briefUserPrompt, type Candidate } from "./brief.js";

export type Provider = "anthropic" | "gemini";

const hasAnthropicKey = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
const geminiKey = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

/** Which AI service to call. AI_PROVIDER=gemini|anthropic overrides the auto-detection. */
export function aiProvider(): Provider {
  const forced = process.env.AI_PROVIDER?.toLowerCase();
  if (forced === "gemini" || forced === "anthropic") return forced;
  return !hasAnthropicKey() && geminiKey() ? "gemini" : "anthropic";
}

const DEFAULT_MODEL: Record<Provider, string> = { anthropic: "claude-opus-5-5", gemini: "gemini-3.8-flash" };
export const personaModel = () => process.env.PERSONA_MODEL || DEFAULT_MODEL[aiProvider()];
export const coachModel = () => process.env.COACH_MODEL || DEFAULT_MODEL[aiProvider()];

/** live = call the AI; demo = scripted fallback. AI_MODE overrides the auto-detection. */
export function aiMode(): "live" | "demo" {
  const forced = process.env.AI_MODE?.toLowerCase();
  if (forced === "demo" || forced === "live") return forced;
  return (aiProvider() === "gemini" ? Boolean(geminiKey()) : hasAnthropicKey()) ? "live" : "demo";
}

/** A spoken reply that takes longer than this is replaced by a demo reply (the coach and brief keep the longer client timeout). */
const PERSONA_TIMEOUT_MS = 10_000;

let client: Anthropic | null = null;
export function getClient(): Anthropic {
  // Short timeout and one retry: in a live demo a fast fallback beats a long hang.
  client ??= new Anthropic({ timeout: 30_000, maxRetries: 1 });
  return client;
}

export class RefusedError extends Error {}

// ---------- Gemini ----------

let gemini: GoogleGenAI | null = null;
function getGemini(): GoogleGenAI {
  // Same idea as the Claude client: short timeout, one retry, then the caller falls back to demo.
  gemini ??= new GoogleGenAI({ apiKey: geminiKey(), httpOptions: { timeout: 30_000, retryOptions: { attempts: 2 } } });
  return gemini;
}

/**
 * One Gemini call. Messages use the same user/assistant turns as the Claude path; Gemini calls
 * the assistant role "model". With a schema, Gemini returns JSON that we validate with zod.
 */
async function geminiGenerate(opts: {
  model: string;
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  thinking: ThinkingLevel;
  maxOutputTokens: number;
  schema?: z.ZodType;
  /** Live spoken reply: give up after 10 s with no retry, so the caller falls back to a demo reply quickly. */
  fast?: boolean;
}): Promise<string> {
  const res = await getGemini().models.generateContent({
    model: opts.model,
    contents: opts.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
    config: {
      systemInstruction: opts.system,
      maxOutputTokens: opts.maxOutputTokens,
      ...(opts.fast ? { httpOptions: { timeout: PERSONA_TIMEOUT_MS, retryOptions: { attempts: 1 } } } : {}),
      thinkingConfig: { thinkingLevel: opts.thinking },
      ...(opts.schema ? { responseMimeType: "application/json", responseJsonSchema: z.toJSONSchema(opts.schema) } : {}),
    },
  });
  const text = res.text?.trim();
  if (!text) {
    const finish = res.candidates?.[0]?.finishReason;
    if (res.promptFeedback?.blockReason || finish === "SAFETY" || finish === "PROHIBITED_CONTENT") {
      throw new RefusedError(`Gemini blocked the reply (${res.promptFeedback?.blockReason ?? finish})`);
    }
    throw new Error(`empty Gemini reply (${finish ?? "no candidates"})`);
  }
  return text;
}

/** Strip stage directions and extra whitespace from a spoken persona reply. */
function cleanSpoken(text: string): string {
  return text
    .replace(/\*[^*]+\*/g, "") // drop any *stage directions*
    .replace(/\s+/g, " ")
    .trim();
}

/** One short spoken reply from the persona. */
export async function personaReply(profile: Profile, scenario: Scenario, turns: Turn[]): Promise<string> {
  if (aiProvider() === "gemini") {
    const text = cleanSpoken(
      await geminiGenerate({
        model: personaModel(),
        system: personaSystemPrompt(profile, scenario),
        messages: toMessages(turns),
        // Low thinking keeps replies snappy, like effort "low" on the Claude path.
        thinking: ThinkingLevel.LOW,
        maxOutputTokens: 4000,
        fast: true,
      }),
    );
    if (!text) throw new Error("empty persona reply");
    return text;
  }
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
  }, { timeout: PERSONA_TIMEOUT_MS, maxRetries: 0 });
  if (res.stop_reason === "refusal") throw new RefusedError("persona reply refused");
  const text = cleanSpoken(
    res.content
      .flatMap((b) => (b.type === "text" ? [b.text] : []))
      .join(" "),
  );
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
  if (aiProvider() === "gemini") {
    const json = await geminiGenerate({
      model: coachModel(),
      system: coachSystemPrompt(),
      messages: [{ role: "user", content: coachUserPrompt(profile, scenario, turns, metrics, alignment) }],
      thinking: ThinkingLevel.MEDIUM,
      maxOutputTokens: 16000,
      schema: CoachSchema,
    });
    return CoachSchema.parse(JSON.parse(json));
  }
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
  if (aiProvider() === "gemini") {
    const schema = briefSchema(cands.map((c) => c.spot.id));
    const json = await geminiGenerate({
      model: coachModel(),
      system: briefSystemPrompt(),
      messages: [{ role: "user", content: briefUserPrompt(me, match, cands, turns) }],
      thinking: ThinkingLevel.MEDIUM,
      maxOutputTokens: 16000,
      schema,
    });
    return schema.parse(JSON.parse(json));
  }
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
