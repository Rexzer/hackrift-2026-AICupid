// The live date: a voice-only practice with the partner's avatar. Hands-free turn-taking: the partner
// speaks (mic closed), then the mic opens by itself, and a pause after your words sends your turn.
// Replies come from API v2. The phone never holds the partner's details: only their name, the mode
// and "built from N shared details".
import { useCallback, useEffect, useRef, useState } from "react";
import type { Turn } from "../../../../shared/types";
import type { Nudge, SessionResponse, TurnResponse, TurnSource } from "../../../../shared/v2/types";
import { SCENARIO_LABELS } from "../../../../shared/v2/types";
import { EMERGENCY_LINE, SUPPORT_LINES } from "../../../../shared/v2/support";
import { ApiError } from "../../../../shared/v2/client";
import { partnerProfile } from "../../v2";
import { speak, useHandsFree, useRecognizer, type SpeakHandle } from "../../speech";
import { BulbIcon, CloseIcon, MicIcon, MicOffIcon, PauseIcon, PlayIcon, ShieldIcon, SubtitlesIcon } from "../ui";
import StandInVideo from "./StandInVideo";
import { faceById } from "../../../../shared/standIns";

/** Called by `send` when the other person's consent changed mid-date. */
export interface SwitchHooks {
  /** Consent is gone: forget everything the personalised partner said, at once (DESIGN.md §5.3). */
  consentLost: () => void;
  /** The generic replacement exists: send every later line to it, even if this line fails. */
  adopt: (generic: SessionResponse) => void;
}

interface Props {
  session: SessionResponse;
  sessionNo: number;
  sessionCap: number;
  /** Start in hold-to-talk (the awkward-silences scenario: a pause must not end your turn). */
  holdToTalk?: boolean;
  send: (sessionId: string, text: string, hooks: SwitchHooks) => Promise<TurnResponse>;
  /** Turns a failed send into a sentence for the person. */
  describeError: (err: unknown) => string;
  onEnd: (sessionId: string, turns: Turn[], summary: DateSummary) => void;
  onExit: (sessionId: string) => void;
}

/** What the Date ended screen needs besides the transcript. */
export interface DateSummary {
  durationSec: number;
  /** One entry per topic the partner would rather avoid that the user touched. */
  nudgeTopics: string[];
  partnerName: string;
  personalised: boolean;
}

type Phase = "opening" | "partnerSpeaking" | "userTurn" | "thinking" | "paused" | "ended";

/** Pause between the end of her line and the mic opening. */
const MIC_OPEN_DELAY_MS = 400;

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Why the partner's replies turned scripted, when a live-AI cap was reached (server/v2/routes.ts). */
const LIMIT_TEXT: Record<NonNullable<TurnResponse["limit"]>, string> = {
  practice:
    "This practice has used its live AI replies. The demo runs on our own AI key, so each practice gets a set number; the rest are scripted. Your coaching report still works.",
  today:
    "Today's live AI budget for this demo is used up, so replies are scripted until midnight (Singapore time). Your coaching report uses the rule-based version.",
  pair: "This pair has used its live AI allowance for the demo, so replies are scripted. Your coaching report uses the rule-based version.",
};

const SLOW_TEXT = "The live AI didn't answer in time, so that line was scripted. The practice carries on as normal.";
export default function LiveDate({ session: first, sessionNo, sessionCap, holdToTalk = false, send: sendLine, describeError, onEnd, onExit }: Props) {
  const [session, setSession] = useState(first);
  const sessionRef = useRef(first);
  const personalised = session.mode === "personalised";
  const name = session.partnerName;
  const title = personalised ? session.partnerName : `${session.partnerName} · practice partner`;
  // The avatar the server sent: the other person's pick (personalised) or the practice partner's own
  // (generic). Refreshed on every line, and cleared at once if the other person withdraws.
  const [avatar, setAvatarState] = useState(first.avatar);
  const avatarRef = useRef(first.avatar);
  const setAvatar = (a: SessionResponse["avatar"]) => {
    avatarRef.current = a;
    setAvatarState(a);
  };
  const profile = partnerProfile({ ...session, avatar });
  const face = faceById(avatar?.faceId);
  /** The avatar couldn't be shown (the silhouette took over), so its label goes too. Remembered per avatar id: a reset effect
   *  would run after StandInVideo's own mount effect and could erase a failure it had just reported. */
  const [failedFace, setFailedFace] = useState<string | undefined>();
  const faceFailed = Boolean(face) && failedFace === face?.id;
  const showFaceLabel = Boolean(face) && !faceFailed && personalised;
  const [builtFrom, setBuiltFrom] = useState(first.builtFrom);
  const [switchNotice, setSwitchNotice] = useState<string | null>(null);
  /** The server's safety policy: "warning" = one more such line ends it; stopped = the server ended this date. */
  // "carried": the last practice was stopped, so this one starts a step closer to a stop (tier 3).
  // "warned": the partner has given the warning in this practice, so the next strike ends it.
  const [conductWarning, setConductWarning] = useState<"carried" | "warned" | null>(first.onWarning ? "carried" : null);
  const [stopped, setStopped] = useState(false);
  /** The user said they want to hurt themselves: the server paused the date to show where to get help. */
  const [support, setSupport] = useState(false);
  /** The user said they are under 18: the server ended the date (AICupid is for adults). */
  const [ageStop, setAgeStop] = useState(false);
  /** This line also closed practices for this login (a second stop, or under 18). */
  const [lockedNow, setLockedNow] = useState<"age" | "conduct" | null>(null);
  /** For a support pause: whether the session was given back (not when the same line broke a rule). */
  const [givenBack, setGivenBack] = useState(true);
  /** Contact details the server left out of the user's last line. */
  const [privacyNote, setPrivacyNote] = useState<string | null>(null);
  const stoppedRef = useRef(false);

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
  const [holdMode, setHoldMode] = useState(holdToTalk);
  const holdRef = useRef(false);
  holdRef.current = holdMode;
  const [error, setError] = useState<string | null>(null);
  const [replySource, setReplySource] = useState<TurnSource>("live");
  // Why replies turned scripted, when a live-AI cap was reached (the demo runs on the team's key).
  const [limitNotice, setLimitNotice] = useState<NonNullable<TurnResponse["limit"]> | null>(null);
  const [slowNotice, setSlowNotice] = useState(false);
  const slowShown = useRef(false);
  const [replyMoment, setReplyMoment] = useState(false);
  const limitShown = useRef(false);
  const [nudge, setNudge] = useState<Nudge | null>(null);
  const nudgeTimer = useRef<number | null>(null);
  const nudgeTopicsRef = useRef<string[]>([]);
  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef<number | null>(null);
  const showHint = (text: string) => {
    setHint(text);
    if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(null), 3000);
  };
  const [wordTick, setWordTick] = useState(0);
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
    if (stoppedRef.current) return setPhase("ended"); // she said her last line: the mic stays off
    if (phaseRef.current === "ended" || phaseRef.current === "paused") return;
    setPhase("userTurn");
    if (!holdRef.current) hfRef.current.open();
  }, []);

  const say = useCallback(
    (text: string, opening = false) => {
      speakRef.current?.cancel();
      setCaption(text);
      setPhase(opening ? "opening" : "partnerSpeaking");
      // Read the current session and avatar, not the first render's: after a switch to the generic
      // partner, or an avatar change, the next line uses the new voice.
      speakRef.current = speak(text, partnerProfile({ ...sessionRef.current, avatar: avatarRef.current }), {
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
    // The voice depends only on the partner's name; the speaking handle must not restart on re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [startUserTurn],
  );

  /** Live tip from the server: a topic the partner would rather avoid, and what to try instead. */
  const showNudge = (n: Nudge | null) => {
    if (!n || nudgeTopicsRef.current.includes(n.topic)) return;
    nudgeTopicsRef.current.push(n.topic);
    setNudge(n);
    if (nudgeTimer.current !== null) window.clearTimeout(nudgeTimer.current);
    nudgeTimer.current = window.setTimeout(() => setNudge(null), 6000);
  };

  /** The server stopped this date (safety policy) or paused it for support: mic off for good, no wrap-up, no coaching. */
  const markStopped = (why: "conduct" | "support" | "age" = "conduct") => {
    stoppedRef.current = true;
    setStopped(true);
    if (why === "support") setSupport(true);
    if (why === "age") setAgeStop(true);
    setPrivacyNote(null);
    setConductWarning(null);
    setNudge(null);
    setError(null);
    hfRef.current.close();
    hold.stop();
  };

  const send = async (text: string) => {
    setHint(null);
    const clean = text.trim();
    if (!clean || stoppedRef.current || phaseRef.current === "thinking" || phaseRef.current === "ended" || phaseRef.current === "paused") return;
    speakRef.current?.cancel();
    setError(null);
    setUserLine(clean);
    addTurn({ who: "user", text: clean, t: activeMs() });
    setPhase("thinking");
    const hooks: SwitchHooks = {
      consentLost: () => {
        const before = sessionRef.current.partnerName;
        // Keep only this line, which is the user's own: every reply and nudge before it came from
        // details that are no longer shared, so the wrap-up and coach screens must not show them.
        turnsRef.current = turnsRef.current.slice(-1);
        setTurns(turnsRef.current);
        nudgeTopicsRef.current = [];
        resumeLine.current = null;
        setNudge(null);
        setCaption("");
        setBuiltFrom(0);
        // The withdrawn avatar goes too: the silhouette shows until the generic partner's arrives.
        setAvatar(null);
        setSwitchNotice(`${before}'s shared details are no longer available, so you're now practising with a generic partner.`);
      },
      adopt: (generic) => {
        // Strikes count per session, plus one carried over after a practice stopped for conduct (tier 3).
        setConductWarning(generic.onWarning ? "carried" : null);
        sessionRef.current = generic;
        setSession(generic);
        setAvatar(generic.avatar);
      },
    };
    try {
      const turn = await sendLine(sessionRef.current.sessionId, clean, hooks);
      setBuiltFrom(turn.builtFrom);
      if (turn.avatar !== undefined && turn.mode === sessionRef.current.mode) setAvatar(turn.avatar);
      showNudge(turn.nudge);
      const reply = turn.reply;
      addTurn({ who: "match", text: reply, t: activeMs() });
      setReplySource(turn.source);
      setReplyMoment(turn.moment === true);
      if (turn.slow && !slowShown.current) {
        slowShown.current = true;
        setSlowNotice(true);
      }
      if (turn.limit && !limitShown.current) {
        limitShown.current = true;
        setLimitNotice(turn.limit);
      }
      if (turn.conduct === "warning") setConductWarning("warned");
      if (turn.locked) setLockedNow(turn.locked);
      if (turn.givenBack === false) setGivenBack(false);
      if (turn.conduct === "stopped") markStopped("conduct");
      else if (turn.conduct === "support" || turn.conduct === "age") markStopped(turn.conduct);
      else if (turn.redacted?.length)
        setPrivacyNote(`We left out the ${turn.redacted.join(" and ")} you said. There's no need to share contact details in practice.`);
      const now = phaseRef.current as Phase; // may have changed while waiting for the reply
      if (now === "paused") {
        resumeLine.current = reply;
        setCaption(reply);
      } else if (now !== "ended") say(reply);
    } catch (err) {
      // The stop reply was lost on the way (the server had already stopped the date): show it now.
      if (err instanceof ApiError && err.body.error === "session_ended" && err.body.reason) {
        markStopped(err.body.reason);
        setPhase("ended");
        return;
      }
      // Practices were closed for this login by a stop in another session.
      if (err instanceof ApiError && (err.body.error === "practice_locked" || err.body.error === "age_restricted")) {
        const why = err.body.error === "age_restricted" ? "age" : "conduct";
        setLockedNow(why);
        markStopped(why);
        setPhase("ended");
        return;
      }
      setError(describeError(err));
      const now = phaseRef.current as Phase;
      if (now !== "paused" && now !== "ended") startUserTurn();
    }
  };
  /** The line on its way to the server, so End can wait for it instead of cutting it off. */
  const inflight = useRef<Promise<void> | null>(null);
  sendRef.current = (t) => {
    inflight.current = send(t);
  };

  // The partner opens the date (scripted on the server, so every demo starts the same way).
  useEffect(() => {
    const opener = first.opener;
    if (!openedRef.current) {
      openedRef.current = true;
      addTurn({ who: "match", text: opener, t: 0 });
    }
    say(opener, true);
    return () => {
      speakRef.current?.cancel();
      hfRef.current.close();
    };
  }, [first.opener, say]);

  useEffect(() => {
    // The clock stops with the practice.
    const id = window.setInterval(() => {
      if (!stoppedRef.current) setElapsed(Math.round(activeMs() / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Reloading or leaving mid-practice loses it (and it still counts once a line was said): ask first.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (stoppedRef.current || phaseRef.current === "ended" || !turnsRef.current.some((t) => t.who === "user")) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  /** Tap the mic: interrupt her, or end your own turn now. */
  const onMicTap = () => {
    if (stoppedRef.current) return;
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
    // Shared by the mic button and Space: after a stop, neither may open the mic.
    if (stoppedRef.current) return;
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
    if (stoppedRef.current || phaseRef.current === "paused" || phaseRef.current === "ended") return;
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

  /** The server stopped this date: there is nothing to wrap up or coach, so leave. */
  const leaveStopped = () => {
    speakRef.current?.cancel();
    hfRef.current.close();
    hold.stop();
    onExit(sessionRef.current.sessionId);
  };

  const end = async () => {
    if (stoppedRef.current) return leaveStopped();
    if (phaseRef.current === "ended") return;
    speakRef.current?.cancel();
    hfRef.current.close();
    hold.stop();
    setPhase("ended");
    // A reply still on its way is waited for, so the wrap-up and the server's transcript agree.
    await inflight.current?.catch(() => {});
    // The line on its way may have been the one that stopped the date: then there is nothing to wrap up.
    if (stoppedRef.current) return leaveStopped();
    // A last line that got no reply was never recorded by the server: leave it out.
    const turns = [...turnsRef.current];
    while (turns.length && turns[turns.length - 1].who === "user") turns.pop();
    const spoke = turns.some((t) => t.who === "user");
    // Nothing recorded: leave (the server gives the session back).
    const id = sessionRef.current.sessionId;
    if (spoke)
      onEnd(id, turns, {
        durationSec: Math.round(activeMs() / 1000),
        nudgeTopics: nudgeTopicsRef.current,
        partnerName: sessionRef.current.partnerName,
        personalised: sessionRef.current.mode === "personalised",
      });
    else onExit(id);
  };

  const partnerTalking = phase === "opening" || phase === "partnerSpeaking";
  const yourWords = holdMode ? hold.interim : hf.interim;
  const micMessage = holdMode ? hold.error : hf.error;
  const micDisabled = stopped || phase === "thinking" || phase === "paused" || phase === "ended";
  /** Recognition gave up: the mic is not listening, so the stage must not look live. */
  const micDead = phase === "userTurn" && !holdMode && hf.failed;
  const micLive = phase === "userTurn" && !micDead;

  const micLabel = stopped && !partnerTalking
    ? "Mic off"
    : partnerTalking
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
        onFail={() => setFailedFace(face?.id)}
        className="absolute inset-0"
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
              {SCENARIO_LABELS[session.scenario]} · practice {sessionNo} of {sessionCap}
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
              <b className="font-semibold text-mint">Practice partner, not your date.</b>{" "}
              {personalised ? `Built from ${builtFrom} shared ${builtFrom === 1 ? "detail" : "details"}.` : "Generic partner, knows nothing about them."}
            </span>
          </div>
          {showFaceLabel && (
            <div className="ag-frost rounded-full px-3 py-1 text-[12px] font-semibold text-lilac-soft">{name}'s chosen avatar · not their photo</div>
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
            ) : phase === "ended" ? (
              <span className="text-muted">{support ? "Practice paused" : stopped ? "Practice stopped" : "Wrapping up…"}</span>
            ) : (
              <span className="text-muted">Paused</span>
            )}
          </div>
        </div>

        <div className="min-h-[7.5rem] text-center" aria-live="polite">
          {partnerTalking && subtitles && (
            <>
              <p className="line-clamp-4 text-[21px] font-semibold leading-snug tracking-[-0.01em] text-fg lg:line-clamp-none lg:text-[30px]">{caption}</p>
              {replyMoment ? (
                <p className="mt-1 text-[12px] text-muted">scenario moment · scripted so it always comes up</p>
              ) : (
                replySource !== "live" && turns.length > 1 && <p className="mt-1 text-[12px] text-muted">scripted reply</p>
              )}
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

        {switchNotice && (
          <div className="ag-msg ag-frost flex items-center gap-2.5 rounded-[18px] px-3.5 py-3 text-left text-[14px] leading-[1.35]" role="status">
            <ShieldIcon className="shrink-0 text-mint" />
            <span className="flex-1">{switchNotice}</span>
            <button onClick={() => setSwitchNotice(null)} aria-label="Dismiss" className="shrink-0 text-muted hover:text-fg">
              <CloseIcon size={16} />
            </button>
          </div>
        )}
        {limitNotice && (
          <div className="ag-msg ag-frost flex items-center gap-2.5 rounded-[18px] px-3.5 py-3 text-left text-[14px] leading-[1.35]" role="status">
            <ShieldIcon className="shrink-0 text-lilac" />
            <span className="flex-1">{LIMIT_TEXT[limitNotice]}</span>
            <button onClick={() => setLimitNotice(null)} aria-label="Dismiss" className="shrink-0 text-muted hover:text-fg">
              <CloseIcon size={16} />
            </button>
          </div>
        )}
        {slowNotice && !limitNotice && (
          <div className="ag-msg ag-frost flex items-center gap-2.5 rounded-[18px] px-3.5 py-3 text-left text-[14px] leading-[1.35]" role="status">
            <ShieldIcon className="shrink-0 text-lilac" />
            <span className="flex-1">{SLOW_TEXT}</span>
            <button onClick={() => setSlowNotice(false)} aria-label="Dismiss" className="shrink-0 text-muted hover:text-fg">
              <CloseIcon size={16} />
            </button>
          </div>
        )}
        {conductWarning && !stopped && (
          <div className="ag-msg ag-frost flex items-center gap-2.5 rounded-[18px] bg-alert/10 px-3.5 py-3 text-left text-[14px] leading-[1.35]" role="alert">
            <ShieldIcon className="shrink-0 text-alert" />
            <span className="flex-1">
              {conductWarning === "carried"
                ? "Your last practice was stopped because of what was said. Here, one line like that gets a warning, and a second ends this practice."
                : "Keep it respectful. One more line like that and this practice ends."}
            </span>
          </div>
        )}
        {privacyNote && !stopped && (
          <div className="ag-msg ag-frost flex items-center gap-2.5 rounded-[18px] px-3.5 py-3 text-left text-[14px] leading-[1.35]" role="status">
            <ShieldIcon className="shrink-0 text-mint" />
            <span className="flex-1">{privacyNote}</span>
            <button onClick={() => setPrivacyNote(null)} aria-label="Dismiss" className="shrink-0 text-muted hover:text-fg">
              <CloseIcon size={16} />
            </button>
          </div>
        )}
        {support && (
          <div className="ag-msg ag-frost space-y-2.5 rounded-[18px] bg-lilac/12 px-3.5 py-3 text-left text-[14px] leading-[1.4]" role="alert">
            <p className="font-semibold">It sounds like things are really hard right now. You don't have to face it alone.</p>
            <p className="text-muted">These people are there to listen, any time of day, for free:</p>
            <ul className="space-y-1.5">
              {SUPPORT_LINES.map((l) => (
                <li key={l.number}>
                  <a href={l.href} className="ag-link font-semibold" target={l.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
                    {l.number}
                  </a>{" "}
                  {l.name} <span className="text-muted">· {l.detail}</span>
                </li>
              ))}
            </ul>
            <p>
              In danger right now? Call{" "}
              <a href={EMERGENCY_LINE.href} className="ag-link font-semibold">
                {EMERGENCY_LINE.number}
              </a>{" "}
              <span className="text-muted">({EMERGENCY_LINE.detail})</span>.
            </p>
            <p className="text-muted">
              {givenBack
                ? "This practice is paused. It doesn't count as one of your sessions, and nothing you said was kept."
                : `This practice is paused and nothing you said was kept. Because of something else in what was said, it counts as one of your ${sessionCap} sessions.`}
              {lockedNow === "age" && " AICupid is for adults 18 and over, so this login can't start another practice."}
              {lockedNow === "conduct" && " Practices are now closed for this login."}
            </p>
            <button onClick={leaveStopped} className="ag-link text-[14px] font-semibold">
              Back to your pair
            </button>
          </div>
        )}
        {ageStop && (
          <div className="ag-msg ag-frost space-y-2.5 rounded-[18px] px-3.5 py-3 text-left text-[14px] leading-[1.35]" role="alert">
            <div className="flex items-center gap-2.5">
              <ShieldIcon className="shrink-0 text-mint" />
              <span className="flex-1">
                AICupid is for adults 18 and over, so this practice has ended and nothing said was kept. This login can't start another practice.
              </span>
            </div>
            <button onClick={leaveStopped} className="ag-link text-[14px] font-semibold">
              Back to your pair
            </button>
          </div>
        )}
        {stopped && !support && !ageStop && (
          <div className="ag-msg ag-frost space-y-2.5 rounded-[18px] bg-alert/10 px-3.5 py-3 text-left text-[14px] leading-[1.35]" role="alert">
            <div className="flex items-center gap-2.5">
              <ShieldIcon className="shrink-0 text-alert" />
              <span className="flex-1">
                {lockedNow === "conduct"
                  ? "This practice was stopped because of what was said. It was the second one stopped, so practices are now closed for this login. There is no feedback for it."
                  : `This practice was stopped because of what was said. It counts as one of your ${sessionCap} sessions, and there is no feedback for it. Your next practice starts on a warning, and a second stop ends practices for this login.`}
              </span>
            </div>
            <button onClick={leaveStopped} className="ag-link text-[14px] font-semibold">
              Back to your pair
            </button>
          </div>
        )}
        {nudge && (
          <div className="ag-msg ag-frost flex items-center gap-2.5 rounded-[18px] bg-lilac/12 px-3.5 py-3 text-left text-[14px] leading-[1.35]" role="status">
            <BulbIcon className="shrink-0 text-lilac" />
            <span>
              {name} would rather not talk about {nudge.topic}.
              {nudge.suggestion && <span className="text-lilac-soft"> Try asking about {nudge.suggestion}.</span>}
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
            <button onClick={() => void end()} aria-label="End the date" className="flex h-14 w-14 items-center justify-center rounded-full bg-alert/15 text-alert">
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
