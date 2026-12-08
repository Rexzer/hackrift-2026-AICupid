// Sign-up demo: pick the stand-in face and voice your match will see in their practice.
// Library faces and stock voices only. There is no upload, camera or face generation, by design.
import { useEffect, useRef, useState } from "react";
import type { Profile } from "../../../shared/types";
import { STAND_IN_FACES, STAND_IN_VOICES, type StandInVoice } from "../../../shared/standIns";
import { speak, type SpeakHandle } from "../speech";
import { CheckIcon, PlayIcon } from "./ui";

interface Props {
  me: Profile;
  onSave: (me: Profile) => void;
  onBack: () => void;
}

const VOICES: { id: StandInVoice; label: string; sample: string }[] = [
  { id: "warm", label: "Warm", sample: "Hi, I'm glad we matched. How's your week going?" },
  { id: "bright", label: "Bright", sample: "Hi there! I'm so glad we matched. How's your week going?" },
  { id: "calm", label: "Calm", sample: "Hello. It's nice to meet you. How has your week been?" },
];

export default function StandInPicker({ me, onSave, onBack }: Props) {
  const [faceId, setFaceId] = useState<string | undefined>(me.standIn?.faceId);
  const [voice, setVoice] = useState<StandInVoice>(me.standIn?.voice ?? "warm");
  const speaking = useRef<SpeakHandle | null>(null);
  useEffect(() => () => speaking.current?.cancel(), []);

  const play = (v: StandInVoice, sample: string) => {
    setVoice(v);
    speaking.current?.cancel();
    const withVoice: Profile = { ...me, voice: { gender: me.voice?.gender, ...STAND_IN_VOICES[v] } };
    speaking.current = speak(sample, withVoice, { onWord: () => {}, onEnd: () => {} });
  };

  const save = () => {
    if (!faceId) return;
    speaking.current?.cancel();
    // Choosing a stand-in means you want your match to see it: it goes on the shared list, and you can switch it off on the consent screen.
    onSave({ ...me, standIn: { faceId, voice }, shared: me.shared.includes("standIn") ? me.shared : [...me.shared, "standIn"] });
  };

  return (
    <div className="relative mx-auto max-w-3xl space-y-6 px-4 py-8 md:py-12">
      <div className="ag-glow -top-32 left-1/2 -translate-x-1/2" aria-hidden />
      <button onClick={onBack} className="ag-link ag-back relative">
        Your match
      </button>
      <header className="ag-up relative text-center">
        <div className="ag-eyebrow">Sign up · demo</div>
        <h1 className="ag-headline mt-2 text-[34px] md:text-[48px]">
          Pick your <span className="ag-gradient">stand-in.</span>
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-[17px] leading-[1.4] text-muted">
          Your match practises with a face and a voice that stand in for you. Choose from the library below.
        </p>
      </header>

      <section className="ag-up ag-d1 relative" aria-label="Stand-in faces">
        <ul className="grid grid-cols-4 gap-2 sm:gap-3">
          {STAND_IN_FACES.map((f) => {
            const ready = Boolean(f.listen);
            const picked = faceId === f.id;
            return (
              <li key={f.id}>
                <button
                  onClick={() => ready && setFaceId(f.id)}
                  disabled={!ready}
                  aria-pressed={picked}
                  aria-label={ready ? `Face ${f.label}` : `Face ${f.label}, coming soon`}
                  className={`relative block aspect-[3/4] w-full overflow-hidden rounded-[20px] bg-card text-left ${
                    picked ? "ring-2 ring-lilac" : "ring-[0.5px] ring-hairline"
                  } ${ready ? "" : "cursor-not-allowed"}`}
                >
                  {ready ? (
                    <video
                      src={f.listen}
                      poster={f.poster}
                      muted
                      autoPlay
                      loop
                      playsInline
                      preload="auto"
                      aria-hidden
                      className="absolute inset-0 h-full w-full object-cover object-[50%_30%]"
                    />
                  ) : (
                    <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-fill text-muted">
                      <span className="text-3xl font-semibold text-hairline">{f.label}</span>
                      <span className="text-[11px] sm:text-[12px]">Coming soon</span>
                    </span>
                  )}
                  {picked && (
                    <span className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-lilac text-on-lilac">
                      <CheckIcon size={16} />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="ag-up ag-d2 relative rounded-[24px] bg-card px-4 py-4">
        <h2 className="text-[13px] font-semibold text-muted">Partner voice</h2>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Partner voice">
          {VOICES.map((v) => (
            <div
              key={v.id}
              className={`flex min-h-[52px] items-center justify-between gap-2 rounded-full px-4 ${voice === v.id ? "bg-lilac/12 ring-1 ring-lilac" : "bg-fill"}`}
            >
              <button role="radio" aria-checked={voice === v.id} onClick={() => setVoice(v.id)} className="h-11 flex-1 text-left text-[16px] font-semibold">
                {v.label}
              </button>
              <button
                onClick={() => play(v.id, v.sample)}
                aria-label={`Play the ${v.label} voice`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lilac"
              >
                <PlayIcon />
              </button>
            </div>
          ))}
        </div>
      </section>

      <p className="ag-up ag-d3 relative text-center text-[13px] text-muted">
        Only shown in your match's practice, labelled as your stand-in. Never your photo.
      </p>

      <div className="ag-up ag-d4 relative mx-auto flex max-w-md flex-col items-center gap-3">
        <button onClick={save} disabled={!faceId} className="ag-btn w-full">
          Use this stand-in
        </button>
        {!faceId && <p className="text-[13px] text-muted">Pick a face to continue.</p>}
      </div>
    </div>
  );
}
