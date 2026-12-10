// My details: one row per detail, each with a "practice partner may use this" switch.
// Saving any change starts the other person's practice afresh (the server bumps the consent version).
import { useEffect, useState } from "react";
import type { FieldInput, FieldKind } from "../../../../shared/v2/types";
import { FIELD_KINDS, FIELD_KIND_LABELS } from "../../../../shared/v2/types";
import { BRIEF_KINDS } from "../../../../shared/v2/brief";
import type { SamplePerson } from "../../../../shared/v2/samples";
import { ApiError } from "../../../../shared/v2/client";
import { api, errorText } from "../../v2";
import { CloseIcon, ShieldIcon } from "../ui";
import type { AvatarChoice } from "../../../../shared/v2/types";
import AvatarPicker from "./AvatarPicker";

interface Props {
  partnerName: string;
  onDone: () => void;
}

type Row = FieldInput & { key: number };

let nextKey = 1;
const toRow = (f: FieldInput): Row => ({ kind: f.kind, value: f.value, partnerPractice: f.partnerPractice, mutualBrief: f.mutualBrief, key: nextKey++ });
const MAX_ROWS = 40;

export default function MyDetails({ partnerName, onDone }: Props) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [samples, setSamples] = useState<SamplePerson[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Your own first name: the creator typed the other person's, so each person can correct theirs. */
  const [me, setMe] = useState<{ role: "A" | "B"; name: string; avatar: AvatarChoice | null } | null>(null);
  const [name, setName] = useState("");
  const [nameBusy, setNameBusy] = useState(false);
  const [nameNote, setNameNote] = useState<string | null>(null);

  useEffect(() => {
    api
      .me()
      .then((r) => {
        setMe({ role: r.participant.role, name: r.participant.displayName, avatar: r.avatar ?? null });
        setName(r.participant.displayName);
      })
      .catch(() => setMe(null));
    api
      .fields()
      .then((r) => setRows(r.fields.map(toRow)))
      .catch((err) => setError(errorText(err)));
    api
      .samples()
      .then((r) => setSamples(r.people))
      .catch(() => setSamples([]));
  }, []);

  const update = (key: number, patch: Partial<FieldInput>) => {
    setRows((rs) => rs!.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    setDirty(true);
  };
  const remove = (key: number) => {
    setRows((rs) => rs!.filter((r) => r.key !== key));
    setDirty(true);
  };
  const add = () => {
    // Private until switched on: an earlier "yes" never covers a detail added later.
    setRows((rs) => [...rs!, toRow({ kind: "interest", value: "", partnerPractice: false, mutualBrief: false })]);
    setDirty(true);
  };
  const fillFromSample = (id: string) => {
    const person = samples.find((p) => p.id === id);
    if (!person) return;
    if (rows?.some((r) => r.value.trim()) && !window.confirm(`Replace your details with ${person.name}'s invented sample details?`)) return;
    setRows(person.fields.map(toRow));
    setDirty(true);
  };

  const save = async () => {
    if (!rows) return;
    setBusy(true);
    setError(null);
    try {
      const fields = rows
        .filter((r) => r.value.trim())
        // A talking point can only be an interest or something they enjoy talking about.
        .map(({ kind, value, partnerPractice, mutualBrief }) => ({ kind, value: value.trim().slice(0, 200), partnerPractice, mutualBrief: mutualBrief && BRIEF_KINDS.includes(kind) }));
      try {
        await api.setFields(fields);
      } catch (err) {
        // Point at the detail the safety rules refused, so it can be reworded.
        const d = err instanceof ApiError && err.body.error === "unsafe_detail" ? (err.body.detail as { index?: number; reason?: string } | undefined) : undefined;
        const i = d?.index;
        setError(
          i !== undefined && fields[i]
            ? d?.reason === "contact"
              ? `"${fields[i].value.slice(0, 60)}" looks like contact or ID details (NRIC, phone, email, handle, link or address). Leave those out: practice doesn't need them.`
              : `"${fields[i].value.slice(0, 60)}" can't be used. Details are facts about you: never instructions, nothing explicit or unkind. Reword or remove it.`
            : errorText(err),
        );
        return;
      }
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const saveName = async () => {
    const next = name.trim();
    if (!me || !next || next === me.name) return;
    setNameBusy(true);
    setNameNote(null);
    try {
      const r = await api.setName(next);
      setMe({ ...me, name: r.displayName });
      setName(r.displayName);
      setNameNote(`Saved. ${partnerName} sees "${r.displayName}" from now on.`);
    } catch (err) {
      const bad = err instanceof ApiError && (err.body.error === "unsafe_detail" || err.body.error === "bad_request");
      setNameNote(bad ? "Use a first name only: letters, spaces, hyphens and apostrophes." : errorText(err));
    } finally {
      setNameBusy(false);
    }
  };

  const shared = rows?.filter((r) => r.partnerPractice && r.value.trim()).length ?? 0;

  return (
    <div className="relative mx-auto max-w-xl space-y-5 px-4 py-8 md:py-12">
      <div className="ag-glow -top-32 left-1/2 -translate-x-1/2" aria-hidden />
      <button onClick={onDone} className="ag-link ag-back relative">
        Back
      </button>
      <header className="ag-up relative">
        <div className="ag-eyebrow">My details</div>
        <h1 className="ag-headline mt-1 text-[32px]">What may {partnerName}'s practice partner use?</h1>
        <p className="mt-2 text-[15px] leading-[1.4] text-muted">
          Switch a detail on to let {partnerName}'s practice partner use it. Everything switched off stays private: it never leaves the server.
          Details switched on are sent to Anthropic's Claude AI (a US company) to shape the practice replies.
        </p>
        <p className="mt-2 text-[15px] leading-[1.4] text-muted">
          {partnerName} also sees some switched-on details word for word: what you enjoy talking about, what you'd rather not discuss, and your
          conversation style appear in their coaching report and live tips.
        </p>
        <p className="mt-2 text-[15px] leading-[1.4] text-muted">
          An interest can also be a talking point. When you and {partnerName} both mark matching ones, they show on both your pair pages. No AI is
          involved, and nothing that doesn't match is shown.
        </p>
      </header>

      {me && (
        <section className="ag-up ag-d1 relative space-y-2 rounded-[24px] bg-card p-4">
          <label className="block space-y-1.5">
            <span className="text-[13px] font-semibold text-muted">Your first name</span>
            <span className="flex gap-2">
              <input
                className="h-11 min-w-0 flex-1 rounded-[14px] border border-field bg-transparent px-4 text-[16px] text-fg focus:border-lilac focus:outline-none"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameNote(null);
                }}
                maxLength={40}
                autoComplete="given-name"
              />
              <button
                type="button"
                onClick={() => void saveName()}
                disabled={nameBusy || !name.trim() || name.trim() === me.name}
                className="h-11 shrink-0 rounded-full bg-fill px-4 text-[15px] font-semibold hover:bg-hairline disabled:opacity-50"
              >
                {nameBusy ? "Saving…" : "Save name"}
              </button>
            </span>
          </label>
          <p className="text-[13px] text-muted" role="status">
            {nameNote ??
              (me.role === "B"
                ? `${partnerName} typed this when they made the pair. Correct it if it's not what you go by.`
                : `This is the name ${partnerName} sees.`)}
          </p>
        </section>
      )}

      {me && <AvatarPicker partnerName={partnerName} initial={me.avatar} />}

      {samples.length > 0 && (
        <label className="ag-up ag-d1 relative flex items-center justify-between gap-3 rounded-[24px] bg-lilac/12 px-4 py-3">
          <span className="text-[15px]">
            <span className="block font-semibold">Pilot: use invented details</span>
            <span className="block text-[13px] text-muted">Fill this in from a made-up sample person.</span>
          </span>
          <select
            value=""
            onChange={(e) => fillFromSample(e.target.value)}
            className="h-10 rounded-full border border-field bg-card px-3 text-[15px] text-fg"
            aria-label="Fill with a sample person's details"
          >
            <option value="">Choose…</option>
            {samples.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {!rows ? (
        <p className="text-center text-muted">{error ?? "Loading your details…"}</p>
      ) : (
        <ul className="ag-up ag-d2 relative space-y-2.5">
          {rows.map((r) => (
            <li key={r.key} className="space-y-2.5 rounded-[20px] bg-card p-4">
              <div className="flex items-center gap-2">
                <select
                  value={r.kind}
                  onChange={(e) => update(r.key, { kind: e.target.value as FieldKind })}
                  className="h-9 min-w-0 flex-1 rounded-full border border-field bg-transparent px-3 text-[14px] text-muted"
                  aria-label="Kind of detail"
                >
                  {FIELD_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {FIELD_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
                <button onClick={() => remove(r.key)} aria-label={`Remove ${FIELD_KIND_LABELS[r.kind]}${r.value.trim() ? `: ${r.value.trim()}` : ""}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-fill">
                  <CloseIcon size={18} />
                </button>
              </div>
              <input
                value={r.value}
                onChange={(e) => update(r.key, { value: e.target.value })}
                maxLength={200}
                placeholder="Type the detail"
                aria-label={FIELD_KIND_LABELS[r.kind]}
                className="h-11 w-full rounded-[12px] border border-field bg-transparent px-3 text-[16px] text-fg placeholder:text-muted focus:border-lilac focus:outline-none"
              />
              <label className="flex items-center justify-between gap-3 text-[14px]">
                <span className={r.partnerPractice ? "text-mint" : "text-muted"}>
                  {r.partnerPractice ? `${partnerName}'s practice may use this` : "Private"}
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  className="ag-switch"
                  checked={r.partnerPractice}
                  onChange={(e) => update(r.key, { partnerPractice: e.target.checked })}
                  aria-label={`Let ${partnerName}'s practice partner use: ${FIELD_KIND_LABELS[r.kind]}${r.value.trim() ? `, ${r.value.trim()}` : ""}`}
                />
              </label>
              {BRIEF_KINDS.includes(r.kind) && (
                <label className="flex items-center justify-between gap-3 text-[14px]">
                  <span className={r.mutualBrief ? "text-lilac" : "text-muted"}>
                    {r.mutualBrief ? `Talking point, if ${partnerName} marks a matching one` : "Not a talking point"}
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    className="ag-switch"
                    checked={r.mutualBrief}
                    onChange={(e) => update(r.key, { mutualBrief: e.target.checked })}
                    aria-label={`Talking point for both of you: ${FIELD_KIND_LABELS[r.kind]}${r.value.trim() ? `, ${r.value.trim()}` : ""}`}
                  />
                </label>
              )}
            </li>
          ))}
          {rows.length < MAX_ROWS && (
            <li>
              <button onClick={add} className="h-11 w-full rounded-full bg-fill text-[15px] font-semibold hover:bg-hairline">
                Add a detail
              </button>
            </li>
          )}
        </ul>
      )}

      {error && rows && (
        <p className="text-center text-[15px] text-alert" role="alert">
          {error}
        </p>
      )}

      <div className="sticky bottom-0 -mx-4 space-y-2 bg-gradient-to-t from-bg via-bg to-transparent px-4 pb-6 pt-6">
        <button onClick={() => void save()} disabled={!rows || !dirty || busy} className="ag-btn w-full">
          {busy ? "Saving…" : `Save · ${shared} for practice`}
        </button>
        <p className="flex items-start gap-2 text-[13px] text-muted">
          <ShieldIcon className="mt-0.5 shrink-0 text-mint" />
          <span>Saving a change stops any practice {partnerName} is doing with your old details. Their next practice uses the new ones.</span>
        </p>
      </div>
    </div>
  );
}
