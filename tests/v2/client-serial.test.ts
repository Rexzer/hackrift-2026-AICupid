// The public Vercel demo keeps its data in one copy of the function's memory, so the web client sends
// its calls one at a time there (10 Dec). No AI calls, no server: fetch is faked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AICupidClient, ApiError } from "../../shared/v2/client.js";

/** A fake fetch that answers after `ms` and records the most requests in flight at once. */
function fakeFetch(ms: number, fail?: (url: string) => boolean) {
  let inFlight = 0;
  const seen = { max: 0, order: [] as string[] };
  const fn = (async (url: string) => {
    inFlight++;
    seen.max = Math.max(seen.max, inFlight);
    await new Promise((r) => setTimeout(r, ms));
    inFlight--;
    seen.order.push(String(url));
    const bad = fail?.(String(url));
    return new Response(JSON.stringify(bad ? { error: "unauthorized" } : { ok: true }), { status: bad ? 401 : 200 });
  }) as unknown as typeof fetch;
  return { fn, seen };
}

async function withFetch<T>(f: typeof fetch, body: () => Promise<T>): Promise<T> {
  const real = globalThis.fetch;
  globalThis.fetch = f;
  try {
    return await body();
  } finally {
    globalThis.fetch = real;
  }
}

test("serial: calls go one at a time, in the order they were made", async () => {
  const { fn, seen } = fakeFetch(20);
  const c = new AICupidClient("http://x", "t");
  c.serial = true;
  await withFetch(fn, () => Promise.all([c.me(), c.health(), c.receipt()]));
  assert.equal(seen.max, 1);
  assert.deepEqual(seen.order.map((u) => u.replace("http://x/api/v2", "")), ["/me", "/health", "/me/consent"]);
});

test("serial: a failed call doesn't block the ones after it", async () => {
  const { fn, seen } = fakeFetch(10, (u) => u.endsWith("/me"));
  const c = new AICupidClient("http://x", "t");
  c.serial = true;
  const [me, health] = await withFetch(fn, () => Promise.allSettled([c.me(), c.health()]));
  assert.equal(me.status, "rejected");
  assert.ok(me.status === "rejected" && me.reason instanceof ApiError && me.reason.status === 401);
  assert.equal(health.status, "fulfilled");
  assert.equal(seen.max, 1);
});

test("not serial (the long-running host): calls still run together", async () => {
  const { fn, seen } = fakeFetch(20);
  const c = new AICupidClient("http://x", "t");
  await withFetch(fn, () => Promise.all([c.me(), c.health(), c.receipt()]));
  assert.equal(seen.max, 3);
});
