# Design: AICupid

> **Superseded in part (9 Dec 2026).** This is the v1 document (FirstDate-style match, venues, brief). The v2 app follows the repo-root `DESIGN.md`, and status lives in `docs/open-items.md`. Where they disagree, `DESIGN.md` wins.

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
| Voice (stretch goal) | Web Speech API (`en-SG`) + speechSynthesis (prefers en-SG voices in Edge) | Free, no key. Text is the default; a hosted STT/TTS can be swapped in if Singlish recognition is poor. |
| Map | Leaflet + OneMap tiles (Singapore Land Authority) | Free with attribution, Singapore-only basemap, no key |
| Data | JSON files: `data/sample-profiles`, `data/sample-me.json`, `data/date-spots.json` (curated), `data/open-data-spots.json` (imported from data.gov.sg); private overrides in `data/private/` (git-ignored) | No database to break on demo day |
| Evals | `npm run eval`: grounding, boundary, romance-deflection and honesty probes, LLM-judged | Gives the "N of M" number for Technical Execution |

## 3. Where the AI does real work
1. **Believable partner from limited consented details** (`server/persona.ts`).
   - The prompt only ever sees the `sharedView`.
   - Vibes change how much the partner gives.
   - Rules: stay vague instead of inventing, keep to topics the match is comfortable with, no romance or sexual role-play, always a simulation.
2. **Match-aligned conversation assessment** (`server/coach.ts`).
   - **Against what the match said matters** (`shared/alignment.ts`, deterministic): each topic the match would rather avoid is *crossed* (with the user's line quoted) or *kept clear*; each topic they enjoy is *brought up* or *didn't come up*; their stated style (e.g. "listens a lot at first") is checked against talk share and questions; and the share of the user's words per topic (work always included) feeds a headline such as "You spent 83% of the chat on work, but Mei Lin would rather talk about design and old Singapore buildings." Topics match through a small lexicon (e.g. "salary" also catches pay, income, earn).
   - The LLM scores five skills and finds stalls and rewrites. It receives the alignment as `<what_the_match_said_matters>` and must coach against it, quoting the match's words.
   - It is grounded by deterministic metrics (`shared/metrics.ts`): talk share, questions, follow-ups, interests used, and stall candidates (dead-end replies of three words or fewer with no question, or a hesitation over 25 s).
   - `npm run killtest:coach` checks the deterministic part on fixed chats: crossed topics, a work-heavy chat, a good chat, a second match, and a match who shared nothing.
3. **Singapore-specific brief** (`server/brief.ts`).
   - Code filters spots for hard constraints (dietary, budget, no alcohol, chains).
   - Code then scores what's left by overlap with both people's interests and date style.
   - The LLM picks 3 **by ID from the top 8** (a Zod enum, so it cannot invent a venue) and explains the fit.
   - The notes (Culture Pass rules, dietary checks, which stall to pick at a hawker centre, open-data credit, unverified entries) are deterministic.
   - The page shows the three spots as numbered pins on a OneMap map (`web/src/components/SpotMap.tsx`); spots without coordinates are listed under the map.

## 4. Date spots data [R5]

Three sources, merged by `loadSpots()` in `server/app.ts`:

| Source | File | How it gets there | Status |
|---|---|---|---|
| SG Culture Pass arts and heritage programmes | `data/date-spots.json` (`kind: "culture-pass"`) | Hand-curated from the official site (no public API) | 2 verified, 3 placeholders |
| Independent local businesses | `data/date-spots.json` (`kind: "independent"`) | Hand-checked now; Google Places later (below) | 8 placeholders, marked "Sample, verify" |
| Public places: NEA hawker centres, NHB heritage sites and nature walks | `data/open-data-spots.json` (`kind: "public"`) | `npm run import:open-data` downloads the datasets from data.gov.sg and keeps a hand-picked allowlist | 20 real places with coordinates |

One entry per spot (`Spot` in `shared/types.ts`):

```jsonc
{ "id": "hawker-tiong-bahru-market", "name": "...", "kind": "culture-pass" | "independent" | "public",
  "category": "hawker centre", "area": "Tiong Bahru", "tags": ["hawker food","heritage","photography"],
  "dietary": ["mixed-stalls"],  // food spots: halal-certified, vegetarian-friendly, no-alcohol, or mixed-stalls
  "food": true, "price": "$" | "$$" | "$$$", "url": "...", "verified": true, "note": "...",
  "lat": 1.2848, "lng": 103.8322, "source": "NEA Hawker Centres, data.gov.sg",
  "outlets": 1 }  // independent only: outlets in Singapore
```

**Open data (Singapore Open Data Licence).**
- Datasets: NEA Hawker Centres (`d_4a086da0a5553be1d89383cd90d07ecd`) and NHB Historic Sites (`d_31e16b12809e66673e90d8b04fdee1b2`), fetched with the data.gov.sg `poll-download` API. The NHB museums datasets we looked for no longer exist on data.gov.sg.
- Only places on the allowlist in `scripts/import-open-data.mjs` are kept: well-known hawker centres, and heritage sites and nature walks that suit a date. NHB's list also has wartime and prison sites, which we leave out.
- Hawker centres are tagged `mixed-stalls`: they pass the halal and vegetarian filters, and the brief says to pick a halal-certified (MUIS certificate on display) or vegetarian stall. We never claim a hawker centre is halal.
- The brief credits data.gov.sg (NEA, NHB) whenever it shows a public place; the map credits OneMap and the Singapore Land Authority.

**Independent local business rule [R5.6].**
- Independent = one or two outlets in Singapore, not part of a franchise or larger group.
- Code drops any `independent` entry with `outlets > 2`, so a chain can't be recommended even if it is in the list.
- **Next step (P1, needs a Google Places key with billing):** search Google Places for cafés and restaurants near the other spots, count outlets by name, exclude a known-chains list, show Google attribution, and let users flag mistakes. If time runs short, this is the first cut: the hand-checked list stays.
- The team hand-checks the 20–30 places used in the demo.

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
- Verified today: National Gallery and Esplanade (both have SG Culture Pass pages) and the 20 data.gov.sg places. The other entries are placeholders to replace with checked Culture Pass listings and independent eateries.

## 5. Consent model [R2]
- `Profile.shared: ShareKey[]` lists the consented details.
- `Profile.practicePass` is the match's opt-in to being practised with.
- `sharedView()` returns only those details, and is used by every route and by the eval.
- **Match without opt-in:** a generic partner ("Alex"), and a brief built from the user's side only.
- **The user's own shares** are toggled on the setup screen. They are used only for the brief.
- **The 72-hour window:** `expiresAt` comes from the match time. An expired match gets HTTP 410 on `/api/chat`, `/api/coach` and `/api/brief`.
- **Deletion (step 6) [R2.4]:** when the window ends, the app drops the match's shared details, the last transcript and the session count, and shows a "The 72-hour window has ended" screen listing what was deleted. The demo has a "skip to the end of the 72-hour window" control so this can be shown on stage; "Reset demo" brings the match back.
- **Retention:** the server stores nothing. Transcripts live in the browser's memory only. The session counter in localStorage is cleared at deletion.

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

## 7. Cost (v1 estimate, superseded: v2 uses claude-sonnet-5-5 and measures real cost with `npm run stats`)
- **A 5-minute session:** about 15 partner calls (≈ 2.5k input + ≈ 400 output tokens each) plus a coach call plus a brief call, roughly **US$0.40**.
- **Prompt caching** is on for the partner's system prompt.
- **If cost matters more:** set `PERSONA_MODEL=claude-haiku-5-5` and re-run the eval to check that quality holds.

## 8. Security
- Zod validation and size limits on every body.
- A 60 requests/min per-IP limit.
- The key is in `.env` only.
- No `x-powered-by` header.
- Private data stays in git-ignored `data/private/`.
