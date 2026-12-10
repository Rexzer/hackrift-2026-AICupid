# AICupid: team handover (HackRift 2026)

Status as of **Mon 7 Dec, evening** (commit `c50fba5`). Read this first, then `requirements.md` (what and why) and `tasks.md` (the full timeline).

AICupid lets someone who has just got a FirstDate match rehearse the first conversation with a simulation built **only from what the match chose to share**. Then it coaches them **against what the match said matters** and gives them a date-ready brief with real spots on a map. Nothing about the match is kept after 72 hours. The plan follows the team's Idea Brief (7 Dec, @OTparks).

- **Live demo:** https://hackrift-2026-aicupid.vercel.app (demo mode, no AI key yet; works on a phone)
- **Repo:** https://github.com/Rexzer/hackrift-2026-AICupid (private: accept your invite first)

---

## 1. Start here (about 15 minutes)

1. Accept the GitHub invite (check your email or github.com/notifications).
2. Install **Node 22 or newer** and Git.
3. Get it running:
   ```bash
   git clone https://github.com/Rexzer/hackrift-2026-AICupid.git
   cd hackrift-2026-AICupid
   npm install
   npm run dev
   ```
   Open http://localhost:5173 and practise with **Mei Lin**. With no key it runs in **demo mode**: the partner's replies are scripted, and the coach and brief are rule-based. A badge at the top says so.
4. Put your name next to a role in `docs/team-roles.md` (one owner per role).
5. **Everyone, tonight:** fill in your own practice profile for the Kill Test.
   ```bash
   cp data/profile-template.json data/private/profiles/<your-name>.json
   ```
   Fill it honestly, and list **5–8 details** in `shared`. `data/private/` is git-ignored and never deployed, so it stays on your laptop. Reload the page and you appear as a match.

Tested on 7 Dec (Windows, Node 25): `npm install` and `npm run dev` (the web app on :5173, the API on :8787, demo mode). The `git clone` and `cp` lines are syntax-checked only. On the first load of `npm run dev`, the web app can start before the API, so one request may fail with ECONNREFUSED. Refresh the page.

---

## 2. What's built

The six steps from the Idea Brief all work end to end in demo mode.

| Step | What works | Real or sample? | Tested |
|---|---|---|---|
| 1. Match card | Three sample matches (alias, age, Singpass badge, time left in the 72 h window, details shared, sessions used). Each shows a different consent state. | Invented people, labelled as samples. No FirstDate or GovTech branding. | Yes, demo mode |
| 2. Consent from both sides | The match's shared and not-shared details. You tick what you share (used only for the brief). **The server strips every unshared detail before any AI call.** If the match hasn't opted in, a generic partner is used instead. | n/a | Yes |
| 3. Practice (Hero) | A text chat with the partner, always labelled "Simulation, not your match". Vibes (Easy, Shy, Hard to impress) and settings. Voice (hold to talk) works in Chrome and Edge, but it's a stretch goal. Capped at 3 sessions per match. | The partner prompt grounds itself in the shared details, has boundaries and never does romance. | Demo mode only. **The live AI partner has never run** (no key yet). |
| 4. Match-aligned coach | "Against what Mei Lin said matters": the match's own words next to your line. It shows avoided topics you crossed or kept clear, enjoyed topics you used or missed, whether your style fit, and where your words went. Example headline: "You spent 83% of the chat on work, but Mei Lin would rather talk about design…". It also shows talk share, questions, follow-ups, stalls, skill scores, rewrites and openers. | The preference checks and numbers are computed in code (`shared/alignment.ts`, `shared/metrics.ts`). The AI only adds wording. | `npm run killtest:coach` passes 10/10. **The live AI wording is untested.** |
| 5. Date-ready brief | Talking points, topics to avoid, and 3 spots that fit both people, shown as numbered pins on a **OneMap map**. Dietary, budget and chain filters run in code. The AI can only pick spots by ID, so it can't invent a venue. | **22 real spots:** 20 from data.gov.sg (10 NEA hawker centres; 10 NHB heritage sites and nature walks), plus the National Gallery and the Esplanade. **11 placeholders** (3 Culture Pass, 8 independent businesses) are marked "Sample, verify". | Yes, demo mode |
| 6. Deletion | When the 72 h window ends, the match's details, the transcript and the session count are wiped, and a screen lists what was deleted. The server refuses chat, coach and brief for that match (HTTP 410). For the demo, "skip to the end of the 72-hour window" shows it on stage. | n/a | Yes |

**Also in place:**
- If the AI fails, the app falls back to demo replies and says so on screen.
- Input validation and a limit of 60 requests a minute per IP.
- Fidelity-check mode: the profile owner rates each reply 1–5 for "sounds like me".
- `npm run eval`: grounding, boundary and honesty probes for the partner. **Never run yet.** It needs a key and costs money.
- A phone layout. The persona is phone-only.

---

## 3. Not done yet (most important first)

1. **The live AI has never run.** An `ANTHROPIC_API_KEY` is needed (Rex). This blocks the partner half of the Kill Test and every live check.
2. **Kill Test, partner half:** does the partner stay in character with only 5–8 consented details? The coach half already passes.
3. **The deadline isn't confirmed.** The Idea Brief says Thu 10 Dec **11:00**; the kickoff info said **09:00**. Until the organisers confirm, treat **09:00** as the hard stop.
4. **Spots:**
   - Hand-check the 20 data.gov.sg places.
   - Replace the 11 placeholders with real Culture Pass listings and independent eateries (1–2 outlets each, with a URL).
   - Halal status comes **only** from the MUIS directory.
   - The target is 20–30 demo places that the team has checked by hand.
5. **Google Places** for independent cafés (P1). It needs a key with billing. It's the **first cut** if we're behind.
6. **Evidence:** 5–10 interviews (Tue) and a confidence test with about 10 people (Wed). Log exact numbers in `docs/evidence.md`, which doesn't exist yet. Never present simulated testers as real.
7. **Session cap on the server** (P1). It's browser-only now.
8. **Singlish speech-to-text check** (P2). Text is the default.
9. The pitch, the video (under 2 minutes) and Q&A drills.

---

## 4. Next steps for each role

| Role | Tonight (Mon) | Tue | Wed |
|---|---|---|---|
| **1 Lead / Integration** | Get the key into `.env`, check `/api/health` says `live`, and run one full live session. Run the **Kill Test (partner half)** with everyone's profiles. | Live end to end on the demo laptop and on a phone by 13:00; median reply ≤ 4 s. Review and merge PRs. | Hero working by **01:30**. Run the cut calls (section 5). |
| **2 AI & Evals** | Kill Test partner half. Pass = at least 3 of 5 profile owners average ≥ 4/5, and at least 4 of 5 chats have no invented specifics. If it fails, narrow to text only with a fixed list of preferences and retry once. | Tune `server/persona.ts` on 5 teammate profiles. `npm run eval` ≥ 90%. Check the live coach quotes the match's preferences. | Put the eval number in the pitch. |
| **3 Brief & spots** | Hand-check the 20 open-data places. Start adding real independent eateries in `data/date-spots.json`. | 20–30 checked places. Brief check on 3 real teammate pairs. Pass = both people would go to at least 1 of the 3 spots, with no dietary miss. Google Places only if ahead. | Coach and brief working by **18:15**. |
| **4 Frontend & demo UX** | Click through every screen on your phone and note what looks off. | Polish the 3 demo screens (consent then practice, coach, brief with map) on a phone and the projector. Voice check if time. | Before/after confidence chart. Plan the video shots. |
| **5 Research & story** | **Ask the organisers the exact deadline** (and the submission fields, and whether the build can change after). Book interviewees and testers. | Interviews 10:00–18:00. Re-verify the 3 statistics and the competitors (DatingX, Teaser AI, DateLingo, happn). | Confidence test 10:00–17:00. Pitch draft and Q&A. |

---

## 5. Timeline and cut order (from the Idea Brief, SGT)

| Milestone | When |
|---|---|
| Kill Test | Mon 7 Dec, 18:00 |
| User interviews | Tue 8 Dec, 10:00–18:00 |
| **Hero working** | **Wed 9 Dec, 01:30** |
| Confidence test | Wed 9 Dec, 10:00–17:00 |
| Coach and brief working | Wed 9 Dec, 18:15 |
| Feature freeze | Thu 10 Dec, 01:00 |
| Code freeze | Thu 10 Dec, 07:40 |
| **Submit** | **Thu 10 Dec, 11:00 or 09:00 (confirm)** |
| Finals | Fri 11 Dec |

**If we're behind, cut in this order:**
1. Google Places (keep the hand-checked list).
2. Coach extras (keep preference matching and talk balance).

**Never cut:** the practice partner, the consent screen, deletion, or a clean UI on the three demo screens.

---

## 6. How we work

- **Branch, small PR, the Lead merges.** `main` must always run.
- Before a PR, run `npm run typecheck` and `npm run killtest:coach`. Run `npm run build` too if you touched the web app.
- **Secrets:** keys only in `.env`. Never in code, chat or screenshots. `.env` and `data/private/` are git-ignored; keep it that way.
- **Pushing doesn't update the live site.** The Vercel project is on Rex's account, and the free plan only deploys its owner's commits. After a merge, ask Rex to run `npm run deploy`. If the key goes on Vercel, set a spend limit first, because anyone with the link can use it.
- **Honesty rules:**
  - Unchecked spots stay `"verified": false`, which shows "Sample, verify".
  - Halal status only from MUIS. Hawker centres are never called halal; the brief tells people to pick a certified stall.
  - Sample people stay labelled as samples. No FirstDate or GovTech branding.
  - Simulated testers are never presented as real.
- **Blocked for 10 minutes?** Simplify it, mock it, or shout in the chat.

---

## 7. Where things are

| What | File |
|---|---|
| Practice partner prompt | `server/persona.ts` |
| Coach (AI part) | `server/coach.ts` |
| Coach checks against the match's preferences | `shared/alignment.ts` |
| Talk share, questions, stalls | `shared/metrics.ts` |
| Brief: filters, ranking, notes | `server/brief.ts` |
| Demo-mode replies, coach and brief | `server/demo.ts` |
| API routes, consent stripping, the 410 on expired matches | `server/app.ts`, `shared/consent.ts` |
| Screens | `web/src/components/` (`MatchList`, `MatchSetup`, `Rehearsal`, `CoachReport`, `DateBrief`, `SpotMap`) |
| Sample matches and you | `data/sample-profiles/`, `data/sample-me.json` |
| Curated spots (Culture Pass and independent) | `data/date-spots.json` |
| data.gov.sg spots (generated) | `data/open-data-spots.json`, made by `scripts/import-open-data.mjs` |
| Your private test data | `data/private/` (git-ignored) |

---

## 8. Commands

| Command | What it does | Tested on 7 Dec? |
|---|---|---|
| `npm run dev` | Web app with hot reload on :5173, API on :8787 | Yes |
| `npm run typecheck` | TypeScript check | Yes |
| `npm run build` | Type check, then the production web build | Yes |
| `npm start` | Runs the API, which also serves the built app, on :8787 | Not as `npm start`. The same server entry was run directly. |
| `npm run killtest:coach` | Kill Test, coach half. Free, no key needed. | Yes, 10/10 |
| `npm run import:open-data` | Downloads the hawker centres and heritage sites from data.gov.sg again. Edit the allowlist in the script to add places. | Yes, 20 spots |
| `npm run eval` | Partner probes. **Needs a key and costs money.** | Not run yet |
| `npm run deploy` | Builds and deploys to Vercel. Only works on Rex's laptop. | Yes |

---

## 9. The demo path (what judges should see)

1. Open the match list, then **Mei Lin**. The consent screen shows what she shared and what she didn't. Start practice **within 30 seconds**: consent showing early is what gets the Innovation score up.
2. Chat for a bit, including one work-heavy line and the salary question she said she'd rather avoid.
3. **Coach:** "Against what Mei Lin said matters" puts her words next to yours.
4. **Date-ready brief:** the map with three pins, and why each spot fits both of you.
5. Go back and **skip to the end of the 72-hour window**. The "Deleted" screen appears.

**Prepared answer to "How is this different from DatingX?"** DatingX builds a persona from a profile someone uploads. AICupid only knows what your match chose to share, coaches you against what they said matters, and forgets it all after 72 hours.
