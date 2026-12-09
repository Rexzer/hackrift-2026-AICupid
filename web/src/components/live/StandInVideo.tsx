// The match's avatar on the live stage. Four cases, in order:
// 1. The avatar has talk and listen clips (all six library avatars do): two stacked looping videos, "talk" while she
//    speaks and "listen" otherwise. Both stay playing so a switch is a 250 ms crossfade with no black frame.
// 2. Fallback: only a talk clip, because the avatar lists no listen clip or its listen clip fails to load or play. The
//    animated still (AvatarStill, breathing) is the base layer and the talk video sits on top. The talk video fades in
//    while she speaks and out when she stops, a 250 ms crossfade, and keeps playing muted underneath so it never
//    restarts with a flash.
// 3. The avatar has only a still image, or its talk clip fails to load or play: the still image, animated a little
//    (AvatarStill: nod on each word and a glow while talking, breathing otherwise). Below 1024 px the avatar sits in a
//    framed box (see .ag-avatar-frame) so the whole head and shoulders show between the labels at the top and the
//    caption at the bottom; from 1024 px it fills the stage. The frame is used for every case above.
// 4. No avatar, an older saved avatar that is no longer in the library, or the still image itself fails (cases 2 and 3
//    need it): the faceless Afterglow silhouette, and onFail tells the stage to drop the "chosen avatar" label. No error is shown.
// Reduced motion: no clips at all. The still image shows (case 3), and AvatarStill keeps it still.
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

const REDUCE_MOTION = "(prefers-reduced-motion: reduce)";

/** True while the user asks for reduced motion; follows the setting if it changes mid-date. */
function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(REDUCE_MOTION).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(REDUCE_MOTION);
    if (!mq) return;
    const update = () => setReduce(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduce;
}

export default function StandInVideo({ face, mode, profile, speaking, wordTick = 0, className = "", onFail }: Props) {
  const reduceMotion = useReducedMotion();
  const talk = useRef<HTMLVideoElement>(null);
  const listen = useRef<HTMLVideoElement>(null);
  // Failures are remembered per avatar id, so a different avatar gets a fresh chance without a reset effect. (A reset
  // effect on mount runs after the child's own mount effect and would erase a failure it had just reported.)
  const [talkFailedFor, setTalkFailedFor] = useState<string | undefined>();
  const [listenFailedFor, setListenFailedFor] = useState<string | undefined>();
  const [stillFailedFor, setStillFailedFor] = useState<string | undefined>();
  const stillFailed = Boolean(face) && stillFailedFor === face?.id;
  // Under reduced motion the clips are never used: looping video is motion.
  const hasTalk = !reduceMotion && Boolean(face?.talk) && !(Boolean(face) && talkFailedFor === face?.id);
  const hasListen = !reduceMotion && Boolean(face?.listen) && !(Boolean(face) && listenFailedFor === face?.id);
  /** Case 1: both clips. */
  const bothClips = hasTalk && hasListen;
  /** Case 2 (fallback): a talk clip over the animated still. */
  const talkOnly = hasTalk && !hasListen;

  useEffect(() => {
    if (!hasTalk) return;
    const id = face?.id;
    for (const [v, fail] of [
      [talk.current, () => setTalkFailedFor(id)],
      [listen.current, () => setListenFailedFor(id)],
    ] as const) {
      if (!v) continue;
      v.muted = true; // React does not always reflect the muted attribute
      // Autoplay refused: that clip counts as failed, as for a clip that does not load.
      v.play().catch(fail);
    }
  }, [hasTalk, hasListen, face?.id]);

  const failStill = () => {
    setStillFailedFor(face?.id);
    onFail?.();
  };

  // Case 4: nothing to show. Cases 2 and 3 need the still image; case 1 does not.
  if (!face || (!bothClips && (!face.still || stillFailed))) {
    return (
      <div className={className} aria-hidden>
        <AvatarFill profile={profile} speaking={speaking} wordTick={wordTick} />
      </div>
    );
  }

  // Case 3: a still image only.
  if (!hasTalk) {
    return (
      <div className={className} aria-hidden>
        <div className="ag-avatar-frame">
          <AvatarStill src={face.still} talking={mode === "talk"} wordTick={wordTick} onError={failStill} />
        </div>
      </div>
    );
  }

  const clip = (
    ref: React.RefObject<HTMLVideoElement | null>,
    src: string,
    active: boolean,
    onFailClip: () => void,
    poster?: string,
  ) => (
    <video
      ref={ref}
      src={src}
      poster={poster}
      muted
      autoPlay
      loop
      playsInline
      preload="auto"
      onError={onFailClip} // a failed talk clip drops to case 3, a failed listen clip to case 2
      className={`absolute inset-0 h-full w-full object-cover object-[50%_35%] transition-opacity duration-[250ms] motion-reduce:duration-0 ${
        active ? "opacity-100" : "opacity-0"
      }`}
    />
  );
  const failTalk = () => setTalkFailedFor(face.id);
  const failListen = () => setListenFailedFor(face.id);

  // Case 2: the still is the base layer (breathing, never "talking": the talk clip does the moving), the talk clip fades over it.
  if (talkOnly) {
    return (
      <div className={`overflow-hidden bg-bg ${className}`} aria-hidden>
        <div className="ag-avatar-frame">
          <AvatarStill src={face.still} talking={false} wordTick={wordTick} onError={failStill} />
          {/* No poster: the still is already underneath, and a second request for the same image can swallow its error event. */}
          {clip(talk, face.talk!, mode === "talk", failTalk)}
        </div>
      </div>
    );
  }

  // Case 1: two clips.
  return (
    <div className={`overflow-hidden bg-bg ${className}`} aria-hidden>
      <div className="ag-avatar-frame bg-cover bg-[position:50%_35%]" style={{ backgroundImage: `url(${face.still})` }}>
        {clip(listen, face.listen!, mode === "listen", failListen, face.still)}
        {clip(talk, face.talk!, mode === "talk", failTalk, face.still)}
      </div>
    </div>
  );
}
