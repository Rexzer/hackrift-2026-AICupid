// Shown instead of the date when the browser has no speech recognition or the microphone is blocked.
// There is no typing mode: the date is spoken, so this screen says how to fix it.
import { MicOffIcon } from "./ui";

interface Props {
  reason: "denied" | "unsupported";
  onRetry: () => void;
  onBrief?: () => void;
  onBack: () => void;
}

export default function VoiceNeeded({ reason, onRetry, onBrief, onBack }: Props) {
  const steps =
    reason === "unsupported"
      ? [
          "Open AICupid in Google Chrome. It has the best speech recognition. Microsoft Edge can work too, but is less reliable.",
          "Allow the microphone when the browser asks.",
          "Stay online: your browser's speech service needs internet to turn your voice into text.",
          "Find a quiet spot, ideally with headphones.",
        ]
      : [
          "Allow the microphone for this site: click the lock icon next to the address, then switch Microphone on.",
          "Use Google Chrome first. Microsoft Edge can work too, but is less reliable.",
          "Stay online: your browser's speech service needs internet to turn your voice into text.",
          "Find a quiet spot, ideally with headphones.",
        ];
  return (
    <div className="relative mx-auto flex min-h-full max-w-md flex-col px-4 py-8 lg:max-w-xl">
      <div className="ag-glow -top-24 left-1/2 -translate-x-1/2" aria-hidden />
      <button onClick={onBack} className="ag-link ag-back relative self-start">
        Back
      </button>
      <div className="ag-up relative mt-10 text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-lilac/12 text-lilac">
          <MicOffIcon size={30} />
        </span>
        <h1 className="ag-headline mt-5 text-[32px]">This date needs your voice.</h1>
        <p className="mx-auto mt-3 max-w-sm text-[17px] leading-[1.4] text-muted">
          {reason === "unsupported"
            ? "This browser can't turn speech into text. There is no typing mode: you answer by speaking."
            : "The microphone is blocked or missing. There is no typing mode: you answer by speaking."}
        </p>
      </div>
      <ul className="ag-up ag-d1 relative mt-8 rounded-[24px] bg-card px-4">
        {steps.map((s) => (
          <li key={s} className="ag-row min-h-[52px] py-3.5 text-[16px] leading-[1.35]">
            {s}
          </li>
        ))}
      </ul>
      <div className="ag-up ag-d2 relative mt-auto flex flex-col items-center gap-3.5 pt-10">
        <button onClick={onRetry} className="ag-btn w-full">
          Try the mic again
        </button>
        {onBrief && (
          <button onClick={onBrief} className="ag-link ag-more text-[16px]">
            See my date brief instead
          </button>
        )}
      </div>
    </div>
  );
}
