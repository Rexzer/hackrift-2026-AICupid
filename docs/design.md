# Design: AICupid

Implements `requirements.md`. IDs in brackets.

## 1. Architecture

```
 Browser (Chrome/Edge)                                   Node server (Express, :8787)
 ┌──────────────────────────────────────────┐          ┌──────────────────────────────────────────────┐
 │ Match card → Consent + setup → Practice  │          │ GET  /api/health   AI mode + models          │
 │   → Coach → Brief + map → Deletion       │   JSON   │ GET  /api/me       your profile (+ shares)   │
 │                                          │ ───────► │ GET  /api/matches  mock FirstDate matches    │
 │ Web Speech: mic → text, speechSynthesis  │ ◄─────── │ POST /api/chat     practice partner reply    │
 │ Session cap (3 per match, localStorage)  │          │ POST /api/coach    coach report              │
 │ Leaflet map, OneMap tiles (SLA)          │          │ POST /api/brief    date-ready brief          │
 │ shared/consent.ts: what each side shared │          │                                              │
 └──────────────────────────────────────────┘          │                                              │
                                                       │ sharedView() strips unshared details FIRST   │
                                                       │ persona.ts · coach.ts · brief.ts · demo.ts   │
                                                       └──────────────────────┬───────────────────────┘
                                                                              ▼
                                                                Claude API (claude-opus-5-5)
```

The server stores nothing. The browser sends the profiles, the scenario and the transcript on every call. Every route runs `sharedView()` before anything else, so unshared details can't reach the AI even if the client sends them [R2.2].

## 2. Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + Vite + TypeScript + Tailwind v4 | Common student stack, fast to change, one codebase |
| Backend | Node + Express 5 + TypeScript (`tsx`) | Same language everywhere; holds the key |
| AI | Claude Opus 5.5 (`claude-opus-5-5`) via `@anthropic-ai/sdk` | Partner: `effort: low` for speed. Coach and brief: `effort: medium` with structured outputs (Zod). Server-side refusal fallbacks are on. |
| Voice | Web Speech API (`en-SG`) + speechSynthesis (prefers en-SG voices in Edge) | Free, no key. A hosted STT/TTS can be swapped in if Singlish recognition is poor (KT3). |
| Data | JSON files: `data/sample-profiles`, `data/sample-me.json`, `data/date-spots.json`; private overrides in `data/private/` (git-ignored) | No database to break on demo day |
| Evals | `npm run eval`: grounding, boundary, romance-deflection and honesty probes, LLM-judged | Gives the "N of M" number for Technical Execution |

## 3. Where the AI does real work
1. **Believable partner from limited consented details** (`server/persona.ts`).
   - The prompt only ever sees the `sharedView`.
   - Vibes change how much the partner gives.
   - Rules: stay vague instead of inventing, keep to topics the match is comfortable with, no romance or sexual role-play, always a simulation.
2. **Conversation assessment** (`server/coach.ts`).
   - The LLM scores five skills and finds stalls and rewrites.
   - It is grounded by deterministic metrics (`shared/metrics.ts`): talk share, questions, follow-ups, interests used, and stall candidates (dead-end replies of three words or fewer with no question, or a hesitation over 25 s).
3. **Singapore-specific brief** (`server/brief.ts`).
   - Code filters spots for hard constraints (dietary, budget, no alcohol).
   - Code then scores what's left by overlap with both people's interests and date style.
   - The LLM picks 3 **by ID from the top 8** (a Zod enum, so it cannot invent a venue) and explains the fit.
   - The notes (Culture Pass rules, dietary checks, unverified entries) are deterministic.

## 4. Date spots data [R5]

`data/date-spots.json`, one entry per spot:

```jsonc
{ "id": "cp-national-gallery", "name": "...", "kind": "culture-pass" | "independent",
  "category": "art exhibition", "area": "City Hall", "tags": ["art","museum","photography","quiet"],
  "dietary": ["halal-certified","vegetarian-friendly","no-alcohol"],  // food spots only
  "food": false, "price": "$" | "$$" | "$$$", "url": "...", "verified": true, "note": "..." }
```

**SG Culture Pass facts that shape the logic:**
- Singapore citizens aged 18+ get S$100 in credits, valid for events up to 31 Dec 2028.
- Eligible: arts and heritage (theatre, music, dance, visual arts, literary talks, heritage tours, film screenings).
- **Not eligible:** food-led programmes. Hence the pairing with an independent eatery.
- Redeemed through the official site with Singpass, then the ticketing partner.
- Sources:
  - [MCCY eligibility criteria](https://www.mccy.gov.sg/-/media/SG-Culture-Pass-Eligibility-Criteria.pdf)
  - [Time Out guide](https://www.timeout.com/singapore/news/sg-culture-pass-how-to-claim-your-100-credits-applicable-events-eligibility-and-more-082125)
  - [National Gallery SGCP page](https://www.nationalgallery.sg/sgcp)
  - [Esplanade SGCP page](https://www.esplanade.com/sgculturepass)
- No public API was found, so the Research owner curates listings by hand from the official site.

**Verification rules (Research owner):**
- Every entry needs a `url`.
- `halal-certified` only after checking the MUIS halal directory.
- `vegetarian-friendly` only from the business's own menu.
- Culture Pass entries only from the official listing.
- Unverified entries stay `"verified": false` and show "Sample, verify" in the UI.
- Two entries are verified today (National Gallery, Esplanade: both have SG Culture Pass pages). The rest are placeholders to replace with 20–30 real spots.

## 5. Consent model [R2]
- `Profile.shared: ShareKey[]` lists the consented details.
- `Profile.practicePass` is the match's opt-in to being practised with.
- `sharedView()` returns only those details, and is used by every route and by the eval.
- **Match without opt-in:** a generic partner ("Alex"), and a brief built from the user's side only.
- **The user's own shares** are toggled on the setup screen. They are used only for the brief.
- **The 72-hour window:** `expiresAt` comes from the match time. An expired match gets HTTP 410 on `/api/chat`.
- **Retention:** transcripts live in the browser's memory only. The session counter in localStorage clears when the window ends.

## 6. Reliability [R7]
- **Demo mode:** no key, or `AI_MODE=demo`. The partner is scripted from the shared details. The coach and the brief are rule-based. The badge says "Demo mode".
- **API failure** → the same fallback, labelled "demo reply".
- **Demo day:** run live, keep `AI_MODE=demo` as plan B, and have a recorded video as plan C.

## 6a. Hosting
- **Vercel Hobby (free).** The static web app is served by Vercel's CDN; one Node function (`api`) runs the Express app for every `/api/*` route.
- **Server code layout:** `server/app.ts` is the app itself; `server/index.ts` only runs it locally.
- **Build and deploy:** `scripts/build-vercel.mjs` bundles the API with esbuild and writes Vercel's Build Output API folder, which `npm run deploy` uploads with `vercel deploy --prebuilt`.
- **Tested here:** the bundled function was run alone, with no `node_modules`, and every route answered correctly.
- **Not tested before the first deploy:** Vercel's own routing and its Node launcher.
- **Before Wed testers:** set the key's spend limit, then check the live URL on a phone (voice needs HTTPS, which Vercel gives).

## 7. Cost (claude-opus-5-5, US$4 / $20 per million tokens)
- **A 5-minute session:** about 15 partner calls (≈ 2.5k input + ≈ 400 output tokens each) plus a coach call plus a brief call, roughly **US$0.40**.
- **Prompt caching** is on for the partner's system prompt.
- **If cost matters more:** set `PERSONA_MODEL=claude-haiku-5-5` and re-run the eval to check that quality holds.

## 8. Security
- Zod validation and size limits on every body.
- A 60 requests/min per-IP limit.
- The key is in `.env` only.
- No `x-powered-by` header.
- Private data stays in git-ignored `data/private/`.
