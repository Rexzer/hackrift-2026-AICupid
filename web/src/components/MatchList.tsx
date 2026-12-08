// The match card(s): a mock FirstDate-style match with its 72-hour window.
import type { Profile } from "../../../shared/types";
import { SESSION_CAP } from "../../../shared/types";
import { detailCount, hoursLeft } from "../../../shared/consent";
import { resetAllSessions, sessionsUsed } from "../sessions";

export function WindowPill({ p }: { p: Profile }) {
  const h = hoursLeft(p);
  const urgent = h < 24;
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${urgent ? "bg-lilac text-on-lilac" : "bg-fill text-fg"}`}>
      {h <= 0 ? "Window closed" : `${Math.floor(h)}h left to decide`}
    </span>
  );
}

export default function MatchList({
  matches,
  onPick,
  onSignUp,
}: {
  matches: Profile[];
  onPick: (p: Profile) => void;
  /** Opens the sign-up demo: pick your stand-in face and voice. */
  onSignUp: () => void;
}) {
  return (
    <div className="relative mx-auto max-w-3xl px-4 py-12 md:py-16">
      <div className="ag-glow -top-32 left-1/2 -translate-x-1/2" aria-hidden />
      <div className="ag-up relative text-center">
        <div className="ag-eyebrow">AICupid</div>
        <h1 className="ag-headline mt-2 text-[38px] md:text-[56px]">
          You have a match.
          <br />
          <span className="ag-gradient">Warm up first.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-[17px] leading-[1.4] text-muted">
          FirstDate gives you one match and 72 hours to decide. Practise the first conversation with a simulation built only
          from what your match chose to share, then get coached and a date-ready brief.
        </p>
        <p className="mt-3 text-[13px] text-muted">Demo: three sample matches show the different consent states. On FirstDate you'd have one.</p>
        <button onClick={onSignUp} className="ag-link ag-more mt-3 text-[16px]">
          Sign-up demo: pick your stand-in
        </button>
      </div>

      <ul className="relative mt-10 space-y-3">
        {matches.map((p, i) => {
          const used = sessionsUsed(p);
          return (
            <li key={p.id} className="ag-up" style={{ animationDelay: `${90 * (i + 1)}ms` }}>
              <button
                onClick={() => onPick(p)}
                className="group flex w-full items-center gap-4 rounded-[24px] bg-card p-4 text-left transition hover:bg-fill/70 md:gap-5 md:p-5"
              >
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-fill text-2xl font-semibold text-lilac">
                  {p.firstName.charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-xl font-semibold tracking-[-0.02em]">
                      {p.firstName}, {p.age}
                    </span>
                    {p.alias && <span className="text-[15px] text-muted">@{p.alias}</span>}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-semibold">
                    <WindowPill p={p} />
                    {p.verified.singpass && <span className="rounded-full bg-mint/10 px-2.5 py-1 text-mint">Singpass verified</span>}
                    {hoursLeft(p) <= 0 ? (
                      <span className="rounded-full bg-fill px-2.5 py-1 text-muted">Shared details deleted</span>
                    ) : (
                      <span className={`rounded-full px-2.5 py-1 ${p.practicePass ? "bg-lilac/12 text-lilac-soft" : "bg-fill text-muted"}`}>
                        {p.practicePass ? `Shared ${detailCount(p)} details for practice` : "Hasn't opted in to practice"}
                      </span>
                    )}
                    {p.source === "private" && <span className="rounded-full bg-fill px-2.5 py-1 text-fg">Team test profile</span>}
                  </div>
                </div>
                <div className="hidden text-right sm:block">
                  <div className="ag-more text-[16px] font-medium text-link">Warm up</div>
                  <div className="mt-0.5 text-[13px] text-muted">
                    {used}/{SESSION_CAP} sessions used
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
      {matches.length === 0 && <p className="mt-8 text-center text-muted">No matches found. Is the API server running?</p>}

      <p className="relative mt-12 text-center text-[13px] text-muted">
        The match cards are sample data in a FirstDate-style format, not the real service.{" "}
        <button
          className="ag-link"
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
