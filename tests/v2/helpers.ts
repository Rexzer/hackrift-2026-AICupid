// Test harness: the v2 router on a random port, an in-memory database, a test clock and a fake
// model. Nothing here calls a real AI provider.
import express from "express";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import type { FieldInput } from "../../shared/v2/types.js";
import { HOUR, TestClock } from "../../server/v2/clock.js";
import { Store } from "../../server/v2/db.js";
import { Budget, FakeProvider, type CoachProvider } from "../../server/v2/providers.js";
import type { SamplePerson } from "../../shared/v2/samples.js";
import { createV2 } from "../../server/v2/routes.js";

export const CANARY_B_PRIVATE = "CANARYBPRIVATE7f3a";
export const CANARY_B_UNSHARED = "CANARYBINTEREST7f3a";
export const CANARY_A_PRIVATE = "CANARYAPRIVATE7f3a";

/** B: an invented sample person. Two canary values that must never reach any prompt. */
export const B_FIELDS: FieldInput[] = [
  { kind: "occupation", value: "UX designer", partnerPractice: true, mutualBrief: false },
  { kind: "interest", value: "bouldering", partnerPractice: true, mutualBrief: true },
  { kind: "interest", value: "film photography", partnerPractice: true, mutualBrief: true },
  { kind: "enjoys", value: "design", partnerPractice: true, mutualBrief: true },
  { kind: "enjoys", value: "old Singapore buildings", partnerPractice: true, mutualBrief: false },
  { kind: "avoids", value: "salary", partnerPractice: true, mutualBrief: false },
  { kind: "avoids", value: "exes", partnerPractice: true, mutualBrief: false },
  { kind: "style", value: "Listens a lot at first, opens up once comfortable.", partnerPractice: true, mutualBrief: false },
  { kind: "area", value: "Tiong Bahru", partnerPractice: false, mutualBrief: false },
  { kind: "interest", value: CANARY_B_UNSHARED, partnerPractice: false, mutualBrief: false },
  { kind: "bio", value: CANARY_B_PRIVATE, partnerPractice: false, mutualBrief: false },
];

export const A_FIELDS: FieldInput[] = [
  { kind: "interest", value: "hiking", partnerPractice: true, mutualBrief: true },
  { kind: "bio", value: CANARY_A_PRIVATE, partnerPractice: false, mutualBrief: false },
];

export interface Res<T = any> {
  status: number;
  body: T;
}

export async function harness(
  opts: {
    provider?: FakeProvider | null;
    coach?: CoachProvider | null;
    deadlineMs?: number;
    maxCalls?: number;
    samples?: SamplePerson[];
    /** A budget kept in the store (J5), instead of the in-memory one. */
    budget?: (store: Store, clock: TestClock) => Budget;
    /** Creating a pair needs this key (J5). `seed()` doesn't send it. */
    pairKey?: string;
    /** Live replies per practice before they turn scripted (the demo budget). */
    liveRepliesPerPractice?: number;
    /** Money held per call while it runs (the spend cap). */
    reserveUsd?: { partner: number; coach: number };
  } = {},
) {
  const clock = new TestClock();
  const store = new Store(":memory:");
  const provider = opts.provider === undefined ? new FakeProvider() : opts.provider;
  const v2 = createV2({
    store,
    clock,
    provider,
    budget: opts.budget ? opts.budget(store, clock) : new Budget(opts.maxCalls ?? 1000),
    deadlineMs: opts.deadlineMs ?? 2000,
    sessionCap: 3,
    turnCap: 40,
    liveRepliesPerPractice: opts.liveRepliesPerPractice,
    reserveUsd: opts.reserveUsd,
    coach: opts.coach ?? null,
  }, { samples: opts.samples, pairKey: opts.pairKey });
  const app = express();
  app.use(express.json());
  app.use("/api/v2", v2.router);
  const server = await new Promise<import("node:http").Server>((r) => {
    const s = app.listen(0, () => r(s));
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v2`;

  const call = async <T = any>(method: string, path: string, token?: string, body?: unknown): Promise<Res<T>> => {
    const r = await fetch(base + path, {
      method,
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await r.text();
    return { status: r.status, body: text ? JSON.parse(text) : null };
  };

  /** Pair created by A, invite claimed by B, both set fields, B grants consent. */
  const seed = async (o: { grant?: boolean; scheduledInHours?: number } = {}) => {
    const created = await call("POST", "/pairs", undefined, {
      scheduledAt: clock.now() + (o.scheduledInHours ?? 48) * HOUR,
      displayName: "Jun",
      partnerName: "Mei Lin",
      adult: true,
    });
    if (created.status !== 201) throw new Error(`create failed: ${JSON.stringify(created.body)}`);
    const claimed = await call("POST", "/invites/claim", undefined, { invite: created.body.invite, adult: true });
    const A = created.body.token as string;
    const B = claimed.body.token as string;
    await call("PUT", "/me/fields", A, { fields: A_FIELDS });
    await call("PUT", "/me/fields", B, { fields: B_FIELDS });
    if (o.grant !== false) await call("POST", "/me/consent", B);
    return { A, B, pairId: created.body.pairId as string, invite: created.body.invite as string };
  };

  const startSession = (token: string, mode: "generic" | "personalised", extra: Record<string, unknown> = {}) =>
    call("POST", "/sessions", token, { scenario: "boundaries", scene: "cafe", mode, ...extra });

  const say = (token: string, sessionId: string, text: string, extra: Record<string, unknown> = {}) =>
    call("POST", `/sessions/${sessionId}/turns`, token, { utteranceId: randomUUID(), text, ...extra });

  const close = () =>
    new Promise<void>((r) => {
      server.closeAllConnections?.();
      server.close(() => r());
      v2.stop();
      store.close();
    });

  return { clock, store, provider, v2, call, seed, startSession, say, close, base };
}
