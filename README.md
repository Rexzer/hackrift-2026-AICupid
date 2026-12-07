# Warm-Up: practise before your FirstDate (HackRift 2026)

FirstDate gives you **one match and 72 hours**. Warm-Up lets you practise that first conversation with a simulation built **only from the details your match consented to share**. Then you get coached, and a date-ready brief with spots from **SG Culture Pass** and **independent local businesses** that suit you both.

## Run it

```bash
npm install
cp .env.example .env    # add ANTHROPIC_API_KEY for live AI; without it you get demo mode
npm run dev             # web on http://localhost:5173, API on :8787
```

Use **Chrome or Edge** for voice: hold the button, or hold Space, to talk. Text always works.

| Command | What it does |
|---|---|
| `npm run dev` | Web + API with hot reload |
| `npm run build && npm start` | Production build served on http://localhost:8787 |
| `npm run typecheck` | TypeScript check |
| `npm run eval` | Partner eval: grounding, boundary and honesty probes. **Uses the API and costs money.** |

## How it works
1. **Match card:** a mock FirstDate-style match with the 72-hour window.
2. **Consent from both sides:** each person chooses what to share. The server strips everything else before the AI sees it.
3. **Practice:** voice or text with a partner always labelled "Simulation, not your match". No romance or sexual role-play. Capped at 3 sessions per match.
4. **Coach:** talk balance, questions, follow-ups and where it stalled are measured; the AI adds skill scores and rewrites.
5. **Date-ready brief:** talking points, topics to avoid, and 3 spots filtered for both people's dietary needs and budget.

## Your own test data (git-ignored)
- Matches: `data/private/profiles/<name>.json` (copy `data/profile-template.json`)
- You: `data/private/me.json`
- Spots: `data/private/date-spots.json` (overrides `data/date-spots.json`)

Sample people are fictional. Most sample spots are placeholders marked "Sample, verify": replace them with verified entries (`docs/design.md` §4).

## Docs
- `docs/requirements.md`: problem, persona, USP, requirements
- `docs/design.md`: architecture, AI roles, spot data rules, consent model, cost
- `docs/tasks.md`: plan to submission, Kill Tests, cut levels
- `docs/team-roles.md`: who owns what

## Hackathon
HackRift 2026, SITech Developers Club (SIT), 7–11 Dec 2026.
- **Submit by Thu 10 Dec 09:00** (team target Wed 23:30).
- Finals: Fri 11 Dec.
- Rubric: Problem & Impact 25 · Prototype & Tech 25 · Innovation 20 · Feasibility 15 · Demo & Pitch 15.
