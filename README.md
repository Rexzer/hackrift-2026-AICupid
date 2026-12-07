# Warm-Up: practise before your FirstDate (HackRift 2026)

FirstDate gives you **one match and 72 hours**. Warm-Up lets you rehearse that first conversation with a simulation built **only from the details your match chose to share**. Then you get coached **against what your match said matters**, and a date-ready brief with real spots on a map: **SG Culture Pass** programmes, **independent local businesses** and public places from **data.gov.sg**. Nothing about the match is kept after 72 hours.

Live demo (demo mode, no AI key): https://hackrift-2026-aicupid.vercel.app

## Run it

```bash
npm install
cp .env.example .env    # add ANTHROPIC_API_KEY for live AI; without it you get demo mode
npm run dev             # web on http://localhost:5173, API on :8787
```

Text works everywhere, including phones. Voice is a stretch goal: in **Chrome or Edge**, hold the button (or Space) to talk.

| Command | What it does |
|---|---|
| `npm run dev` | Web + API with hot reload |
| `npm run build && npm start` | Production build served on http://localhost:8787 |
| `npm run typecheck` | TypeScript check |
| `npm run eval` | Partner eval: grounding, boundary and honesty probes. **Uses the API and costs money.** |
| `npm run killtest:coach` | Kill Test, coach half: does the coach flag a chat that breaks the match's stated preferences? Free, no key. |
| `npm run import:open-data` | Re-download the hawker centres and heritage sites from data.gov.sg into `data/open-data-spots.json` |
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
2. **Consent from both sides:** each person chooses what to share (interests, values, conversation preferences, topics to avoid, dietary or cultural needs…). The server strips everything else before the AI sees it.
3. **Practice:** text (voice as a stretch goal) with a partner always labelled "Simulation, not your match". No romance or sexual role-play. Capped at 3 sessions per match.
4. **Match-aligned coach:** the match's own words next to your line: topics they'd rather avoid that you crossed, topics they enjoy that you used or missed, and where your words went (e.g. "You spent 83% of the chat on work, but…"). Plus talk balance, questions, stalls, skill scores and rewrites.
5. **Date-ready brief:** talking points, topics to avoid, and 3 spots on a map, filtered for both people's dietary needs, budget and the independent-business rule.
6. **Deletion:** when the 72-hour window ends, the match's details, the transcript and the session count are deleted, and the app shows what was deleted.

## Your own test data (git-ignored)
- Matches: `data/private/profiles/<name>.json` (copy `data/profile-template.json`)
- You: `data/private/me.json`
- Spots: `data/private/date-spots.json` (overrides `data/date-spots.json`)

Sample people are fictional. The 20 data.gov.sg places are real; the other sample spots (except National Gallery and Esplanade) are placeholders marked "Sample, verify": replace them with verified entries (`docs/design.md` §4).

**Data credits:** hawker centres from NEA and heritage sites from NHB via [data.gov.sg](https://data.gov.sg), under the [Singapore Open Data Licence](https://data.gov.sg/open-data-licence). Map tiles from [OneMap](https://www.onemap.gov.sg/), © Singapore Land Authority.

## Docs
- **`docs/hackrift-2026-warm-up-team-handover.md`: start here** (what is built, what is next per role, how we work)
- `docs/requirements.md`: problem, persona, selling point and competitors, requirements, trust and safety
- `docs/design.md`: architecture, AI roles, spot sources and rules, consent and deletion, cost
- `docs/tasks.md`: timeline to submission, Kill Test, cut order
- `docs/team-roles.md`: who owns what

## Hackathon
HackRift 2026, SITech Developers Club (SIT), 7–11 Dec 2026.
- **Submit by Thu 10 Dec 11:00** per the Idea Brief; earlier kickoff details said 09:00, so confirm with the organisers and treat 09:00 as the hard stop until then. Code freeze Thu 07:40.
- Finals: Fri 11 Dec.
- Rubric: Problem & Impact 25 · Prototype & Tech 25 · Innovation 20 · Feasibility 15 · Demo & Pitch 15.
