// The practice partner on a "date" stage. It is never the match's face: FirstDate matches are
// faceless, and the simulation must never pass as the real person. Always labelled.
import type { Profile } from "../../../shared/types";

interface Props {
  profile: Profile;
  speaking: boolean;
  thinking: boolean;
  /** Increments on every spoken word. */
  wordTick: number;
  caption: string;
}

/** A neutral illustrated partner with a mouth that moves on each word. */
function PartnerFigure({ initial, mouthOpen }: { initial: string; mouthOpen: boolean }) {
  return (
    <svg viewBox="0 0 300 340" className="h-full w-full" role="img" aria-label="Simulated practice partner">
      <rect width="300" height="340" fill="#2b2833" />
      <path d="M40 340c4-74 50-112 110-112s106 38 110 112z" fill="#4a4554" />
      <ellipse cx="150" cy="148" rx="70" ry="82" fill="#6d6678" />
      <ellipse cx="124" cy="140" rx="6" ry="8" fill="#16151b" />
      <ellipse cx="176" cy="140" rx="6" ry="8" fill="#16151b" />
      {mouthOpen ? (
        <ellipse cx="150" cy="184" rx="14" ry="9" fill="#16151b" />
      ) : (
        <path d="M134 182q16 10 32 0" stroke="#16151b" strokeWidth="6" fill="none" strokeLinecap="round" />
      )}
      <text x="150" y="300" textAnchor="middle" fontSize="40" fontFamily="Fraunces Variable, serif" fill="#e9e1d6">
        {initial}
      </text>
    </svg>
  );
}

export default function Avatar({ profile, speaking, thinking, wordTick, caption }: Props) {
  const name = profile.practicePass ? profile.firstName : "Practice partner";
  return (
    <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-[28px] bg-night pb-4 pt-14 md:h-full md:min-h-[420px] md:py-0">
      {/* A dim café: warm light from the table, dark room behind. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(120% 70% at 50% 110%, rgba(240,180,94,0.35), transparent 60%), linear-gradient(180deg, #1b1a21 0%, #16151b 100%)",
        }}
      />
      <div className="absolute left-4 top-4 z-10 rounded-full border border-candle/60 px-3 py-1 text-sm font-semibold text-candle">
        Simulation, not your match
      </div>

      <div className="relative z-10 flex flex-col items-center gap-4 px-6 md:gap-5">
        <div className="relative">
          {speaking && (
            <div key={wordTick} className="word-ripple pointer-events-none absolute -inset-3 rounded-[34px] border-2 border-candle" />
          )}
          <div className="relative aspect-[30/34] w-[min(24vw,260px)] md:w-[min(50vw,260px)] overflow-hidden rounded-[28px] border border-white/15 shadow-2xl">
            <PartnerFigure initial={name.charAt(0)} mouthOpen={speaking && wordTick % 2 === 1} />
          </div>
          <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-paper px-4 py-1.5 text-sm font-semibold text-ink shadow">
            {profile.practicePass ? `Practising with ${name}` : "Generic practice partner"}
          </div>
        </div>

        <div className="min-h-9 max-w-xl text-center md:min-h-[4.5rem]" aria-live="polite">
          {thinking ? (
            <span className="text-3xl tracking-widest text-candle">
              <span className="thinking-dot">•</span>
              <span className="thinking-dot">•</span>
              <span className="thinking-dot">•</span>
            </span>
          ) : (
            <p className="hidden font-display text-2xl leading-snug text-paper md:block md:text-[1.7rem]">{caption}</p>
          )}
        </div>
      </div>
    </div>
  );
}
