// Your avatar: the face and voice that stand in for you in your date's personalised practice. Pick
// Woman or Man to see that set's 3 avatars, then a stock voice. Library avatars only: no upload, camera
// or face generation, by design. Only shown, never sent to the AI, and not a shared detail, so saving
// changes no consent and doesn't end anyone's practice. Gender only filters the list: it isn't stored.
import { useEffect, useRef, useState } from "react";
import type { AvatarChoice, AvatarVoice } from "../../../../shared/v2/types";
import type { Profile } from "../../../../shared/types";
import { STAND_IN_VOICES, avatarsFor, faceById } from "../../../../shared/standIns";
import { api, errorText } from "../../v2";
import { speak, type SpeakHandle } from "../../speech";
import { CheckIcon, PlayIcon } from "../ui";

type Gender = "female" | "male";

const GENDERS: { id: Gender; label: string }[] = [
  { id: "female", label: "Woman" },
  { id: "male", label: "Man" },
];

const VOICES: { id: AvatarVoice; label: string; sample: string }[] = [
  { id: "warm", label: "Warm", sample: "Hi, it's nice to finally meet you. How's your week going?" },
  { id: "bright", label: "Bright", sample: "Hi there! So nice to meet you. How's your week going?" },
  { id: "calm", label: "Calm", sample: "Hello. It's nice to meet you. How has your week been?" },
];

interface Props {
  partnerName: string;
  initial: AvatarChoice | null;
}

export default function AvatarPicker({ partnerName, initial }: Props) {
  const [saved, setSaved] = useState<AvatarChoice | null>(initial);
  const [gender, setGender] = useState<Gender | undefined>(faceById(initial?.faceId)?.gender);
  const [faceId, setFaceId] = useState<string | undefined>(initial?.faceId);
  const [voice, setVoice] = useState<AvatarVoice>(initial?.voice ?? "warm");
  /** Avatars whose still image failed to load: shown as "Coming soon" and not pickable. */
  const [broken, setBroken] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const speaking = useRef<SpeakHandle | null>(null);
  useEffect(() => () => speaking.current?.cancel(), []);

  const avatars = gender ? avatarsFor(gender) : [];
  // An avatar whose image failed can't be saved, even if it was picked before it failed.
  const pickedValid = Boolean(faceId && !broken.has(faceId) && avatars.some((a) => a.id === faceId));
  const changed = !saved || saved.faceId !== faceId || saved.voice !== voice;

  const chooseGender = (g: Gender) => {
    if (g === gender) return;
    setGender(g);
    setFaceId(undefined); // a different set: pick again
    setNote(null);
  };

  const play = (v: AvatarVoice, sample: string) => {
    setVoice(v);
    setNote(null);
    speaking.current?.cancel();
    const g = gender ?? "female";
    const p = { id: "voice-sample", firstName: "", age: 27, verified: { singpass: false }, practicePass: true, shared: [], prompts: [], personality: [], interests: [] } as Profile;
    speaking.current = speak(sample, { ...p, gender: g, voice: { gender: g, ...STAND_IN_VOICES[v] } }, { onWord: () => {}, onEnd: () => {} });
  };

  const save = async (next: AvatarChoice | null) => {
    setBusy(true);
    setNote(null);
    try {
      const r = await api.setAvatar(next);
      setSaved(r.avatar);
      if (!r.avatar) {
        setFaceId(undefined);
        setGender(undefined);
      }
      setNote(r.avatar ? "Saved. It shows from your date's next line." : "Removed. Your date's practice shows a silhouette from their next line.");
    } catch (err) {
      setNote(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="ag-up ag-d1 relative space-y-3 rounded-[24px] bg-card p-4" aria-labelledby="avatar-heading">
      <div>
        <h2 id="avatar-heading" className="text-[17px] font-semibold">
          Your avatar
        </h2>
        <p className="mt-1 text-[14px] leading-[1.4] text-muted">
          {partnerName}'s practice partner shows this avatar and uses this voice, labelled as your avatar. Never your photo, and never sent to the AI.
          It shows only while you let {partnerName} practise with your details.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Avatar set">
        {GENDERS.map((g) => (
          <button
            key={g.id}
            role="radio"
            aria-checked={gender === g.id}
            onClick={() => chooseGender(g.id)}
            className={`h-11 rounded-full text-[15px] font-semibold ${gender === g.id ? "bg-lilac/12 text-fg ring-1 ring-lilac" : "bg-fill text-fg"}`}
          >
            {g.label}
          </button>
        ))}
      </div>

      {gender && (
        <ul className="grid grid-cols-3 gap-2" aria-label="Avatars">
          {avatars.map((f) => {
            const ready = !broken.has(f.id);
            const picked = faceId === f.id;
            return (
              <li key={f.id}>
                <button
                  onClick={() => {
                    if (!ready) return;
                    setFaceId(f.id);
                    setNote(null);
                  }}
                  disabled={!ready}
                  aria-pressed={picked}
                  aria-label={ready ? `Avatar ${f.label}: ${f.alt}` : `Avatar ${f.label}, coming soon`}
                  className={`relative block aspect-[3/4] w-full overflow-hidden rounded-[18px] bg-fill ${picked ? "ring-2 ring-lilac" : "ring-[0.5px] ring-hairline"} ${
                    ready ? "" : "cursor-not-allowed"
                  }`}
                >
                  {ready ? (
                    <img
                      src={f.still}
                      alt=""
                      draggable={false}
                      onError={() => {
                        setBroken((b) => new Set(b).add(f.id));
                        setFaceId((id) => (id === f.id ? undefined : id));
                      }}
                      className="absolute inset-0 h-full w-full object-cover object-[50%_35%]"
                    />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center text-[12px] text-muted">Coming soon</span>
                  )}
                  {picked && (
                    <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-lilac text-on-lilac">
                      <CheckIcon size={14} />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {gender && (
        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Voice">
          {VOICES.map((v) => (
            <div key={v.id} className={`flex min-h-[44px] items-center justify-between rounded-full pl-3 pr-0.5 ${voice === v.id ? "bg-lilac/12 ring-1 ring-lilac" : "bg-fill"}`}>
              <button
                role="radio"
                aria-checked={voice === v.id}
                onClick={() => {
                  setVoice(v.id);
                  setNote(null);
                }}
                className="h-11 flex-1 text-left text-[14px] font-semibold"
              >
                {v.label}
              </button>
              <button onClick={() => play(v.id, v.sample)} aria-label={`Play the ${v.label} voice`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lilac">
                <PlayIcon />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => faceId && void save({ faceId, voice })} disabled={busy || !pickedValid || !changed} className="ag-btn h-11 px-5 text-[15px]">
          {busy ? "Saving…" : saved ? "Save avatar" : "Use this avatar"}
        </button>
        {saved && (
          <button onClick={() => void save(null)} disabled={busy} className="ag-link text-[15px]">
            Remove my avatar
          </button>
        )}
      </div>
      <p className="text-[13px] text-muted" role="status">
        {note ?? (!gender ? "Choose a set to see the avatars." : !pickedValid ? "Pick an avatar." : "")}
      </p>
    </section>
  );
}
