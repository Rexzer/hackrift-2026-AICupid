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
  /** The model that ran the call, as the API reported it (a server-side fallback can differ from the one asked for). */
  model?: string;
}

const usageOf = (res: {
  model: string;
  usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };
}): Usage => ({
  tokensIn: res.usage.input_tokens,
  cacheRead: res.usage.cache_read_input_tokens ?? 0,
  cacheWrite: res.usage.cache_creation_input_tokens ?? 0,
  tokensOut: res.usage.output_tokens,
  model: res.model,
});

/**
 * A billed call whose output can't be used (a refusal, or structured output cut short or malformed).
 * Carries the usage, so the call still counts towards the spend cap and the stats.
 */
export class UnusableReplyError extends Error {
  constructor(
    message: string,
    readonly usage: Usage,
  ) {
    super(message);
  }
}

/** The structured output of a response, or UnusableReplyError with the response's usage. */
function structured<T>(res: Anthropic.Beta.BetaMessage, schema: z.ZodType<T>, what: string): { data: T; usage: Usage } {
  const usage = usageOf(res);
  if (res.stop_reason === "refusal") throw new UnusableReplyError(`${what} refused`, usage);
  const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  let parsed: ReturnType<typeof schema.safeParse> | null = null;
  try {
    parsed = schema.safeParse(JSON.parse(text));
  } catch {
    parsed = null;
  }
  if (!parsed?.success) throw new UnusableReplyError(`${what} output did not parse`, usage);
  return { data: parsed.data, usage };
}

/** Output caps per call, also used to reserve each call's most it can cost before it is sent. */
export const PARTNER_MAX_TOKENS = 1000;
export const COACH_MAX_TOKENS = 16000;

export interface ProviderReply extends Usage {
  reply: string;
  citedFieldIds: string[];
}

export interface LlmProvider {
  readonly name: string;
  readonly model: string;
  generate(req: ProviderRequest, signal?: AbortSignal): Promise<ProviderReply>;
}

/** Which cap stopped a live call: the whole server's for today (calls or dollars), or one pair's. */
export type BudgetLimit = "today" | "pair";

export class BudgetExceededError extends Error {
  constructor(
    readonly limit: BudgetLimit,
    message: string,
  ) {
    super(message);
  }
}

/** What the health check shows about the budget: enough to say why replies went scripted. */
export interface BudgetStatus {
  /** "used_up" = no more live calls today; replies and coaching are scripted until midnight (SGT). */
  state: "ok" | "used_up";
  callsLeft: number;
  /** The daily dollar cap and today's spend so far, when a cap is set. */
  capUsd: number | null;
  spentUsd: number | null;
}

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
    private readonly opts: {
      perPair?: number;
      ledger?: BudgetLedger;
      now?: () => number;
      /**
       * A dollar cap per Singapore day, checked before every call against what the day's recorded
       * calls have cost plus what calls in flight hold (see take).
       */
      spend?: {
        capUsd: number;
        spentOn: (day: string) => number;
        /** The smallest hold a call takes: once less than this is left, no call fits, so status says "used_up". */
        minReserveUsd?: number;
      };
    } = {},
  ) {}
  /** Dollars held for calls in flight: each call reserves the most it can cost until it settles. */
  private reserved = 0;
  /**
   * Lets one live call through, or throws BudgetExceededError. With a dollar cap, `reserveUsd` (the
   * most the call can cost) is held until the returned `release` is called, after the call's real cost
   * is recorded. So calls running at the same time can't all pass against the same remaining money,
   * and the day stays under the cap as long as no call costs more than it reserved.
   */
  take(pairId?: string, reserveUsd = 0): () => void {
    const { ledger, perPair, spend, now = Date.now } = this.opts;
    const day = sgDay(now());
    if (spend) {
      const committed = spend.spentOn(day) + this.reserved;
      if (committed >= spend.capUsd || committed + reserveUsd > spend.capUsd) throw new BudgetExceededError("today", "AI spend cap reached for today");
    }
    if (!ledger) {
      if (this.used >= this.maxCalls) throw new BudgetExceededError("today", "AI call budget used up");
      this.used++;
    } else {
      if (ledger.aiCallsOn(day) >= this.maxCalls) throw new BudgetExceededError("today", "AI call budget used up for today");
      if (pairId && perPair !== undefined && ledger.aiCallsForPair(pairId) >= perPair) throw new BudgetExceededError("pair", "AI call cap reached for this pair");
      ledger.addAiCall(day, pairId);
    }
    if (!spend || reserveUsd <= 0) return () => {};
    this.reserved += reserveUsd;
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      this.reserved = Math.max(0, this.reserved - reserveUsd);
    };
  }
  get left(): number {
    const { ledger, now = Date.now } = this.opts;
    return Math.max(0, this.maxCalls - (ledger ? ledger.aiCallsOn(sgDay(now())) : this.used));
  }
  status(): BudgetStatus {
    const { spend, now = Date.now } = this.opts;
    const spent = spend ? spend.spentOn(sgDay(now())) + this.reserved : null;
    const callsLeft = this.left;
    const usedUp = callsLeft === 0 || (spend !== undefined && (spent! >= spend.capUsd || spent! + (spend.minReserveUsd ?? 0) > spend.capUsd));
    const round = (n: number) => Math.round(n * 10_000) / 10_000;
    return { state: usedUp ? "used_up" : "ok", callsLeft, capUsd: spend ? spend.capUsd : null, spentUsd: spent === null ? null : round(spent) };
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
    // create() rather than parse(): parse() throws on a bad output before we can read what it cost.
    const res = await this.client.beta.messages.create(
      {
        model: this.model,
        max_tokens: PARTNER_MAX_TOKENS,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: this.effort, format: betaZodOutputFormat(ReplySchema) },
        // Identical for every turn of a session, so cache it.
        system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
        messages: req.messages,
      },
      { signal },
    );
    const { data, usage } = structured(res, ReplySchema, "reply");
    return { reply: data.reply, citedFieldIds: data.citedFieldIds, ...usage };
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
    const res = await this.client.beta.messages.create(
      {
        model: this.model,
        max_tokens: COACH_MAX_TOKENS,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium", format: betaZodOutputFormat(CoachSchema) },
        system: coachSystemPrompt(),
        messages: [{ role: "user", content: coachUserPrompt(i.profile, i.scenario, i.turns, i.metrics, i.alignment) }],
      },
      { signal },
    );
    const { data, usage } = structured(res, CoachSchema, "coach");
    return { llm: data, usage };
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

  async generate(req: ProviderRequest, signal?: AbortSignal): Promise<ProviderReply> {
    const call = this.calls.length;
    this.calls.push(structuredClone(req));
    // Like the SDK: a paused call cut off by the deadline rejects, and no usage comes back.
    if (this.gate) {
      await Promise.race([
        this.gate,
        new Promise<never>((_, reject) => signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true })),
      ]);
    }
    const out = this.responder(req, call);
    if (out instanceof Error) throw out;
    return { ...out, tokensIn: 100, cacheRead: 0, cacheWrite: 0, tokensOut: 20 };
  }
}
