// Small shared pieces for Style A · Afterglow: stroke icons and a live deletion countdown.
import { useEffect, useState } from "react";

type IconProps = { size?: number; className?: string };
const stroke = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  className,
});

export const ShieldIcon = ({ size = 14, className }: IconProps) => (
  <svg {...stroke(size, className)}>
    <path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" />
  </svg>
);
export const ClockIcon = ({ size = 16, className }: IconProps) => (
  <svg {...stroke(size, className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);
export const BulbIcon = ({ size = 18, className }: IconProps) => (
  <svg {...stroke(size, className)}>
    <path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z" />
  </svg>
);
export const MicIcon = ({ size = 18, className }: IconProps) => (
  <svg {...stroke(size, className)}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0014 0M12 18v3" />
  </svg>
);
export const CheckIcon = ({ size = 16, className }: IconProps) => (
  <svg {...stroke(size, className)} strokeWidth={2.4}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

/** Time left until `expiresAt` as HH:MM:SS, ticking every second. */
export function useCountdown(expiresAt?: number): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  if (!expiresAt) return "72:00:00";
  const s = Math.max(0, Math.floor((expiresAt - now) / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** Inline countdown text, so only this span re-renders each second. */
export function Countdown({ expiresAt, className }: { expiresAt?: number; className?: string }) {
  const t = useCountdown(expiresAt);
  return <b className={`font-semibold tabular-nums text-fg ${className ?? ""}`}>{t}</b>;
}

export const MicOffIcon = ({ size = 18, className }: IconProps) => (
  <svg {...stroke(size, className)}>
    <path d="M9 9v2a3 3 0 005.1 2.1M15 10V6a3 3 0 00-5.9-.8" />
    <path d="M5 11a7 7 0 0011.5 5.3M19 11a7 7 0 01-.6 2.8M12 18v3M4 4l16 16" />
  </svg>
);
/** "CC": the subtitles toggle. */
export const SubtitlesIcon = ({ size = 22, className }: IconProps) => (
  <svg {...stroke(size, className)}>
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="M10 10.5a2 2 0 100 3M16 10.5a2 2 0 100 3" />
  </svg>
);
export const PauseIcon = ({ size = 20, className }: IconProps) => (
  <svg {...stroke(size, className)}>
    <path d="M9 6v12M15 6v12" />
  </svg>
);
export const PlayIcon = ({ size = 20, className }: IconProps) => (
  <svg {...stroke(size, className)}>
    <path d="M8 5l11 7-11 7z" />
  </svg>
);
export const CloseIcon = ({ size = 22, className }: IconProps) => (
  <svg {...stroke(size, className)}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
