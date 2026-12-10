// AICupid on API v2: a practice pair of two phones. The server owns every personal detail and decides,
// line by line, what each practice partner may use. The phone holds its own login token and nothing else.
import { useCallback, useEffect, useRef, useState } from "react";
import type { CoachReport as Report, ScenarioCheck, Turn } from "../../shared/types";
import type { MeResponse, SessionResponse, TurnResponse, V2Health } from "../../shared/v2/types";
import { ApiError } from "../../shared/v2/client";
import { api, clearLogin, errorText, loadLogin, notePublicDemo, partnerProfile } from "./v2";
import Welcome from "./components/v2/Welcome";
import PairHome from "./components/v2/PairHome";
import MyDetails from "./components/v2/MyDetails";
import PracticeSetup, { type PracticeChoice } from "./components/v2/PracticeSetup";
import LiveDate, { type DateSummary, type SwitchHooks } from "./components/live/LiveDate";
import LiveErrorBoundary from "./components/live/LiveErrorBoundary";
import DateEnded from "./components/DateEnded";
import CoachReport from "./components/CoachReport";

type Screen =
  | { name: "welcome"; message?: string }
  | { name: "home" }
  | { name: "details"; partnerName: string }
  | { name: "setup"; me: MeResponse; choice?: PracticeChoice }
  | { name: "live"; me: MeResponse; choice: PracticeChoice; session: SessionResponse; practiceNo: number }
  | { name: "ended"; me: MeResponse; choice: PracticeChoice; sessionId: string; turns: Turn[]; summary: DateSummary; practiceNo: number }
  | { name: "report"; me: MeResponse; choice: PracticeChoice; summary: DateSummary; turns: Turn[] };

/** The badge's tooltip: how live AI is rationed on this server (it runs on the team's key). */
const budgetTitle = (h: V2Health) => {
  const b = h.budget;
  if (!b) return "";
  const cap = b.capUsd !== null ? ` · Live AI budget: US$${b.capUsd.toFixed(2)} a day (US$${(b.spentUsd ?? 0).toFixed(2)} used today)` : "";
  const per = b.liveRepliesPerPractice !== null ? ` · ${b.liveRepliesPerPractice} live replies per practice, then scripted` : "";
  return cap + per;
};

/** An invite in the address (…/#invite=…), from the link the other person sent. */
const inviteInUrl = () => /[#&]invite=([^&]+)/.exec(location.hash)?.[1] ?? null;

function firstScreen(): Screen {
  // An invite link wins over a saved login, so a second tab on one laptop can join as the other phone.
  if (inviteInUrl()) return { name: "welcome" };
  // With several logins saved on this device and none chosen in this tab, the welcome screen asks.
  return loadLogin() ? { name: "home" } : { name: "welcome" };
}

export default function App() {
  const [screen, setScreen] = useState<Screen>(firstScreen);
  const [health, setHealth] = useState<V2Health | "unavailable" | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  /** Bug #2: the rules-only scenario check, shown while the coach writes the full report. */
  const [early, setEarly] = useState<ScenarioCheck | null>(null);
  /** Bumped whenever the person leaves the setup screen, so a slow "start" that comes back late is dropped. */
  const startRun = useRef(0);
  /** The session whose coaching is on screen. A report that arrives for any other session is dropped. */
  const coachFor = useRef<string | null>(null);
  /** One line shown on the pair's home screen, e.g. why a transcript was cleared. */
  const [notice, setNotice] = useState<string | null>(null);

  // Fetched again on every screen change, so the badge shows when today's live AI budget runs out.
  useEffect(() => {
    api
      .health()
      .then((h) => {
        notePublicDemo(!!h.resets);
        setHealth(h);
      })
      .catch((err) => setHealth(err instanceof ApiError && err.body.error === "v2_unavailable" ? "unavailable" : null));
  }, [screen.name]);

  const toHome = useCallback(() => {
    startRun.current++;
    coachFor.current = null;
    setScreen({ name: "home" });
  }, []);
  const signedOut = useCallback((message: string) => {
    startRun.current++;
    coachFor.current = null;
    setReport(null);
    clearLogin();
    setScreen({ name: "welcome", message });
  }, []);

  /** The pair has ended or the login is gone: drop everything on screen and sign this tab out. */
  const endedOrGone = (err: unknown) => {
    if (err instanceof ApiError && (err.body.error === "expired" || err.body.error === "unauthorized")) {
      signedOut(errorText(err));
      return true;
    }
    return false;
  };

  // At the pair's expiry, nothing from it stays on screen, whichever screen that is.
  const expiresAt = "me" in screen ? screen.me.pair.expiresAt : null;
  useEffect(() => {
    if (expiresAt === null) return;
    const id = window.setTimeout(() => signedOut(errorText(new ApiError(410, { error: "expired" }))), Math.max(0, expiresAt - Date.now()));
    return () => window.clearTimeout(id);
  }, [expiresAt, signedOut]);

  // After a personalised date, the transcript and report on screen came from the other person's
  // details. If they withdraw, both are cleared here too, as they are on the server.
  const watchConsent = (screen.name === "ended" || screen.name === "report") && screen.summary.personalised ? screen.summary.partnerName : null;
  useEffect(() => {
    if (!watchConsent) return;
    const id = window.setInterval(() => {
      api
        .me()
        .then((me) => {
          if (me.partner.personalisedAvailable) return;
          coachFor.current = null;
          setReport(null);
          setNotice(`${watchConsent} withdrew their details, so that practice and its transcript were cleared from this screen.`);
          toHome();
        })
        .catch((err) => void endedOrGone(err));
    }, 4000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchConsent, toHome]);

  const startPractice = async (me: MeResponse, choice: PracticeChoice) => {
    const run = ++startRun.current;
    setStarting(true);
    setStartError(null);
    try {
      const session = await api.startSession(choice);
      if (run !== startRun.current) {
        // The person left while this was on its way: close it, and the server gives the session back.
        void api.endSession(session.sessionId).catch(() => {});
        return;
      }
      setScreen({ name: "live", me, choice, session, practiceNo: Math.min(me.sessionsUsed + 1, me.sessionCap) });
    } catch (err) {
      if (run !== startRun.current || endedOrGone(err)) return;
      setStartError(
        err instanceof ApiError && err.switchToGeneric
          ? `${me.partner.displayName}'s shared details are no longer available. Choose a generic partner instead.`
          : errorText(err),
      );
      // Their consent may have changed: refresh what this screen knows.
      api
        .me()
        .then((fresh) => {
          if (run === startRun.current)
            setScreen({ name: "setup", me: fresh, choice: { ...choice, mode: fresh.partner.personalisedAvailable ? choice.mode : "generic" } });
        })
        .catch(() => {});
    } finally {
      setStarting(false);
    }
  };

  /** One spoken line. If the other person withdrew mid-date, carry on with a generic partner (no extra session). */
  const send = async (choice: PracticeChoice, sessionId: string, text: string, hooks: SwitchHooks): Promise<TurnResponse> => {
    try {
      return await api.say(sessionId, text);
    } catch (err) {
      if (endedOrGone(err)) throw err;
      if (!(err instanceof ApiError && err.switchToGeneric)) throw err;
      hooks.consentLost(); // before anything else can fail
      const generic = await api.startSession({ scenario: choice.scenario, scene: choice.scene, mode: "generic", replaces: sessionId });
      hooks.adopt(generic); // a failed first line is retried on the generic session, not the closed one
      return api.say(generic.sessionId, text);
    }
  };

  const getCoaching = (s: Extract<Screen, { name: "ended" }>, fidelity: number[]) => {
    coachFor.current = s.sessionId;
    setReport(null);
    setReportError(null);
    setEarly(null);
    setScreen({ name: "report", me: s.me, choice: s.choice, summary: s.summary, turns: s.turns });
    const mine = () => coachFor.current === s.sessionId; // still the coaching on screen
    // Asked first: it returns at once, the coach takes seconds. Any error here is left to the coach call.
    api
      .quickCheck(s.sessionId)
      .then((c) => {
        if (mine()) setEarly(c);
      })
      .catch(() => {});
    api
      .coach(s.sessionId, fidelity)
      .then((r) => {
        if (mine()) setReport(r);
      })
      .catch((err) => {
        if (!mine() || endedOrGone(err)) return;
        if (err instanceof ApiError && err.switchToGeneric) {
          // The server deleted this transcript: so does this screen.
          setScreen((cur) => (cur.name === "report" ? { ...cur, turns: [], summary: { ...cur.summary, nudgeTopics: [] } } : cur));
          setReportError(`${s.summary.partnerName} withdrew their details, so this practice and its transcript were deleted. There is nothing to coach.`);
        } else setReportError(errorText(err));
      });
  };

  const leave = () => {
    if (!window.confirm("Sign out of this pair on this device? You can't get back in without the login, and the invite only works once.")) return;
    signedOut("Signed out of the pair on this device.");
  };

  const closePair = async () => {
    if (!window.confirm("Close this pair now? Everything in it is deleted for both of you: details, consent, practices and reports. This can't be undone.")) return;
    try {
      await api.closePair();
      signedOut("Pair closed. Everything in it was deleted, for both of you.");
    } catch (err) {
      if (!endedOrGone(err)) window.alert(errorText(err));
    }
  };

  const healthy = health && health !== "unavailable";
  const usedUp = healthy && health.budget?.state === "used_up";

  return (
    <div className="flex h-full flex-col">
      {/* The live stage hides this bar so the avatar and controls get the whole screen. */}
      <header hidden={screen.name === "live"} className="ag-frost ag-hairline-b ag-noprint relative z-20 flex items-center justify-between gap-4 px-5 py-3">
        <button onClick={() => (loadLogin() ? toHome() : setScreen({ name: "welcome" }))} className="flex items-baseline gap-3 text-left">
          <span className="text-[17px] font-semibold tracking-[-0.02em] text-lilac">AICupid</span>
          <span className="hidden text-[13px] text-muted sm:inline">practise before your first date</span>
        </button>
        <span
          title={healthy ? `Partner: ${health.model ?? "scripted"} · Coach: ${health.coachModel ?? "rule-based"}${budgetTitle(health)}${health.resets ? " · Public demo: practice data is kept in memory only and can reset at any time" : ""}` : "Server not reachable"}
          className={`rounded-full px-3 py-1 text-[13px] font-semibold ${
            healthy ? (health.mode === "live" && !usedUp ? "bg-mint/10 text-mint" : "bg-lilac/12 text-lilac-soft") : "bg-alert/15 text-alert"
          }`}
        >
          {healthy
            ? health.mode === "live"
              ? usedUp
                ? "Live AI used up today: scripted replies"
                : "Live AI · limited demo"
              : health.resets
                ? "Public demo: scripted replies"
                : "Demo mode: scripted replies"
            : health === "unavailable"
              ? "Needs the live server"
              : "Server offline"}
        </span>
      </header>

      <div className={`min-h-0 flex-1 ${screen.name === "live" ? "" : "overflow-y-auto"}`}>
        {screen.name === "welcome" && (
          <>
            {(screen.message || health === "unavailable") && (
              <p className="mx-auto mt-6 max-w-xl px-4 text-center text-[15px] text-alert" role="alert">
                {health === "unavailable" ? errorText(new ApiError(503, { error: "v2_unavailable" })) : screen.message}
              </p>
            )}
            <Welcome invite={inviteInUrl()} onReady={toHome} />
          </>
        )}
        {screen.name === "home" && notice && (
          <p className="mx-auto mt-6 flex max-w-xl items-start justify-between gap-3 px-4 text-[15px] text-muted" role="status">
            <span>{notice}</span>
            <button onClick={() => setNotice(null)} className="shrink-0 text-[14px] hover:text-fg" aria-label="Dismiss">
              Dismiss
            </button>
          </p>
        )}
        {screen.name === "home" && (
          <PairHome
            onEditDetails={() =>
              api
                .me()
                .then((me) => setScreen({ name: "details", partnerName: me.partner.displayName }))
                .catch(() => setScreen({ name: "details", partnerName: "your date" }))
            }
            onPractise={(me) => {
              setStartError(null);
              setScreen({ name: "setup", me });
            }}
            onLeave={leave}
            onClose={() => void closePair()}
            onSignedOut={signedOut}
          />
        )}
        {screen.name === "details" && <MyDetails partnerName={screen.partnerName} onDone={toHome} />}
        {screen.name === "setup" && (
          <PracticeSetup
            me={screen.me}
            initial={screen.choice}
            busy={starting}
            error={startError}
            onStart={(choice) => void startPractice(screen.me, choice)}
            onBack={toHome}
          />
        )}
        {screen.name === "live" && (
          <LiveErrorBoundary key={screen.session.sessionId} name="your pair" onBack={toHome}>
            <LiveDate
              session={screen.session}
              sessionNo={screen.practiceNo}
              sessionCap={screen.me.sessionCap}
              holdToTalk={screen.choice.scenario === "silences"}
              send={(id, text, hooks) => send(screen.choice, id, text, hooks)}
              describeError={(err) =>
                err instanceof ApiError && err.body.error === "session_ended" ? "This practice date has ended." : errorText(err)
              }
              onExit={(id) => {
                void api.endSession(id).catch(() => {});
                toHome();
              }}
              onEnd={(id, turns, summary) => {
                void api.endSession(id).catch(() => {});
                setScreen({ name: "ended", me: screen.me, choice: screen.choice, sessionId: id, turns, summary, practiceNo: screen.practiceNo });
              }}
            />
          </LiveErrorBoundary>
        )}
        {screen.name === "ended" && (
          <DateEnded
            turns={screen.turns}
            summary={screen.summary}
            practiceNo={screen.practiceNo}
            sessionCap={screen.me.sessionCap}
            expiresAt={screen.me.pair.expiresAt}
            onCoach={(fidelity) => getCoaching(screen, fidelity)}
            onHome={toHome}
          />
        )}
        {screen.name === "report" && (
          <CoachReport
            profile={partnerProfile({ partnerName: screen.summary.partnerName, mode: screen.summary.personalised ? "personalised" : "generic" })}
            report={report}
            early={early}
            error={reportError}
            turns={screen.turns}
            onAgain={(scenario) => {
              coachFor.current = null;
              return api
                .me()
                .then((me) => setScreen({ name: "setup", me, choice: scenario ? { ...screen.choice, scenario } : screen.choice }))
                .catch(toHome);
            }}
            onMatches={toHome}
            backLabel="Back to our pair"
          />
        )}
      </div>
    </div>
  );
}
