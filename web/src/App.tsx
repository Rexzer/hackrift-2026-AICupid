import { useEffect, useState } from "react";
import type { CoachReport as Report, DateBrief as Brief, Profile, Scenario, Turn } from "../../shared/types";
import { getBrief, getCoach, getHealth, getMatches, getMe, type Health } from "./api";
import { forgetSessions, recordSession, sessionsUsed } from "./sessions";
import { sharedFacts } from "../../shared/consent";
import MatchList from "./components/MatchList";
import MatchSetup, { type DeletionRecord } from "./components/MatchSetup";
import Rehearsal from "./components/Rehearsal";
import CoachReport from "./components/CoachReport";
import DateBrief from "./components/DateBrief";

type Screen =
  | { name: "matches" }
  | { name: "setup"; match: Profile; scenario?: Scenario }
  | { name: "practice"; match: Profile; scenario: Scenario; fidelityMode: boolean; run: number }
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

  const finish = (match: Profile, scenario: Scenario, turns: Turn[], fidelity: number[]) => {
    recordSession(match);
    setLastTurns((m) => ({ ...m, [match.id]: turns }));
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
      <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-3">
        <button onClick={toMatches} className="flex items-baseline gap-3 text-left">
          <span className="font-display text-2xl">Warm-Up</span>
          <span className="hidden text-sm text-ink-soft sm:inline">practise before your FirstDate · HackRift 2026 prototype</span>
        </button>
        <span
          title={health ? `Persona: ${health.personaModel} · Coach: ${health.coachModel}` : "Server not reachable"}
          className={`rounded-full px-3 py-1 text-sm font-semibold ${health?.mode === "live" ? "bg-moss-soft text-moss" : "bg-ember-soft text-ember"}`}
        >
          {health ? (health.mode === "live" ? "Live AI" : "Demo mode: scripted replies") : "Server offline"}
        </span>
      </header>

      <div className={`min-h-0 flex-1 ${screen.name === "practice" ? "" : "overflow-y-auto"}`}>
        {screen.name === "matches" && <MatchList matches={matches} onPick={(match) => setScreen({ name: "setup", match })} />}
        {screen.name === "setup" && me && (
          <MatchSetup
            me={me}
            match={screen.match}
            initial={screen.scenario}
            deletion={deletions[screen.match.id]}
            onMeChange={setMe}
            onEndWindow={() => endWindow(screen.match)}
            onBack={toMatches}
            onBrief={() => openBrief(screen.match, screen.scenario)}
            onStart={(scenario, opts) => setScreen({ name: "practice", match: screen.match, scenario, ...opts, run: Date.now() })}
          />
        )}
        {screen.name === "practice" && (
          <Rehearsal
            key={screen.run}
            profile={screen.match}
            scenario={screen.scenario}
            fidelityMode={screen.fidelityMode}
            onExit={() => setScreen({ name: "setup", match: screen.match, scenario: screen.scenario })}
            onEnd={(turns, fidelity) => finish(screen.match, screen.scenario, turns, fidelity)}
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
