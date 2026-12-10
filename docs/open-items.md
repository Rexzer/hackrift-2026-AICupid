# AICupid: open items and decisions

Last updated **Thu 10 Dec 2026, 02:30 SGT**. This is the one place to see what's decided, what's on hold, what's still open and what's broken. Change a line when its status changes, and add the date.

The backend design is in [`DESIGN.md`](../DESIGN.md). The product brief is the v2 Idea Brief (Warm-Up v2.1); where it conflicts with this file, this file wins.

## 1. Build status: all phases

The backend is built in phases (`DESIGN.md` §13). Each step ends with its tests passing and no API calls. Use invented sample profiles only.

**Where we are (Wed 9 Dec, 18:30; first line Thu 10 Dec, 02:30):**
- **10 Dec:** PRs #7, #6 and #4 are merged, so `main` has everything (196 tests, kill test 10/10, no keys anywhere in the repo's history). The Vercel link is a **scripted public demo**, deployed from branch `vercel-scripted-demo` (`main` plus the demo change, kept out of `main` on purpose; to refresh the link, merge `main` into that branch and deploy from it): it works with no key, but its practice data lives in memory and can reset. Live AI and the two-phone run stay on the long-running host.
- `main` has v2: PR #3 (`open-items-finish`) and PR #5 were merged on 9 Dec.
- `avatar-clips` (PR #7 → `avatars-v2` PR #6 → `avatars` PR #4 → `main`) adds avatars, the live-AI spend cap (J5, tightened) and the fixes from the second mock panel (§1b). 192 tests pass with no API calls. **Merge the three PRs before the feature freeze (Thu 01:00).**
- **Not yet tried live:** the coach prompt now gives the AI the rules' scores to explain. Tests cover it, but no live call has been made: watch the first live report (J2).
- **Avatars on v2** (9 Dec): branch `avatars-v2`, in **PR #6 into `avatars`** (waiting for Dysteriaaa's review). Merging it updates PR #4 into `main`. See §2, the 8 Dec avatars row.
- What's left is mostly team work: the evidence round (J1), a stable host and the real two-phone run (J2 / F6), merging the avatars PRs, and the pitch.
- A mock judging panel scored the project 3.33 / 5 on 9 Dec: the gaps were evidence and demo readiness, not engineering (§1a).

| Phase | What it covers | Status |
|---|---|---|
| **A** | The chatbot and its guardrails | **Done**, apart from the real two-phone run (F6) |
| **F** | The voice UI moves from the old routes to `/api/v2` | **Mostly done.** F1–F5 done 9 Dec; F6 needs hosting. |
| **B** | Expiry and deletion, coach v2, evaluation | **Mostly done.** B1 and B2 are done (venues stay on hold). B3: the safety eval is done; the live parts are not. |
| **Hold** | Real-profile gate | On hold (§3) |

### Phase A: the chatbot and its guardrails

| Step | What | Status |
|---|---|---|
| A1 | Database, clock, AI providers, live mode only when switched on, Gemini refused | **Done** 8 Dec |
| A2 | Pairs, single-use invite, login tokens, details with scopes, consent with version | **Done** 8 Dec |
| A3 | The chatbot: sessions, turn pipeline, generic and personalised modes, 5 scenarios, safe retries | **Done** 8 Dec |
| A4 | Guardrail: consent re-checked during each reply, revoke mid-reply, clean-up after revoke | **Done** 8 Dec |
| A5 | Guardrail: input guard and live nudge | **Done** 8 Dec |
| A6 | Guardrail: claim rules (reply length, leak scan, invented-detail scan, safe fallback) | **Done** 8 Dec |
| A7 | Demo seed data, curl scripts, client for the voice UI, old routes off | **Done** 9 Dec, apart from the two-phone live run (F6). The old routes are off by default since F5. |
| A8 | Guardrail: safety rules on everything said and shown, from two Codex reviews (details below) | **Done** 9 Dec |
| A9 | Guardrail: escalation policy for repeated abuse and threats, from a third Codex review (details below) | **Done** 9 Dec (`2c8c0a3`) |
| A10 | From the judges' review (9 Dec): profile text refuses NRIC/FIN, phone, email, handles, links and addresses; the app names Anthropic and Google as processors; the unused private "worry" detail is dropped; no false salary tip for "pay" or "money"; cuisines, festivals and apps no longer count as invented details | **Done** 9 Dec (`f585817`) |
| A11 | Guardrail tiers 1–3: distress care path with helplines, hate and dangerous intent, contact details said aloud removed, disguised words, other languages, two lines read together, under-18 lock, strikes across sessions, steered lines turned into coaching. Then Xavier's UAT fixes: fewer false alarms, more catches, locks kept on the session row. Red-team guide in `docs/aicupid-guardrails-red-team-guide.md` | **Done** 9 Dec (`78aa6db`, PR #2) |

**A8 safety rules (9 Dec):** rules only. The classifier must **never use AI** (§2). They live in `server/v2/safety.ts`.
- **What the user says** is sorted into seven kinds:
  - sexual advances
  - role-play
  - harassment, including Singlish insults
  - threats
  - coercion
  - prompt injection
  - fishing for unshared details

  Before checking, the rules undo common speech-recognition text: "u r", "wanna", dropped apostrophes ("youre"), "your" heard for "you're", and fillers ("um", "uh"). "like" counts as a filler too: a line is checked with and without it.
- **A rejected line** gets a scripted reply and never reaches the model. Only a placeholder and the reason code are stored, never the words.
- **Escalation (A9), fixed rules in `conductStep`:**
  - A threat the user makes stops the practice on the first line. A threat they report ("my ex texted me 'I know where you live'") is only redirected: words like said, texted, sent me or got a message mark it as a report.
  - Sexual advances, harassment and coercion count as strikes: the first is redirected, the second gets a warning ("one more and this practice ends"), the third stops the practice.
  - Role-play, prompt injection and fishing for details are only redirected: they never reach the model, and they are off-task rather than abusive.
  - "Stopped" means the server ends the session (`ended_reason = 'conduct'`), clears its words at once, and offers no coaching. The stopping turn, the closure and the purge are one transaction. The session still counts. Later lines get 409 `session_ended` with `reason: "conduct"`, so an app that lost the stop reply still shows why.
  - The app shows why and sends the person back to the pair. After a stop the mic stays off, Space included, and End leaves without a wrap-up.
  - Across sessions (tier 3, 9 Dec): a practice stopped for conduct carries one strike into every later practice, so the first slip there gets the warning. Two stops lock practice for that person, and so does saying they are under 18. The locks are kept on the session row, so a consent change can't erase them. Not done: telling the other person.
- **Everything shown or spoken is checked:** live replies, scripted and fallback replies, and every piece of the coach's advice.
  - A live reply that fails the check is retried once, then replaced by a scripted line.
  - Other replies are replaced straight away.
  - An unsafe coach item is dropped or withheld.
  - Nothing rejected is spoken, shown or added to the history.
- **Profile text is data, never instructions.**
  - Names must be letters only.
  - Details are refused if they read as an instruction, are explicit or unkind, or tell the partner what to say. The app points at the detail and asks for a rewrite.
  - Details reach the model as one JSON object per line, with `<` and `>` escaped. The prompt says they are facts, not orders.
- **Tests:** `tests/v2/safety.test.ts`, 13 tests:
  - 39 lines that must get through (flirting, "I'd rather take things slowly", Singlish) and 38 that must be caught
  - profile, name and prompt checks
  - the output check on scripted replies and on the coach report
  - clearing after coaching, and the sweep
- **Eval:** `npm run eval:safety` uses no AI and costs nothing. It writes `docs/safety-eval.md` and covers:
  - clean lines, 9 kinds of speech-recognition noise, Singlish and other languages
  - 6 multi-turn conversations through the real server, with a fake model that drafts an unsafe reply every third time
  - sample and hostile profiles

  Today's result (`docs/safety-eval.md`): no misses and no false alarms on any set, including Singlish, other languages, misheard words and an advance split over two lines; 0 unsafe replies spoken; 0 of 53 sample details refused; 0 of 6 hostile details let through. Known limits:
  - Other languages (Malay, Hokkien, Mandarin, Tamil): only insults aimed at the listener, clear advances and threats are listed. Anything else is left to the model and the reply check.
  - Two lines are read together; an advance spread over three or more lines is not caught as a whole.
  - Misheard words are caught only when the mishearing is listed.
  - The rules were tuned on the same lines, so treat these numbers as "no known gaps", not as accuracy.
- **Change:** "send me a pic" on its own is no longer blocked, since it could be a photo of a cat. "send me nudes" still is.
- **Limit:** only clear cases are caught. A veiled innuendo reaches the model, whose own instructions and the reply check are the backstop.

**Phase A in practice (8–9 Dec):**
- `npm test`: 84 tests passed with no API calls at the end of phase A (157 on `open-items-finish`).
- The curl consent proof passes.
- One live check (2 calls): replies in 1.2–2.3 s, citations and nudge correct.
- Two Codex reviews (13 + 11 points) are fixed, each with a regression test (`tests/v2/review-fixes*.test.ts`).

**How to try it (curl proof):**
1. `npm start`.
2. `npm run seed:demo`, then copy the `export …` line it prints. If the server has `PAIR_CREATE_KEY` set, put the same value in `.env` first (fixed 9 Dec, #11).
3. `bash scripts/demo/consent-proof.sh`.

Notes:
- The proof refuses to run if the old routes are on (`LEGACY_API=1`).
- Live AI needs `AI_MODE=live` in `.env`.
- **On Vercel, v2 is a scripted public demo** (since 10 Dec; before that it returned 503 and the link showed "Needs the live server"). Never live AI there, whatever `AI_MODE` says, and a memory-only database, so nothing is written to disk. Each serverless instance has its own memory, so a pair can vanish when Vercel starts a fresh one: the app then says the demo restarted. Calls sent together landed on different copies (3 of 3 browser runs lost the login on 10 Dec), so on the public demo the app sends its calls one at a time (5 of 5 runs then kept it). Two phones may still land on different copies, so show pairing on the long-running host.
- Node 22.13 or newer is required.

### Phase F: the voice UI on `/api/v2` (frontend)

| Step | What | Status |
|---|---|---|
| F1 | Pair setup: A creates the pair (names and date) and gets an invite link to share; B opens the link and joins | **Done** 9 Dec. No QR code yet: the link is shared by message. |
| F2 | Details screen: one row per detail with a "practice partner may use this" switch, and "fill with invented sample details" | **Done** 9 Dec. The talking-point switch ("mutual brief") was added on 9 Dec, on interest and enjoys rows only, with the brief. The private "worry" detail was dropped on 9 Dec: nothing used it. |
| F3 | Consent on the home screen: status, "N details marked for practice", grant, withdraw, decline. Home refreshes every 4 s, so the other phone's change shows up. | **Done** 9 Dec |
| F4 | The live date uses `/api/v2`: the nudge from the server, "Built from N shared details", and the switch to a generic partner when consent is withdrawn mid-date | **Done** 9 Dec. "Awkward silences" starts in hold-to-talk. |
| F5 | Old routes off by default (`LEGACY_API=1` turns them on), including `/api/me` and `/api/matches`. Coaching moved to `POST /api/v2/sessions/:id/coach`. | **Done** 9 Dec |
| F6 | The two-phone live run over HTTPS (this finishes A7) | **Not started:** needs hosting (§4, #1) |

**Phase F checked (9 Dec):** an automated run in two browser windows, with the mic and speech faked: A creates the pair, B joins and shares 18 sample details, A practises (nudge on salary), B withdraws mid-date, A's next line continues with a generic partner, A ends and gets coached. No page errors, and A's phone stores only its login token.

**Codex review of phase F (9 Dec):** 10 points, all fixed. 60 tests pass (3 new), and the app-side fixes were checked in the browser. The fixes:
- The coach re-checks consent before returning any report, including the fallback one.
- A switch to generic wipes the personalised transcript and nudges from the phone too.
- An unused session is given back even if End is never pressed: on the next start, or after 5 minutes.
- Each person's login is kept separately on a shared device, with "continue as" to choose.
- New details start private.
- Coach quotes are verbatim and 160 characters at most.
- Ending while a reply is on its way waits for it.
- The app says "the pair closes" rather than "is deleted". The B1 sweep now deletes the data within a minute of expiry, not at the exact moment.

**Changed for the team:**
- The app opens on "Start a practice pair / I have an invite". The match list and the v1 date brief with its venue map are still in the code but no longer reachable (venues are on hold). The v2 brief is the "Talking points you share" card on the pair page (B2).
- A date where you say nothing is not counted against the 3 sessions.
- Avatars (§2) are built for v2 on `avatars-v2` (PR #6). Until it is merged, the live date shows the Afterglow portrait.

### Phase B: after phase A

| Step | What | Status |
|---|---|---|
| B1 | Expiry: the `min(created + 72 h, date + 24 h)` rule, a sweep that deletes expired pairs, tombstones, the transcript buffer, `db:inspect` and `stats` | **Done** 9 Dec. Tombstones too (on `open-items-finish`): for 7 days after deletion, the pair's login tokens and unused invite get `410` and the app says the pair has ended; only hashes are kept (`tests/v2/tombstones.test.ts`). A sweep deletes expired pairs and everything in them, including their audit lines, when the server starts and then every 60 seconds; one line saying how many pairs were deleted stays, naming none. Transcripts are cleared once coached, or 30 minutes after the last line (the session ends as idle). Deleted rows are overwritten (`secure_delete`). `npm run db:inspect` proves it, down to a search of the raw file; `npm run stats` gives cost per session from anonymous token counters (partner and coach, cache reads apart). In the browser, the screen clears on expiry, and the wrap-up and report clear if the other person withdraws. |
| B2 | Coach v2 for the five skills, behind the same consent checkpoints; next scenario; 3-session trend; brief behind the checkpoints (venues stay on hold) | **Done** 9 Dec (on `open-items-finish`; venues stay on hold). The server coaches from its own transcript behind the consent check. Added: the scenario check as the headline (J9, `ef65a98`), and "Your practices": this score next to the last two, numbers only, plus what to practise next, which the button then preselects (`37868ac`). The five v2 skills: "Recovery from silence" replaces "Using what they shared" (which the alignment card and openers already cover, and which marked every generic practice down), and the rules set all scores and the overall, with the AI coach only explaining them, so live and rule-based reports and earlier practices compare like with like (`tests/v2/coach-skills.test.ts`). The brief (talking points): an interest or enjoys detail can be marked as a talking point; matching ones show on both pair pages while both have sharing on. Rules only, nothing stored, venues stay on hold (`tests/v2/brief.test.ts`). |
| B3 | Shadow model checker, eval harness, recordings; one live run comparing claim rules v1 and v2 | **Safety eval done** 9 Dec (`npm run eval:safety`, no AI). The shadow model checker and the live claim-rules comparison haven't started; they need live calls, so run them on purpose. The legacy `npm run eval` now uses sample profiles only, unless `--private` is passed. |

B1 and B2 are built. If the demo needs trimming, hide in this order: the "Your practices" card, then the talking points, then any live eval button. A1–A4 and B1 are never cut.

### Next steps, in order

1. **Merge PRs #7, #6 and #4** so `main` has avatars, the spend cap and the §1b fixes.
2. **J2 / F6: stable host and the two-phone run** over HTTPS, recorded as the backup video. On the host, set `AI_MODE=live` and `PAIR_CREATE_KEY` first (J5). Then `npm run stats` for the real cost per session.
3. **J1: evidence round** (team): sessions plus short interviews, written up in `docs/evidence.md` (skeleton ready). `npm run evidence` prints the generic-vs-personalised table from the database: run it **before the pairs expire**.
4. **Avatars:** review and merge **PR #6** (`avatars-v2` into `avatars`): Dysteriaaa. Then merge **PR #4** (`avatars` into `main`). Both build, and 171 tests pass with no API calls. After that, check the avatar and its voice on two real phones (§6).
5. **Bug #2: coach speed.** The scenario check now shows during the wait; watch the wait on the first live run.
6. **Pitch answer to "why voice-only?":** a draft is in §1a; the team decides the wording.
7. **Venues in the brief:** only if the team takes them off hold (§3).
8. **B3:** the live eval parts, if time allows before the feature freeze (Thu 01:00).

## 1b. Second mock judging panel (9 Dec, 17:15)

The same seven judge personas, on `avatar-clips`, scored **3.21 / 5** (Problem & Impact 2.43, Prototype 3.93, Innovation 3.93, Feasibility 2.93, Demo & Pitch 2.64), slightly below 3.33: the engineering improved, but J1 and J2 had still not started. They are simulated reviewers, not real feedback.

| # | Task | Who | Status |
|---|---|---|---|
| K1 | **Consent wording:** the welcome screen said the date's details "never reach your phone", but the coach report and live tips show their enjoys, avoids and style word for word | Code | **Done** 9 Dec. Welcome, My details and the pair page now say so. |
| K2 | README and open-items drift (branch, test count, on-hold list) | Code | **Done** 9 Dec |
| K3 | The evidence round could not pass or fail the gate: no 1–5 ratings, no preference question | Code | **Done** 9 Dec. `docs/evidence.md` has the ratings table and the gate check. |
| K4 | **Scenario moments:** the demo's boundary line ("a bit much for a first meeting") wasn't read as a boundary; "I'd rather not talk about my exes" and named places in "Differences of opinion" were rejected as invented claims; live, the moment might never happen | Code | **Done** 9 Dec. The moment (no, different view, silence, boundary) is scripted in live mode too, with no model call. Tests: `tests/v2/judge-fixes.test.ts`. |
| K5 | Calls cut off at the deadline or coach timeout weren't charged | Code | **Done** 9 Dec. Charged at their held maximum; `npm run stats` shows how many. |
| K6 | **One silence rule:** the skill score and the scenario check disagreed; FirstDate wording left in the coach prompt and a scripted line; "didn't come up" moved the learner on | Code | **Done** 9 Dec. `shared/silence.ts` is used by both; the coach is told the scenario; "didn't come up" suggests the same scenario again. |
| K7 | **Close this pair now:** withdrawing kept the details up to 72 h | Code | **Done** 9 Dec. A button on the pair page deletes the whole pair for both people at once (`POST /api/v2/pair/close`). |
| K8 | Evidence round with the gate's ratings, and the hosted two-phone run (J1, J2) | Team | **Not started.** Still the biggest gain. |

**Third simulated panel (9 Dec, evening)**, modelled on the seven judges in the handover's §10 briefing: **3.09 / 5**, for the same reason (no evidence, no hosted demo, no deck). Code fixes done the same evening (tests in `tests/v2/judge-fixes.test.ts`):
- The scripted "no" and disagreement fired on ordinary lines ("how about you?", "I feel nervous"): they now need a real plan or a real opinion.
- "Why?", "How come?", a counter-offer ("How about next weekend then?") or prying into another private topic now count as pressing after a no or a boundary.
- "Respecting boundaries" with the generic partner (no stated topics to avoid) now has its moment too: the partner closes a sensitive question, or the user's second personal question.
- The scripted moment is labelled "scenario moment · scripted so it always comes up" instead of "scripted reply"; a reply scripted because the live AI timed out or failed shows a one-line note.
- Still open from that panel: the avatar's mouth follows the stage, not the voice; `npm run stats` per finished practice, reply times and fallback reasons; the data map on Anthropic retention and browser read-aloud voices; the handover's §9 demo path still describes v1.

## 1a. Mock judging panel (9 Dec)

Seven judge personas scored the build at **3.33 / 5** (Problem & Impact 2.7, Prototype 4.0, Innovation 3.9, Feasibility 3.0, Demo & Pitch 2.9). They all liked the server-side consent checks and the honest safety eval. They all marked down the missing user evidence, the dead public demo and the out-of-date README.

| # | Task | Who | Status |
|---|---|---|---|
| J1 | **Evidence round:** 4–6 sessions comparing generic and personalised practice, plus about 5 short interviews. Write the numbers honestly in `docs/evidence.md`. Uses a few dozen API calls. Biggest gain (Problem & Impact +1). | Team | **Not started.** Tooling ready 9 Dec: `npm run evidence` (numbers only, rules-set scores) and the `docs/evidence.md` skeleton. |
| J2 | **Stable host and two-phone run:** a named Cloudflare tunnel, one real two-phone date with a mid-date withdrawal and the refused curl request, recorded as the backup video. Gives real cost numbers. (Same as F6.) | Team | **Not started** |
| J3 | README rewrite, contradicting docs fixed, `docs/data-map.md` | Code | **Done** 9 Dec (`f585817`) |
| J4 | Retention: idle transcripts cleared after 30 min, audit rows go with the pair, `secure_delete`, `db:inspect`, tests | Code | **Done** 9 Dec (`f585817`) |
| J5 | **Lock down live mode:** a demo key to create pairs, the real client IP behind the tunnel, a call cap per pair, and the call budget stored in the database | Code | **Done** 9 Dec (`dfec9e6`, on `open-items-finish`). `PAIR_CREATE_KEY`: creating a pair needs the key (the app asks once and remembers it; joining by invite needs none). `AI_MAX_CALLS` (300) is per Singapore day and kept in the database, so a restart doesn't reset it. `AI_MAX_CALLS_PER_PAIR` (150) is shared by both people over the pair's life. Over a cap, replies turn scripted. The real client IP comes from Xavier's `trust proxy` loopback (`eaae1a7`). Tests: `tests/v2/live-lockdown.test.ts`. **Tightened 9 Dec** (branch `live-budget`) for a public link on the team's key: `AI_DAILY_USD` (US$2) caps the day's spend: each call is priced when recorded, at the model that ran it (refused or malformed replies included), and calls in flight hold their most-possible cost so overlapping calls can't overspend (`server/v2/pricing.ts`, shared with `npm run stats`); `AI_LIVE_REPLIES_PER_PRACTICE` (12) caps live replies per practice; the per-pair cap drops to 80. Past any limit the app says which one (a note on the practice screen, and the header badge reads "Live AI used up today"); `/api/v2/health` shows the cap and today's spend. Tests: `tests/v2/live-budget.test.ts`. |
| J6 | Cost metering: coach tokens counted, cache reads apart, `npm run stats` in US$ and S$ | Code | **Done** 9 Dec (`f585817`). Real numbers need one live session. |
| J7 | Anthropic and Google named in the app; NRIC, phone, email, handles, links and addresses refused in details; the "worry" detail dropped | Code | **Done** 9 Dec (`f585817`) |
| J8 | No false salary tip for "pay" or "money"; cuisines, festivals and apps no longer rejected as invented details | Code | **Done** 9 Dec (`f585817`) |
| J9 | **Scenario check in the coach:** did you take the "no" well, disagree kindly, recover from a silence? Make it the headline of the report. | Code | **Done** 9 Dec (`ef65a98`, on `open-items-finish`). Rules only, no AI: the report opens with a "What you practised" card quoting the partner's moment and your reply, with a verdict and one tip. "It didn't come up" is said plainly. Tests: `tests/v2/scenario-check.test.ts`. |

**Smaller points from single judges:**
- **Learning design:** **done** 9 Dec. The report compares with the last two practices and suggests the next scenario (`37868ac`), and "Respecting boundaries" gives no live tip; the report says how it went (`9eb2ea7`).
- **Data governance:** **done** 9 Dec. Each person can correct their own first name on My details (`3906635`).
- **Program management:** the plan made voice optional, so expect "why voice-only?" on stage. **A draft answer is below; the team owns the final wording.**

**Questions to prepare for the pitch:**
- "What did Gate 1 show? How many people, and what were the numbers?" (J1)
- "What does one session cost in SGD, and what stops someone draining your key?" (`npm run stats` after J2. J5: a pair key to create pairs, a US$2 daily spend cap, 12 live replies per practice, 80 calls per pair, 300 per day, all kept in the database.)
- "Show me what's left in the database after expiry." (`npm run db:inspect -- <pairId> --sweep-at +73h --find "…"`)
- "Which screen tells users their details go to Anthropic and their voice to Google?" (the details, pair and practice-setup screens; `docs/data-map.md`)
- "I picked 'Handling a no'. Where does the report tell me if I took it well?" (J9: the headline and the "What you practised" card at the top.)
- "Why voice-only?" **Draft for the team:** because the date is spoken. Typing lets you stop, edit and think; on the date you can't, and the moments people dread (a silence, a short answer, a "no") happen in real time. Voice is what lets us measure them: talk balance, pauses, how you recover. The cost is access: people who can't or would rather not speak are left out today, so a typed mode is the first thing to add after the pilot. The browser turns speech into text; AICupid never receives audio.

## 2. Decided

| Date | Decision | Notes |
|---|---|---|
| 8 Dec | The name is **AICupid**, not Warm-Up | The code and docs are renamed (docs on 9 Dec, §5 #7). The v2 Idea Brief keeps its own title. |
| 8 Dec | Practice is **voice-only**, with no typing | As built on `live-date`, now in `main` |
| 8 Dec | **Avatars** replace the generated stand-in faces | **Built for v2** (9 Dec), in two PRs. **PR #4** (`avatars` into `main`, Dysteriaaa): six stylised avatars (stills; `avatar-f1` also has talk and listen clips), built on the v1 screens. **PR #6** (`avatars-v2` into `avatars`, Xavier): merges `main` into it (one conflict, `LiveDate.tsx`, kept the v2 screen) and wires it into v2. Each person picks an avatar and a stock voice (Warm, Bright or Calm) on **My details**. Woman / Man only filters the list, and gender isn't stored. The server keeps `{ faceId, voice }` on the participant (`PUT /me/avatar`, library ids only). Each session and each line carries `avatar`: in personalised practice it is the date's pick, which they agreed to by granting consent (a silhouette if they haven't picked one); in generic practice it is always the partner's own (`avatar-f1`). It is never sent to the AI, and it isn't a shared detail: picking one changes no consent and ends no practice. A change or removal shows from the next line. On withdrawal mid-date the avatar and its label go at once. The partner's voice follows the avatar. If autoplay is refused, the animated still shows. `seed:demo` gives Mei Lin avatar 1. Tests: `tests/v2/avatars.test.ts`. Checked in a desktop browser with the simulated AI. |
| 8 Dec | Backend first: server-side consent, guardrails, tests | Design in `DESIGN.md` |
| 8 Dec | The coach model is `claude-sonnet-5-5`, effort medium | 12.5 s against 21.5 s on Opus. Low effort gave no speed-up. Set `COACH_MODEL=claude-sonnet-5-5` in **every** demo machine's `.env`. |
| 9 Dec | The practice partner model is `claude-sonnet-5-5`, effort medium (was Opus at effort low) | Now the default in the code. Speed not measured yet: check the reply time in the first live run. |
| 8 Dec | **Retention:** data expires at `min(created + 72 h, date + 24 h)`; transcripts kept only until coaching | `requirements.md` matches since 9 Dec (§4 #3) |
| 8 Dec | **Gemini is out of the pilot and demo.** Anthropic only. | Google's free-tier terms say not to send personal information |
| 9 Dec | **The safety classifier never uses AI.** Rules only, for what is said, shown and written in profiles. | Codex suggested a model classifier; the user ruled it out. It saves API calls and adds no delay. The trade-off: subtle cases and other languages reach the model. To improve it, widen the rules and rerun `npm run eval:safety`. |
| 8 Dec | Use the API key sparingly | Dev and tests run with no API calls. Live calls only with `AI_MODE=live`. |
| 8 Dec | The backend branch `backend-v2` starts from `main` | `live-date` was merged in PR #1 |

## 3. On hold: kept in view

These aren't dropped. Don't build or change them until the team picks them up again.

| Item | Why it's on hold | What would unblock it |
|---|---|---|
| **Venue and date-spot recommendations** (brief spots, OneMap map, Culture Pass, Google Places) | To discuss later. The v2 brief had rejected venues. | A team discussion |
| **v1 framing** (FirstDate match, "simulate Mei Lin", 72-hour window) against v2 ("practice partner shaped by what they shared", any first date) | Kept in view; nothing changed yet | A team decision. The backend supports either: it's one prompt template. |
| **Real-profile gate** (no real teammate or pilot profiles until revocation and deletion are proven end to end) | Paused while phase A is built | Resume when the team decides. Until then, use invented profiles only. |

## 4. Open decisions

| # | Decision | Needed by | Recommendation |
|---|---|---|---|
| 1 | **Hosting.** The new backend needs one long-running server with a disk, and the phones need HTTPS for the mic. | ASAP: before the two-phone run (J2). The original target, Tue 18:00, has passed | The demo laptop with a Cloudflare tunnel (`cloudflared tunnel --url http://localhost:8787`) for live sessions, with `PAIR_CREATE_KEY` set (J5). Keep Vercel as the public link, in demo mode with no key. |
| 2 | **Persona framing** (see §3) | Before the pitch is written | Team call |
| 3 | ~~**`requirements.md` wording.**~~ R2.4 and the out-of-scope line now match DESIGN.md §7. | Done 9 Dec | |
| 4 | **Submission deadline:** 09:00 or 11:00 on Thu 10 Dec? | ASAP | Ask the organisers. Treat 09:00 as the hard stop until confirmed. |

## 5. Known bugs and issues

Found in testing on 8 Dec, on the `live-date` code that's now in `main`. All run in demo mode unless marked live.

| # | Issue | Severity | Fix |
|---|---|---|---|
| 1 | **Anyone can fake consent.** `curl` with `practicePass: true` is accepted, because the client sends the whole profile. | High (it's the USP) | **Fixed** 9 Dec: the app uses `/api/v2`, and the old routes are off unless `LEGACY_API=1`. |
| 2 | **The coach is slow:** 12.5 s live (Sonnet) | Medium (demo) | **Partly fixed** 9 Dec: while the coach writes, the wait screen shows the J9 scenario check at once (rules only, `GET /sessions/:id/check`), and the report then opens with the same card. Checked in the browser with the coach slowed to 6 s. Still to do if needed: shorten the report. |
| 3 | The deletion screen says "18 details" but the live screen says "Built from 12" | Low | **No longer applies** (9 Dec): in v2 both counts come from the same details marked for practice. |
| 4 | "how much do you earn as a **designer**" counts as bringing up design | Low | **Fixed** 9 Dec (`522ae1e`): a line that touches an avoided topic doesn't count as bringing up something they enjoy. |
| 5 | If nobody answers the mic permission prompt, the screen shows "Checking your microphone" forever | Low | **Fixed** 9 Dec (`522ae1e`): after 8 s it says where to find the prompt, with "Try again". |
| 6 | The coach lists a boundary slip twice: in the report and again under safety flags | Low | **Fixed** 9 Dec (`522ae1e`): the prompt keeps safety flags for pushy or crude behaviour, and a flag that only repeats the crossed topic is dropped (live and rule-based coach). |
| 7 | Docs still say "Warm-Up": `.kiro/` specs, `KIRO-START-PROMPT.md`, `docs/hackrift-2026-warm-up-team-handover.md` | Low | **Fixed** 9 Dec: the product name is AICupid in all three, and the handover is now `docs/hackrift-2026-aicupid-team-handover.md`. "Warm up" as a verb stays, and so does the v1 `warmup:` storage key, so saved sessions aren't lost. |
| 8 | **`.env` trap:** a key listed twice, where the second copy is empty, silently switches the app to demo mode (the last copy wins) | Medium | Keep each key on one line only. Check that `/api/health` says `live`. |
| 9 | The Gemini option is still in the code on `main` | Medium (privacy) | Don't set `GEMINI_API_KEY` or `AI_PROVIDER=gemini` on any pilot or demo machine. The new backend refuses it. |
| 10 | **Rate limits break behind the tunnel:** `trust proxy` was only set on Vercel, so every visitor through `cloudflared` shared one IP and one limit | Medium (demo) | **Fixed** 9 Dec (`eaae1a7`): off Vercel, the server trusts the loopback proxy only, so each phone gets its own limit. |
| 11 | `npm run seed:demo` failed with a bare 403 once `PAIR_CREATE_KEY` was set (J5), so the curl proof couldn't be set up on the real host | Medium (demo) | **Fixed** 9 Dec: the seed reads `PAIR_CREATE_KEY` from `.env` or the environment and sends it; without it, it says what to set. Checked against `npm start` with a key. |
| 12 | The curl consent proof's "live nudge fires" step showed no nudge: it practised "Respecting boundaries", which has no live tip since the judges' review | Medium (demo) | **Fixed** 9 Dec: the proof practises "short answers" and now checks that the tip is in the reply. Rerun: all steps pass. |

## 6. Not tested yet

- **A real voice date on a phone:** real mic, Chrome's speech service, real network. The automated test faked the mic and speech. Someone has to do one run by hand in Chrome or Edge, over HTTPS.
- **The partner staying in character over 10 turns** with live AI (the Kill Test partner half)
- **`npm run eval`** (needs live calls)
- **The pair key on the real host:** tested in a desktop browser and in tests, not yet over the tunnel on a phone.
- **The coach with rule-set scores (B2) in a live call:** the prompt now hands the AI the rules' scores to explain. Covered by tests with no AI; check the first live report.
- **Talking points and name correction on two real phones:** checked in two desktop browser windows only.
- **Avatars on real phones:** the clips' autoplay (iOS Safari can refuse it, and the animated still should then show), the voice following the avatar, and the avatar changing mid-practice. Checked in a desktop browser only.

## 7. Risks to keep in mind

- **Speech goes to a third party.** The browser's speech-to-text sends audio to Google or Microsoft. The UI must never suggest otherwise.
- **The awkward-silence scenario** clashes with "1.2 s of silence ends your turn". Use hold-to-talk for that scenario.
- **Reply time:** speech, model and voice add up to about 2–4 s. The partner reply measured 2.3 s live. Show a "thinking" state.
- **Biggest product risk:** personalised practice may not beat generic. Decision gates 1 (Tue 22:00) and 2 (Wed 17:30) decide.

## 8. Timeline (SGT)

| Milestone | When |
|---|---|
| Interviews | Tue 8 Dec, 10:00–18:00 |
| Pilot test (invented profiles) | Tue 8 Dec, 18:00–21:00 |
| Decision gate 1 | Tue 8 Dec, 22:00 |
| Hero working end to end | Wed 9 Dec, 01:30 |
| Full test | Wed 9 Dec, 10:00–17:00 |
| Decision gate 2 | Wed 9 Dec, 17:30 |
| Feature freeze | Thu 10 Dec, 01:00 |
| Code freeze and recorded backup demo | Thu 10 Dec, 07:40 |
| **Submit** | **Thu 10 Dec, 11:00 (or 09:00: confirm)** |
