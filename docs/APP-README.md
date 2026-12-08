# AICupid: practise before your FirstDate

FirstDate gives you **one match and 72 hours**. AICupid lets you practise that first conversation with a simulation built **only from the details your match consented to share**. Then you get coached, and a date-ready brief with spots from **SG Culture Pass** and **independent local businesses** that suit you both.

## Run it

```bash
npm install
cp .env.example .env    # add ANTHROPIC_API_KEY for live AI; without it you get demo mode
npm run dev             # web on http://localhost:5173, API on :8787
```

**Gemini instead of Claude:** put `GEMINI_API_KEY=` (a free key from Google AI Studio) in `.env` instead of the Anthropic key. The app then uses `gemini-3.8-flash` for the partner, coach and brief. If both keys are set, add `AI_PROVIDER=gemini` to pick Gemini. Free-tier prompts may be used by Google to improve its products, so use sample data only. `npm run eval` still uses Claude.

Practice is voice only: use **Chrome** (Edge can work, but its speech recognition is less reliable). Allow the microphone and just talk; the date listens hands-free, with hold-to-talk (hold the button or Space) as a fallback.

| Command | What it does |
|---|---|
| `npm run dev` | Web + API with hot reload |
| `npm run build && npm start` | Production build served on http://localhost:8787 |
| `npm run typecheck` | TypeScript check |
| `npm run eval` | Partner eval: grounding, boundary and honesty probes. **Uses the API and costs money.** |
| `npm run deploy` | Build and deploy to Vercel production (see below) |

## Deploy (Vercel, free Hobby plan)
One-time setup on the deploying laptop:
```bash
npx vercel@latest login
npx vercel@latest link --yes --project hackrift-2026-aicupid
```
Then, each time you want the live site updated: `npm run deploy`.

- `npm run build:vercel` writes `.vercel/output`: the web app plus one bundled API function, with sample data only (`data/private/` is never included). The deploy uploads exactly that folder.
- **Why deploy from a laptop instead of auto-deploying from GitHub:** the Hobby plan only builds a private repo's commits when the account owner made them, so teammates' pushes wouldn't deploy. Also, Vercel's TypeScript step needs the compiler API that TypeScript 7 dropped, so we bundle the API ourselves.
- **Live AI:** add `ANTHROPIC_API_KEY` under Vercel → Project → Settings → Environment Variables, then redeploy. Anyone with the URL can then spend that key, so set a spend limit in the Anthropic Console first. Without the key the site runs in demo mode and costs nothing.

## How it works
1. **Match card:** a mock FirstDate-style match with the 72-hour window.
2. **Consent from both sides:** each person chooses what to share. The server strips everything else before the AI sees it.
3. **Practice:** a live, voice-only date with a partner always labelled "Simulation, not your match". No romance or sexual role-play. Capped at 3 sessions per match.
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
