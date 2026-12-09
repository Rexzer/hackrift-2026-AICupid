// Model providers for v2. Live calls happen only when AI_MODE=live is set on purpose (DESIGN.md §8).
// Without a provider the turn pipeline uses scripted replies, so dev and tests cost nothing.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { Alignment, Metrics, Profile, Scenario, Turn } from "../../shared/types.js";
import { CoachSchema, coachSystemPrompt, coachUserPrompt, type CoachLLM } from "../coach.js";

export interface ProviderRequest {
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
}

/** Token use of one model call. The three input counts don't overlap, and each has its own price. */
export interface Usage {
  /** Input at the full price (not read from or written to the cache). */
  tokensIn: number;
  cacheRead: number;
  cacheWrite: number;
  tokensOut: number;
}

const usageOf = (u: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }): Usage => ({
  tokensIn: u.input_tokens,
  cacheRead: u.cache_read_input_tokens ?? 0,
  cacheWrite: u.cache_creation_input_tokens ?? 0,
  tokensOut: u.output_tokens,
});

export interface ProviderReply extends Usage {
  reply: string;
  citedFieldIds: string[];
}

export interface LlmProvider {
  readonly name: string;
  readonly model: string;
  generate(req: ProviderRequest, signal?: AbortSignal): Promise<ProviderReply>;
}

export class BudgetExceededError extends Error {}

/** Where a budget keeps its counts so they survive a restart (the Store). */
export interface BudgetLedger {
  aiCallsOn(day: string): number;
  aiCallsForPair(pairId: string): number;
  addAiCall(day: string, pairId: string | undefined): void;
}

/** A Singapore day (UTC+8), like the stats and `safety:report --since`. */
export const sgDay = (now: number) => new Date(now + 8 * 3_600_000).toISOString().slice(0, 10);

/**
 * Caps live model calls: past a cap the pipeline falls back to scripted replies.
 * - In memory (tests): `maxCalls` for the life of the process.
 * - With a ledger (the server, J5): `maxCalls` per Singapore day, stored in the database so a restart
 *   doesn't refill it, plus `perPair` calls over a pair's whole life, so one pair can't spend it all.
 */
export class Budget {
  used = 0;
  constructor(
    readonly maxCalls: number,
    private readonly opts: { perPair?: number; ledger?: BudgetLedger; now?: () => number } = {},
  ) {}
  take(pairId?: string): void {
    const { ledger, perPair, now = Date.now } = this.opts;
    if (!ledger) {
      if (this.used >= this.maxCalls) throw new BudgetExceededError("AI call budget used up");
      this.used++;
      return;
    }
    const day = sgDay(now());
    if (ledger.aiCallsOn(day) >= this.maxCalls) throw new BudgetExceededError("AI call budget used up for today");
    if (pairId && perPair !== undefined && ledger.aiCallsForPair(pairId) >= perPair) throw new BudgetExceededError("AI call cap reached for this pair");
    ledger.addAiCall(day, pairId);
  }
  get left(): number {
    const { ledger, now = Date.now } = this.opts;
    return Math.max(0, this.maxCalls - (ledger ? ledger.aiCallsOn(sgDay(now())) : this.used));
  }
}

// ---------- Anthropic ----------

export const ReplySchema = z.object({
  reply: z.string().describe("What you say next: one to three short spoken sentences."),
  citedFieldIds: z
    .array(z.string())
    .describe("Ids (like F2) of the shared details this reply relies on. Empty if it relies on none."),
});

export type Effort = "low" | "medium" | "high";

export class AnthropicProvider implements LlmProvider {
  readonly name = "anthropic";
  private client: Anthropic;
  constructor(
    readonly model: string,
    readonly effort: Effort = "medium",
  ) {
    // No SDK retries: a retry would resend the other person's details without our consent check
    // (DESIGN.md §5.2). The service decides about retrying, after checking consent again.
    this.client = new Anthropic({ timeout: 20_000, maxRetries: 0 });
  }
  async generate(req: ProviderRequest, signal?: AbortSignal): Promise<ProviderReply> {
    const res = await this.client.beta.messages.parse(
      {
        model: this.model,
        max_tokens: 1000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: this.effort, format: betaZodOutputFormat(ReplySchema) },
        // Identical for every turn of a session, so cache it.
        system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
        messages: req.messages,
      },
      { signal },
    );
    if (res.stop_reason === "refusal") throw new Error("model refused");
    if (!res.parsed_output) throw new Error("reply did not parse");
    return { reply: res.parsed_output.reply, citedFieldIds: res.parsed_output.citedFieldIds, ...usageOf(res.usage) };
  }
}

// ---------- Coach ----------

export interface CoachInput {
  profile: Profile;
  scenario: Scenario;
  turns: Turn[];
  metrics: Metrics;
  alignment: Alignment | null;
}

/** The LLM half of the coach report. The metrics half is deterministic and always computed. */
export interface CoachProvider {
  readonly model: string;
  analyse(input: CoachInput, signal?: AbortSignal): Promise<{ llm: CoachLLM; usage: Usage }>;
}

export class AnthropicCoach implements CoachProvider {
  private client: Anthropic;
  constructor(readonly model: string) {
    // No SDK retries, for the same reason as the partner: the prompt holds the other person's details.
    this.client = new Anthropic({ timeout: 45_000, maxRetries: 0 });
  }
  async analyse(i: CoachInput, signal?: AbortSignal): Promise<{ llm: CoachLLM; usage: Usage }> {
    const res = await this.client.beta.messages.parse(
      {
        model: this.model,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium", format: betaZodOutputFormat(CoachSchema) },
        system: coachSystemPrompt(),
        messages: [{ role: "user", content: coachUserPrompt(i.profile, i.scenario, i.turns, i.metrics, i.alignment) }],
      },
      { signal },
    );
    if (res.stop_reason === "refusal") throw new Error("coach refused");
    if (!res.parsed_output) throw new Error("coach output did not parse");
    return { llm: res.parsed_output, usage: usageOf(res.usage) };
  }
}

/** Test coach: records every input, returns a fixed analysis or throws. */
export class FakeCoach implements CoachProvider {
  readonly model = "fake-coach";
  readonly calls: CoachInput[] = [];
  constructor(private out: () => CoachLLM | Error) {}
  async analyse(i: CoachInput): Promise<{ llm: CoachLLM; usage: Usage }> {
    this.calls.push(i);
    const o = this.out();
    if (o instanceof Error) throw o;
    return { llm: o, usage: { tokensIn: 3000, cacheRead: 0, cacheWrite: 0, tokensOut: 800 } };
  }
}

// ---------- Fake (tests) ----------

type Responder = (req: ProviderRequest, call: number) => Omit<ProviderReply, keyof Usage> | Error;

/** Test provider: scripted outputs, records every prompt, and can be paused mid-call. */
export class FakeProvider implements LlmProvider {
  readonly name = "fake";
  readonly model = "fake-model";
  readonly calls: ProviderRequest[] = [];
  private gate: Promise<void> | null = null;
  private release: (() => void) | null = null;

  constructor(private responder: Responder = () => ({ reply: "That's nice. What about you?", citedFieldIds: [] })) {}

  setResponder(r: Responder) {
    this.responder = r;
  }

  /** Every call from now on waits until resume() is called. */
  pause() {
    this.gate = new Promise((r) => (this.release = r));
  }
  resume() {
    this.release?.();
    this.gate = null;
    this.release = null;
  }

  /** Resolves once at least n calls have started. */
  async waitForCalls(n: number, timeoutMs = 2000): Promise<void> {
    const end = Date.now() + timeoutMs;
    while (this.calls.length < n) {
      if (Date.now() > end) throw new Error(`expected ${n} provider calls, saw ${this.calls.length}`);
      await new Promise((r) => setTimeout(r, 5));
    }
  }

  /** Every string the provider has ever been sent. */
  get everything(): string {
    return this.calls.map((c) => [c.system, ...c.messages.map((m) => m.content)].join("\n")).join("\n");
  }

  async generate(req: ProviderRequest): Promise<ProviderReply> {
    const call = this.calls.length;
    this.calls.push(structuredClone(req));
    if (this.gate) await this.gate;
    const out = this.responder(req, call);
    if (out instanceof Error) throw out;
    return { ...out, tokensIn: 100, cacheRead: 0, cacheWrite: 0, tokensOut: 20 };
  }
}
