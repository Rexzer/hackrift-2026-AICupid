import { useEffect, useState } from "react";
import type { CoachReport as Report, DateBrief as Brief, Profile, Scenario, Turn } from "../../shared/types";
import { getBrief, getCoach, getHealth, getMatches, getMe, type Health } from "./api";
import { forgetSessions, recordSession, sessionsUsed } from "./sessions";
import { sharedFacts, sharedView } from "../../shared/consent";
import MatchList from "./components/MatchList";
import MatchSetup, { type DeletionRecord } from "./components/MatchSetup";
import LiveDate, { type DateSummary } from "./components/live/LiveDate";
import LiveErrorBoundary from "./components/live/LiveErrorBoundary";
import DateEnded from "./components/DateEnded";
import SceneSetup from "./components/SceneSetup";
import StandInPicker from "./components/StandInPicker";
import CoachReport from "./components/CoachReport";
import DateBrief from "./components/DateBrief";

type Screen =
  | { name: "matches" }
  | { name: "signup" }
  | { name: "setup"; match: Profile; scenario?: Scenario }
  | { name: "scene"; match: Profile; scenario?: Scenario; fidelityMode?: boolean }
  | { name: "live"; match: Profile; scenario: Scenario; fidelityMode: boolean; run: number }
  | { name: "ended"; match: Profile; scenario: Scenario; turns: Turn[]; fidelityMode: boolean; summary: DateSummary }
  | { name: "report"; match: Profile; scenario: Scenario; turns: Turn[] }
  | { name: "brief"; match: Profile; scenario?: Scenario };

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: "matches" });
  const [me, setMe] = useState<Profile | null>(null);
  const [matches, setMatches] = useState<Profile[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [briefError, setBriefError] = useState<string | null>(null);
  /** Latest practice transcript per match, so the brief can use it. Memory only. */
  const [lastTurns, setLastTurns] = useState<Record<string, Turn[]>>({});
  /** What was wiped per match when its window ended (demo control). */
  const [deletions, setDeletions] = useState<Record<string, DeletionRecord>>({});

  useEffect(() => {
    getMe().then(setMe).catch(() => setMe(null));
    getMatches().then(setMatches).catch(() => setMatches([]));
    getHealth().then(setHealth).catch(() => setHealth(null));
  }, []);

  const toMatches = () => setScreen({ name: "matches" });

  /** Demo of step 6: the window ends and nothing about the match survives in this app. */
  const endWindow = (match: Profile) => {
    const record: DeletionRecord = {
      details: sharedFacts(match).length,
      sessions: sessionsUsed(match),
      transcript: Boolean(lastTurns[match.id]?.length),
      standIn: Boolean(sharedView(match).standIn),
    };
    forgetSessions(match);
    setLastTurns(({ [match.id]: _gone, ...rest }) => rest);
    const ended: Profile = {
      id: match.id,
      firstName: match.firstName,
      alias: match.alias,
      age: match.age,
      verified: match.verified,
      practicePass: false,
      shared: [],
      prompts: [],
      personality: [],
      interests: [],
      expiresAt: Date.now() - 1000,
      source: match.source,
    };
    setMatches((ms) => ms.map((m) => (m.id === match.id ? ended : m)));
    setDeletions((d) => ({ ...d, [match.id]: record }));
    setScreen({ name: "setup", match: ended });
  };

  /** The date is over: count it against the 3-session cap, keep the transcript, show the wrap-up. */
  const endDate = (match: Profile, scenario: Scenario, turns: Turn[], fidelityMode: boolean, summary: DateSummary) => {
    recordSession(match);
    setLastTurns((m) => ({ ...m, [match.id]: turns }));
    setScreen({ name: "ended", match, scenario, turns, fidelityMode, summary });
  };

  /** "Get coaching" on the wrap-up: runs the existing coach on the spoken transcript. */
  const getCoaching = (match: Profile, scenario: Scenario, turns: Turn[], fidelity: number[]) => {
    setReport(null);
    setReportError(null);
    setScreen({ name: "report", match, scenario, turns });
    getCoach(match, scenario, turns, fidelity)
      .then(setReport)
      .catch(() => setReportError("The coach couldn't be reached. Check the server and try again."));
  };

  const openBrief = (match: Profile, scenario?: Scenario) => {
    if (!me) return;
    setBrief(null);
    setBriefError(null);
    setScreen({ name: "brief", match, scenario });
    getBrief(me, match, lastTurns[match.id] ?? [])
      .then(setBrief)
      .catch(() => setBriefError("The brief couldn't be made. Check the server and try again."));
  };

  return (
    <div className="flex h-full flex-col">
      {/* The live stage hides this bar so the avatar and controls get the whole screen. */}
      <header hidden={screen.name === "live"} className="ag-frost ag-hairline-b ag-noprint relative z-20 flex items-center justify-between gap-4 px-5 py-3">
        <button onClick={toMatches} className="flex items-baseline gap-3 text-left">
          <span className="text-[17px] font-semibold tracking-[-0.02em] text-lilac">AICupid</span>
          <span className="hidden text-[13px] text-muted sm:inline">practise before your FirstDate</span>
        </button>
        <span
          title={health ? `Persona: ${health.personaModel} · Coach: ${health.coachModel}` : "Server not reachable"}
          className={`rounded-full px-3 py-1 text-[13px] font-semibold ${
            health ? (health.mode === "live" ? "bg-mint/10 text-mint" : "bg-lilac/12 text-lilac-soft") : "bg-alert/15 text-alert"
          }`}
        >
          {health ? (health.mode === "live" ? "Live AI" : "Demo mode: scripted replies") : "Server offline"}
        </span>
      </header>

      <div className={`min-h-0 flex-1 ${screen.name === "live" ? "" : "overflow-y-auto"}`}>
        {screen.name === "matches" && <MatchList matches={matches} onPick={(match) => setScreen({ name: "setup", match })} onSignUp={() => setScreen({ name: "signup" })} />}
        {screen.name === "signup" && me && (
          <StandInPicker
            me={me}
            onBack={toMatches}
            onSave={(updated) => {
              setMe(updated);
              toMatches();
            }}
          />
        )}
        {screen.name === "setup" && me && (
          <MatchSetup
            me={me}
            match={screen.match}
            deletion={deletions[screen.match.id]}
            onMeChange={setMe}
            onEndWindow={() => endWindow(screen.match)}
            onBack={toMatches}
            onBrief={() => openBrief(screen.match, screen.scenario)}
            onStart={() => setScreen({ name: "scene", match: screen.match, scenario: screen.scenario })}
          />
        )}
        {screen.name === "scene" && (
          <SceneSetup
            match={screen.match}
            initial={screen.scenario}
            initialFidelity={screen.fidelityMode}
            onBack={() => setScreen({ name: "setup", match: screen.match, scenario: screen.scenario })}
            onBrief={() => openBrief(screen.match, screen.scenario)}
            onStart={(scenario, opts) => setScreen({ name: "live", match: screen.match, scenario, ...opts, run: Date.now() })}
          />
        )}
        {screen.name === "live" && (
          <LiveErrorBoundary
            key={screen.run}
            name={screen.match.practicePass ? screen.match.firstName : "your match"}
            onBack={() => setScreen({ name: "setup", match: screen.match, scenario: screen.scenario })}
          >
            <LiveDate
              profile={screen.match}
              scenario={screen.scenario}
              fidelityMode={screen.fidelityMode}
              onExit={() => setScreen({ name: "setup", match: screen.match, scenario: screen.scenario })}
              onEnd={(turns, _fidelity, summary) => endDate(screen.match, screen.scenario, turns, screen.fidelityMode, summary)}
            />
          </LiveErrorBoundary>
        )}
        {screen.name === "ended" && (
          <DateEnded
            match={screen.match}
            turns={screen.turns}
            summary={screen.summary}
            fidelityMode={screen.fidelityMode}
            onCoach={(fidelity) => getCoaching(screen.match, screen.scenario, screen.turns, fidelity)}
            onBrief={() => openBrief(screen.match, screen.scenario)}
          />
        )}
        {screen.name === "report" && (
          <CoachReport
            profile={screen.match}
            report={report}
            error={reportError}
            turns={screen.turns}
            onMatches={() => setScreen({ name: "setup", match: screen.match, scenario: screen.scenario })}
            onAgain={() => setScreen({ name: "setup", match: screen.match, scenario: screen.scenario })}
            onBrief={() => openBrief(screen.match, screen.scenario)}
          />
        )}
        {screen.name === "brief" && me && (
          <DateBrief
            me={me}
            match={screen.match}
            brief={brief}
            error={briefError}
            onBack={() => setScreen({ name: "setup", match: screen.match, scenario: screen.scenario })}
          />
        )}
      </div>
    </div>
  );
}
