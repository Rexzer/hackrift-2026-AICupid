// Typed client for API v2, for the voice UI (and scripts). Works in the browser and in Node 22+.
// Usage:
//   const api = new AICupidClient("", token);           // same origin in the web app
//   const s = await api.startSession({ scenario: "short_answers", scene: "cafe", mode: "personalised" });
//   const t = await api.say(s.sessionId, "Hi! How was your week?");
import type {
  AvatarChoice,
  ApiErrorBody,
  BriefResponse,
  ClaimResponse,
  ConsentReceipt,
  CreatePairResponse,
  FieldInput,
  FieldOut,
  MeResponse,
  ScenarioId,
  SceneId,
  SessionMode,
  SessionResponse,
  TurnResponse,
  V2Health,
} from "./types.js";
import type { SamplePerson } from "./samples.js";
import type { CoachReport, ScenarioCheck } from "../types.js";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(`${status} ${body.error}`);
  }
  /** True when the server says: personalised practice stopped, carry on in generic mode. */
  get switchToGeneric(): boolean {
    return this.body.error === "consent_unavailable";
  }
}

/** The client gives up on a reply after this long and asks the server to commit its scripted fallback. */
export const CLIENT_TURN_TIMEOUT_MS = 15_000;

const uuid = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;

export class AICupidClient {
  constructor(
    private base = "",
    public token?: string,
  ) {}

  /**
   * Send one request at a time. The public Vercel demo keeps its data in the memory of one copy of
   * the function, and requests sent together can land on other copies that have never seen the pair
   * (found on 10 Dec: 3 of 3 browser runs lost the login; one at a time, 5 of 5 kept it). Off on the
   * long-running host, so the scenario check can still load while the coach writes.
   */
  serial = false;
  private queue: Promise<unknown> = Promise.resolve();

  private req<T>(method: string, path: string, body?: unknown, signal?: AbortSignal, extra: Record<string, string> = {}): Promise<T> {
    if (!this.serial) return this.send<T>(method, path, body, signal, extra);
    const run = this.queue.then(() => this.send<T>(method, path, body, signal, extra));
    this.queue = run.catch(() => {});
    return run;
  }

  private async send<T>(method: string, path: string, body?: unknown, signal?: AbortSignal, extra: Record<string, string> = {}): Promise<T> {
    const r = await fetch(`${this.base}/api/v2${path}`, {
      method,
      headers: { "Content-Type": "application/json", ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}), ...extra },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
    const text = await r.text();
    const data = text ? JSON.parse(text) : null;
    if (!r.ok) throw new ApiError(r.status, data ?? { error: "server_error" });
    return data as T;
  }

  /**
   * `adult`: the person creating the pair confirmed they are 18 or over.
   * `pairKey`: the team's key, when the server needs one to create pairs (`health().pairKeyRequired`).
   */
  createPair(o: { scheduledAt: number; displayName: string; partnerName: string; adult: true }, pairKey?: string) {
    return this.req<CreatePairResponse>("POST", "/pairs", o, undefined, pairKey ? { "X-Pair-Key": pairKey } : {}).then((r) => ((this.token = r.token), r));
  }
  /** `adult`: the person joining confirmed they are 18 or over. */
  claimInvite(invite: string, adult: true) {
    return this.req<ClaimResponse>("POST", "/invites/claim", { invite, adult }).then((r) => ((this.token = r.token), r));
  }
  me() {
    return this.req<MeResponse>("GET", "/me");
  }
  /** Corrects your own first name (the other person's phone shows it on its next refresh). */
  setName(displayName: string) {
    return this.req<{ displayName: string }>("PUT", "/me/name", { displayName });
  }
  setAvatar(avatar: AvatarChoice | null) {
    return this.req<{ avatar: AvatarChoice | null }>("PUT", "/me/avatar", { avatar });
  }
  fields() {
    return this.req<{ fields: FieldOut[] }>("GET", "/me/fields");
  }
  setFields(fields: FieldInput[]) {
    return this.req<ConsentReceipt>("PUT", "/me/fields", { fields });
  }
  receipt() {
    return this.req<ConsentReceipt>("GET", "/me/consent");
  }
  grant() {
    return this.req<ConsentReceipt>("POST", "/me/consent");
  }
  revoke() {
    return this.req<ConsentReceipt>("POST", "/me/consent/revoke");
  }
  /** Deletes the whole pair, for both people, now. */
  closePair() {
    return this.req<{ closed: true }>("POST", "/pair/close", { confirm: true });
  }
  decline() {
    return this.req<ConsentReceipt>("POST", "/me/consent/decline");
  }
  startSession(o: { scenario: ScenarioId; scene: SceneId; mode: SessionMode; replaces?: string }) {
    return this.req<SessionResponse>("POST", "/sessions", o);
  }
  endSession(sessionId: string) {
    return this.req<{ ended: boolean; refunded: boolean }>("POST", `/sessions/${sessionId}/end`);
  }
  /** Coaching on a finished session, from the server's own transcript. Ends the session if still open. */
  /** Talking points you and your date both marked that match. */
  brief() {
    return this.req<BriefResponse>("GET", "/pair/brief");
  }
  /** The rules-only scenario check, at once, while the coach writes the report. */
  quickCheck(sessionId: string) {
    return this.req<ScenarioCheck>("GET", `/sessions/${sessionId}/check`);
  }
  coach(sessionId: string, fidelity: number[] = []) {
    return this.req<CoachReport>("POST", `/sessions/${sessionId}/coach`, { fidelity: fidelity.length ? fidelity : undefined });
  }
  health() {
    return this.req<V2Health>("GET", "/health");
  }
  samples() {
    return this.req<{ people: SamplePerson[] }>("GET", "/samples");
  }

  /**
   * Sends one utterance. Safe to retry: the same utteranceId never produces two replies.
   * If the reply takes longer than 15 s, asks the server to commit its scripted fallback instead.
   * Throws ApiError with switchToGeneric = true when consent stopped (start a generic session with
   * `replaces: sessionId`; it doesn't cost a session).
   */
  async say(sessionId: string, text: string, utteranceId = uuid()): Promise<TurnResponse> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), CLIENT_TURN_TIMEOUT_MS);
    try {
      return await this.req<TurnResponse>("POST", `/sessions/${sessionId}/turns`, { utteranceId, text }, ctl.signal);
    } catch (err) {
      if ((err as Error).name !== "AbortError") throw err;
      return this.req<TurnResponse>("POST", `/sessions/${sessionId}/turns`, { utteranceId, text, fallback: true });
    } finally {
      clearTimeout(timer);
    }
  }
}
