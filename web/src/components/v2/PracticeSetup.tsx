// Set up a practice date: the skill to practise, the setting, personalised or generic, and a mic check.
import { useState } from "react";
import type { MeResponse, ScenarioId, SceneId, SessionMode } from "../../../../shared/v2/types";
import { SCENARIOS, SCENARIO_LABELS, SCENES } from "../../../../shared/v2/types";
import { VENUE_LABELS } from "../../../../shared/types";
import { useMicCheck } from "../../mic";
import { recognitionSupported } from "../../speech";
import { MicIcon, ShieldIcon } from "../ui";
import VoiceNeeded from "../VoiceNeeded";

export interface PracticeChoice {
  scenario: ScenarioId;
  scene: SceneId;
  mode: SessionMode;
}

interface Props {
  me: MeResponse;
  initial?: PracticeChoice;
  busy: boolean;
  error: string | null;
  onStart: (c: PracticeChoice) => void;
  onBack: () => void;
}

const SCENARIO_HINTS: Record<ScenarioId, string> = {
  silences: "They go quiet now and then. Keep it going without filling every gap. The mic waits until you let go, so silence is safe.",
  short_answers: "They answer briefly at first. Open questions and real interest warm them up.",
  differing_opinions: "They'll disagree with you on something. Stay curious instead of winning.",
  boundaries: "Some topics are off-limits for them. Notice and move on gracefully. No live tips in this one: the report says how it went.",
  handling_no: "They'll turn down a suggestion. Take the no well and keep the mood.",
};

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-10 rounded-full px-4 py-2 text-[15px] font-semibold transition ${active ? "bg-lilac text-on-lilac" : "bg-fill text-fg hover:bg-hairline"}`}
    >
      {children}
    </button>
  );
}

export default function PracticeSetup({ me, initial, busy, error, onStart, onBack }: Props) {
  const partner = me.partner.displayName;
  const personalisedOk = me.partner.personalisedAvailable;
  const [scenario, setScenario] = useState<ScenarioId>(initial?.scenario ?? "short_answers");
  const [scene, setScene] = useState<SceneId>(initial?.scene ?? "cafe");
  const [mode, setMode] = useState<SessionMode>(personalisedOk ? (initial?.mode ?? "personalised") : "generic");
  const supported = recognitionSupported();
  const { mic, level, slow, checkMic, stopMeter } = useMicCheck(supported);

  if (!supported || mic === "denied") {
    return <VoiceNeeded reason={supported ? "denied" : "unsupported"} onRetry={() => void checkMic()} onBack={onBack} />;
  }

  const start = () => {
    stopMeter();
    onStart({ scenario, scene, mode: personalisedOk ? mode : "generic" });
  };

  return (
    <div className="relative mx-auto max-w-xl space-y-5 px-4 py-8 md:py-12 lg:max-w-2xl">
      <div className="ag-glow -top-32 left-1/2 -translate-x-1/2" aria-hidden />
      <button onClick={onBack} className="ag-link ag-back relative">
        Back
      </button>
      <header className="ag-up relative">
        <div className="ag-eyebrow">Set the scene</div>
        <h1 className="ag-headline mt-1 text-[32px] md:text-[40px]">
          Practise for <span className="ag-gradient">{partner}.</span>
        </h1>
      </header>

      <section className="ag-up ag-d1 relative space-y-5 rounded-[24px] bg-card p-5">
        <div className="space-y-3">
          <h2 className="text-[13px] font-semibold text-muted">What do you want to practise?</h2>
          <div className="flex flex-wrap gap-2">
            {SCENARIOS.map((s) => (
              <Chip key={s} active={scenario === s} onClick={() => setScenario(s)}>
                {SCENARIO_LABELS[s]}
              </Chip>
            ))}
          </div>
          <p className="text-[15px] text-muted">{SCENARIO_HINTS[scenario]}</p>
        </div>
        <div className="space-y-3">
          <h2 className="text-[13px] font-semibold text-muted">Where?</h2>
          <div className="flex flex-wrap gap-2">
            {SCENES.map((s) => (
              <Chip key={s} active={scene === s} onClick={() => setScene(s)}>
                {VENUE_LABELS[s]}
              </Chip>
            ))}
          </div>
        </div>
      </section>

      <section className="ag-up ag-d2 relative space-y-3 rounded-[24px] bg-card p-5">
        <h2 className="text-[13px] font-semibold text-muted">Who are you practising with?</h2>
        {personalisedOk ? (
          <div className="flex flex-wrap gap-2">
            <Chip active={mode === "personalised"} onClick={() => setMode("personalised")}>
              Built from what {partner} shared
            </Chip>
            <Chip active={mode === "generic"} onClick={() => setMode("generic")}>
              A generic partner
            </Chip>
          </div>
        ) : (
          <p className="text-[15px] text-muted">A generic partner. {partner} hasn't shared details for practice, so it knows nothing about them.</p>
        )}
        <p className="flex items-start gap-2 text-[13px] text-muted">
          <ShieldIcon className="mt-0.5 shrink-0 text-mint" />
          <span>It's a practice partner, not {partner}. It only knows what they chose to share, and stops using it the moment they withdraw.</span>
        </p>
      </section>

      <section className="ag-up ag-d3 relative space-y-3 rounded-[24px] bg-card p-5">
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
        {mic === "checking" && slow && (
          <div className="flex flex-wrap items-center gap-3 rounded-[14px] bg-alert/10 px-3.5 py-3" role="status">
            <p className="min-w-0 flex-1 text-[14px] leading-[1.35]">
              Still waiting for the microphone. Look for the permission prompt near the address bar, or check the site settings.
            </p>
            <button type="button" onClick={() => void checkMic()} className="h-9 rounded-full bg-fill px-4 text-[14px] font-semibold hover:bg-hairline">
              Try again
            </button>
          </div>
        )}
        <p className="text-[13px] text-muted">
          Your browser's speech service turns your voice into text (in Chrome, that is Google's). The text goes to Anthropic's Claude AI, a US
          company, to write the replies. AICupid keeps no audio.
        </p>
      </section>

      {error && (
        <p className="relative text-center text-[15px] text-alert" role="alert">
          {error}
        </p>
      )}

      <div className="ag-up ag-d4 relative mx-auto flex max-w-md flex-col items-center gap-3.5">
        <button onClick={start} disabled={mic !== "ok" || busy} className="ag-btn w-full">
          {busy ? "Starting…" : `Start the date · session ${Math.min(me.sessionsUsed + 1, me.sessionCap)} of ${me.sessionCap}`}
        </button>
        <p className="text-center text-[13px] text-muted">A date where you don't say anything isn't counted.</p>
      </div>
    </div>
  );
}
