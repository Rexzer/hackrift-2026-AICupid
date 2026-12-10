// First screen: start a practice pair (phone A) or join one with an invite (phone B).
// Nothing personal is asked for here: first names and the date only.
import { useState } from "react";
import { api, errorText, inviteFrom, savedLogins, saveLogin } from "../../v2";
import { ShieldIcon } from "../ui";

interface Props {
  /** An invite from the link this page was opened with (…/#invite=…). */
  invite: string | null;
  onReady: () => void;
}

/** The team's pair key, kept on this device after it worked once (J5: a public live link needs it). */
const PAIR_KEY = "aicupid.pairKey";
const storedPairKey = () => {
  try {
    return localStorage.getItem(PAIR_KEY) ?? "";
  } catch {
    return "";
  }
};

/** Tomorrow at 19:30, as the value a datetime-local input wants. */
function defaultDate(): string {
  const d = new Date(Date.now() + 24 * 3_600_000);
  d.setHours(19, 30, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const field = "h-12 w-full rounded-[14px] border border-field bg-transparent px-4 text-[16px] text-fg placeholder:text-muted focus:border-lilac focus:outline-none";

export default function Welcome({ invite, onReady }: Props) {
  const [mode, setMode] = useState<"start" | "join">(invite ? "join" : "start");
  const [me, setMe] = useState("");
  const [them, setThem] = useState("");
  const [when, setWhen] = useState(defaultDate);
  const [code, setCode] = useState(invite ?? "");
  /** Each person confirms for themselves that they are 18 or over (the server requires it). */
  const [adult, setAdult] = useState(false);
  /** Shown only when the server asks for the pair key (a 403), or one is already kept on this device. */
  const [pairKey, setPairKey] = useState(storedPairKey);
  const [askKey, setAskKey] = useState(() => storedPairKey() !== "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const key = pairKey.trim();
      const r = await api.createPair({ scheduledAt: new Date(when).getTime(), displayName: me.trim(), partnerName: them.trim(), adult: true }, key || undefined);
      try {
        if (key) localStorage.setItem(PAIR_KEY, key);
      } catch {
        // Private mode: the key is asked for again next time.
      }
      saveLogin({ token: r.token, invite: r.invite });
      onReady();
    } catch (err) {
      const e = err as { body?: { error?: string; detail?: unknown } };
      if (e.body?.error === "pair_key_required") {
        setAskKey(true);
        try {
          localStorage.removeItem(PAIR_KEY); // a kept key that stopped working
        } catch {
          // nothing kept
        }
      }
      // Names reach the practice partner, so the server takes letters only.
      const badName = e.body?.error === "unsafe_detail" || (e.body?.error === "bad_request" && typeof e.body.detail !== "string");
      setError(badName ? "Use first names only: letters, spaces, hyphens and apostrophes." : errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.claimInvite(inviteFrom(code), true);
      saveLogin({ token: r.token });
      history.replaceState(null, "", location.pathname); // the invite is single-use: drop it from the address bar
      onReady();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const canCreate = me.trim() && them.trim() && when && adult && (!askKey || pairKey.trim()) && !busy;
  const adultBox = (
    <label className="flex items-center justify-between gap-3 text-[15px] leading-[1.35]">
      <span>I'm 18 or older. AICupid is for adults only.</span>
      <input type="checkbox" role="switch" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="ag-switch shrink-0" />
    </label>
  );
  // Logins already on this device (e.g. both people rehearsing on one laptop): pick one, never overwrite.
  const saved = invite ? [] : savedLogins();

  return (
    <div className="relative mx-auto max-w-xl space-y-6 px-4 py-8 md:py-12">
      <div className="ag-glow -top-32 left-1/2 -translate-x-1/2" aria-hidden />
      <header className="ag-up relative">
        <div className="ag-eyebrow">AICupid</div>
        <h1 className="ag-headline mt-1 text-[34px] md:text-[42px]">
          Practise before <span className="ag-gradient">your first date.</span>
        </h1>
        <p className="mt-3 text-[17px] leading-[1.4] text-muted">
          You and your date each get a spoken practice partner. Each of you decides which of your details the other's partner may use, and can take
          that back at any time.
        </p>
      </header>

      {saved.length > 0 && (
        <section className="ag-up ag-d1 relative space-y-2.5 rounded-[24px] bg-card p-5">
          <h2 className="text-[13px] font-semibold text-muted">Continue on this device as</h2>
          {saved.map((l, i) => (
            <button
              key={l.token}
              onClick={() => {
                saveLogin(l);
                onReady();
              }}
              className="flex h-12 w-full items-center justify-between rounded-full bg-fill px-5 text-[15px] font-semibold hover:bg-hairline"
            >
              <span>{l.name ?? `Saved pair ${i + 1}`}</span>
              {l.partner && <span className="font-normal text-muted">date with {l.partner}</span>}
            </button>
          ))}
        </section>
      )}

      <div className="ag-up ag-d1 relative flex gap-2" role="tablist">
        {(
          [
            ["start", "Start a practice pair"],
            ["join", "I have an invite"],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={`h-10 rounded-full px-4 text-[15px] font-semibold transition ${mode === m ? "bg-lilac text-on-lilac" : "bg-fill text-fg hover:bg-hairline"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "start" ? (
        <form
          className="ag-up ag-d2 relative space-y-4 rounded-[24px] bg-card p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (canCreate) void create();
          }}
        >
          <label className="block space-y-1.5">
            <span className="text-[13px] font-semibold text-muted">Your first name</span>
            <input className={field} value={me} onChange={(e) => setMe(e.target.value)} maxLength={40} autoComplete="given-name" />
          </label>
          <label className="block space-y-1.5">
            <span className="text-[13px] font-semibold text-muted">Your date's first name</span>
            <input className={field} value={them} onChange={(e) => setThem(e.target.value)} maxLength={40} autoComplete="off" />
          </label>
          <label className="block space-y-1.5">
            <span className="text-[13px] font-semibold text-muted">When is the date?</span>
            <input type="datetime-local" className={field} value={when} onChange={(e) => setWhen(e.target.value)} />
            <span className="block text-[13px] text-muted">The pair closes 24 hours after the date, or 72 hours from now if that's sooner.</span>
          </label>
          {askKey && (
            <label className="block space-y-1.5">
              <span className="text-[13px] font-semibold text-muted">Pair key from your team</span>
              <input
                type="password"
                className={field}
                value={pairKey}
                onChange={(e) => setPairKey(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
              <span className="block text-[13px] text-muted">This server only lets the team create pairs. Your date joins with the invite, no key needed.</span>
            </label>
          )}
          {adultBox}
          <button type="submit" disabled={!canCreate} className="ag-btn w-full">
            {busy ? "Creating…" : "Create our pair"}
          </button>
        </form>
      ) : (
        <form
          className="ag-up ag-d2 relative space-y-4 rounded-[24px] bg-card p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim() && adult && !busy) void join();
          }}
        >
          <label className="block space-y-1.5">
            <span className="text-[13px] font-semibold text-muted">Invite link or code</span>
            <input className={field} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste what your date sent you" autoComplete="off" />
          </label>
          <p className="text-[13px] text-muted">An invite works once. After you join, it can't be used by anyone else.</p>
          {adultBox}
          <button type="submit" disabled={!code.trim() || !adult || busy} className="ag-btn w-full">
            {busy ? "Joining…" : "Join the pair"}
          </button>
        </form>
      )}

      {error && (
        <p className="relative text-center text-[15px] text-alert" role="alert">
          {error}
        </p>
      )}

      <p className="ag-up ag-d3 relative flex items-start gap-2 text-[13px] text-muted">
        <ShieldIcon className="mt-0.5 shrink-0 text-mint" />
        <span>
          Pilot: use invented details only, not real ones. Your date's private details never leave the server. The topics they enjoy, would
          rather avoid, and their conversation style, if they switch those on, are shown to you word for word in your coaching and live tips.
        </span>
      </p>
    </div>
  );
}
