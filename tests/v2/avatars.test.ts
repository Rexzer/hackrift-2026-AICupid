// Avatars in v2: each person picks a library avatar and a stock voice for their date's practice. The
// partner's avatar reaches the phone only in personalised practice, never the AI. No AI calls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FakeProvider } from "../../server/v2/providers.js";
import { GENERIC_AVATAR } from "../../server/v2/partner.js";
import { harness } from "./helpers.js";

const MINE = { faceId: "avatar-m2", voice: "calm" } as const;
const HERS = { faceId: "avatar-f3", voice: "bright" } as const;

test("avatars: picking one is saved, shown on /me, and can be cleared", async () => {
  const h = await harness();
  try {
    const { A } = await h.seed();
    assert.equal((await h.call("GET", "/me", A)).body.avatar, null);
    const r = await h.call("PUT", "/me/avatar", A, { avatar: MINE });
    assert.equal(r.status, 200);
    assert.deepEqual((await h.call("GET", "/me", A)).body.avatar, MINE);
    assert.equal((await h.call("PUT", "/me/avatar", A, { avatar: null })).status, 200);
    assert.equal((await h.call("GET", "/me", A)).body.avatar, null);
  } finally {
    await h.close();
  }
});

test("avatars: only library avatars and stock voices", async () => {
  const h = await harness();
  try {
    const { A } = await h.seed();
    for (const avatar of [
      { faceId: "my-photo", voice: "warm" },
      { faceId: "avatar-f1", voice: "sultry" },
      { faceId: "avatar-f1", voice: "warm", url: "https://example.com/me.jpg" },
      "avatar-f1",
    ]) {
      assert.equal((await h.call("PUT", "/me/avatar", A, { avatar })).status, 400, JSON.stringify(avatar));
    }
    assert.equal((await h.call("PUT", "/me/avatar", undefined, { avatar: MINE })).status, 401);
  } finally {
    await h.close();
  }
});

test("avatars: personalised practice shows the date's pick; generic shows the partner's own", async () => {
  const h = await harness();
  try {
    const { A, B } = await h.seed();
    await h.call("PUT", "/me/avatar", A, { avatar: MINE });
    const before = await h.startSession(A, "personalised");
    assert.equal(before.body.avatar, null, "the date hasn't picked one: the silhouette shows");
    await h.call("PUT", "/me/avatar", B, { avatar: HERS });
    const personalised = await h.startSession(A, "personalised");
    assert.deepEqual(personalised.body.avatar, HERS);
    const generic = await h.startSession(A, "generic");
    assert.deepEqual(generic.body.avatar, GENERIC_AVATAR, "never the date's avatar without their details");
  } finally {
    await h.close();
  }
});

test("avatars: without consent there is no personalised practice, so the date's avatar never shows", async () => {
  const h = await harness();
  try {
    const { A, B } = await h.seed({ grant: false });
    await h.call("PUT", "/me/avatar", B, { avatar: HERS });
    assert.equal((await h.startSession(A, "personalised")).status, 403);
    assert.deepEqual((await h.startSession(A, "generic")).body.avatar, GENERIC_AVATAR);
  } finally {
    await h.close();
  }
});

test("avatars: picking one changes no consent and doesn't end the other person's practice", async () => {
  const h = await harness();
  try {
    const { A, B } = await h.seed();
    const s = await h.startSession(A, "personalised");
    const version = (await h.call("GET", "/me/consent", B)).body.version;
    await h.call("PUT", "/me/avatar", B, { avatar: HERS });
    assert.equal((await h.call("GET", "/me/consent", B)).body.version, version);
    assert.equal((await h.say(A, s.body.sessionId, "what do you do on weekends?")).status, 200);
  } finally {
    await h.close();
  }
});

test("avatars: the avatar is never sent to the AI", async () => {
  const provider = new FakeProvider();
  const h = await harness({ provider });
  try {
    const { A, B } = await h.seed();
    await h.call("PUT", "/me/avatar", B, { avatar: HERS });
    const s = await h.startSession(A, "personalised");
    await h.say(A, s.body.sessionId, "what do you do on weekends?");
    assert.ok(provider.calls.length > 0);
    for (const c of provider.calls) {
      const sent = JSON.stringify(c);
      for (const word of [HERS.faceId, "bright", "avatar", "hijab"]) assert.equal(sent.toLowerCase().includes(word), false, word);
    }
  } finally {
    await h.close();
  }
});

test("avatars: each line carries the current avatar, so a change or removal shows mid-practice", async () => {
  const h = await harness();
  try {
    const { A, B } = await h.seed();
    await h.call("PUT", "/me/avatar", B, { avatar: HERS });
    const s = await h.startSession(A, "personalised");
    assert.deepEqual(s.body.avatar, HERS);
    assert.deepEqual((await h.say(A, s.body.sessionId, "what do you do on weekends?")).body.avatar, HERS);
    await h.call("PUT", "/me/avatar", B, { avatar: null });
    assert.equal((await h.say(A, s.body.sessionId, "do you like hiking?")).body.avatar, null, "removed: the silhouette from the next line");
    await h.call("PUT", "/me/avatar", B, { avatar: { faceId: "avatar-f2", voice: "calm" } });
    assert.deepEqual((await h.say(A, s.body.sessionId, "any favourite trails?")).body.avatar, { faceId: "avatar-f2", voice: "calm" });
    const g = await h.startSession(A, "generic");
    assert.deepEqual((await h.say(A, g.body.sessionId, "hi there")).body.avatar, GENERIC_AVATAR);
  } finally {
    await h.close();
  }
});
