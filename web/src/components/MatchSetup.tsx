// Consent from both sides, then the practice set-up.
import { useState } from "react";
import type { Profile, Scenario, ShareKey, Venue, Vibe } from "../../../shared/types";
import { SESSION_CAP, VENUE_LABELS, VIBES } from "../../../shared/types";
import { SHARE_KEYS, SHARE_LABELS, hoursLeft, sharedFacts } from "../../../shared/consent";
import { sessionsUsed } from "../sessions";
import { WindowPill } from "./MatchList";

interface Props {
  me: Profile;
  match: Profile;
  initial?: Scenario;
  onMeChange: (me: Profile) => void;
  onStart: (s: Scenario, opts: { fidelityMode: boolean }) => void;
  onBrief: () => void;
  onBack: () => void;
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

export default function MatchSetup({ me, match: p, initial, onMeChange, onStart, onBrief, onBack }: Props) {
  const [venue, setVenue] = useState<Venue>(initial?.venue ?? "chat");
  const [vibe, setVibe] = useState<Vibe>(initial?.vibe ?? "easy");
  const [fidelityMode, setFidelityMode] = useState(false);
  const used = sessionsUsed(p);
  const capped = used >= SESSION_CAP;
  const closed = hoursLeft(p) <= 0;
  const facts = sharedFacts(p);

  const toggleMine = (k: ShareKey) =>
    onMeChange({ ...me, shared: me.shared.includes(k) ? me.shared.filter((x) => x !== k) : [...me.shared, k] });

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
    </div>
  );
}
