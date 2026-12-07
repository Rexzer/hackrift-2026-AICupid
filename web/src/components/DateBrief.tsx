// Date-ready brief: talking points, topics to avoid, and spots that fit both people.
import type { DateBrief as Brief, Profile } from "../../../shared/types";

interface Props {
  me: Profile;
  match: Profile;
  brief: Brief | null;
  error: string | null;
  onBack: () => void;
}

export default function DateBrief({ me, match, brief: b, error, onBack }: Props) {
  if (error) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16 text-center">
        <p className="text-ember">{error}</p>
        <button onClick={onBack} className="mt-6 rounded-xl bg-ink px-5 py-3 font-semibold text-paper">
          Back
        </button>
      </div>
    );
  }
  if (!b) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 px-5 text-center">
        <span className="text-4xl tracking-widest text-ember">
          <span className="thinking-dot">•</span>
          <span className="thinking-dot">•</span>
          <span className="thinking-dot">•</span>
        </span>
        <p className="font-display text-3xl">Putting together your brief…</p>
        <p className="text-ink-soft">Checking what you both shared, dietary needs and budget against local spots.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-5 py-8 md:py-10">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
          Date-ready brief · {me.firstName} &amp; {match.firstName}
        </p>
        <h1 className="mt-2 font-display text-4xl leading-tight md:text-5xl">{b.summary}</h1>
      </header>

      <section>
        <h2 className="font-display text-2xl">Where to go</h2>
        <p className="mt-1 text-ink-soft">From SG Culture Pass programmes and independent local businesses, filtered for both of you.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {b.spots.map(({ spot, why }) => (
            <article key={spot.id} className="flex flex-col rounded-3xl border border-line bg-paper p-5">
              <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
                <span
                  className={`rounded-full px-2.5 py-1 ${spot.kind === "culture-pass" ? "bg-ink text-paper" : "bg-moss-soft text-moss"}`}
                >
                  {spot.kind === "culture-pass" ? "SG Culture Pass" : "Independent local"}
                </span>
                <span className="rounded-full bg-paper-2 px-2.5 py-1">{spot.price}</span>
                {spot.dietary.map((d) => (
                  <span key={d} className="rounded-full bg-paper-2 px-2.5 py-1">
                    {d}
                  </span>
                ))}
                {!spot.verified && <span className="rounded-full bg-ember-soft px-2.5 py-1 text-ember">Sample, verify</span>}
              </div>
              <h3 className="mt-3 font-display text-xl leading-snug">{spot.name}</h3>
              <p className="text-sm text-ink-soft">
                {spot.category} · {spot.area}
              </p>
              <p className="mt-3 flex-1">{why}</p>
              {spot.url && (
                <a href={spot.url} target="_blank" rel="noreferrer" className="mt-3 text-sm font-semibold text-ember underline-offset-4 hover:underline">
                  Details →
                </a>
              )}
            </article>
          ))}
          {b.spots.length === 0 && <p className="text-ink-soft">No spot in the list fits both of you yet.</p>}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl bg-moss-soft p-5 md:p-6">
          <h2 className="font-display text-2xl">Talk about</h2>
          <ul className="mt-3 space-y-2.5">
            {b.talkingPoints.map((t) => (
              <li key={t.topic}>
                <strong>{t.topic}</strong>
                <span className="text-ink-soft"> · {t.why}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl bg-ember-soft p-5 md:p-6">
          <h2 className="font-display text-2xl">Maybe skip</h2>
          <ul className="mt-3 space-y-2.5">
            {b.avoid.map((t) => (
              <li key={t.topic}>
                <strong>{t.topic}</strong>
                <span className="text-ink-soft"> · {t.why}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {b.notes.length > 0 && (
        <ul className="space-y-1.5 rounded-2xl bg-paper-2 p-4 text-[15px]">
          {b.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-4 pb-6">
        <button onClick={onBack} className="rounded-2xl bg-ink px-6 py-3.5 text-lg font-semibold text-paper">
          Back to {match.firstName}
        </button>
        <span className="text-sm text-ink-soft">{b.source === "live" ? "Written by AI from the filtered list" : "Rule-based brief (demo mode)"}</span>
      </div>
    </div>
  );
}
