// Voice in (Web Speech recognition) and voice out (speechSynthesis) [R4].
import { useCallback, useEffect, useRef, useState } from "react";
import type { Profile } from "../../shared/types";

// Minimal typing: the Web Speech recognition API is still prefixed in Chrome.
interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: RecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Push-to-talk recogniser. start() on press, stop() on release; onFinal gets the whole utterance. */
export function useRecognizer(onFinal: (text: string) => void, lang = "en-SG") {
  const Ctor = recognitionCtor();
  const rec = useRef<Recognition | null>(null);
  const finalText = useRef("");
  const interimRef = useRef("");
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const start = useCallback(() => {
    if (!Ctor || rec.current) return;
    const r = new Ctor();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    finalText.current = "";
    interimRef.current = "";
    r.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText.current += `${res[0].transcript} `;
        else live += res[0].transcript;
      }
      interimRef.current = live;
      setInterim(`${finalText.current}${live}`.trim());
    };
    r.onerror = (e) => {
      if (e.error !== "no-speech" && e.error !== "aborted") setError(`Mic error: ${e.error}`);
    };
    r.onend = () => {
      const text = `${finalText.current}${interimRef.current}`.trim();
      rec.current = null;
      setListening(false);
      setInterim("");
      if (text) onFinalRef.current(text);
    };
    try {
      r.start();
      rec.current = r;
      setError(null);
      setListening(true);
    } catch {
      setError("Couldn't start the microphone.");
    }
  }, [Ctor, lang]);

  const stop = useCallback(() => rec.current?.stop(), []);
  useEffect(() => () => rec.current?.abort(), []);

  return { supported: Boolean(Ctor), listening, interim, error, start, stop };
}

// ---------- speech out ----------

const FEMALE = /female|luna|aria|jenny|zira|samantha|susan|hazel|libby|sonia|natasha|karen|moira|tessa|serena|google uk english female/i;
const MALE = /\bmale|wayne|guy|david|mark|george|ryan|daniel|thomas|william|james|google uk english male/i;

let voices: SpeechSynthesisVoice[] = [];
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  const load = () => (voices = window.speechSynthesis.getVoices());
  load();
  window.speechSynthesis.addEventListener?.("voiceschanged", load);
}

export function pickVoice(profile: Profile): SpeechSynthesisVoice | undefined {
  const gender = profile.voice?.gender;
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const fits = (v: SpeechSynthesisVoice) =>
    gender === "male" ? MALE.test(v.name) && !FEMALE.test(v.name) : gender === "female" ? FEMALE.test(v.name) : true;
  const rank = (v: SpeechSynthesisVoice) =>
    (v.lang.toLowerCase() === "en-sg" ? 4 : v.lang.toLowerCase() === "en-gb" ? 2 : 1) + (/natural|online/i.test(v.name) ? 2 : 0);
  const pool = english.filter(fits);
  return [...(pool.length ? pool : english)].sort((a, b) => rank(b) - rank(a))[0];
}

export interface SpeakHandle {
  cancel(): void;
}

/**
 * Speak text, calling onWord on every word boundary (drives the avatar), then onEnd.
 * If the browser can't speak, word ticks are simulated so the avatar still animates.
 */
export function speak(
  text: string,
  profile: Profile,
  { onWord, onEnd, muted }: { onWord: () => void; onEnd: () => void; muted?: boolean },
): SpeakHandle {
  const simulate = () => {
    const count = text.split(/\s+/).length;
    let i = 0;
    const id = window.setInterval(() => {
      onWord();
      if (++i >= count) {
        window.clearInterval(id);
        onEnd();
      }
    }, 300);
    return { cancel: () => window.clearInterval(id) };
  };
  if (muted || !("speechSynthesis" in window)) return simulate();

  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voice = pickVoice(profile);
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? "en-GB";
  u.pitch = profile.voice?.pitch ?? 1;
  u.rate = profile.voice?.rate ?? 1;
  let sawBoundary = false;
  let done = false;
  const finish = () => {
    if (!done) {
      done = true;
      onEnd();
    }
  };
  u.onboundary = (e) => {
    if (e.name === "word" || !e.name) {
      sawBoundary = true;
      onWord();
    }
  };
  // Some voices (often the natural/online ones) send no word boundaries: pulse on a timer instead.
  const pulse = window.setInterval(() => {
    if (!sawBoundary && synth.speaking) onWord();
  }, 280);
  u.onend = () => {
    window.clearInterval(pulse);
    finish();
  };
  u.onerror = () => {
    window.clearInterval(pulse);
    finish();
  };
  synth.speak(u);
  return {
    cancel: () => {
      window.clearInterval(pulse);
      done = true;
      synth.cancel();
    },
  };
}
