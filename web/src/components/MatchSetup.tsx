// Consent from both sides, then the practice set-up.
import type { Profile, ShareKey } from "../../../shared/types";
import { SESSION_CAP } from "../../../shared/types";
import { SHARE_KEYS, SHARE_LABELS, detailCount, hoursLeft, sharedFacts, sharedView } from "../../../shared/consent";
import { faceById } from "../../../shared/standIns";
import { sessionsUsed } from "../sessions";
import { WindowPill } from "./MatchList";
import { CheckIcon, ClockIcon, Countdown, ShieldIcon } from "./ui";

/** A short preview of one of your own details, shown under its switch. */
function preview(p: Profile, k: ShareKey): string {
  const v = p[k as keyof Profile];
  if (k === "conversation" && p.conversation) {
    const c = p.conversation;
    return [c.enjoys?.length && `Enjoys ${c.enjoys.join(", ")}`, c.avoids?.length && `avoids ${c.avoids.join(", ")}`, c.style]
      .filter(Boolean)
      .join(" · ");
  }
  if (k === "standIn" && p.standIn) return `Face ${faceById(p.standIn.faceId)?.label ?? "?"}, ${p.standIn.voice} voice`;
  if (Array.isArray(v)) return v.map((x) => (typeof x === "string" ? x : (x as { a: string }).a)).join(", ");
  return typeof v === "string" ? v : "";
}

/** What was wiped when the window ended (demo: shown on stage). */
export interface DeletionRecord {
  details: number;
  sessions: number;
  transcript: boolean;
  /** The match had shared a stand-in face. */
  standIn: boolean;
}

interface Props {
  me: Profile;
  match: Profile;
  deletion?: DeletionRecord;
  onMeChange: (me: Profile) => void;
  /** Opens "Set the scene": setting, vibe and the mic check happen there. */
  onStart: () => void;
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
        ...(deletion.standIn ? ["Their stand-in face choice"] : []),
        `Your session count (${deletion.sessions} of ${SESSION_CAP} used)`,
      ]
    : [`Everything ${p.firstName} shared for practice`, "Practice transcripts", "Your session count"];
  return (
    <div className="relative mx-auto max-w-2xl space-y-6 px-4 py-8 md:py-12">
      <div className="ag-glow -top-24 left-1/2 -translate-x-1/2" aria-hidden />
      <button onClick={onBack} className="ag-link ag-back relative">
        Your match
      </button>
      <div className="ag-up relative text-center">
        <WindowPill p={p} />
        <h1 className="ag-headline mt-4 text-[34px] md:text-[48px]">
          The 72-hour window <span className="ag-gradient">has ended.</span>
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-[17px] leading-[1.4] text-muted">
          {p.firstName}'s details were shared for one purpose, practising for this match, so they're gone now.
        </p>
      </div>
      <section className="ag-up ag-d1 relative rounded-[24px] bg-card px-4">
        <h2 className="ag-row pb-3 pt-4 text-[13px] font-semibold text-muted">Deleted</h2>
        <ul>
          {items.map((item) => (
            <li key={item} className="ag-row flex min-h-[52px] items-center gap-3 py-2 text-[16px]">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mint/10 text-mint">
                <CheckIcon size={14} />
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>
      <p className="ag-up ag-d2 relative flex items-center justify-center gap-2 text-center text-[13px] text-muted">
        <ShieldIcon size={16} className="shrink-0 text-mint" />
        Practice and the date-ready brief are closed for this match. Nothing about {p.firstName} is kept.
      </p>
    </div>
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

export default function MatchSetup({ me, match: p, deletion, onMeChange, onStart, onBrief, onBack, onEndWindow }: Props) {
  const used = sessionsUsed(p);
  const capped = used >= SESSION_CAP;
  const closed = hoursLeft(p) <= 0;
  const facts = sharedFacts(p);
  /** The stand-in face is consented like the rest but never told to the AI, so it is listed apart from the facts. */
  const standIn = sharedView(p).standIn;

  const toggleMine = (k: ShareKey) =>
    onMeChange({ ...me, shared: me.shared.includes(k) ? me.shared.filter((x) => x !== k) : [...me.shared, k] });

  if (closed) return <WindowEnded p={p} deletion={deletion} onBack={onBack} />;

  return (
    <div className="relative mx-auto max-w-5xl space-y-8 px-4 py-8 md:py-12">
      <div className="ag-glow -top-32 left-1/2 -translate-x-1/2" aria-hidden />
      <button onClick={onBack} className="ag-link ag-back relative">
        Your match
      </button>
      <header className="ag-up relative text-center">
        <div className="ag-eyebrow">Consent from both sides</div>
        <h1 className="ag-headline mt-2 text-[38px] md:text-[56px]">
          Warm up for <span className="ag-gradient">{p.firstName}.</span>
          <br />
          On both your terms.
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-[17px] leading-[1.4] text-muted">
          The practice partner knows only what {p.firstName} chose to share. Nothing is taken from anywhere else.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[13px] text-muted">
          <ClockIcon className="shrink-0 text-mint" />
          <span>
            Shared details delete themselves in <Countdown expiresAt={p.expiresAt} />. The partner never claims to be {p.firstName}.
          </span>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-[3fr_2fr]">
        <div className="ag-up ag-d1 min-w-0 rounded-[24px] bg-card px-4">
          <div className="ag-row flex items-center justify-between gap-3 py-4">
            <h2 className="text-[17px] font-semibold tracking-[-0.01em]">What {p.firstName} shared</h2>
            {p.practicePass && (
              <span className="flex items-center gap-1.5 rounded-full bg-mint/10 px-2.5 py-1 text-xs font-semibold text-mint">
                <ShieldIcon size={13} /> {detailCount(p)} details, opted in
              </span>
            )}
          </div>
          {p.practicePass ? (
            <>
              <dl>
                {facts.map(([k, v]) => (
                  <div key={k + v} className="ag-row flex min-h-[62px] items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <dt className="text-[16px] font-semibold">{k}</dt>
                      <dd className="text-[13px] leading-snug text-muted">{v}</dd>
                    </div>
                    <CheckIcon className="shrink-0 text-mint" />
                  </div>
                ))}
                {standIn && (
                  <div className="ag-row flex min-h-[62px] items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <dt className="text-[16px] font-semibold">{SHARE_LABELS.standIn}</dt>
                      <dd className="text-[13px] leading-snug text-muted">
                        Face {faceById(standIn.faceId)?.label ?? "?"}, shown to you in practice and labelled as a stand-in, not their photo
                      </dd>
                    </div>
                    <CheckIcon className="shrink-0 text-mint" />
                  </div>
                )}
              </dl>
              <p className="py-3 text-[13px] text-muted">
                Not shared: {SHARE_KEYS.filter((k) => !p.shared.includes(k)).map((k) => SHARE_LABELS[k]).join(", ") || "nothing held back"}.
                Ask about anything else and the partner stays vague.
              </p>
            </>
          ) : (
            <p className="py-4 text-[15px] text-muted">
              {p.firstName} hasn't opted in to practice, so nothing of theirs is used. You can still warm up with a generic
              practice partner, and the brief will use your side only.
            </p>
          )}
        </div>

        <div className="ag-up ag-d2 min-w-0 self-start rounded-[24px] bg-card px-4">
          <div className="ag-row py-4">
            <h2 className="text-[17px] font-semibold tracking-[-0.01em]">What you share</h2>
            <p className="mt-0.5 text-[13px] text-muted">Used only for the date-ready brief, so the spots fit you both.</p>
          </div>
          <ul>
            {available(me).map((k) => (
              <li key={k} className="ag-row">
                <label className="flex min-h-[62px] cursor-pointer items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block text-[16px] font-semibold">{SHARE_LABELS[k]}</span>
                    <span className="block truncate text-[13px] text-muted">{preview(me, k)}</span>
                  </span>
                  <input type="checkbox" role="switch" checked={me.shared.includes(k)} onChange={() => toggleMine(k)} className="ag-switch" />
                </label>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="ag-up ag-d4 mx-auto flex max-w-md flex-col items-center gap-3.5">
        {capped ? (
          <>
            <button onClick={onBrief} className="ag-btn w-full">
              Get your date-ready brief
            </button>
            <p className="text-center text-[15px] text-muted">
              You've practised {SESSION_CAP} times. That's plenty: the goal is the real conversation. Grab your brief and go say hi.
            </p>
          </>
        ) : (
          <>
            <button onClick={onStart} disabled={closed} className="ag-btn w-full">
              Start practice · session {used + 1} of {SESSION_CAP}
            </button>
            <button onClick={onBrief} className="ag-link ag-more text-[16px]">
              See the date-ready brief
            </button>
          </>
        )}
      </div>

      <p className="ag-hairline-t pt-4 text-center text-[13px] text-muted">
        Demo control:{" "}
        <button onClick={onEndWindow} className="ag-link">
          skip to the end of the 72-hour window
        </button>{" "}
        to see what gets deleted. "Reset demo" on the first screen brings the match back.
      </p>
    </div>
  );
}
