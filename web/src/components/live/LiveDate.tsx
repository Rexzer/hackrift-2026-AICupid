// The live date: a voice-only practice with the match's avatar. Hands-free turn-taking:
// she speaks (mic closed), then the mic opens by itself, and a pause after your words sends your turn.
// Everything about the match comes from sharedView(), so unshared details (and the avatar) never show.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Profile, Scenario, Turn } from "../../../../shared/types";
import { SESSION_CAP, VENUE_LABELS } from "../../../../shared/types";
import { GENERIC_PARTNER_NAME, openerFor } from "../../../../shared/opener";
import { detailCount, sharedView } from "../../../../shared/consent";
import { alignPreferences } from "../../../../shared/alignment";
import { STAND_IN_VOICES, faceById } from "../../../../shared/standIns";
import { sendChat } from "../../api";
import { speak, useHandsFree, useRecognizer, type SpeakHandle } from "../../speech";
import { sessionsUsed } from "../../sessions";
import { BulbIcon, CloseIcon, MicIcon, MicOffIcon, PauseIcon, PlayIcon, ShieldIcon, SubtitlesIcon } from "../ui";
import StandInVideo from "./StandInVideo";

interface Props {
  profile: Profile;
  scenario: Scenario;
  fidelityMode: boolean;
  onEnd: (turns: Turn[], fidelity: number[], summary: DateSummary) => void;
  onExit: () => void;
}

/** What the Date ended screen needs besides the transcript. */
export interface DateSummary {
  durationSec: number;
  /** One entry per topic the match would rather avoid that the user newly touched. */
  nudgeTopics: string[];
}

type Phase = "opening" | "partnerSpeaking" | "userTurn" | "thinking" | "paused" | "ended";

/** Pause between the end of her line and the mic opening. */
const MIC_OPEN_DELAY_MS = 400;

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const possessive = (pronouns?: string) => (/^he/i.test(pronouns ?? "") ? "his" : /^she/i.test(pronouns ?? "") ? "her" : "their");

export default function LiveDate({ profile, scenario, fidelityMode, onEnd, onExit }: Props) {
  // Only what the match consented to share reaches this screen's avatar, voice and labels.
  const view = sharedView(profile);
  // A match who has not opted in is played by a generic partner, named in her opener, so the stage uses the same name.
  const name = profile.practicePass ? profile.firstName : GENERIC_PARTNER_NAME;
  const title = profile.practicePass ? profile.firstName : `${GENERIC_PARTNER_NAME} · practice partner`;
  const face = faceById(view.standIn?.faceId);
  const voiceProfile: Profile = view.standIn
    ? { ...profile, voice: { gender: face?.gender ?? profile.gender ?? profile.voice?.gender, ...STAND_IN_VOICES[view.standIn.voice] } }
    : profile;

  const [phase, setPhaseState] = useState<Phase>("opening");
  const phaseRef = useRef<Phase>("opening");
  const setPhase = (p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  };
  const [turns, setTurns] = useState<Turn[]>([]);
  const turnsRef = useRef<Turn[]>([]);
  const [caption, setCaption] = useState("");
  const [userLine, setUserLine] = useState("");
  const [subtitles, setSubtitles] = useState(true);
  const [holdMode, setHoldMode] = useState(false);
  const holdRef = useRef(false);
  holdRef.current = holdMode;
  const [error, setError] = useState<string | null>(null);
  const [replySource, setReplySource] = useState<"live" | "demo" | "demo-fallback">("live");
  const [nudge, setNudge] = useState<{ topics: string; next?: string } | null>(null);
  const nudgeTimer = useRef<number | null>(null);
  const crossedRef = useRef<Set<string>>(new Set());
  const nudgeTopicsRef = useRef<string[]>([]);
  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef<number | null>(null);
  const showHint = (text: string) => {
    setHint(text);
    if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(null), 3000);
  };
  const [wordTick, setWordTick] = useState(0);
  const [faceFailed, setFaceFailed] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const startRef = useRef(Date.now());
  /** Time spent paused, so the timer, the transcript times and Date ended count talk time only. */
  const pausedAtRef = useRef<number | null>(null);
  const pausedTotalRef = useRef(0);
  const activeMs = () => (pausedAtRef.current ?? Date.now()) - startRef.current - pausedTotalRef.current;
  const speakRef = useRef<SpeakHandle | null>(null);
  const openedRef = useRef(false);
  /** A line she still has to say: her reply that arrived while paused, or the line she was in the middle of. */
  const resumeLine = useRef<string | null>(null);
  /** The phase she was paused in, so a pause while the reply is still on its way goes back to "thinking". */
  const pausedFrom = useRef<Phase>("userTurn");
  const [sessionNo] = useState(() => Math.min(sessionsUsed(profile) + 1, SESSION_CAP));

  const addTurn = (turn: Turn) => {
    turnsRef.current = [...turnsRef.current, turn];
    setTurns(turnsRef.current);
  };

  // Refs let the speech and recognition callbacks reach the latest functions.
  const sendRef = useRef<(text: string) => void>(() => {});
  const hf = useHandsFree({ onFinal: (t) => sendRef.current(t) });
  const hold = useRecognizer((t) => sendRef.current(t));
  const hfRef = useRef(hf);
  hfRef.current = hf;

  const openTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (openTimer.current !== null) window.clearTimeout(openTimer.current);
    },
    [],
  );

  const startUserTurn = useCallback(() => {
    if (phaseRef.current === "ended" || phaseRef.current === "paused") return;
    setPhase("userTurn");
    if (!holdRef.current) hfRef.current.open();
  }, []);

  const say = useCallback(
    (text: string, opening = false) => {
      speakRef.current?.cancel();
      setCaption(text);
      setPhase(opening ? "opening" : "partnerSpeaking");
      speakRef.current = speak(text, voiceProfile, {
        onWord: () => setWordTick((n) => n + 1),
        // Wait a moment after she finishes before opening the mic, so the tail of her voice on laptop speakers is not heard as you.
        onEnd: () => {
          if (openTimer.current !== null) window.clearTimeout(openTimer.current);
          openTimer.current = window.setTimeout(() => {
            openTimer.current = null;
            const p = phaseRef.current;
            if (p === "opening" || p === "partnerSpeaking") startUserTurn();
          }, MIC_OPEN_DELAY_MS);
        },
      });
    },
    // voiceProfile is derived from profile; the speaking handle must not restart on re-render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile, startUserTurn],
  );

  /** Live tip: only for a topic the match would rather avoid that this latest line newly touched (same check the coach uses). */
  const checkNudge = () => {
    if (!profile.practicePass) return;
    const a = alignPreferences(turnsRef.current, view);
    const crossed = a?.checks.filter((c) => c.kind === "avoids" && c.status === "crossed").map((c) => c.topic) ?? [];
    const fresh = crossed.filter((t) => !crossedRef.current.has(t));
    if (!a || fresh.length === 0) return;
    fresh.forEach((t) => crossedRef.current.add(t));
    nudgeTopicsRef.current.push(...fresh);
    const next = a.checks.find((c) => c.kind === "enjoys" && c.status === "missed")?.topic ?? view.interests[0];
    setNudge({ topics: fresh.join(" or "), next });
    if (nudgeTimer.current !== null) window.clearTimeout(nudgeTimer.current);
    nudgeTimer.current = window.setTimeout(() => setNudge(null), 5000);
  };

  const send = async (text: string) => {
    setHint(null);
    const clean = text.trim();
    if (!clean || phaseRef.current === "thinking" || phaseRef.current === "ended" || phaseRef.current === "paused") return;
    speakRef.current?.cancel();
    setError(null);
    setUserLine(clean);
    addTurn({ who: "user", text: clean, t: activeMs() });
    checkNudge();
    setPhase("thinking");
    try {
      const r = await sendChat(profile, scenario, turnsRef.current);
      addTurn({ who: "match", text: r.reply, t: activeMs() });
      setReplySource(r.source);
      const now = phaseRef.current as Phase; // may have changed while waiting for the reply
      if (now === "paused") {
        resumeLine.current = r.reply;
        setCaption(r.reply);
      } else if (now !== "ended") say(r.reply);
    } catch (err) {
      setError(
        String(err).includes("410")
          ? "The 72-hour window has ended, so the shared details are gone."
          : "Couldn't reach AICupid. Check your connection and try again.",
      );
      const now = phaseRef.current as Phase;
      if (now !== "paused" && now !== "ended") startUserTurn();
    }
  };
  sendRef.current = (t) => void send(t);

  // She opens the date (scripted, so every demo starts the same way).
  useEffect(() => {
    const opener = openerFor(profile, scenario);
    if (!openedRef.current) {
      openedRef.current = true;
      addTurn({ who: "match", text: opener, t: 0 });
    }
    say(opener, true);
    return () => {
      speakRef.current?.cancel();
      hfRef.current.close();
    };
  }, [profile, scenario, say]);

  useEffect(() => {
    const id = window.setInterval(() => setElapsed(Math.round(activeMs() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  /** Tap the mic: interrupt her, or end your own turn now. */
  const onMicTap = () => {
    const p = phaseRef.current;
    if (p === "opening" || p === "partnerSpeaking") {
      speakRef.current?.cancel();
      startUserTurn();
    } else if (p === "userTurn" && !holdRef.current) {
      const h = hfRef.current;
      if (!h.isActive()) {
        h.open(); // the mic had stopped (an error): a tap brings it back
        showHint("Listening again.");
      } else if (!h.hasWords()) {
        showHint("Nothing heard yet. Say something, and I will send it when you pause.");
      } else {
        h.finish();
      }
    }
  };

  // Hold-to-talk fallback: press (or hold Space) to talk, release to send.
  const holdStart = () => {
    const p = phaseRef.current;
    if (p === "opening" || p === "partnerSpeaking") {
      speakRef.current?.cancel();
      setPhase("userTurn");
    }
    if (phaseRef.current === "userTurn") hold.start();
  };
  useEffect(() => {
    if (!holdMode) return;
    const onButton = (e: KeyboardEvent) => (e.target as HTMLElement)?.closest("input, textarea, button");
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat && !onButton(e) && hold.supported) {
        e.preventDefault();
        holdStart();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space" && !onButton(e)) {
        e.preventDefault();
        hold.stop();
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  });

  const switchToHold = () => {
    hfRef.current.close();
    setHoldMode(true);
    setError(null);
  };

  const pause = () => {
    if (phaseRef.current === "paused" || phaseRef.current === "ended") return;
    // Mid-line: keep it, and say it again from the start on resume.
    if (phaseRef.current === "opening" || phaseRef.current === "partnerSpeaking") resumeLine.current = caption;
    if (openTimer.current !== null) window.clearTimeout(openTimer.current);
    openTimer.current = null;
    speakRef.current?.cancel();
    hfRef.current.close();
    hold.stop();
    pausedFrom.current = phaseRef.current;
    pausedAtRef.current = Date.now();
    setPhase("paused");
  };
  const resume = () => {
    if (pausedAtRef.current !== null) pausedTotalRef.current += Date.now() - pausedAtRef.current;
    pausedAtRef.current = null;
    const line = resumeLine.current;
    resumeLine.current = null;
    if (line) say(line);
    else if (pausedFrom.current === "thinking") setPhase("thinking"); // the reply is still on its way
    else {
      // startUserTurn ignores a paused stage, so leave the paused phase first.
      setPhase("userTurn");
      startUserTurn();
    }
  };

  const end = () => {
    speakRef.current?.cancel();
    hfRef.current.close();
    hold.stop();
    const spoke = turnsRef.current.some((t) => t.who === "user");
    setPhase("ended");
    // Nothing said: leave without using up one of the 3 sessions.
    if (spoke) onEnd(turnsRef.current, [], { durationSec: Math.round(activeMs() / 1000), nudgeTopics: nudgeTopicsRef.current });
    else onExit();
  };

  const partnerTalking = phase === "opening" || phase === "partnerSpeaking";
  const yourWords = holdMode ? hold.interim : hf.interim;
  const micMessage = holdMode ? hold.error : hf.error;
  const showFace = Boolean(face) && !faceFailed;
  const micDisabled = phase === "thinking" || phase === "paused" || phase === "ended";
  /** Recognition gave up: the mic is not listening, so the stage must not look live. */
  const micDead = phase === "userTurn" && !holdMode && hf.failed;
  const micLive = phase === "userTurn" && !micDead;

  const micLabel = partnerTalking
    ? "Tap to interrupt"
    : phase === "userTurn"
      ? micDead
        ? "Tap to retry"
        : holdMode
          ? "Hold to talk"
          : "Tap when you're done"
      : phase === "thinking"
        ? "Mic off for a moment"
        : "Paused";

  return (
    // Phone: a centred column. 1024 px and wider: a 16:10 rounded stage that fits the window (laptop or projector).
    <div className="h-full w-full bg-bg lg:flex lg:items-center lg:justify-center lg:p-4">
    <div className="relative mx-auto h-full w-full max-w-[560px] overflow-hidden bg-bg lg:mx-0 lg:aspect-[16/10] lg:h-full lg:w-auto lg:max-w-full lg:rounded-[32px]">
      <StandInVideo
        face={face}
        mode={partnerTalking ? "talk" : "listen"}
        profile={profile}
        speaking={partnerTalking}
        wordTick={wordTick}
        className="absolute inset-0"
        onFail={() => setFaceFailed(true)}
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-bg/80 to-transparent" aria-hidden />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-bg via-bg/85 to-transparent" aria-hidden />

      {/* Top: pause, who and where, timer; then the two labels that must always show. */}
      <div className="absolute inset-x-0 top-0 z-20 space-y-2.5 px-3 pt-3 lg:px-6 lg:pt-5">
        <div className="flex items-start justify-between gap-2">
          <button
            onClick={phase === "paused" ? resume : pause}
            aria-label={phase === "paused" ? "Resume the date" : "Pause the date"}
            className="ag-frost flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-fg"
          >
            {phase === "paused" ? <PlayIcon /> : <PauseIcon />}
          </button>
          <div className="min-w-0 flex-1 text-center">
            <div className="truncate text-[20px] font-semibold tracking-[-0.02em]">{title}</div>
            <div className="truncate text-[13px] text-fg/80">
              {VENUE_LABELS[scenario.venue]} · practice {sessionNo} of {SESSION_CAP}
              {fidelityMode && <span className="ml-2 rounded-full bg-mint/10 px-2 py-0.5 font-semibold text-mint">Fidelity check</span>}
            </div>
          </div>
          <div className="ag-frost flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-[14px] tabular-nums">
            <span className="h-2 w-2 rounded-full bg-mint" aria-hidden />
            {fmt(elapsed)}
          </div>
        </div>
        <div className="flex flex-col items-center gap-1.5 lg:items-start">
          <div className="ag-frost flex items-center gap-[7px] rounded-full px-3.5 py-[7px] text-[12px] text-muted">
            <ShieldIcon className="shrink-0 text-mint" />
            <span>
              <b className="font-semibold text-mint">Simulation, not your match.</b>{" "}
              {profile.practicePass ? `Built from ${detailCount(profile)} shared details.` : "Generic partner, knows nothing about them."}
            </span>
          </div>
          {showFace && (
            <div className="ag-frost rounded-full px-3 py-1 text-[12px] font-semibold text-lilac-soft">
              {profile.firstName}'s chosen avatar · not {possessive(profile.pronouns)} photo
            </div>
          )}
        </div>
      </div>

      {/* Bottom: state, subtitles, messages, controls. */}
      <div className="absolute inset-x-0 bottom-0 z-10 mx-auto space-y-3 px-4 pb-6 lg:max-w-3xl lg:pb-8">
        <div className="flex justify-center">
          <div className="ag-frost flex items-center gap-2 rounded-full px-4 py-2 text-[15px] font-semibold">
            {phase === "thinking" ? (
              <>
                <span className="flex gap-1" aria-hidden>
                  <span className="thinking-dot h-[7px] w-[7px] rounded-full bg-lilac" />
                  <span className="thinking-dot h-[7px] w-[7px] rounded-full bg-lilac" />
                  <span className="thinking-dot h-[7px] w-[7px] rounded-full bg-lilac" />
                </span>
                <span className="text-lilac-soft">{name} is thinking</span>
              </>
            ) : partnerTalking ? (
              <span className="text-lilac-soft">{name} is talking</span>
            ) : micDead ? (
              <>
                <span className="h-2 w-2 rounded-full bg-alert" aria-hidden />
                <span className="text-alert">Mic stopped. Tap to retry</span>
              </>
            ) : phase === "userTurn" ? (
              <>
                <span className="h-2 w-2 rounded-full bg-mint" aria-hidden />
                <span className="text-mint">{holdMode ? "Your turn · hold the mic to talk" : "Your turn · listening"}</span>
              </>
            ) : (
              <span className="text-muted">Paused</span>
            )}
          </div>
        </div>

        <div className="min-h-[7.5rem] text-center" aria-live="polite">
          {partnerTalking && subtitles && (
            <>
              <p className="line-clamp-4 text-[21px] font-semibold leading-snug tracking-[-0.01em] text-fg lg:line-clamp-none lg:text-[30px]">{caption}</p>
              {replySource !== "live" && turns.length > 1 && <p className="mt-1 text-[12px] text-muted">demo reply</p>}
            </>
          )}
          {phase === "userTurn" && (
            <p className="text-[19px] leading-snug text-fg lg:text-[24px]">
              {yourWords ? (
                <>
                  <b className="font-semibold">You:</b> {yourWords}
                </>
              ) : (
                <span className="text-muted">{micDead ? "The mic is off." : holdMode ? "Hold the mic or Space and speak." : "Listening…"}</span>
              )}
            </p>
          )}
          {phase === "userTurn" && !holdMode && yourWords && (
            <button onClick={() => hfRef.current.discard()} className="ag-link mt-1.5 text-[14px]">
              Misheard? Tap to say it again
            </button>
          )}
          {phase === "thinking" && userLine && (
            <p className="text-[16px] leading-snug text-fg/90">
              <b className="font-semibold">You:</b> "{userLine}"
            </p>
          )}
        </div>

        {nudge && (
          <div className="ag-msg ag-frost flex items-center gap-2.5 rounded-[18px] bg-lilac/12 px-3.5 py-3 text-left text-[14px] leading-[1.35]" role="status">
            <BulbIcon className="shrink-0 text-lilac" />
            <span>
              {profile.firstName} would rather not talk about {nudge.topics}.
              {nudge.next && <span className="text-lilac-soft"> Try asking about {nudge.next}.</span>}
            </span>
          </div>
        )}
        {hint && (
          <p className="text-center text-[13px] text-lilac-soft" role="status">
            {hint}
          </p>
        )}
        {(error || micMessage || hf.failed) && (
          <div className="space-y-1 text-center text-[13px]">
            {phase !== "paused" && (error || micMessage) && <p className="text-alert">{error ?? micMessage}</p>}
            {!holdMode && phase !== "paused" && (hf.failed || micMessage) && hold.supported && (
              <button onClick={switchToHold} className="ag-link ag-more">
                Switch to hold-to-talk
              </button>
            )}
            {!holdMode && phase !== "paused" && hf.failed && (
              <button onClick={() => hfRef.current.open()} className="ag-link ml-4">
                Try again
              </button>
            )}
          </div>
        )}
        {!hf.supported && (
          <p className="text-center text-[13px] text-alert">This date needs your voice. Use Chrome, with the microphone allowed.</p>
        )}

        <div className="flex items-start justify-between">
          <div className="flex w-20 flex-col items-center gap-1.5">
            <button
              onClick={() => setSubtitles((s) => !s)}
              aria-pressed={subtitles}
              aria-label="Subtitles"
              className={`flex h-14 w-14 items-center justify-center rounded-full ${subtitles ? "bg-lilac/12 text-lilac" : "bg-fill text-muted"}`}
            >
              <SubtitlesIcon />
            </button>
            <span className="text-[12px] text-muted">Subtitles</span>
          </div>
          <div className="flex w-32 flex-col items-center gap-1.5">
            <button
              onClick={holdMode ? undefined : onMicTap}
              onPointerDown={holdMode ? holdStart : undefined}
              onPointerUp={
                holdMode
                  ? (e) => {
                      hold.stop();
                      e.currentTarget.blur(); // a focused button would swallow the next Space press
                    }
                  : undefined
              }
              onPointerCancel={holdMode ? () => hold.stop() : undefined}
              onPointerLeave={holdMode ? () => hold.listening && hold.stop() : undefined}
              onContextMenu={(e) => e.preventDefault()}
              disabled={micDisabled}
              aria-label={micLabel}
              className={`flex h-[76px] w-[76px] touch-none select-none items-center justify-center rounded-full transition disabled:opacity-40 ${
                micLive
                  ? "bg-lilac text-on-lilac ring-8 ring-lilac/25 motion-safe:animate-pulse"
                  : micDead
                    ? "bg-transparent text-fg ring-2 ring-alert/60"
                    : "bg-fill text-fg ring-2 ring-hairline"
              }`}
            >
              {micDisabled ? <MicOffIcon size={28} /> : <MicIcon size={28} />}
            </button>
            <span className="text-center text-[12px] text-muted">{micLabel}</span>
          </div>
          <div className="flex w-20 flex-col items-center gap-1.5">
            <button onClick={end} aria-label="End the date" className="flex h-14 w-14 items-center justify-center rounded-full bg-alert/15 text-alert">
              <CloseIcon />
            </button>
            <span className="text-[12px] text-muted">End</span>
          </div>
        </div>
      </div>
    </div>
    </div>
  );
}
