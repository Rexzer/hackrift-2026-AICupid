// The Hero: a spoken rehearsal with the match's practice persona [R4, R5, R6, R10.1].
import { useCallback, useEffect, useRef, useState } from "react";
import type { Profile, Scenario, Turn } from "../../../shared/types";
import { VENUE_LABELS, VIBES } from "../../../shared/types";
import { openerFor } from "../../../shared/opener";
import { sendChat, type ChatResult } from "../api";
import { speak, useRecognizer, type SpeakHandle } from "../speech";
import Avatar from "./Avatar";

interface Props {
  profile: Profile;
  scenario: Scenario;
  fidelityMode: boolean;
  onEnd: (turns: Turn[], fidelity: number[]) => void;
  onExit: () => void;
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function Rehearsal({ profile, scenario, fidelityMode, onEnd, onExit }: Props) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const turnsRef = useRef<Turn[]>([]);
  const [meta, setMeta] = useState<Record<number, Pick<ChatResult, "ms" | "source">>>({});
  const [ratings, setRatings] = useState<Record<number, number>>({});
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [wordTick, setWordTick] = useState(0);
  const [caption, setCaption] = useState("");
  const [typed, setTyped] = useState("");
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const startRef = useRef(Date.now());
  const speakRef = useRef<SpeakHandle | null>(null);
  const openedRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const addTurn = (turn: Turn) => {
    turnsRef.current = [...turnsRef.current, turn];
    setTurns(turnsRef.current);
    return turnsRef.current.length - 1;
  };

  const say = useCallback(
    (text: string) => {
      speakRef.current?.cancel();
      setCaption(text);
      setSpeaking(true);
      speakRef.current = speak(text, profile, {
        muted: mutedRef.current,
        onWord: () => setWordTick((n) => n + 1),
        onEnd: () => setSpeaking(false),
      });
    },
    [profile],
  );

  // The match opens the date (scripted, so every demo starts the same way).
  useEffect(() => {
    const opener = openerFor(profile, scenario);
    if (!openedRef.current) {
      openedRef.current = true;
      addTurn({ who: "match", text: opener, t: 0 });
    }
    say(opener);
    return () => speakRef.current?.cancel();
  }, [profile, scenario, say]);

  useEffect(() => {
    const id = window.setInterval(() => setElapsed(Math.round((Date.now() - startRef.current) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [turns, thinking]);

  const send = async (text: string) => {
    const clean = text.trim();
    if (!clean || thinking) return;
    speakRef.current?.cancel();
    setSpeaking(false);
    setError(null);
    addTurn({ who: "user", text: clean, t: Date.now() - startRef.current });
    setThinking(true);
    try {
      const r = await sendChat(profile, scenario, turnsRef.current);
      const idx = addTurn({ who: "match", text: r.reply, t: Date.now() - startRef.current });
      setMeta((m) => ({ ...m, [idx]: { ms: r.ms, source: r.source } }));
      setThinking(false);
      say(r.reply);
    } catch (err) {
      setThinking(false);
      setError(
        String(err).includes("410")
          ? "The 72-hour window has ended, so the shared details are gone."
          : "Couldn't reach the server. Is `npm run dev` still running?",
      );
    }
  };

  const mic = useRecognizer((t) => void send(t));

  const startTalking = () => {
    if (thinking) return;
    speakRef.current?.cancel(); // barge-in: talking over the persona stops it
    setSpeaking(false);
    mic.start();
  };

  // Space = push to talk (when not typing).
  useEffect(() => {
    const typing = (e: KeyboardEvent) => (e.target as HTMLElement)?.closest("input, textarea, button");
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat && !typing(e) && mic.supported) {
        e.preventDefault();
        startTalking();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space" && !typing(e)) {
        e.preventDefault();
        mic.stop();
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  });

  const end = () => {
    speakRef.current?.cancel();
    mic.stop();
    onEnd(turnsRef.current, Object.values(ratings));
  };

  const anyFallback = Object.values(meta).some((m) => m.source === "demo-fallback");

  return (
    <div className="grid h-full gap-4 p-4 md:grid-cols-[1.35fr_1fr] md:p-6">
      <Avatar profile={profile} speaking={speaking} thinking={thinking} wordTick={wordTick} caption={caption} />

      <section className="flex min-h-0 flex-col rounded-[28px] border border-line bg-paper-2/60">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <div className="text-sm text-ink-soft">
            <span className="font-semibold text-ink">{VENUE_LABELS[scenario.venue]}</span> · {VIBES[scenario.vibe].label}
            {fidelityMode && <span className="ml-2 rounded-full bg-moss-soft px-2 py-0.5 text-moss">Fidelity check</span>}
          </div>
          <div className="font-display text-xl tabular-nums" title="Aim for about 5 minutes">
            {fmt(elapsed)}
          </div>
        </header>

        <div ref={listRef} className="min-h-[180px] flex-1 space-y-3 overflow-y-auto px-5 py-4 md:min-h-[220px]">
          {turns.map((t, i) => (
            <div key={i} className={t.who === "user" ? "flex flex-col items-end" : "flex flex-col items-start"}>
              <p
                className={
                  t.who === "user"
                    ? "max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-paper"
                    : "max-w-[85%] rounded-2xl rounded-bl-md bg-paper px-4 py-2.5 shadow-sm"
                }
              >
                {t.text}
              </p>
              {t.who === "match" && meta[i] && (
                <span className="mt-1 text-xs text-ink-soft">
                  {(meta[i].ms / 1000).toFixed(1)} s{meta[i].source !== "live" && " · demo reply"}
                </span>
              )}
              {fidelityMode && t.who === "match" && i > 0 && (
                <div className="mt-1 flex items-center gap-1 text-xs text-ink-soft">
                  Sounds like them?
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      onClick={() => setRatings((r) => ({ ...r, [i]: n }))}
                      className={`h-6 w-6 rounded-full border text-xs ${ratings[i] === n ? "border-moss bg-moss text-white" : "border-line bg-paper hover:border-moss"}`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          {mic.listening && (
            <div className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-br-md border border-dashed border-ink/40 px-4 py-2.5 text-ink-soft">
                {mic.interim || "Listening…"}
              </p>
            </div>
          )}
        </div>

        <footer className="space-y-3 border-t border-line px-5 py-4">
          {(error || mic.error || anyFallback) && (
            <p className="text-sm text-ember">
              {error ?? mic.error ?? "The AI didn't answer in time, so a demo reply was used."}
            </p>
          )}
          {mic.supported ? (
            <button
              onPointerDown={startTalking}
              onPointerUp={mic.stop}
              onPointerLeave={() => mic.listening && mic.stop()}
              disabled={thinking}
              className={`w-full select-none rounded-2xl px-6 py-3 text-lg font-semibold transition md:py-4 ${
                mic.listening ? "bg-ember text-white" : "bg-ink text-paper hover:bg-ink/90"
              } disabled:opacity-50`}
            >
              {mic.listening ? (
                "Listening… release to send"
              ) : (
                <>
                  Hold to talk<span className="hidden md:inline">  (or hold Space)</span>
                </>
              )}
            </button>
          ) : (
            <p className="text-sm text-ink-soft">Voice input needs Chrome or Edge. Type your replies below.</p>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void send(typed);
              setTyped("");
            }}
          >
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="…or type what you'd say"
              className="min-w-0 flex-1 rounded-xl border border-line bg-paper px-4 py-2.5 outline-none focus:border-ink"
            />
            <button disabled={!typed.trim() || thinking} className="rounded-xl bg-paper px-4 font-semibold disabled:opacity-40">
              Send
            </button>
          </form>
          <div className="flex items-center justify-between gap-2 text-sm">
            <div className="flex gap-3">
              <button onClick={onExit} className="text-ink-soft underline-offset-4 hover:underline">
                ← Leave
              </button>
              <button onClick={() => setMuted((m) => !m)} className="text-ink-soft underline-offset-4 hover:underline">
                {muted ? "Unmute voice" : "Mute voice"}
              </button>
            </div>
            <button
              onClick={end}
              disabled={turns.filter((t) => t.who === "user").length === 0}
              className="rounded-xl bg-ember px-5 py-2.5 font-semibold text-white disabled:opacity-40"
            >
              End &amp; get coaching
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
