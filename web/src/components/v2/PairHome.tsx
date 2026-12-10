// The pair's home: the invite, the partner's status, what I share and my consent, and practice.
// It refreshes every few seconds so a change on the other phone (consent given or withdrawn) shows up.
import { useCallback, useEffect, useState } from "react";
import type { BriefResponse, ConsentReceipt, ConsentStatus, MeResponse } from "../../../../shared/v2/types";
import { api, errorText, inviteLink, loadLogin, rememberNames, saveLogin } from "../../v2";
import { CheckIcon, ClockIcon, Countdown, ShieldIcon } from "../ui";

interface Props {
  onEditDetails: () => void;
  onPractise: (me: MeResponse) => void;
  onLeave: () => void;
  /** Deletes the whole pair now, for both people (after a confirm). */
  onClose: () => void;
  /** The pair ended or the login is gone: back to the welcome screen. */
  onSignedOut: (message: string) => void;
}

const STATUS: Record<ConsentStatus, { label: string; cls: string }> = {
  pending: { label: "Not decided", cls: "bg-fill text-muted" },
  granted: { label: "Sharing on", cls: "bg-mint/10 text-mint" },
  revoked: { label: "Withdrawn", cls: "bg-alert/15 text-alert" },
  declined: { label: "Declined", cls: "bg-fill text-muted" },
};

const POLL_MS = 4000;

export default function PairHome({ onEditDetails, onPractise, onLeave, onClose, onSignedOut }: Props) {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [receipt, setReceipt] = useState<ConsentReceipt | null>(null);
  /** Talking points you both marked that match: rules only, refreshed with the rest. */
  const [brief, setBrief] = useState<BriefResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [invite, setInvite] = useState(() => loadLogin()?.invite);

  const refresh = useCallback(async () => {
    try {
      const [m, r] = await Promise.all([api.me(), api.receipt()]);
      setMe(m);
      setReceipt(r);
      // Its own request: a failure here leaves the rest of the page working.
      api
        .brief()
        .then(setBrief)
        .catch(() => setBrief(null));
      rememberNames(m.participant.displayName, m.partner.displayName);
      setError(null);
    } catch (err) {
      const code = (err as { body?: { error?: string } }).body?.error;
      if (code === "expired" || code === "unauthorized") onSignedOut(errorText(err));
      else setError(errorText(err));
    }
  }, [onSignedOut]);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => void refresh(), POLL_MS);
    return () => window.clearInterval(id);
  }, [refresh]);

  const consent = async (action: "grant" | "revoke" | "decline") => {
    setBusy(true);
    try {
      setReceipt(await api[action]());
      void refresh();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const hideInvite = () => {
    const login = loadLogin();
    if (login) saveLogin({ ...login, invite: undefined });
    setInvite(undefined);
  };

  const share = async () => {
    if (!invite) return;
    const url = inviteLink(invite);
    if (navigator.share) {
      try {
        await navigator.share({ title: "AICupid practice pair", text: "Join our AICupid practice pair:", url });
        return;
      } catch {
        /* cancelled: fall back to copying */
      }
    }
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  if (!me || !receipt) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-muted">
        {error ? <p className="text-alert">{error}</p> : <p>Loading your pair…</p>}
      </div>
    );
  }

  const partner = me.partner.displayName;
  const sharedCount = receipt.shared.filter((f) => f.partnerPractice).length;
  const privateCount = receipt.shared.length - sharedCount;
  const left = Math.max(0, me.sessionCap - me.sessionsUsed);
  const status = STATUS[receipt.status];

  return (
    <div className="relative mx-auto max-w-xl space-y-4 px-4 py-8 md:py-12">
      <div className="ag-glow -top-32 left-1/2 -translate-x-1/2" aria-hidden />
      <header className="ag-up relative">
        <div className="ag-eyebrow">Hi {me.participant.displayName}</div>
        <h1 className="ag-headline mt-1 text-[32px] md:text-[40px]">
          Your date with <span className="ag-gradient">{partner}.</span>
        </h1>
        <p className="mt-2 flex items-center gap-2 text-[15px] text-muted">
          <ClockIcon className="shrink-0" />
          <span>
            This pair closes in <Countdown expiresAt={me.pair.expiresAt} />
          </span>
        </p>
      </header>

      {invite && !me.partner.joined && (
        <section className="ag-up ag-d1 relative space-y-3 rounded-[24px] bg-lilac/12 p-5">
          <div className="text-[17px] font-semibold">Invite {partner}</div>
          <p className="text-[15px] text-muted">Send this link to {partner}. It works once, for one phone.</p>
          <code className="block select-all break-all rounded-[14px] bg-bg/60 px-3 py-2 text-[13px] text-lilac-soft">{inviteLink(invite)}</code>
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={() => void share()} className="ag-btn h-11 px-5 text-[15px]">
              {copied ? "Copied" : "Share the invite"}
            </button>
            <button onClick={hideInvite} className="ag-link text-[15px]">
              Hide the invite
            </button>
          </div>
        </section>
      )}

      <section className="ag-up ag-d1 relative space-y-3 rounded-[24px] bg-card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[17px] font-semibold">Practice</h2>
          <span className="text-[13px] text-muted">
            {me.sessionsUsed} of {me.sessionCap} used
          </span>
        </div>
        <p className="flex items-start gap-2 text-[15px] leading-[1.4]">
          {me.partner.personalisedAvailable ? (
            <>
              <CheckIcon className="mt-0.5 shrink-0 text-mint" />
              <span>{partner} shared some details for your practice partner.</span>
            </>
          ) : (
            <span className="text-muted">
              {partner} hasn't shared details for your practice. You can still practise with a generic partner who knows nothing about them.
            </span>
          )}
        </p>
        <button onClick={() => onPractise(me)} disabled={left === 0 || !!me.practiceLocked} className="ag-btn w-full">
          {me.practiceLocked ? "Practice closed" : left === 0 ? "All practice sessions used" : "Set up a practice date"}
        </button>
        {me.practiceLocked === "age" && <p className="text-center text-[15px] text-muted">AICupid is for adults 18 and over, so this login can't start a practice.</p>}
        {me.practiceLocked === "conduct" && (
          <p className="text-center text-[15px] text-muted">Two practices were stopped because of what was said, so practices are closed for this login.</p>
        )}
        {left === 0 && !me.practiceLocked && <p className="text-center text-[15px] text-muted">That's plenty. The goal is the real conversation.</p>}
      </section>

      <section className="ag-up ag-d2 relative space-y-3 rounded-[24px] bg-card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[17px] font-semibold">What {partner}'s practice partner may use</h2>
          <span className={`shrink-0 rounded-full px-3 py-1 text-[13px] font-semibold ${status.cls}`}>{status.label}</span>
        </div>
        <p className="text-[15px] text-muted">
          {receipt.shared.length === 0
            ? "You haven't added any details yet."
            : `${sharedCount} ${sharedCount === 1 ? "detail" : "details"} marked for practice, ${privateCount} private.`}{" "}
          {receipt.status === "granted"
            ? `${partner}'s practice partner is built from the ${sharedCount} you marked, and nothing else.`
            : `Until you say yes, ${partner} practises with a generic partner.`}
        </p>
        <div className="flex flex-col gap-2.5">
          <button onClick={onEditDetails} className="h-11 rounded-full bg-fill text-[15px] font-semibold hover:bg-hairline">
            {receipt.shared.length ? "Edit my details" : "Add my details"}
          </button>
          {receipt.status === "granted" ? (
            <button onClick={() => void consent("revoke")} disabled={busy} className="h-11 rounded-full bg-alert/15 text-[15px] font-semibold text-alert">
              Withdraw consent now
            </button>
          ) : (
            <>
              <button onClick={() => void consent("grant")} disabled={busy || sharedCount === 0} className="ag-btn w-full">
                Let {partner} practise with my {sharedCount} marked {sharedCount === 1 ? "detail" : "details"}
              </button>
              {receipt.status === "pending" && (
                <button onClick={() => void consent("decline")} disabled={busy} className="ag-link text-[15px]">
                  No thanks
                </button>
              )}
            </>
          )}
        </div>
        <p className="flex items-start gap-2 text-[13px] text-muted">
          <ShieldIcon className="mt-0.5 shrink-0 text-mint" />
          <span>
            You can change your mind at any time. If you withdraw, {partner}'s practice stops using your details at its next line, and what it said
            from them is deleted.
          </span>
        </p>
        <p className="text-[13px] text-muted">
          Who handles them: to write the practice partner's replies, the details you mark are sent to Anthropic's Claude AI, a US company whose
          servers may be outside Singapore. Private details are never sent. {partner} also sees what you enjoy talking about, what you'd rather
          not discuss and your conversation style word for word, in their coaching report and live tips. AICupid deletes everything in this
          pair when it closes.
        </p>
      </section>

      {brief && (brief.marked > 0 || brief.topics.length > 0) && (
        <section className="ag-up ag-d3 relative space-y-2.5 rounded-[24px] bg-card p-5" aria-label="Talking points you share">
          <h2 className="text-[17px] font-semibold">Talking points you share</h2>
          {brief.topics.length > 0 ? (
            <ul className="space-y-1.5">
              {brief.topics.map((t) => (
                <li key={t.mine} className="text-[15px] leading-[1.4]">
                  <span className="text-lilac">•</span> {t.mine}
                  {t.theirs.toLowerCase() !== t.mine.toLowerCase() && (
                    <span className="text-muted">
                      {" "}
                      · {partner}: {t.theirs}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[15px] text-muted">
              {brief.status === "ready"
                ? `None of your ${brief.marked} talking ${brief.marked === 1 ? "point matches" : "points match"} one of ${partner}'s yet.`
                : `They show here once you and ${partner} both have sharing on and have marked matching interests as talking points.`}
            </p>
          )}
          <p className="text-[13px] text-muted">Only matching talking points are shown, on both your phones. No AI is involved.</p>
        </section>
      )}

      {error && (
        <p className="relative text-center text-[15px] text-alert" role="alert">
          {error}
        </p>
      )}

      <div className="relative flex flex-col items-center gap-3 pt-2 text-center">
        <button onClick={onLeave} className="text-[14px] text-muted hover:text-fg">
          Sign out of this pair on this device
        </button>
        <button onClick={onClose} className="text-[14px] font-semibold text-alert">
          Close this pair now and delete everything
        </button>
        <p className="text-[12px] text-muted">Withdrawing consent stops use of your details. Closing deletes the whole pair, for both of you.</p>
      </div>
    </div>
  );
}
