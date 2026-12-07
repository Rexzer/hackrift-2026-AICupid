// Consent from both sides, then the practice set-up.
import { useState } from "react";
import type { Profile, Scenario, ShareKey, Venue, Vibe } from "../../../shared/types";
import { SESSION_CAP, VENUE_LABELS, VIBES } from "../../../shared/types";
import { SHARE_KEYS, SHARE_LABELS, hoursLeft, sharedFacts } from "../../../shared/consent";
import { sessionsUsed } from "../sessions";
import { WindowPill } from "./MatchList";

/** What was wiped when the window ended (demo: shown on stage). */
export interface DeletionRecord {
  details: number;
  sessions: number;
  transcript: boolean;
}

interface Props {
  me: Profile;
  match: Profile;
  initial?: Scenario;
  deletion?: DeletionRecord;
  onMeChange: (me: Profile) => void;
  onStart: (s: Scenario, opts: { fidelityMode: boolean }) => void;
  onBrief: () => void;
  onBack: () => void;
  onEndWindow: () => void;
}

/** Step 6 of the flow: after 72 hours nothing about the match survives. */
function WindowEnded({ p, deletion, onBack }: { p: Profile; deletion?: DeletionRecord; onBack: () => void }) {
  const items = deletion
    ? [
        `The ${deletion.details} details ${p.firstName} shared for practice`,
        deletion.transcript ? "Your practice transcript with the simulation" : "Practice transcripts (none were kept)",
        `Your session count (${deletion.sessions} of ${SESSION_CAP} used)`,
      ]
    : [`Everything ${p.firstName} shared for practice`, "Practice transcripts", "Your session count"];
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-5 py-8 md:py-12">
      <button onClick={onBack} className="text-ink-soft underline-offset-4 hover:underline">
        ← Your match
      </button>
      <div>
        <WindowPill p={p} />
        <h1 className="mt-3 font-display text-4xl md:text-5xl">The 72-hour window has ended</h1>
        <p className="mt-3 text-lg text-ink-soft">
          {p.firstName}'s details were shared for one purpose, practising for this match, so they're gone now.
        </p>
      </div>
      <section className="rounded-3xl border-2 border-ink bg-paper p-5 md:p-6">
        <h2 className="font-display text-2xl">Deleted</h2>
        <ul className="mt-3 space-y-2.5">
          {items.map((item) => (
            <li key={item} className="flex items-start gap-3">
              <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-moss" aria-hidden />
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-ink-soft">Practice and the date-ready brief are closed for this match. Nothing about {p.firstName} is kept.</p>
      </section>
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full border px-4 py-2 font-semibold transition ${active ? "border-ink bg-ink text-paper" : "border-line bg-paper hover:border-ink"}`}
    >
      {children}
    </button>
  );
}

/** Which keys this person actually has something for. */
function available(p: Profile): ShareKey[] {
  return SHARE_KEYS.filter((k) => {
    const v = p[k as keyof Profile];
    if (Array.isArray(v)) return v.length > 0;
    if (k === "conversation") return Boolean(p.conversation && (p.conversation.enjoys?.length || p.conversation.avoids?.length || p.conversation.style));
    return Boolean(v);
  });
}

export default function MatchSetup({ me, match: p, initial, deletion, onMeChange, onStart, onBrief, onBack, onEndWindow }: Props) {
  const [venue, setVenue] = useState<Venue>(initial?.venue ?? "chat");
  const [vibe, setVibe] = useState<Vibe>(initial?.vibe ?? "easy");
  const [fidelityMode, setFidelityMode] = useState(false);
  const used = sessionsUsed(p);
  const capped = used >= SESSION_CAP;
  const closed = hoursLeft(p) <= 0;
  const facts = sharedFacts(p);

  const toggleMine = (k: ShareKey) =>
    onMeChange({ ...me, shared: me.shared.includes(k) ? me.shared.filter((x) => x !== k) : [...me.shared, k] });

  if (closed) return <WindowEnded p={p} deletion={deletion} onBack={onBack} />;

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-5 py-8 md:py-10">
      <button onClick={onBack} className="text-ink-soft underline-offset-4 hover:underline">
        ← Your match
      </button>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl md:text-5xl">
            Warm up for {p.firstName}
          </h1>
          <div className="mt-2 flex flex-wrap gap-2">
            <WindowPill p={p} />
          </div>
        </div>
        <p className="max-w-md text-sm text-ink-soft">
          Shared details are used only for practice and deleted when the 72-hour window ends. The practice partner never
          claims to be {p.firstName}.
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-[2fr_1fr]">
        <div className="rounded-3xl border border-line bg-paper p-5">
          <h2 className="font-display text-2xl">What {p.firstName} shared</h2>
          {p.practicePass ? (
            <>
              <p className="mt-1 text-ink-soft">The practice partner knows only this. Ask about anything else and it stays vague.</p>
              <dl className="mt-4 grid gap-x-5 gap-y-2.5 text-[16px] lg:grid-cols-2">
                {facts.map(([k, v]) => (
                  <div key={k + v}>
                    <dt className="text-sm font-semibold text-ink-soft">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-sm text-ink-soft">
                Not shared: {SHARE_KEYS.filter((k) => !p.shared.includes(k)).map((k) => SHARE_LABELS[k]).join(", ") || "nothing held back"}
              </p>
            </>
          ) : (
            <p className="mt-2 text-ink-soft">
              {p.firstName} hasn't opted in to practice, so nothing of theirs is used. You can still warm up with a generic
              practice partner, and the brief will use your side only.
            </p>
          )}
        </div>

        <div className="rounded-3xl border border-line bg-paper p-5">
          <h2 className="font-display text-2xl">What you share</h2>
          <p className="mt-1 text-ink-soft">Used only for the date-ready brief, so the spots fit you both. Untick anything.</p>
          <ul className="mt-4 space-y-2">
            {available(me).map((k) => (
              <li key={k}>
                <label className="flex items-center gap-3">
                  <input type="checkbox" checked={me.shared.includes(k)} onChange={() => toggleMine(k)} className="h-5 w-5 accent-ember" />
                  <span>
                    <strong>{SHARE_LABELS[k]}</strong>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <h2 className="font-display text-2xl">What are you practising?</h2>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(VENUE_LABELS) as Venue[]).map((v) => (
              <Chip key={v} active={venue === v} onClick={() => setVenue(v)}>
                {VENUE_LABELS[v]}
              </Chip>
            ))}
          </div>
        </div>
        <div className="space-y-3">
          <h2 className="font-display text-2xl">How hard should it be?</h2>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(VIBES) as Vibe[]).map((v) => (
              <Chip key={v} active={vibe === v} onClick={() => setVibe(v)}>
                {VIBES[v].label}
              </Chip>
            ))}
          </div>
          <p className="text-ink-soft">{VIBES[vibe].hint}</p>
        </div>
      </section>

      <label className="flex items-center gap-3">
        <input type="checkbox" checked={fidelityMode} onChange={(e) => setFidelityMode(e.target.checked)} className="h-5 w-5 accent-moss" />
        <span>
          <strong>Fidelity check</strong> (testing only): the person whose details these are rates each reply 1–5 for "sounds like me".
        </span>
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => onStart({ venue, vibe }, { fidelityMode })}
          disabled={capped || closed}
          className="rounded-2xl bg-ember px-6 py-4 text-xl font-semibold text-white transition hover:bg-ember/90 disabled:opacity-40"
        >
          {capped ? "Practice limit reached" : `Start practice · session ${used + 1} of ${SESSION_CAP}`}
        </button>
        <button onClick={onBrief} className="rounded-2xl border border-ink px-6 py-4 text-xl font-semibold">
          Date-ready brief
        </button>
      </div>
      {capped && (
        <p className="text-ink-soft">
          You've practised {SESSION_CAP} times. That's plenty: the goal is the real conversation. Grab your brief and go say hi.
        </p>
      )}

      <p className="border-t border-line pt-4 text-sm text-ink-soft">
        Demo control:{" "}
        <button onClick={onEndWindow} className="font-semibold text-ink underline underline-offset-4">
          skip to the end of the 72-hour window
        </button>{" "}
        to see what gets deleted. "Reset demo" on the first screen brings the match back.
      </p>
    </div>
  );
}
