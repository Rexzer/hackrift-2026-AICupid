// After the date: the coach report [R7, R10.1].
import type { Alignment, CoachReport as Report, PreferenceCheck, Profile, Turn } from "../../../shared/types";

interface Props {
  profile: Profile;
  report: Report | null;
  error: string | null;
  turns: Turn[];
  onAgain: () => void;
  onBrief: () => void;
  onMatches: () => void;
}

const CHIP: Record<PreferenceCheck["status"], { label: string; cls: string }> = {
  used: { label: "Brought up", cls: "bg-moss text-white" },
  missed: { label: "Didn't come up", cls: "bg-paper-2 text-ink-soft" },
  crossed: { label: "Crossed a line", cls: "bg-ember text-white" },
  respected: { label: "Kept clear", cls: "bg-moss-soft text-moss" },
  info: { label: "For reference", cls: "bg-paper-2 text-ink-soft" },
};
const STYLE_CHIP: Partial<Record<PreferenceCheck["status"], { label: string; cls: string }>> = {
  used: { label: "Good fit", cls: "bg-moss text-white" },
  missed: { label: "Mismatch", cls: "bg-ember-soft text-ember" },
};

/** Feature 2's demo moment: the match's own preferences next to what the user actually said. */
function MatchAlignment({ a }: { a: Alignment }) {
  const said = (c: PreferenceCheck) =>
    c.kind === "enjoys"
      ? `${a.matchName} enjoys talking about`
      : c.kind === "avoids"
        ? `${a.matchName} would rather not discuss`
        : `${a.matchName}'s conversation style`;
  return (
    <section className="rounded-3xl border-2 border-ink bg-paper p-5 md:p-6">
      <h2 className="font-display text-2xl md:text-3xl">Against what {a.matchName} said matters</h2>
      <p className="mt-1 text-ink-soft">Checked against the conversation preferences {a.matchName} chose to share.</p>

      {a.topicShare.length > 0 && (
        <div className="mt-4">
          <div className="text-sm font-semibold text-ink-soft">Where your words went</div>
          <ul className="mt-2 space-y-1.5">
            {a.topicShare.map((t) => (
              <li key={t.topic} className="grid grid-cols-[minmax(0,10rem)_1fr_3rem] items-center gap-3 text-[16px]">
                <span className="truncate">{t.topic}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-paper-2">
                  <span className="block h-full rounded-full bg-ink" style={{ width: `${Math.round(t.share * 100)}%` }} />
                </span>
                <span className="text-right tabular-nums">{Math.round(t.share * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ul className="mt-4 divide-y divide-line">
        {a.checks.map((c) => {
          const chip = (c.kind === "style" && STYLE_CHIP[c.status]) || CHIP[c.status];
          return (
            <li key={`${c.kind}-${c.topic}`} className="grid gap-2 py-3 md:grid-cols-2 md:gap-6">
              <div>
                <div className="text-sm font-semibold text-ink-soft">{said(c)}</div>
                <p className="font-display text-xl leading-snug">“{c.topic}”</p>
              </div>
              <div className="flex items-start gap-3">
                <span className={`mt-0.5 shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${chip.cls}`}>{chip.label}</span>
                <p className="text-[16px]">
                  {c.quote ? (
                    <>
                      <span className="text-ink-soft">You: </span>“{c.quote}”
                    </>
                  ) : (
                    (c.note ?? (c.kind === "enjoys" ? "Not in this chat. Worth asking next time." : "You steered clear."))
                  )}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Stat({ label, value, note, good }: { label: string; value: string; note: string; good?: boolean }) {
  return (
    <div className="rounded-2xl border border-line bg-paper p-4">
      <div className="text-sm font-semibold text-ink-soft">{label}</div>
      <div className={`font-display text-3xl tabular-nums ${good === false ? "text-ember" : good ? "text-moss" : ""}`}>{value}</div>
      <div className="text-sm text-ink-soft">{note}</div>
    </div>
  );
}

export default function CoachReport({ profile, report: r, error, turns, onAgain, onBrief, onMatches }: Props) {
  if (error) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16 text-center">
        <p className="text-ember">{error}</p>
        <button onClick={onMatches} className="mt-6 rounded-xl bg-ink px-5 py-3 font-semibold text-paper">
          Back to matches
        </button>
      </div>
    );
  }
  if (!r) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 px-5 text-center">
        <span className="text-4xl tracking-widest text-ember">
          <span className="thinking-dot">•</span>
          <span className="thinking-dot">•</span>
          <span className="thinking-dot">•</span>
        </span>
        <p className="font-display text-3xl">Your coach is reviewing the date…</p>
        <p className="text-ink-soft">Counting your questions, follow-ups and talk time, then reading the conversation.</p>
      </div>
    );
  }

  const m = r.metrics;
  const share = Math.round(m.talkShare * 100);

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-5 py-8 md:py-10">
      <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
            Coach report · practice with {profile.practicePass ? profile.firstName : "a generic partner"}
          </p>
          <h1 className="mt-2 font-display text-4xl leading-tight md:text-5xl">{r.headline}</h1>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-display text-7xl leading-none">
            {r.overall}
            <span className="text-3xl text-ink-soft">/10</span>
          </div>
          <div className="mt-1 text-sm text-ink-soft">
            {r.source === "live" ? "Coached by AI + measured stats" : "Rule-based coach (demo mode)"}
          </div>
        </div>
      </header>

      {r.alignment ? (
        <MatchAlignment a={r.alignment} />
      ) : (
        profile.practicePass && (
          <p className="rounded-2xl bg-paper-2 p-4 text-ink-soft">
            {profile.firstName} didn't share conversation preferences, so this report can't check the chat against them.
          </p>
        )
      )}

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Your talk share" value={`${share}%`} note="Sweet spot: 40–60%" good={share >= 40 && share <= 60} />
        <Stat label="Questions you asked" value={`${m.questions}`} note={`in ${m.userTurns} turns`} />
        <Stat label="Follow-ups" value={`${m.followUps}`} note={`built on what ${profile.firstName} said`} />
        <Stat
          label="Shared interests used"
          value={`${m.hooksUsed.length}/${m.hooksUsed.length + m.hooksMissed.length}`}
          note={m.hooksUsed.join(", ") || "none yet"}
        />
      </section>

      <section className="rounded-3xl border border-line bg-paper p-5 md:p-6">
        <h2 className="font-display text-2xl">Skills</h2>
        <ul className="mt-4 space-y-4">
          {r.skills.map((s) => (
            <li key={s.skill} className="grid gap-2 md:grid-cols-[220px_140px_1fr] md:items-center">
              <span className="font-semibold">{s.skill}</span>
              <span className="flex gap-1" aria-label={`${s.score} out of 5`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <span key={n} className={`h-3 flex-1 rounded-full ${n <= s.score ? (s.score <= 2 ? "bg-ember" : "bg-moss") : "bg-paper-2"}`} />
                ))}
              </span>
              <span className="text-ink-soft">{s.why}</span>
            </li>
          ))}
        </ul>
      </section>

      {r.bestMoment && (
        <section className="rounded-3xl bg-moss-soft p-5 md:p-6">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-moss">Best moment</h3>
          <blockquote className="mt-2 font-display text-2xl leading-snug">“{r.bestMoment.quote}”</blockquote>
          <p className="mt-2 text-ink-soft">{r.bestMoment.why}</p>
        </section>
      )}

      {r.stalls.length > 0 && (
        <section className="rounded-3xl border border-line bg-paper p-5 md:p-6">
          <h2 className="font-display text-2xl">Where it stalled</h2>
          <ul className="mt-3 space-y-4">
            {r.stalls.map((s) => (
              <li key={s.quote} className="grid gap-1 md:grid-cols-[1fr_1fr] md:gap-6">
                <div>
                  <p className="font-semibold">“{s.quote}”</p>
                  <p className="text-ink-soft">{s.why}</p>
                </div>
                <p className="rounded-2xl bg-moss-soft px-4 py-3">
                  <span className="text-sm font-semibold text-moss">Try: </span>
                  {s.tryInstead}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.rewrites.length > 0 && (
        <section className="grid gap-4 md:grid-cols-2">
          {r.rewrites.map((w) => (
            <div key={w.quote} className="rounded-3xl bg-ember-soft p-5 md:p-6">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-ember">Say it better</h3>
              <p className="mt-2 text-ink-soft line-through decoration-ember/50">“{w.quote}”</p>
              <blockquote className="mt-2 font-display text-2xl leading-snug">“{w.better}”</blockquote>
              <p className="mt-2 text-ink-soft">{w.why}</p>
            </div>
          ))}
        </section>
      )}

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl border border-line bg-paper p-5 md:p-6">
          <h2 className="font-display text-2xl">For the real conversation</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5">
            {r.tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        </div>
        <div className="rounded-3xl border border-line bg-paper p-5 md:p-6">
          <h2 className="font-display text-2xl">Openers you haven't used</h2>
          <ul className="mt-3 space-y-2">
            {r.openers.length ? r.openers.map((h) => <li key={h}>{h}</li>) : <li className="text-ink-soft">You used them all.</li>}
          </ul>
        </div>
      </section>

      {r.safetyFlags.length > 0 && (
        <section className="rounded-3xl border-2 border-ember p-5">
          <h2 className="font-display text-2xl text-ember">Careful on the real date</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {r.safetyFlags.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </section>
      )}

      {r.fidelity && (
        <p className="rounded-2xl bg-paper-2 p-4">
          <strong>Fidelity check:</strong> the profile owner rated the persona{" "}
          <strong>{r.fidelity.average.toFixed(1)}/5</strong> for "sounds like me" across {r.fidelity.ratings} replies.
        </p>
      )}

      <details className="rounded-2xl border border-line p-4">
        <summary className="cursor-pointer font-semibold">Transcript ({turns.length} turns)</summary>
        <ol className="mt-3 space-y-1 text-[15px]">
          {turns.map((t, i) => (
            <li key={i}>
              <strong>{t.who === "user" ? "You" : profile.firstName}:</strong> {t.text}
            </li>
          ))}
        </ol>
      </details>

      <div className="flex flex-wrap gap-3 pb-6">
        <button onClick={onBrief} className="rounded-2xl bg-ember px-6 py-3.5 text-lg font-semibold text-white">
          Get my date-ready brief
        </button>
        <button onClick={onAgain} className="rounded-2xl border border-ink px-6 py-3.5 text-lg font-semibold">
          Practise again
        </button>
        <button onClick={onMatches} className="px-2 py-3.5 text-lg text-ink-soft underline-offset-4 hover:underline">
          Back to match
        </button>
      </div>
    </div>
  );
}
