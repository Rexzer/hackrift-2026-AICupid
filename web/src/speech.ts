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

/** True when this browser has speech recognition (Chrome, Edge). */
export const recognitionSupported = () => recognitionCtor() !== null;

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

export interface HandsFreeOptions {
  /** Called once per user turn, with everything said. */
  onFinal: (text: string) => void;
  /** Silence after recognised speech that ends the turn. Default 1200 ms. */
  silenceMs?: number;
  /** Default "en-SG". Falls back once to "en-US" if the browser says the language is unsupported. */
  lang?: string;
}

/**
 * Hands-free recogniser for the live date: open() starts a turn, the turn ends by itself after
 * silenceMs of silence following speech (or on finish()). Beside useRecognizer(), which stays for hold-to-talk.
 * - No speech heard: the mic reopens, with no limit.
 * - A real error (e.g. "network"): one retry, then `failed` is set so the stage can offer hold-to-talk.
 */
export function useHandsFree({ onFinal, silenceMs = 1200, lang = "en-SG" }: HandsFreeOptions) {
  const Ctor = recognitionCtor();
  const rec = useRef<Recognition | null>(null);
  const active = useRef(false);
  const finalText = useRef("");
  const liveText = useRef("");
  const timer = useRef<number | null>(null);
  const realErrors = useRef(0);
  const langRef = useRef(lang);
  const langRetried = useRef(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const clearTimer = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  const resetText = () => {
    finalText.current = "";
    liveText.current = "";
    setInterim("");
  };
  const stopRec = () => {
    const r = rec.current;
    rec.current = null;
    try {
      r?.abort();
    } catch {
      /* already stopped */
    }
  };
  const giveUp = (message: string) => {
    active.current = false;
    clearTimer();
    stopRec();
    setListening(false);
    setError(message);
    setFailed(true);
  };

  const startRec = useCallback(() => {
    if (!Ctor || !active.current || rec.current) return;
    const r = new Ctor();
    r.lang = langRef.current;
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      if (rec.current !== r) return;
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText.current += `${res[0].transcript} `;
        else live += res[0].transcript;
      }
      liveText.current = live;
      const text = `${finalText.current}${live}`.trim();
      setInterim(text);
      if (!text) return;
      realErrors.current = 0;
      setError(null);
      clearTimer();
      timer.current = window.setTimeout(() => finishRef.current(), silenceMs);
    };
    r.onerror = (e) => {
      if (rec.current !== r) return;
      if (e.error === "no-speech" || e.error === "aborted") return; // normal: onend reopens
      if (e.error === "language-not-supported" && !langRetried.current && langRef.current !== "en-US") {
        langRetried.current = true;
        langRef.current = "en-US";
        return; // onend restarts with en-US
      }
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        giveUp("The microphone is blocked. Allow it for this site, or use hold-to-talk.");
        return;
      }
      realErrors.current += 1;
      if (realErrors.current > 1) {
        giveUp(
          e.error === "network"
            ? "The browser's speech service can't be reached. Switch to hold-to-talk or try again."
            : `Speech recognition stopped (${e.error}). Switch to hold-to-talk or try again.`,
        );
      } else {
        setError(e.error === "network" ? "Speech service hiccup, trying again." : "Mic hiccup, trying again.");
      }
    };
    r.onend = () => {
      if (rec.current !== r) return;
      rec.current = null;
      if (!active.current) return;
      // Chrome ends a session by itself after a while. Anything heard ends the turn; otherwise reopen.
      if (`${finalText.current}${liveText.current}`.trim()) finishRef.current();
      else window.setTimeout(startRec, 200);
    };
    try {
      rec.current = r;
      r.start();
      setListening(true);
    } catch {
      rec.current = null;
      realErrors.current += 1;
      if (realErrors.current > 1) giveUp("Couldn't start the microphone. Switch to hold-to-talk or try again.");
      else window.setTimeout(startRec, 400);
    }
  }, [Ctor, silenceMs]);

  /** Ends the turn now and sends it. With no words, the mic simply reopens. */
  const finish = useCallback(() => {
    if (!active.current) return;
    const text = `${finalText.current}${liveText.current}`.trim();
    clearTimer();
    stopRec();
    resetText();
    if (text) {
      active.current = false;
      setListening(false);
      onFinalRef.current(text);
    } else {
      window.setTimeout(startRec, 100);
    }
  }, [startRec]);
  const finishRef = useRef(finish);
  finishRef.current = finish;

  const open = useCallback(() => {
    if (!Ctor || active.current) return;
    active.current = true;
    realErrors.current = 0;
    resetText();
    setError(null);
    setFailed(false);
    startRec();
  }, [Ctor, startRec]);

  /** "Misheard? Tap to say it again": drop the words so far and keep listening. */
  const discard = useCallback(() => {
    if (!active.current) return;
    clearTimer();
    resetText();
    stopRec();
    window.setTimeout(startRec, 100);
  }, [startRec]);

  /** Stop without sending (End, Pause, leaving the screen). */
  const close = useCallback(() => {
    active.current = false;
    clearTimer();
    stopRec();
    resetText();
    setListening(false);
  }, []);

  useEffect(() => close, [close]);

  /** Read from refs, so a tap handler never acts on a stale render. */
  const hasWords = useCallback(() => Boolean(`${finalText.current}${liveText.current}`.trim()), []);
  const isActive = useCallback(() => active.current, []);

  return { supported: Boolean(Ctor), listening, interim, error, failed, open, finish, discard, close, hasWords, isActive };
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
  const gender = profile.voice?.gender ?? profile.gender;
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const fits = (v: SpeechSynthesisVoice) =>
    gender === "male" ? MALE.test(v.name) && !FEMALE.test(v.name) : gender === "female" ? FEMALE.test(v.name) : true;
  // Installed (localService) voices first: they do not depend on the network. Then en-SG, then en-GB.
  const rank = (v: SpeechSynthesisVoice) =>
    (v.localService ? 10 : 0) + (v.lang.toLowerCase() === "en-sg" ? 4 : v.lang.toLowerCase() === "en-gb" ? 2 : 1);
  const pool = english.filter(fits);
  return [...(pool.length ? pool : english)].sort((a, b) => rank(b) - rank(a))[0];
}

export interface SpeakHandle {
  cancel(): void;
}

/** The utterance being spoken. Chrome can garbage-collect an utterance nothing references and then never fire onend. */
let currentUtterance: SpeechSynthesisUtterance | null = null;

/**
 * Speak text, calling onWord on every word boundary (drives the avatar), then onEnd.
 * onEnd is guaranteed: if the browser can't speak, throws, or never reports the end, a timer finishes the line.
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
  let done = false;
  let pulse: number | undefined;
  let watchdog: number | undefined;
  const clearTimers = () => {
    window.clearInterval(pulse);
    window.clearTimeout(watchdog);
  };
  const finish = () => {
    if (!done) {
      done = true;
      clearTimers();
      onEnd();
    }
  };
  try {
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const voice = pickVoice(profile);
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? "en-GB";
    u.pitch = profile.voice?.pitch ?? 1;
    // A male partner on a voice that is not clearly male: lower the pitch a little (not below 0.8).
    if ((profile.voice?.gender ?? profile.gender) === "male" && !(voice && MALE.test(voice.name) && !FEMALE.test(voice.name))) {
      u.pitch = Math.max(0.8, u.pitch - 0.1);
    }
    u.rate = profile.voice?.rate ?? 1;
    let sawBoundary = false;
    u.onboundary = (e) => {
      if (e.name === "word" || !e.name) {
        sawBoundary = true;
        onWord();
      }
    };
    // Some voices (often the natural/online ones) send no word boundaries: pulse on a timer instead.
    pulse = window.setInterval(() => {
      if (!sawBoundary && synth.speaking) onWord();
    }, 280);
    u.onend = finish;
    u.onerror = finish;
    // Watchdog: if onend never comes (network voices, long lines, a dropped utterance), end the line anyway.
    const words = Math.max(1, text.split(/\s+/).length);
    watchdog = window.setTimeout(() => {
      try {
        synth.cancel();
      } catch {
        /* nothing to cancel */
      }
      finish();
    }, (words * 450) / Math.max(0.5, u.rate) + 2500);
    currentUtterance = u;
    synth.speak(u);
  } catch {
    // Any failure in the speech engine: show the subtitle and simulate the speaking time instead.
    clearTimers();
    done = true;
    return simulate();
  }
  return {
    cancel: () => {
      done = true;
      clearTimers();
      try {
        synth.cancel();
      } catch {
        /* nothing to cancel */
      }
    },
  };
}
