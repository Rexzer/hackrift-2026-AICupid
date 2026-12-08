// Date-ready brief: talking points, topics to avoid, and spots that fit both people, on a map.
import type { DateBrief as Brief, Profile, Spot } from "../../../shared/types";
import SpotMap from "./SpotMap";
import { Countdown } from "./ui";

const KIND: Record<Spot["kind"], { label: string; cls: string }> = {
  "culture-pass": { label: "SG Culture Pass", cls: "bg-lilac/12 text-lilac-soft" },
  independent: { label: "Local indie", cls: "bg-mint/15 text-mint" },
  public: { label: "Public place", cls: "bg-fill text-fg" },
};
const DIETARY_LABEL: Record<string, string> = { "mixed-stalls": "many stalls" };

interface Props {
  me: Profile;
  match: Profile;
  brief: Brief | null;
  error: string | null;
  onBack: () => void;
}

export default function DateBrief({ me, match, brief: b, error, onBack }: Props) {
  if (error) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-alert">{error}</p>
        <button onClick={onBack} className="ag-btn mt-6 w-full">
          Back
        </button>
      </div>
    );
  }
  if (!b) {
    return (
      <div className="relative flex h-full flex-col items-center justify-center gap-3 overflow-hidden px-5 text-center">
        <div className="ag-glow left-1/2 top-1/3 -translate-x-1/2 -translate-y-1/2" aria-hidden />
        <span className="relative text-4xl tracking-widest text-lilac">
          <span className="thinking-dot">•</span>
          <span className="thinking-dot">•</span>
          <span className="thinking-dot">•</span>
        </span>
        <p className="ag-headline relative text-[28px]">Putting together your brief…</p>
        <p className="relative max-w-md text-[15px] text-muted">Checking what you both shared, dietary needs and budget against local spots.</p>
      </div>
    );
  }

  return (
    <div className="relative mx-auto max-w-3xl space-y-3 px-4 py-10 md:py-14">
      <div className="ag-glow -left-24 -top-36" aria-hidden />
      <header className="ag-up relative px-2 pb-3">
        <div className="ag-eyebrow">
          Date brief · {me.firstName} &amp; {match.firstName}
        </div>
        <h1 className="ag-headline mt-1.5 text-[32px] md:text-[44px]">
          You're <span className="ag-gradient">ready</span> for {match.firstName}.
        </h1>
        <p className="mt-3 text-[17px] leading-[1.4] text-muted">{b.summary}</p>
      </header>

      {b.talkingPoints.length > 0 && (
        <section className="ag-up ag-d1 rounded-[24px] bg-card px-[18px] py-4 md:p-6">
          <h2 className="text-[13px] font-semibold text-muted">Talk about</h2>
          <ol className="mt-2 flex list-decimal flex-col gap-1.5 pl-5 text-[15px] leading-[1.5]">
            {b.talkingPoints.map((t) => (
              <li key={t.topic}>
                <span className="font-semibold">{t.topic}</span>
                <span className="text-muted"> · {t.why}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="ag-up ag-d2 overflow-hidden rounded-[24px] bg-card">
        <SpotMap spots={b.spots.map((s) => s.spot)} />
        <div className="px-4">
          <div className="ag-row py-3.5">
            <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Where to go</h2>
            <p className="mt-0.5 text-[13px] text-muted">
              Real spots only: SG Culture Pass programmes, independent local businesses and public places on data.gov.sg, filtered for
              both of you.
            </p>
          </div>
          <ol>
            {b.spots.map(({ spot, why }, i) => (
              <li key={spot.id} className="ag-row flex gap-3 py-3.5">
                <span
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-lilac text-[13px] font-bold text-on-lilac"
                  aria-label={`Spot ${i + 1}`}
                >
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                    <h3 className="text-[16px] font-semibold leading-snug">{spot.name}</h3>
                    <span className={`shrink-0 rounded-full px-[9px] py-[5px] text-[11px] font-semibold ${KIND[spot.kind].cls}`}>
                      {KIND[spot.kind].label}
                    </span>
                  </div>
                  <p className="text-[13px] text-muted">
                    {spot.category} · {spot.area} · {spot.price}
                    {spot.dietary.length > 0 && <> · {spot.dietary.map((d) => DIETARY_LABEL[d] ?? d).join(", ")}</>}
                  </p>
                  <p className="mt-1.5 text-[15px] leading-[1.45]">{why}</p>
                  {spot.note && spot.verified && <p className="mt-1 text-[13px] text-muted">{spot.note}</p>}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
                    {!spot.verified && <span className="rounded-full bg-alert/15 px-2 py-0.5 font-semibold text-alert">Sample, verify</span>}
                    {spot.source && <span>Source: {spot.source}</span>}
                    {spot.url && (
                      <a href={spot.url} target="_blank" rel="noreferrer" className="ag-link ag-more text-[13px]">
                        Details
                      </a>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
          {b.spots.length === 0 && <p className="py-4 text-[15px] text-muted">No spot in the list fits both of you yet.</p>}
        </div>
      </section>

      {b.avoid.length > 0 && (
        <section className="ag-up ag-d3 rounded-[24px] bg-lilac/12 px-[18px] py-4 md:p-6">
          <h2 className="text-[13px] font-semibold text-lilac">Maybe skip</h2>
          <ul className="mt-2 space-y-1.5 text-[15px] leading-[1.45]">
            {b.avoid.map((t) => (
              <li key={t.topic}>
                <span className="font-semibold">{t.topic}</span>
                <span className="text-muted"> · {t.why}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {b.notes.length > 0 && (
        <ul className="ag-up ag-d4 space-y-1.5 rounded-[24px] bg-card px-[18px] py-4 text-[13px] leading-[1.45] text-muted">
          {b.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}

      <div className="ag-noprint mx-auto flex max-w-md flex-col items-center gap-3.5 pb-6 pt-5">
        {/* Saves through the browser's print dialog ("Save as PDF"), so the brief outlives the 72-hour window. */}
        <button onClick={() => window.print()} className="ag-btn w-full">
          Save brief
        </button>
        <span className="text-center text-[13px] text-muted">
          {match.firstName}'s shared details are deleted in <Countdown expiresAt={match.expiresAt} />. Save the brief to keep it.
        </span>
        <button onClick={onBack} className="ag-link ag-back text-[16px]">
          Back to {match.firstName}
        </button>
        <span className="text-[12px] text-muted">{b.source === "live" ? "Written by AI from the filtered list" : "Rule-based brief (demo mode)"}</span>
      </div>
    </div>
  );
}
