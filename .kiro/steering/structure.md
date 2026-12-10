# Structure

```
.kiro/
  steering/             product, tech, structure (this file)
  specs/live-date/      requirements.md, design.md, tasks.md  ← start here
data/
  sample-profiles/      fictional matches (Mei Lin, Arjun, Nadia)
  sample-me.json        the demo user
  date-spots.json       curated SG Culture Pass + independent spots
  open-data-spots.json  hawker centres and heritage sites from data.gov.sg
  private/              git-ignored team test data
docs/
  design/               screens (PNG), design notes, board link
  gemini-face-prompts.md  prompts for the old realistic faces (see avatar-prompts.md)
  planning-brief.md     the original product brief
  requirements.md, design.md, tasks.md, team-roles.md, APP-README.md  (team docs from the first build)
scripts/                killtest-coach.ts, persona-eval.ts, build-vercel.mjs, import-open-data.mjs
server/
  app.ts                Express routes: /api/health, /api/me, /api/matches, /api/chat, /api/coach, /api/brief
  llm.ts                Gemini / Claude provider switch, persona, coach and brief calls
  persona.ts            partner prompt (only the consented view)
  coach.ts, brief.ts, demo.ts
shared/
  types.ts              Profile, ShareKey, Turn, CoachReport, Spot, SESSION_CAP ...
  consent.ts            sharedView(), sharedFacts(), SHARE_LABELS
  alignment.ts          alignPreferences(): chat vs the match's stated preferences
  metrics.ts, opener.ts
  standIns.ts           avatar library (6 stylised avatars)
web/
  index.html
  public/stand-ins/     avatars/<avatar-id>/still.jpg (+ talk.mp4, listen.mp4 when they exist)
  src/
    App.tsx             screen state machine
    index.css           Afterglow tokens and ag-* classes
    speech.ts           recognition and speech output (add useHandsFree here)
    sessions.ts         3-session cap (browser)
    api.ts
    components/
      MatchList.tsx, MatchSetup.tsx, CoachReport.tsx, DateBrief.tsx, SpotMap.tsx, Avatar.tsx, ui.tsx
      Rehearsal.tsx     current text+voice practice: replaced by live/LiveDate.tsx
      live/             (to add) LiveDate, StandInVideo, Subtitles, NudgeToast, LiveControls
      SceneSetup.tsx, VoiceNeeded.tsx, DateEnded.tsx, StandInPicker.tsx  (to add)
```

New screens go in `web/src/components/`, live-stage pieces in `web/src/components/live/`. Shared logic used by both the server and the web app goes in `shared/`.
