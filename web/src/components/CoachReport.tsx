// After the date: the coach report [R7, R10.1].
import type { Alignment, CoachReport as Report, PracticeSummary, PreferenceCheck, Profile, Progress, ScenarioCheck, Turn } from "../../../shared/types";
import { SCENARIO_LABELS, type ScenarioId } from "../../../shared/v2/types";

interface Props {
  profile: Profile;
  report: Report | null;
  /** While the report is written: the rules-only scenario check, if it has arrived (bug #2). */
  early?: ScenarioCheck | null;
  error: string | null;
  turns: Turn[];
  /** `scenario`: the one the report suggests practising next, if the person picks it. */
  onAgain: (scenario?: ScenarioId) => void;
  /** Absent: no brief link (the brief is on hold in the v2 flow). */
  onBrief?: () => void;
  onMatches: () => void;
  backLabel?: string;
}

const CHIP: Record<PreferenceCheck["status"], { label: string; cls: string }> = {
  used: { label: "Brought up", cls: "bg-mint text-on-lilac" },
  missed: { label: "Didn't come up", cls: "bg-fill text-muted" },
  crossed: { label: "Crossed a line", cls: "bg-alert/15 text-alert" },
  respected: { label: "Kept clear", cls: "bg-mint/10 text-mint" },
  info: { label: "For reference", cls: "bg-fill text-muted" },
};
const STYLE_CHIP: Partial<Record<PreferenceCheck["status"], { label: string; cls: string }>> = {
  used: { label: "Good fit", cls: "bg-mint text-on-lilac" },
  missed: { label: "Mismatch", cls: "bg-lilac/12 text-lilac-soft" },
};

/** A labelled bar that grows in: track in hairline grey, fill in lilac or mint. */
function Bar({ label, value, pct, tone = "lilac" }: { label: string; value: string; pct: number; tone?: "lilac" | "mint" }) {
  return (
    <div>
      <div className="flex justify-between gap-3 text-[15px]">
        <span>{label}</span>
        <span className="text-right text-muted">{value}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-hairline">
        <div
          className={`ag-bar h-full rounded-full ${tone === "mint" ? "bg-mint" : "bg-lilac"}`}
          style={{ width: `${Math.max(0, Math.min(100, Math.round(pct)))}%` }}
        />
      </div>
    </div>
  );
}

/** Feature 2's demo moment: the match's own preferences next to what the user actually said. */
function MatchAlignment({ a }: { a: Alignment }) {
  const said = (c: PreferenceCheck) =>
    c.kind === "enjoys"
      ? `${a.matchName} enjoys talking about`
      : c.kind === "avoids"
        ? `${a.matchName} would rather not discuss`
        : `${a.matchName}'s conversation style`;
  return (
    <section className="ag-up ag-d1 rounded-[24px] bg-card p-[18px] md:p-6">
      <div className="text-[13px] font-semibold text-muted">What {a.matchName} said matters</div>
      {a.headline ? (
        <p className="mt-2 text-[21px] font-semibold leading-[1.25] tracking-[-0.02em]">{a.headline}</p>
      ) : (
        <p className="mt-2 text-[15px] text-muted">Checked against the conversation preferences {a.matchName} chose to share.</p>
      )}

      {a.topicShare.length > 0 && (
        <div className="mt-5 space-y-3.5">
          <div className="text-[13px] font-semibold text-muted">Where your words went</div>
          {a.topicShare.map((t) => (
            <Bar key={t.topic} label={t.topic} value={`${Math.round(t.share * 100)}%`} pct={t.share * 100} />
          ))}
        </div>
      )}

      <ul className="mt-4">
        {a.checks.map((c) => {
          const chip = (c.kind === "style" && STYLE_CHIP[c.status]) || CHIP[c.status];
          return (
            <li key={`${c.kind}-${c.topic}`} className="ag-hairline-t grid gap-2 py-3.5 md:grid-cols-2 md:gap-6">
              <div>
                <div className="text-[13px] font-semibold text-muted">{said(c)}</div>
                <p className="mt-0.5 text-[18px] font-semibold leading-snug tracking-[-0.015em]">“{c.topic}”</p>
              </div>
              <div className="flex items-start gap-3">
                <span className={`mt-0.5 shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${chip.cls}`}>{chip.label}</span>
                <p className="text-[15px] leading-[1.45]">
                  {c.quote ? (
                    <>
                      <span className="text-muted">You: </span>“{c.quote}”
                    </>
                  ) : (
                    <span className="text-muted">
                      {c.note ?? (c.kind === "enjoys" ? "Not in this chat. Worth asking next time." : "You steered clear.")}
                    </span>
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

const VERDICT: Record<ScenarioCheck["verdict"], { label: string; cls: string }> = {
  well: { label: "Handled well", cls: "bg-mint/15 text-mint" },
  mixed: { label: "Partly", cls: "bg-lilac/15 text-lilac" },
  work_on: { label: "Work on this", cls: "bg-alert/15 text-alert" },
  not_reached: { label: "Didn't come up", cls: "bg-fill text-muted" },
};

/** J9: the moment the practice was about, judged line by line (rules only). */
function ScenarioMoments({ c, partner }: { c: ScenarioCheck; partner: string }) {
  const v = VERDICT[c.verdict];
  return (
    <section className="ag-up ag-d1 rounded-[24px] bg-card p-[18px] md:p-6" aria-label={`What you practised: ${c.label}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-muted">What you practised · {c.label}</h2>
        <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${v.cls}`}>{v.label}</span>
      </div>
      {c.verdict === "not_reached" && <p className="mt-2 text-[16px] font-semibold">{c.headline}</p>}
      {c.moments.length > 0 && (
        <ul className="mt-3 space-y-3">
          {c.moments.map((m, i) => (
            <li key={i} className="space-y-1.5 rounded-[18px] bg-fill/60 p-3.5">
              <p className="text-[14px] text-muted">
                <span className="font-semibold">{partner}:</span> “{m.theySaid}”
              </p>
              <p className="text-[16px] font-semibold">
                <span className="font-semibold text-muted">You:</span> “{m.youSaid}”
              </p>
              <p className={`text-[14px] ${m.ok ? "text-mint" : "text-alert"}`}>
                {m.ok ? "✓ " : "✗ "}
                {m.note}
              </p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[15px] leading-[1.45]">
        <b className="font-semibold text-mint">Next time:</b> {c.tip}
      </p>
    </section>
  );
}

const scenarioLabel = (s: string) => SCENARIO_LABELS[s as ScenarioId] ?? s;
const perTurn = (p: PracticeSummary) => (p.userTurns ? `${p.questions} in ${p.userTurns}` : "none");

/** B2: this practice next to the earlier ones (numbers only), and what to practise next. */
function PracticeProgress({ p }: { p: Progress }) {
  if (!p.earlier.length && !p.next) return null;
  const rows = [...p.earlier.map((e, i) => ({ e, name: `Practice ${i + 1}` })), { e: p.now, name: "This one" }];
  const last = p.earlier.at(-1);
  const delta = last ? p.now.overall - last.overall : 0;
  return (
    <section className="ag-up ag-d2 rounded-[24px] bg-card p-[18px] md:p-6">
      <h2 className="text-[13px] font-semibold text-muted">Your practices</h2>
      {p.earlier.length > 0 && (
        <>
          <ul className="mt-3 space-y-2">
            {rows.map(({ e, name }) => (
              <li key={name} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0">
                  <span className={`block text-[15px] ${name === "This one" ? "font-semibold" : "text-muted"}`}>
                    {name} · {scenarioLabel(e.scenario)}
                  </span>
                  <span className="block text-[13px] text-muted">
                    Questions {perTurn(e)} · follow-ups {e.followUps}
                  </span>
                </span>
                <span className={`shrink-0 text-[15px] font-semibold ${name === "This one" ? "text-fg" : "text-muted"}`}>{e.overall}/10</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[15px]">
            {delta > 0 ? `Up ${delta} on last time.` : delta < 0 ? `Down ${-delta} on last time: a different scenario can score differently.` : "The same score as last time."}
          </p>
        </>
      )}
      {p.next && (
        <p className="mt-3 text-[15px] leading-[1.45]">
          <b className="font-semibold text-lilac">Practise next:</b> {p.next.label}. {p.next.why}
        </p>
      )}
    </section>
  );
}

function Stat({ label, value, note, good }: { label: string; value: string; note: string; good?: boolean }) {
  return (
    <div className="rounded-[24px] bg-card p-[18px]">
      <div className="text-[13px] font-semibold text-muted">{label}</div>
      <div className={`mt-1 text-[30px] font-semibold tabular-nums tracking-[-0.03em] ${good === false ? "text-alert" : good ? "text-mint" : ""}`}>
        {value}
      </div>
      <div className="text-[13px] text-muted">{note}</div>
    </div>
  );
}

export default function CoachReport({ profile, report: r, early, error, turns, onAgain, onBrief, onMatches, backLabel = "Back to match" }: Props) {
  if (error) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-alert">{error}</p>
        <button onClick={onMatches} className="ag-btn mt-6 w-full">
          {backLabel}
        </button>
      </div>
    );
  }
  if (!r && early) {
    // The scenario check is ready (rules, at once); the rest is still being written.
    return (
      <div className="relative mx-auto max-w-3xl space-y-3 px-4 py-10 md:py-14">
        <div className="ag-glow -right-20 -top-36" aria-hidden />
        <header className="ag-up relative px-3 pb-3 text-center">
          <div className="ag-eyebrow">Session recap · practice with {profile.practicePass ? profile.firstName : "a generic partner"}</div>
          <h1 className="ag-headline mt-3 text-[28px] md:text-[34px]">{early.verdict === "not_reached" ? "Your coach is reviewing the chat…" : early.headline}</h1>
          <p className="mt-2 flex items-center justify-center gap-2 text-[15px] text-muted" role="status">
            <span className="tracking-widest text-lilac" aria-hidden>
              <span className="thinking-dot">•</span>
              <span className="thinking-dot">•</span>
              <span className="thinking-dot">•</span>
            </span>
            Your coach is writing the rest of the report.
          </p>
        </header>
        <ScenarioMoments c={early} partner={profile.practicePass ? profile.firstName : "Partner"} />
      </div>
    );
  }
  if (!r) {
    return (
      <div className="relative flex h-full flex-col items-center justify-center gap-3 overflow-hidden px-5 text-center">
        <div className="ag-glow left-1/2 top-1/3 -translate-x-1/2 -translate-y-1/2" aria-hidden />
        <span className="relative text-4xl tracking-widest text-lilac">
          <span className="thinking-dot">•</span>
          <span className="thinking-dot">•</span>
          <span className="thinking-dot">•</span>
        </span>
        <p className="ag-headline relative text-[28px]">Your coach is reviewing the chat…</p>
        <p className="relative max-w-md text-[15px] text-muted">Counting your questions, follow-ups and talk time, then reading the conversation.</p>
      </div>
    );
  }

  const m = r.metrics;
  const share = Math.round(m.talkShare * 100);
  // The partner's name as the live stage showed it (e.g. "Alex" for the generic partner), like the skills.
  const partner = profile.firstName || "Partner";
  const [tryNext, ...moreTips] = r.tips;
  // J9: when the scenario's moment came up, how it went is the headline; the coach's own line goes under it.
  const check = r.scenarioCheck;
  const leadsWithCheck = !!check && check.verdict !== "not_reached";

  return (
    <div className="relative mx-auto max-w-3xl space-y-3 px-4 py-10 md:py-14">
      <div className="ag-glow -right-20 -top-36" aria-hidden />
      <header className="ag-up relative px-3 pb-3 text-center">
        <div className="ag-eyebrow">Session recap · practice with {profile.practicePass ? profile.firstName : "a generic partner"}</div>
        <div className="mt-1.5 text-[64px] font-bold leading-none tracking-[-0.04em] md:text-[80px]">
          <span className="ag-gradient">{r.overall}</span>
          <span className="text-[24px] font-semibold tracking-[-0.02em] text-muted">/10</span>
        </div>
        <h1 className="mx-auto mt-2 max-w-xl text-[26px] font-bold leading-[1.12] tracking-[-0.03em] md:text-[32px]">{leadsWithCheck ? check.headline : r.headline}</h1>
        {leadsWithCheck && <p className="mx-auto mt-1.5 max-w-xl text-[16px] text-muted">{r.headline}</p>}
        <div className="mt-2 text-[13px] text-muted">
          {r.source === "live" ? "Coached by AI + measured stats" : "Rule-based coach (demo mode)"}
        </div>
      </header>

      {check && <ScenarioMoments c={check} partner={partner} />}

      {r.progress && <PracticeProgress p={r.progress} />}

      {r.alignment ? (
        <MatchAlignment a={r.alignment} />
      ) : (
        profile.practicePass && (
          <p className="ag-up ag-d1 rounded-[24px] bg-card p-[18px] text-[15px] text-muted">
            {profile.firstName} didn't share conversation preferences, so this report can't check the chat against them.
          </p>
        )
      )}

      <section className="ag-up ag-d2 flex flex-col gap-3.5 rounded-[24px] bg-card p-[18px] md:p-6">
        <Bar label="Talk balance" value={`You ${share}% · ${partner} ${100 - share}%`} pct={share} />
        <Bar
          label="Questions you asked"
          value={`${m.questions} in ${m.userTurns} turn${m.userTurns === 1 ? "" : "s"}`}
          pct={m.userTurns ? (m.questions / m.userTurns) * 100 : 0}
          tone="mint"
        />
        <p className="text-[13px] text-muted">Sweet spot for talk balance: 40–60%.</p>
      </section>

      {tryNext && (
        <p className="ag-up ag-d3 rounded-[24px] bg-mint/10 px-[18px] py-3.5 text-[15px] leading-[1.45]">
          <b className="font-semibold text-mint">Try next:</b> {tryNext}
        </p>
      )}

      <section className="ag-up ag-d3 grid grid-cols-2 gap-3">
        <Stat label="Follow-ups" value={`${m.followUps}`} note={`built on what ${partner} said`} />
        <Stat
          label="Shared interests used"
          value={`${m.hooksUsed.length}/${m.hooksUsed.length + m.hooksMissed.length}`}
          note={m.hooksUsed.join(", ") || "none yet"}
        />
      </section>

      <section className="ag-up ag-d4 rounded-[24px] bg-card p-[18px] md:p-6">
        <h2 className="text-[13px] font-semibold text-muted">Skills</h2>
        <ul className="mt-3 space-y-4">
          {r.skills.map((s) => (
            <li key={s.skill} className="grid gap-2 md:grid-cols-[200px_120px_1fr] md:items-center">
              <span className="text-[15px] font-semibold">{s.skill}</span>
              <span className="flex gap-1" aria-label={`${s.score} out of 5`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= s.score ? (s.score <= 2 ? "bg-alert" : "bg-lilac") : "bg-hairline"}`} />
                ))}
              </span>
              <span className="text-[15px] text-muted">{s.why}</span>
            </li>
          ))}
        </ul>
      </section>

      {r.bestMoment && (
        <section className="rounded-[24px] bg-mint/10 p-[18px] md:p-6">
          <h3 className="text-[13px] font-semibold text-mint">Best moment</h3>
          <blockquote className="mt-2 text-[21px] font-semibold leading-[1.25] tracking-[-0.02em]">“{r.bestMoment.quote}”</blockquote>
          <p className="mt-2 text-[15px] text-muted">{r.bestMoment.why}</p>
        </section>
      )}

      {r.stalls.length > 0 && (
        <section className="rounded-[24px] bg-card p-[18px] md:p-6">
          <h2 className="text-[13px] font-semibold text-muted">Where it stalled</h2>
          <ul className="mt-3 space-y-4">
            {r.stalls.map((s) => (
              <li key={s.quote} className="grid gap-2 md:grid-cols-[1fr_1fr] md:gap-6">
                <div>
                  <p className="text-[16px] font-semibold">“{s.quote}”</p>
                  <p className="text-[15px] text-muted">{s.why}</p>
                </div>
                <p className="rounded-[18px] bg-mint/10 px-4 py-3 text-[15px]">
                  <span className="font-semibold text-mint">Try: </span>
                  {s.tryInstead}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.rewrites.length > 0 && (
        <section className="grid gap-3 md:grid-cols-2">
          {r.rewrites.map((w) => (
            <div key={w.quote} className="rounded-[24px] bg-lilac/12 p-[18px] md:p-6">
              <h3 className="text-[13px] font-semibold text-lilac">Say it better</h3>
              <p className="mt-2 text-[15px] text-muted line-through decoration-muted/60">“{w.quote}”</p>
              <blockquote className="mt-2 text-[21px] font-semibold leading-[1.25] tracking-[-0.02em]">“{w.better}”</blockquote>
              <p className="mt-2 text-[15px] text-muted">{w.why}</p>
            </div>
          ))}
        </section>
      )}

      <section className="grid gap-3 md:grid-cols-2">
        {moreTips.length > 0 && (
          <div className="rounded-[24px] bg-card p-[18px] md:p-6">
            <h2 className="text-[13px] font-semibold text-muted">For the real conversation</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px]">
              {moreTips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ol>
          </div>
        )}
        <div className="rounded-[24px] bg-card p-[18px] md:p-6">
          <h2 className="text-[13px] font-semibold text-muted">Openers you haven't used</h2>
          <ul className="mt-3 space-y-2 text-[15px]">
            {r.openers.length ? r.openers.map((h) => <li key={h}>{h}</li>) : <li className="text-muted">You used them all.</li>}
          </ul>
        </div>
      </section>

      {r.safetyFlags.length > 0 && (
        <section className="rounded-[24px] bg-alert/10 p-[18px]">
          <h2 className="text-[15px] font-semibold text-alert">Careful on the real date</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px]">
            {r.safetyFlags.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </section>
      )}

      {r.fidelity && (
        <p className="rounded-[24px] bg-card p-[18px] text-[15px]">
          <b className="font-semibold">Fidelity check:</b> the profile owner rated the persona{" "}
          <b className="font-semibold text-mint">{r.fidelity.average.toFixed(1)}/5</b> for "sounds like me" across {r.fidelity.ratings} replies.
        </p>
      )}

      <details className="rounded-[24px] bg-card p-[18px]">
        <summary className="cursor-pointer text-[15px] font-semibold">Transcript ({turns.length} turns)</summary>
        <ol className="mt-3 space-y-1 text-[15px] text-muted">
          {turns.map((t, i) => (
            <li key={i}>
              <b className="font-semibold text-fg">{t.who === "user" ? "You" : profile.firstName}:</b> {t.text}
            </li>
          ))}
        </ol>
      </details>

      <div className="mx-auto flex max-w-md flex-col items-center gap-3.5 pb-6 pt-5">
        <button onClick={() => onAgain(r.progress?.next?.scenario as ScenarioId | undefined)} className="ag-btn w-full">
          {r.progress?.next ? `Practise next: ${r.progress.next.label}` : "Practise again"}
        </button>
        {onBrief && (
          <button onClick={onBrief} className="ag-link ag-more text-[16px]">
            See my date brief
          </button>
        )}
        <button onClick={onMatches} className="text-[14px] text-muted hover:text-fg">
          {backLabel}
        </button>
      </div>
    </div>
  );
}
