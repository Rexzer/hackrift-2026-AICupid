// The match's avatar on the live stage. Three cases, in order:
// 1. The avatar has talk and listen clips: two stacked looping videos, "talk" while she speaks and "listen"
//    otherwise. Both stay playing so a switch is a 250 ms crossfade with no black frame.
// 2. The avatar has only a still image, or its clips fail to play: the still image, animated a little (AvatarStill).
//    Below 1024 px the avatar sits in a framed box (see .ag-avatar-frame) so the whole head and shoulders show
//    between the labels at the top and the caption at the bottom; from 1024 px it fills the stage.
// 3. No avatar, an older saved avatar that is no longer in the library, or the still image itself fails: the faceless
//    Afterglow silhouette, and onFail tells the stage to drop the "chosen avatar" label. No error is shown.
// The caller sets the size and position (e.g. "absolute inset-0"): do not add a position class here,
// because Tailwind emits `relative` after `absolute` and would silently win over it.
import { useEffect, useRef, useState } from "react";
import type { Profile } from "../../../../shared/types";
import type { StandInFace } from "../../../../shared/standIns";
import { AvatarFill } from "../Avatar";
import AvatarStill from "./AvatarStill";

interface Props {
  face?: StandInFace;
  mode: "talk" | "listen";
  /** Used by the silhouette fallback. */
  profile: Profile;
  speaking?: boolean;
  wordTick?: number;
  className?: string;
  /** Called once if the avatar cannot be shown, so the stage can drop the "chosen avatar" label. */
  onFail?: () => void;
}

export default function StandInVideo({ face, mode, profile, speaking, wordTick = 0, className = "", onFail }: Props) {
  const talk = useRef<HTMLVideoElement>(null);
  const listen = useRef<HTMLVideoElement>(null);
  const [clipsFailed, setClipsFailed] = useState(false);
  const [stillFailed, setStillFailed] = useState(false);
  const hasClips = Boolean(face?.talk && face?.listen) && !clipsFailed;

  // A different avatar gets a fresh chance.
  useEffect(() => {
    setClipsFailed(false);
    setStillFailed(false);
  }, [face?.id]);

  useEffect(() => {
    if (!hasClips) return;
    for (const v of [talk.current, listen.current]) {
      if (!v) continue;
      v.muted = true; // React does not always reflect the muted attribute
      // Autoplay refused: fall back to the animated still (case 2), as for a clip that fails to load.
      v.play().catch(() => setClipsFailed(true));
    }
  }, [hasClips, face?.id]);

  const failStill = () => {
    setStillFailed(true);
    onFail?.();
  };

  // Case 3: nothing to show.
  if (!face || (!hasClips && (!face.still || stillFailed))) {
    return (
      <div className={className} aria-hidden>
        <AvatarFill profile={profile} speaking={speaking} wordTick={wordTick} />
      </div>
    );
  }

  // Case 2: a still image only.
  if (!hasClips) {
    return (
      <div className={className} aria-hidden>
        <div className="ag-avatar-frame">
          <AvatarStill src={face.still} talking={mode === "talk"} wordTick={wordTick} onError={failStill} />
        </div>
      </div>
    );
  }

  // Case 1: clips.
  const clip = (ref: React.RefObject<HTMLVideoElement | null>, src: string, active: boolean) => (
    <video
      ref={ref}
      src={src}
      poster={face.still}
      muted
      autoPlay
      loop
      playsInline
      preload="auto"
      onError={() => setClipsFailed(true)} // the still image takes over (case 2)
      className={`absolute inset-0 h-full w-full object-cover object-[50%_35%] transition-opacity duration-[250ms] motion-reduce:duration-0 ${
        active ? "opacity-100" : "opacity-0"
      }`}
    />
  );

  return (
    <div className={`overflow-hidden bg-bg ${className}`} aria-hidden>
      <div className="ag-avatar-frame bg-cover bg-[position:50%_35%]" style={{ backgroundImage: `url(${face.still})` }}>
        {clip(listen, face.listen!, mode === "listen")}
        {clip(talk, face.talk!, mode === "talk")}
      </div>
    </div>
  );
}
