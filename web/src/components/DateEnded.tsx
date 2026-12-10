// Wrap-up after a live date: how long, how it went in numbers, and the nudge to do the real thing.
import { useState } from "react";
import type { Turn } from "../../../shared/types";
import { isQuestion } from "../../../shared/metrics";
import type { DateSummary } from "./live/LiveDate";

interface Props {
  turns: Turn[];
  summary: DateSummary;
  /** This date's number, and the cap. */
  practiceNo: number;
  sessionCap: number;
  /** When the pair closes. */
  expiresAt: number;
  /** Show the optional "sounds like me" rating (testing only). */
  fidelityMode?: boolean;
  /** The one optional "sounds like me" rating, as a list for the coach (empty when skipped). */
  onCoach: (fidelity: number[]) => void;
  onHome: () => void;
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function DateEnded({ turns, summary, practiceNo, sessionCap, expiresAt, fidelityMode = false, onCoach, onHome }: Props) {
  const [rating, setRating] = useState<number | null>(null);
  const mine = turns.filter((t) => t.who === "user");
  const hers = turns.filter((t) => t.who === "match");
  const questions = mine.filter((t) => isQuestion(t.text)).length;
  const minutes = Math.round(summary.durationSec / 60);
  const hours = Math.max(0, Math.round((expiresAt - Date.now()) / 3_600_000));
  const name = summary.partnerName;
  const nudges = summary.nudgeTopics.length;

  const rows: [string, string][] = [
    ["Turns", mine.length === hers.length ? `${mine.length} each` : `You ${mine.length}, ${name} ${hers.length}`],
    ["Questions you asked", String(questions)],
    ["Live nudges", nudges ? `${nudges} (${summary.nudgeTopics.join(", ")})` : "0"],
  ];

  return (
    <div className="relative mx-auto flex min-h-full max-w-md flex-col px-4 py-10 lg:max-w-xl">
      <div className="ag-glow -top-24 left-1/2 -translate-x-1/2" aria-hidden />
      <div className="ag-up relative mt-6 text-center">
        <div className="ag-eyebrow">
          Date ended · practice {practiceNo} of {sessionCap}
        </div>
        <div className="ag-gradient ag-headline mt-2 text-[72px] tabular-nums">{fmt(summary.durationSec)}</div>
        <h1 className="ag-headline mt-2 text-[28px]">
          {minutes >= 1 ? `${minutes} ${minutes === 1 ? "minute" : "minutes"} of real, spoken conversation.` : "A short, spoken conversation."}
        </h1>
      </div>

      <dl className="ag-up ag-d1 relative mt-8 rounded-[24px] bg-card px-4">
        {rows.map(([k, v]) => (
          <div key={k} className="ag-row flex min-h-[52px] items-center justify-between gap-3 py-2">
            <dt className="text-[16px]">{k}</dt>
            <dd className="text-right text-[16px] text-muted">{v}</dd>
          </div>
        ))}
      </dl>

      <p className="ag-up ag-d2 relative mt-3 rounded-[24px] bg-mint/10 px-4 py-3.5 text-[16px] leading-[1.4]">
        <b className="font-semibold text-mint">The real thing is the goal.</b> Practice is capped at {sessionCap} sessions, and the pair closes in{" "}
        {hours} {hours === 1 ? "hour" : "hours"}.
      </p>

      {fidelityMode && (
        <section className="ag-up ag-d2 relative mt-3 rounded-[24px] bg-card px-4 py-3.5">
          <div className="text-[16px] font-semibold">Sounds like me</div>
          <p className="mt-0.5 text-[13px] text-muted">
            Optional, for testing: if these are your own details, how much did the simulation sound like you? 1 is not at all, 5 is very much.
          </p>
          <div className="mt-3 flex gap-2" role="group" aria-label="Sounds like me, 1 to 5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                onClick={() => setRating(rating === n ? null : n)}
                aria-pressed={rating === n}
                className={`h-11 w-11 rounded-full text-[16px] font-semibold ${rating === n ? "bg-mint text-on-lilac" : "bg-fill text-fg hover:bg-hairline"}`}
              >
                {n}
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="ag-up ag-d3 relative mt-auto flex flex-col items-center gap-3.5 pt-10">
        <button onClick={() => onCoach(rating ? [rating] : [])} className="ag-btn w-full">
          Get coaching
        </button>
        <button onClick={onHome} className="ag-link text-[16px]">
          Back to our pair
        </button>
      </div>
    </div>
  );
}
