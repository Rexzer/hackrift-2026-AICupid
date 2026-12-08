// The real app: v2 is mounted, demo mode is the default, and LEGACY_API=0 switches the old,
// client-trusting routes off (DESIGN.md §9.2 test 13).
import { test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";

test("13. app: v2 mounted in demo mode by default; LEGACY_API=0 turns old routes off", async () => {
  // Isolated from the developer's .env: dotenv reads this (missing) file instead, and never overrides
  // a variable that is already set, so AI_MODE stays empty even if .env says live.
  process.env.DOTENV_CONFIG_PATH = "tests/v2/no-such.env";
  process.env.AI_MODE = "";
  process.env.V2_DB_PATH = ":memory:";
  process.env.LEGACY_API = "0";
  delete process.env.VERCEL;
  const { default: app } = await import("../../server/app.js");
  const server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const health = await (await fetch(`${base}/api/v2/health`)).json();
    assert.equal(health.mode, "demo");
    assert.equal(health.provider, "scripted");
    for (const route of ["/api/chat", "/api/coach", "/api/brief"]) {
      const r = await fetch(base + route, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      assert.equal(r.status, 404, route);
    }
    // Malformed JSON: a JSON 400 from the app, not Express's HTML error page.
    const bad = await fetch(`${base}/api/v2/me/fields`, { method: "PUT", headers: { "content-type": "application/json" }, body: '{"fields": [SECRET' });
    assert.equal(bad.status, 400);
    assert.deepEqual(await bad.json(), { error: "bad_request" });

    process.env.LEGACY_API = "1";
    const on = await fetch(`${base}/api/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    assert.equal(on.status, 400); // reachable again (and rejects the empty body)
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
});
