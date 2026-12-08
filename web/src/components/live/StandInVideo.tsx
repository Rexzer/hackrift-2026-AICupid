// The match's chosen stand-in face as two stacked looping clips: "talk" while she speaks, "listen"
// otherwise. Both stay playing so a switch is a 250 ms crossfade with no black frame. If the face has
// no clips, or a clip fails, the Afterglow portrait takes over with no error shown.
// The caller sets the size and position (e.g. "absolute inset-0"): do not add a position class here,
// because Tailwind emits `relative` after `absolute` and would silently win over it.
import { useEffect, useRef, useState } from "react";
import type { Profile } from "../../../../shared/types";
import type { StandInFace } from "../../../../shared/standIns";
import { AvatarFill } from "../Avatar";

interface Props {
  face?: StandInFace;
  mode: "talk" | "listen";
  /** Used only by the Afterglow fallback. */
  profile: Profile;
  speaking?: boolean;
  wordTick?: number;
  className?: string;
  /** Called once if the face's clips cannot play, so the stage can drop the "stand-in face" label. */
  onFail?: () => void;
}

export default function StandInVideo({ face, mode, profile, speaking, wordTick, className = "", onFail }: Props) {
  const talk = useRef<HTMLVideoElement>(null);
  const listen = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const hasClips = Boolean(face?.talk && face?.listen);

  // A different face gets a fresh chance.
  useEffect(() => setFailed(false), [face?.id]);

  useEffect(() => {
    if (!hasClips || failed) return;
    for (const v of [talk.current, listen.current]) {
      if (!v) continue;
      v.muted = true; // React does not always reflect the muted attribute
      v.play().catch(() => {}); // autoplay refusal: the poster shows, nothing else to do
    }
  }, [hasClips, failed, face?.id]);

  if (!face || !hasClips || failed) {
    return (
      <div className={className} aria-hidden>
        <AvatarFill profile={profile} speaking={speaking} wordTick={wordTick} />
      </div>
    );
  }

  const clip = (ref: React.RefObject<HTMLVideoElement | null>, src: string, active: boolean) => (
    <video
      ref={ref}
      src={src}
      poster={face.poster}
      muted
      autoPlay
      loop
      playsInline
      preload="auto"
      onError={() => {
        setFailed(true);
        onFail?.();
      }}
      className={`absolute inset-0 h-full w-full object-cover object-[50%_30%] transition-opacity duration-[250ms] motion-reduce:duration-0 ${
        active ? "opacity-100" : "opacity-0"
      }`}
    />
  );

  return (
    <div
      className={`overflow-hidden bg-card bg-cover bg-[position:50%_30%] ${className}`}
      style={face.poster ? { backgroundImage: `url(${face.poster})` } : undefined}
      aria-hidden
    >
      {clip(listen, face.listen!, mode === "listen")}
      {clip(talk, face.talk!, mode === "talk")}
    </div>
  );
}
