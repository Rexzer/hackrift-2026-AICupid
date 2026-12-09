// An avatar that has only a still image: the image fills the stage and moves a little so it feels alive.
// Listening or thinking: slow breathing. Talking: a small nod on each spoken word and a soft lilac glow.
// With reduced motion the image stays still (the glow may still fade). If the image fails to load the
// caller falls back to the silhouette.
import { useEffect, useRef, useState } from "react";

interface Props {
  src: string;
  /** True while the partner is speaking. */
  talking: boolean;
  /** Increments on every spoken word. */
  wordTick: number;
  onError: () => void;
}

export default function AvatarStill({ src, talking, wordTick, onError }: Props) {
  const [nod, setNod] = useState(false);
  const img = useRef<HTMLImageElement>(null);

  // An image that failed before its error handler was attached (for example a second request for the same blocked file)
  // never reports it, so look once on mount.
  useEffect(() => {
    const el = img.current;
    if (el && el.complete && el.naturalWidth === 0) onError();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  // One short nod per spoken word. A CSS transition does the movement; the image is never remounted (that would flicker).
  useEffect(() => {
    if (!talking || wordTick === 0) return;
    setNod(true);
    const id = window.setTimeout(() => setNod(false), 120);
    return () => window.clearTimeout(id);
  }, [wordTick, talking]);

  return (
    <div className="absolute inset-0 overflow-hidden bg-bg">
      <div className="ag-avatar-breathe absolute inset-0">
        <img
          ref={img}
          src={src}
          alt=""
          onError={onError}
          draggable={false}
          className={`h-full w-full object-cover object-[50%_35%] transition-transform duration-[120ms] ease-out motion-reduce:transition-none ${
            nod && talking ? "ag-avatar-nod" : ""
          }`}
        />
      </div>
      <div className={`ag-avatar-glow pointer-events-none absolute inset-0 ${talking ? "ag-avatar-glow-on" : ""}`} aria-hidden />
    </div>
  );
}
