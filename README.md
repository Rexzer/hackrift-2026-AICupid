# AICupid

AICupid lets single Singaporeans rehearse a confirmed first date with a simulation built only from what their match chose to share, then coaches them against what that match said matters. The practice is a live, voice-only date: the match appears as their chosen stand-in face, speaks with subtitles, and you answer by speaking.

## Run it

Copy `.env.example` to `.env` and put your free Gemini key after `GEMINI_API_KEY=` (from Google AI Studio). Without a key the app runs in demo mode with scripted replies.

On Windows use Command Prompt, or `npm.cmd` in PowerShell:

```
npm install
npm run dev
```

Then open http://localhost:5173 in Chrome and allow the microphone. Headphones help, so her voice is not picked up as yours.

## What's here

| Path | What it is |
|---|---|
| `.kiro/specs/live-date/` | Requirements, design and task list for the live date |
| `.kiro/steering/` | Product rules, tech stack and folder map |
| `docs/design/` | Screens, tokens and live-stage details |
| `docs/gemini-face-prompts.md` | How to make more stand-in face clips in the Gemini app |
| `docs/` | Requirements, design, tasks and the original product brief |
| `web/public/stand-ins/face-b/` | Sample face B: `talk.mp4`, `listen.mp4`, `poster.jpg` (fictional, made with Gemini) |
| `web/`, `server/`, `shared/`, `data/`, `scripts/` | The app |

## Checks

```
npm run build           # type check + Vite build
npm run killtest:coach  # coach kill test, must stay 10/10
```
