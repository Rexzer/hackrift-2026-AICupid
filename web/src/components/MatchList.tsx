// The match card(s): a mock FirstDate-style match with its 72-hour window.
import type { Profile } from "../../../shared/types";
import { SESSION_CAP } from "../../../shared/types";
import { hoursLeft } from "../../../shared/consent";
import { resetAllSessions, sessionsUsed } from "../sessions";

export function WindowPill({ p }: { p: Profile }) {
  const h = hoursLeft(p);
  const urgent = h < 24;
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${urgent ? "bg-ember text-white" : "bg-paper-2 text-ink"}`}>
      {h <= 0 ? "Window closed" : `${Math.floor(h)}h left to decide`}
    </span>
  );
}

export default function MatchList({ matches, onPick }: { matches: Profile[]; onPick: (p: Profile) => void }) {
  return (
    <div className="mx-auto max-w-4xl px-5 py-8 md:py-12">
      <h1 className="font-display text-4xl md:text-5xl">You have a match. Warm up first.</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink-soft">
        FirstDate gives you one match and 72 hours to decide. Practise the first conversation with a simulation built only
        from what your match chose to share, then get coached and a date-ready brief.
      </p>
      <p className="mt-2 text-sm text-ink-soft">Demo: three sample matches show the different consent states. On FirstDate you'd have one.</p>

      <ul className="mt-8 space-y-3">
        {matches.map((p) => {
          const used = sessionsUsed(p);
          return (
            <li key={p.id}>
              <button
                onClick={() => onPick(p)}
                className="group flex w-full items-center gap-5 rounded-3xl border border-line bg-paper p-5 text-left transition hover:border-ink hover:bg-white/40"
              >
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-night font-display text-3xl text-paper">
                  {p.firstName.charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <span className="font-display text-2xl">
                      {p.firstName}, {p.age}
                    </span>
                    {p.alias && <span className="text-ink-soft">@{p.alias}</span>}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-semibold">
                    <WindowPill p={p} />
                    {p.verified.singpass && <span className="rounded-full bg-moss-soft px-2.5 py-1 text-moss">Singpass verified</span>}
                    {hoursLeft(p) <= 0 ? (
                      <span className="rounded-full bg-ink px-2.5 py-1 text-paper">Shared details deleted</span>
                    ) : (
                      <span className={`rounded-full px-2.5 py-1 ${p.practicePass ? "bg-ember-soft text-ember" : "bg-paper-2 text-ink-soft"}`}>
                        {p.practicePass ? `Shared ${p.shared.length} details for practice` : "Hasn't opted in to practice"}
                      </span>
                    )}
                    {p.source === "private" && <span className="rounded-full bg-ink px-2.5 py-1 text-paper">Team test profile</span>}
                  </div>
                </div>
                <div className="hidden text-right sm:block">
                  <div className="text-lg font-semibold text-ember transition group-hover:translate-x-1">Warm up →</div>
                  <div className="text-sm text-ink-soft">
                    {used}/{SESSION_CAP} sessions used
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
      {matches.length === 0 && <p className="mt-8 text-ink-soft">No matches found. Is the API server running?</p>}

      <p className="mt-10 text-sm text-ink-soft">
        Prototype for HackRift 2026. The match cards are mock data in a FirstDate-style format, not the real service.{" "}
        <button
          className="underline underline-offset-4"
          onClick={() => {
            resetAllSessions();
            location.reload();
          }}
        >
          Reset demo
        </button>
      </p>
    </div>
  );
}
