// Anti-dependency cap: practice sessions per match, cleared when the 72-hour window ends.
// Prototype: kept in this browser only. A real deployment would enforce it on the server.
import type { Profile } from "../../shared/types";

const key = (p: Profile) => `warmup:sessions:${p.id}`;

export function sessionsUsed(p: Profile): number {
  const raw = localStorage.getItem(key(p));
  if (!raw) return 0;
  try {
    const { n, expiresAt } = JSON.parse(raw) as { n: number; expiresAt?: number };
    if (expiresAt && expiresAt < Date.now()) {
      localStorage.removeItem(key(p));
      return 0;
    }
    return n;
  } catch {
    return 0;
  }
}

export function recordSession(p: Profile) {
  localStorage.setItem(key(p), JSON.stringify({ n: sessionsUsed(p) + 1, expiresAt: p.expiresAt }));
}

/** For rehearsing the pitch: clears every session count in this browser. */
export function resetAllSessions() {
  Object.keys(localStorage)
    .filter((k) => k.startsWith("warmup:sessions:"))
    .forEach((k) => localStorage.removeItem(k));
}

/** The 72-hour window ended: the session count for this match is deleted too. */
export function forgetSessions(p: Profile) {
  localStorage.removeItem(key(p));
}
