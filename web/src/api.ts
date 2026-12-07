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
export const sendChat = (profile: Profile, scenario: Scenario, turns: Turn[]) =>
  post("/api/chat", { profile, scenario, turns }).then((r) => json<ChatResult>(r));
export const getCoach = (profile: Profile, scenario: Scenario, turns: Turn[], fidelity: number[]) =>
  post("/api/coach", { profile, scenario, turns, fidelity: fidelity.length ? fidelity : undefined }).then((r) =>
    json<CoachReport>(r),
  );
export const getBrief = (me: Profile, match: Profile, turns: Turn[]) =>
  post("/api/brief", { me, match, turns }).then((r) => json<DateBrief>(r));
