// The Afterglow portrait: a faceless lit silhouette (head and shoulders), used on the live stage when
// there is no avatar, or its still image fails. It is never a photo or a drawn face of the match, and the
// simulation must never pass as the real person: no eyes, no mouth, no initial. Always labelled by the stage.
import { useEffect, useState } from "react";
import type { Profile } from "../../../shared/types";

/** True on laptop and projector widths, where the stage is wide and the whole figure should fit. */
function useWide() {
  const query = "(min-width: 1024px)";
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

/**
 * Head and shoulders in dark gradients with a lilac rim light, a soft glow ring behind the head that
 * pulses while she talks, and a slow breathing motion. Colours are the Afterglow tokens.
 */
function Silhouette({ speaking }: { speaking: boolean }) {
  const wide = useWide();
  return (
    <svg
      viewBox="0 0 400 600"
      preserveAspectRatio={wide ? "xMidYMax meet" : "xMidYMid slice"}
      className="h-full w-full"
      role="img"
      aria-label="Simulated practice partner, shown as a silhouette"
    >
      <defs>
        <radialGradient id="ag-sil-bg" gradientUnits="userSpaceOnUse" cx="200" cy="230" r="560">
          <stop offset="0%" style={{ stopColor: "var(--color-fill)" }} />
          <stop offset="55%" style={{ stopColor: "var(--color-card)" }} />
          <stop offset="100%" style={{ stopColor: "var(--color-bg)" }} />
        </radialGradient>
        <linearGradient id="ag-sil-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: "var(--color-hairline)" }} />
          <stop offset="45%" style={{ stopColor: "var(--color-fill)" }} />
          <stop offset="100%" style={{ stopColor: "var(--color-bg)" }} />
        </linearGradient>
        <linearGradient id="ag-sil-rim" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" style={{ stopColor: "var(--color-lilac)", stopOpacity: 0.9 }} />
          <stop offset="55%" style={{ stopColor: "var(--color-lilac)", stopOpacity: 0.15 }} />
          <stop offset="100%" style={{ stopColor: "var(--color-lilac)", stopOpacity: 0 }} />
        </linearGradient>
        <radialGradient id="ag-sil-halo" cx="50%" cy="50%" r="50%">
          <stop offset="55%" style={{ stopColor: "var(--color-lilac)", stopOpacity: 0 }} />
          <stop offset="80%" style={{ stopColor: "var(--color-lilac)", stopOpacity: 0.35 }} />
          <stop offset="100%" style={{ stopColor: "var(--color-lilac)", stopOpacity: 0 }} />
        </radialGradient>
        <filter id="ag-sil-soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>

      <rect x="-1600" y="-200" width="3600" height="900" fill="url(#ag-sil-bg)" />

      {/* Glow ring behind the head: steady and faint, pulsing while she talks. */}
      <circle cx="200" cy="225" r="150" fill="url(#ag-sil-halo)" className={speaking ? "ag-halo-talk" : "ag-halo-idle"} />

      <g className="ag-breathe">
        {/* Neck tapering into the shoulders. */}
        <path d="M176 310C176 338 170 348 150 356C90 372 50 408 40 455L36 600L364 600L360 455C350 408 310 372 250 356C230 348 224 338 224 310Z" fill="url(#ag-sil-body)" />
        {/* Head. */}
        <ellipse cx="200" cy="225" rx="76" ry="94" fill="url(#ag-sil-body)" />
        {/* Lilac rim light on the lit (left) edge of head and shoulder. */}
        <path d="M124 225c0-52 34-94 76-94" fill="none" stroke="url(#ag-sil-rim)" strokeWidth="5" strokeLinecap="round" filter="url(#ag-sil-soft)" />
        <path d="M150 356C90 372 50 408 40 455" fill="none" stroke="url(#ag-sil-rim)" strokeWidth="4" strokeLinecap="round" filter="url(#ag-sil-soft)" />
      </g>
    </svg>
  );
}

/** Full-bleed portrait for the live stage. Fills its (absolutely positioned) parent on every screen size. */
export function AvatarFill({ speaking = false }: { profile?: Profile; speaking?: boolean; wordTick?: number }) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-bg">
      <Silhouette speaking={speaking} />
    </div>
  );
}
