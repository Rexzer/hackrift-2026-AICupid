// Set the scene: choose the setting and vibe, check the microphone, then start the date.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Profile, Scenario, Venue, Vibe } from "../../../shared/types";
import { SESSION_CAP, VENUE_LABELS, VIBES } from "../../../shared/types";
import { sessionsUsed } from "../sessions";
import { recognitionSupported } from "../speech";
import { MicIcon, ShieldIcon } from "./ui";
import VoiceNeeded from "./VoiceNeeded";

interface Props {
  match: Profile;
  initial?: Scenario;
  initialFidelity?: boolean;
  onStart: (s: Scenario, opts: { fidelityMode: boolean }) => void;
  onBrief: () => void;
  onBack: () => void;
}

type MicState = "checking" | "ok" | "denied";

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`h-10 rounded-full px-4 text-[15px] font-semibold transition ${active ? "bg-lilac text-on-lilac" : "bg-fill text-fg hover:bg-hairline"}`}
    >
      {children}
    </button>
  );
}

export default function SceneSetup({ match, initial, initialFidelity = false, onStart, onBrief, onBack }: Props) {
  const [venue, setVenue] = useState<Venue>(initial?.venue ?? "chat");
  const [vibe, setVibe] = useState<Vibe>(initial?.vibe ?? "easy");
  const [fidelityMode, setFidelityMode] = useState(initialFidelity);
  const [mic, setMic] = useState<MicState>("checking");
  const [level, setLevel] = useState(0);
  const used = sessionsUsed(match);
  const capped = used >= SESSION_CAP;
  const supported = recognitionSupported();

  const stream = useRef<MediaStream | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const raf = useRef<number | null>(null);

  /** Stop the meter and release the microphone, so speech recognition can have it. */
  const stopMeter = useCallback(() => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    void ctx.current?.close().catch(() => {});
    ctx.current = null;
  }, []);

  /** Each check gets a number. A check that finishes after a newer one started, or after this screen closed, is stale. */
  const token = useRef(0);

  const checkMic = useCallback(async () => {
    const mine = ++token.current;
    stopMeter();
    setMic("checking");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (mine !== token.current) {
        // Stale (StrictMode's second run, Back before the prompt resolved): release the mic right away.
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = s;
      const ac = new AudioContext();
      ctx.current = ac;
      const an = ac.createAnalyser();
      an.fftSize = 512;
      ac.createMediaStreamSource(s).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const tick = () => {
        if (mine !== token.current) return;
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += ((v - 128) / 128) ** 2;
        setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
        raf.current = requestAnimationFrame(tick);
      };
      tick();
      setMic("ok");
    } catch {
      if (mine === token.current) setMic("denied");
    }
  }, [stopMeter]);

  useEffect(() => {
    if (supported && !capped) void checkMic();
    return () => {
      token.current++; // invalidates any check still waiting for the permission prompt
      stopMeter();
    };
  }, [supported, capped, checkMic, stopMeter]);

  if (!capped && (!supported || mic === "denied")) {
    return <VoiceNeeded reason={supported ? "denied" : "unsupported"} onRetry={() => void checkMic()} onBrief={onBrief} onBack={onBack} />;
  }

  const start = () => {
    stopMeter();
    onStart({ venue, vibe }, { fidelityMode });
  };

  return (
    <div className="relative mx-auto max-w-xl space-y-6 px-4 py-8 md:py-12 lg:max-w-2xl">
      <div className="ag-glow -top-32 left-1/2 -translate-x-1/2" aria-hidden />
      <button onClick={onBack} className="ag-link ag-back relative">
        {match.firstName}
      </button>
      <header className="ag-up relative">
        <div className="ag-eyebrow">Set the scene</div>
        <h1 className="ag-headline mt-1 text-[32px] md:text-[40px]">
          Your date with <span className="ag-gradient">{match.firstName}.</span>
        </h1>
      </header>

      <section className="ag-up ag-d1 space-y-5 rounded-[24px] bg-card p-5">
        <div className="space-y-3">
          <h2 className="text-[13px] font-semibold text-muted">What are you practising?</h2>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(VENUE_LABELS) as Venue[]).map((v) => (
              <Chip key={v} active={venue === v} onClick={() => setVenue(v)}>
                {VENUE_LABELS[v]}
              </Chip>
            ))}
          </div>
        </div>
        <div className="space-y-3">
          <h2 className="text-[13px] font-semibold text-muted">How hard should it be?</h2>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(VIBES) as Vibe[]).map((v) => (
              <Chip key={v} active={vibe === v} onClick={() => setVibe(v)}>
                {VIBES[v].label}
              </Chip>
            ))}
          </div>
          <p className="text-[15px] text-muted">{VIBES[vibe].hint}</p>
        </div>
      </section>

      {!capped && (
        <section className="ag-up ag-d2 space-y-3 rounded-[24px] bg-card p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-lilac/12 text-lilac">
              <MicIcon />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[16px] font-semibold">{mic === "ok" ? "Microphone is working" : "Checking your microphone"}</div>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-hairline"
                role="meter"
                aria-label="Microphone level"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(level * 100)}
              >
                <div className="h-full rounded-full bg-mint transition-[width] duration-75 motion-reduce:transition-none" style={{ width: `${Math.round(level * 100)}%` }} />
              </div>
            </div>
          </div>
          <p className="text-[13px] text-muted">{mic === "ok" ? "Say something: the bar should move." : "Allow the microphone when your browser asks."}</p>
          <p className="text-[13px] text-muted">Headphones help: her voice won't be picked up as yours.</p>
          <p className="text-[13px] text-muted">Your browser's speech service turns your voice into text. AICupid keeps no audio.</p>
          <p className="flex items-center gap-2 text-[13px] text-muted">
            <ShieldIcon className="shrink-0 text-mint" />
            Voice only: you answer by speaking. Subtitles show what she says.
          </p>
        </section>
      )}

      <label className="ag-up ag-d3 flex cursor-pointer items-center justify-between gap-4 rounded-[24px] bg-card px-4 py-3">
        <span className="text-[15px]">
          <span className="block font-semibold">Fidelity check</span>
          <span className="block text-[13px] text-muted">
            Testing only: the person whose details these are rates how much the simulation sounds like them, once, when the date ends.
          </span>
        </span>
        <input type="checkbox" role="switch" checked={fidelityMode} onChange={(e) => setFidelityMode(e.target.checked)} className="ag-switch" />
      </label>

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
            <button onClick={start} disabled={mic !== "ok"} className="ag-btn w-full">
              Start the date · session {used + 1} of {SESSION_CAP}
            </button>
            <button onClick={onBrief} className="ag-link ag-more text-[16px]">
              See the date-ready brief
            </button>
          </>
        )}
      </div>
    </div>
  );
}
