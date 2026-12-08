// Sign-up demo: say your gender, pick one of the 3 avatars for it, and pick a voice. Your match practises
// with that avatar and voice, labelled as your avatar. Library avatars and stock voices only: there is no
// upload, camera or face generation, by design.
import { useEffect, useRef, useState } from "react";
import type { Profile } from "../../../shared/types";
import { STAND_IN_VOICES, avatarsFor, type StandInVoice } from "../../../shared/standIns";
import { speak, type SpeakHandle } from "../speech";
import { CheckIcon, PlayIcon } from "./ui";

interface Props {
  me: Profile;
  onSave: (me: Profile) => void;
  onBack: () => void;
}

type Gender = "female" | "male";

const GENDERS: { id: Gender; label: string }[] = [
  { id: "female", label: "Woman" },
  { id: "male", label: "Man" },
];

const VOICES: { id: StandInVoice; label: string; sample: string }[] = [
  { id: "warm", label: "Warm", sample: "Hi, I'm glad we matched. How's your week going?" },
  { id: "bright", label: "Bright", sample: "Hi there! I'm so glad we matched. How's your week going?" },
  { id: "calm", label: "Calm", sample: "Hello. It's nice to meet you. How has your week been?" },
];

export default function StandInPicker({ me, onSave, onBack }: Props) {
  const [gender, setGender] = useState<Gender | undefined>(me.gender);
  const [faceId, setFaceId] = useState<string | undefined>(me.standIn?.faceId);
  const [voice, setVoice] = useState<StandInVoice>(me.standIn?.voice ?? "warm");
  /** Avatars whose still image failed to load: shown as "Coming soon" and not pickable. */
  const [broken, setBroken] = useState<Set<string>>(new Set());
  const speaking = useRef<SpeakHandle | null>(null);
  useEffect(() => () => speaking.current?.cancel(), []);

  const avatars = gender ? avatarsFor(gender) : [];
  // A saved avatar of the other gender (or an older saved avatar no longer in the library) is not a valid pick.
  const pickedValid = Boolean(faceId && avatars.some((a) => a.id === faceId));

  const chooseGender = (g: Gender) => {
    if (g === gender) return;
    setGender(g);
    setFaceId(undefined); // changing gender clears the avatar pick
  };

  const play = (v: StandInVoice, sample: string) => {
    setVoice(v);
    speaking.current?.cancel();
    const g = gender ?? me.gender ?? me.voice?.gender;
    const withVoice: Profile = { ...me, gender: g, voice: { gender: g, ...STAND_IN_VOICES[v] } };
    speaking.current = speak(sample, withVoice, { onWord: () => {}, onEnd: () => {} });
  };

  const canSave = Boolean(gender && pickedValid);
  const save = () => {
    if (!gender || !faceId || !pickedValid) return;
    speaking.current?.cancel();
    // Choosing an avatar means you want your match to see it: it goes on the shared list, and you can switch it off on the consent screen.
    onSave({
      ...me,
      gender,
      voice: { ...me.voice, gender },
      standIn: { faceId, voice },
      shared: me.shared.includes("standIn") ? me.shared : [...me.shared, "standIn"],
    });
  };

  return (
    <div className="relative mx-auto max-w-3xl space-y-3 px-4 py-4 md:space-y-6 md:py-12">
      <div className="ag-glow -top-32 left-1/2 -translate-x-1/2" aria-hidden />
      <button onClick={onBack} className="ag-link ag-back relative">
        Your match
      </button>
      <header className="ag-up relative text-center">
        <div className="ag-eyebrow">Sign up · demo</div>
        <h1 className="ag-headline mt-1 text-[30px] md:mt-2 md:text-[48px]">
          Pick your <span className="ag-gradient">avatar.</span>
        </h1>
        <p className="mx-auto mt-1.5 max-w-lg text-[15px] leading-[1.35] text-muted md:mt-3 md:text-[17px]">
          Your match practises with an avatar and a voice that stand in for you.
        </p>
      </header>

      <section className="ag-up ag-d1 relative" aria-labelledby="gender-label">
        <h2 id="gender-label" className="text-[13px] font-semibold text-muted">
          Your gender
        </h2>
        <div className="mt-1.5 grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="gender-label">
          {GENDERS.map((g) => (
            <button
              key={g.id}
              role="radio"
              aria-checked={gender === g.id}
              onClick={() => chooseGender(g.id)}
              className={`h-11 rounded-full text-[16px] font-semibold ${gender === g.id ? "bg-lilac/12 text-fg ring-1 ring-lilac" : "bg-fill text-fg"}`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </section>

      <section className="ag-up ag-d2 relative" aria-label="Avatars">
        {!gender ? (
          <p className="py-4 text-center text-[15px] text-muted md:py-6">Choose your gender to see your avatars.</p>
        ) : (
          <ul className="grid grid-cols-3 gap-2 sm:gap-3">
            {avatars.map((f) => {
              const ready = !broken.has(f.id);
              const picked = faceId === f.id;
              return (
                <li key={f.id}>
                  <button
                    onClick={() => ready && setFaceId(f.id)}
                    disabled={!ready}
                    aria-pressed={picked}
                    aria-label={ready ? `Avatar ${f.label}: ${f.alt}` : `Avatar ${f.label}, coming soon`}
                    className={`relative block aspect-[3/4] w-full overflow-hidden rounded-[20px] bg-card text-left ${
                      picked ? "ring-2 ring-lilac" : "ring-[0.5px] ring-hairline"
                    } ${ready ? "" : "cursor-not-allowed"}`}
                  >
                    {ready ? (
                      <img
                        src={f.still}
                        alt=""
                        draggable={false}
                        onError={() => setBroken((b) => new Set(b).add(f.id))}
                        className="absolute inset-0 h-full w-full object-cover object-[50%_35%]"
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
        )}
      </section>

      <section className="ag-up ag-d3 relative rounded-[24px] bg-card px-3 py-3 md:px-4 md:py-4">
        <h2 className="text-[13px] font-semibold text-muted">Partner voice</h2>
        <div className="mt-2 grid grid-cols-3 gap-1.5 md:mt-3 md:gap-2" role="radiogroup" aria-label="Partner voice">
          {VOICES.map((v) => (
            <div
              key={v.id}
              className={`flex min-h-[44px] items-center justify-between gap-0.5 rounded-full pl-3 pr-0.5 md:gap-2 md:px-4 ${voice === v.id ? "bg-lilac/12 ring-1 ring-lilac" : "bg-fill"}`}
            >
              <button role="radio" aria-checked={voice === v.id} onClick={() => setVoice(v.id)} className="h-11 flex-1 text-left text-[15px] font-semibold md:text-[16px]">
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

      <p className="ag-up ag-d3 relative text-center text-[12px] leading-[1.35] text-muted md:text-[13px]">
        Only shown in your match's practice, labelled as your avatar. Never your photo.
      </p>

      <div className="ag-up ag-d4 relative mx-auto flex max-w-md flex-col items-center gap-2 pb-2">
        <button onClick={save} disabled={!canSave} className="ag-btn w-full">
          Use this avatar
        </button>
        {!gender ? null : !canSave && <p className="text-[13px] text-muted">Pick an avatar to continue.</p>}
      </div>
    </div>
  );
}
