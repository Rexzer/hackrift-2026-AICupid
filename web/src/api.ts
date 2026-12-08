import type { CoachReport, DateBrief, Profile, Scenario, Turn } from "../../shared/types";

export interface Health {
  mode: "live" | "demo";
  personaModel: string;
  coachModel: string;
}
export interface ChatResult {
  reply: string;
  source: "live" | "demo" | "demo-fallback";
  ms: number;
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}
const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const getHealth = () => fetch("/api/health").then((r) => json<Health>(r));
export const getMe = () => fetch("/api/me").then((r) => json<Profile>(r));
export const getMatches = () => fetch("/api/matches").then((r) => json<Profile[]>(r));
/** A reply slower than this is not worth waiting for: the caller shows a demo reply instead. */
const CHAT_TIMEOUT_MS = 15_000;
export const sendChat = async (profile: Profile, scenario: Scenario, turns: Turn[]): Promise<ChatResult> => {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), CHAT_TIMEOUT_MS);
  try {
    const r = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile, scenario, turns }),
      signal: ctl.signal,
    });
    if (r.status === 429) throw new Error("rate-limited");
    return await json<ChatResult>(r);
  } catch (err) {
    // Too slow (or rate limited): ask the server for its scripted reply so the date carries on.
    const slow = (err as Error).name === "AbortError" || (err as Error).message === "rate-limited";
    if (!slow) throw err;
    return post("/api/chat", { profile, scenario, turns, forceDemo: true }).then((r) => json<ChatResult>(r));
  } finally {
    clearTimeout(timer);
  }
};
export const getCoach = (profile: Profile, scenario: Scenario, turns: Turn[], fidelity: number[]) =>
  post("/api/coach", { profile, scenario, turns, fidelity: fidelity.length ? fidelity : undefined }).then((r) =>
    json<CoachReport>(r),
  );
export const getBrief = (me: Profile, match: Profile, turns: Turn[]) =>
  post("/api/brief", { me, match, turns }).then((r) => json<DateBrief>(r));
