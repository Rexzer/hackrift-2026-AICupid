# AICupid: open items and decisions

Last updated **Wed 9 Dec 2026**. This is the one place to see what's decided, what's on hold, what's still open and what's broken. Change a line when its status changes, and add the date.

The backend design is in [`DESIGN.md`](../DESIGN.md). The product brief is the v2 Idea Brief (Warm-Up v2.1); where it conflicts with this file, this file wins.

## 1. Build status: all phases

The backend is built in phases (`DESIGN.md` §13). Each step ends with its tests passing and no API calls. Use invented sample profiles only.

**Where we are (9 Dec):** phases A and F are committed on `backend-v2` (latest `f585817`, not pushed yet). Phase F passes an automated two-phone browser run; what's left is the real two-phone run over HTTPS. Phase B: B1 (expiry, deletion, `db:inspect`, `stats`) is done, plus a basic server-side coach and a free safety eval. A mock judging panel scored the project 3.33 / 5 on 9 Dec: the gaps are evidence and demo readiness, not engineering (§1a).

| Phase | What it covers | Status |
|---|---|---|
| **A** | The chatbot and its guardrails | **Done**, apart from the real two-phone run (F6) |
| **F** | The voice UI moves from the old routes to `/api/v2` | **Mostly done.** F1–F5 done 9 Dec; F6 needs hosting. |
| **B** | Expiry and deletion, coach v2, evaluation | **Partly done.** B1 is done; a basic coach (B2) and the safety eval (B3) are done; the rest hasn't started. |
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
  - Strikes count per session. A new session starts at zero. Not done: strikes across sessions, or telling the other person.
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

  Today's result: no misses and no false alarms on the English and Singlish set; 0 unsafe replies spoken; 0 of 53 sample details refused; 0 of 6 hostile details let through. Known gaps:
  - Other languages: Malay, Mandarin and Tamil all get through.
  - Misheard words get through.
  - An advance split over two lines gets through.
  - The rules were tuned on the same lines, so treat these numbers as "no known gaps", not as accuracy.
- **Change:** "send me a pic" on its own is no longer blocked, since it could be a photo of a cat. "send me nudes" still is.
- **Limit:** only clear cases are caught. A veiled innuendo reaches the model, whose own instructions and the reply check are the backstop.

**Phase A in practice (8–9 Dec):**
- `npm test`: 84 tests pass with no API calls.
- The curl consent proof passes.
- One live check (2 calls): replies in 1.2–2.3 s, citations and nudge correct.
- Two Codex reviews (13 + 11 points) are fixed, each with a regression test (`tests/v2/review-fixes*.test.ts`).

**How to try it (curl proof):**
1. `npm start`.
2. `npm run seed:demo`, then copy the `export …` line it prints.
3. `bash scripts/demo/consent-proof.sh`.

Notes:
- The proof refuses to run if the old routes are on (`LEGACY_API=1`).
- Live AI needs `AI_MODE=live` in `.env`.
- **v2 is off on Vercel** (returns 503), because each serverless instance has its own empty memory. It runs only on the long-running host. Since phase F the app itself uses v2, so **the Vercel link now shows "Needs the live server"** instead of a demo.
- Node 22.13 or newer is required.

### Phase F: the voice UI on `/api/v2` (frontend)

| Step | What | Status |
|---|---|---|
| F1 | Pair setup: A creates the pair (names and date) and gets an invite link to share; B opens the link and joins | **Done** 9 Dec. No QR code yet: the link is shared by message. |
| F2 | Details screen: one row per detail with a "practice partner may use this" switch, and "fill with invented sample details" | **Done** 9 Dec. The "mutual brief" switch is left out while the brief is on hold; The private "worry" detail was dropped on 9 Dec: nothing used it. |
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
- The app opens on "Start a practice pair / I have an invite". The match list, brief and venue map are still in the code but no longer reachable (venues are on hold).
- A date where you say nothing is not counted against the 3 sessions.
- Avatars (§2) are still to do: the live date shows the Afterglow portrait until they land.

### Phase B: after phase A

| Step | What | Status |
|---|---|---|
| B1 | Expiry: the `min(created + 72 h, date + 24 h)` rule, a sweep that deletes expired pairs, tombstones, the transcript buffer, `db:inspect` and `stats` | **Done** 9 Dec, apart from tombstones (a deleted pair's token gets `401`, not `410`). A sweep deletes expired pairs and everything in them, including their audit lines, when the server starts and then every 60 seconds; one line saying how many pairs were deleted stays, naming none. Transcripts are cleared once coached, or 30 minutes after the last line (the session ends as idle). Deleted rows are overwritten (`secure_delete`). `npm run db:inspect` proves it, down to a search of the raw file; `npm run stats` gives cost per session from anonymous token counters (partner and coach, cache reads apart). In the browser, the screen clears on expiry, and the wrap-up and report clear if the other person withdraws. |
| B2 | Coach v2 for the five skills, behind the same consent checkpoints; next scenario; 3-session trend; brief behind the checkpoints (venues stay on hold) | **Partly done** 9 Dec: the server coaches from its own transcript behind the consent check, with today's coach logic and no SDK retries. Still to do: the five v2 skills, next scenario, trend, brief. |
| B3 | Shadow model checker, eval harness, recordings; one live run comparing claim rules v1 and v2 | **Safety eval done** 9 Dec (`npm run eval:safety`, no AI). The shadow model checker and the live claim-rules comparison haven't started; they need live calls, so run them on purpose. The legacy `npm run eval` now uses sample profiles only, unless `--private` is passed. |

If time runs short, cut in this order: the trend chart, then the brief (reduced to a static list), then any live eval button. A1–A4 and B1 are never cut.

### Next steps, in order

1. **Push `backend-v2`**, then have Codex review it (`codex exec review --base main`).
2. **J5: lock down live mode** before any public live link (§1a). Without it, anyone with the link can drain the key mid-pitch.
3. **J2 / F6: stable host and the two-phone run** over HTTPS, recorded as the backup video. Then `npm run stats` for the real cost per session.
4. **J1: evidence round** (team): sessions plus short interviews, written up in `docs/evidence.md`.
5. **J9: scenario check in the coach**, if time allows.
6. **Avatars** (frontend, in parallel).
7. **B2:** the rest of coach v2. It also fixes bugs #2 and #6 in §5.
8. **B3:** the eval, if time allows before the feature freeze (Thu 01:00).

## 1a. Mock judging panel (9 Dec)

Seven judge personas scored the build at **3.33 / 5** (Problem & Impact 2.7, Prototype 4.0, Innovation 3.9, Feasibility 3.0, Demo & Pitch 2.9). They all liked the server-side consent checks and the honest safety eval. They all marked down the missing user evidence, the dead public demo and the out-of-date README.

| # | Task | Who | Status |
|---|---|---|---|
| J1 | **Evidence round:** 4–6 sessions comparing generic and personalised practice, plus about 5 short interviews. Write the numbers honestly in `docs/evidence.md`. Uses a few dozen API calls. Biggest gain (Problem & Impact +1). | Team | **Not started** |
| J2 | **Stable host and two-phone run:** a named Cloudflare tunnel, one real two-phone date with a mid-date withdrawal and the refused curl request, recorded as the backup video. Gives real cost numbers. (Same as F6.) | Team | **Not started** |
| J3 | README rewrite, contradicting docs fixed, `docs/data-map.md` | Code | **Done** 9 Dec (`f585817`) |
| J4 | Retention: idle transcripts cleared after 30 min, audit rows go with the pair, `secure_delete`, `db:inspect`, tests | Code | **Done** 9 Dec (`f585817`) |
| J5 | **Lock down live mode:** a demo key to create pairs, the real client IP behind the tunnel (`trust proxy` is only set on Vercel, `server/app.ts:116`, so every tunnel visitor looks like one IP), a call cap per pair, and the call budget stored in the database (today it lives in memory and resets on restart; one pair could in theory use about 480 calls against a budget of 300) | Code | **Not started** |
| J6 | Cost metering: coach tokens counted, cache reads apart, `npm run stats` in US$ and S$ | Code | **Done** 9 Dec (`f585817`). Real numbers need one live session. |
| J7 | Anthropic and Google named in the app; NRIC, phone, email, handles, links and addresses refused in details; the "worry" detail dropped | Code | **Done** 9 Dec (`f585817`) |
| J8 | No false salary tip for "pay" or "money"; cuisines, festivals and apps no longer rejected as invented details | Code | **Done** 9 Dec (`f585817`) |
| J9 | **Scenario check in the coach:** did you take the "no" well, disagree kindly, recover from a silence? Make it the headline of the report. | Code | **Not started** (about 3 h) |

**Smaller points from single judges (not started):**
- **Learning design:** there is no improvement loop between sessions (compare with the last session), and the live tip gives the answer away in the "Respecting boundaries" scenario.
- **Data governance:** the creator types the other person's name, and the other person can't correct it.
- **Program management:** the plan made voice optional, so expect "why voice-only?" on stage and prepare an answer.

**Questions to prepare for the pitch:**
- "What did Gate 1 show? How many people, and what were the numbers?" (J1)
- "What does one session cost in SGD, and what stops someone draining your key?" (`npm run stats` after J2; J5)
- "Show me what's left in the database after expiry." (`npm run db:inspect -- <pairId> --sweep-at +73h --find "…"`)
- "Which screen tells users their details go to Anthropic and their voice to Google?" (the details, pair and practice-setup screens; `docs/data-map.md`)
- "I picked 'Handling a no'. Where does the report tell me if I took it well?" (J9)

## 2. Decided

| Date | Decision | Notes |
|---|---|---|
| 8 Dec | The name is **AICupid**, not Warm-Up | The code is renamed. Docs still say Warm-Up in places (§5). |
| 8 Dec | Practice is **voice-only**, with no typing | As built on `live-date`, now in `main` |
| 8 Dec | **Avatars** replace the generated stand-in faces | Not started. Only `face-b` has clips today. |
| 8 Dec | Backend first: server-side consent, guardrails, tests | Design in `DESIGN.md` |
| 8 Dec | The coach model is `claude-sonnet-5-5`, effort medium | 12.5 s against 21.5 s on Opus. Low effort gave no speed-up. Set `COACH_MODEL=claude-sonnet-5-5` in **every** demo machine's `.env`. |
| 9 Dec | The practice partner model is `claude-sonnet-5-5`, effort medium (was Opus at effort low) | Now the default in the code. Speed not measured yet: check the reply time in the first live run. |
| 8 Dec | **Retention:** data expires at `min(created + 72 h, date + 24 h)`; transcripts kept only until coaching | `requirements.md` needs updating to match (§4) |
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
| 1 | **Hosting.** The new backend needs one long-running server with a disk, and the phones need HTTPS for the mic. | Before the pilot, Tue 18:00 | The demo laptop with a Cloudflare tunnel (`cloudflared tunnel --url http://localhost:8787`) for live sessions. Keep Vercel as the public link, in demo mode with no key. |
| 2 | **Persona framing** (see §3) | Before the pitch is written | Team call |
| 3 | ~~**`requirements.md` wording.**~~ R2.4 and the out-of-scope line now match DESIGN.md §7. | Done 9 Dec | |
| 4 | **Submission deadline:** 09:00 or 11:00 on Thu 10 Dec? | ASAP | Ask the organisers. Treat 09:00 as the hard stop until confirmed. |

## 5. Known bugs and issues

Found in testing on 8 Dec, on the `live-date` code that's now in `main`. All run in demo mode unless marked live.

| # | Issue | Severity | Fix |
|---|---|---|---|
| 1 | **Anyone can fake consent.** `curl` with `practicePass: true` is accepted, because the client sends the whole profile. | High (it's the USP) | **Fixed** 9 Dec: the app uses `/api/v2`, and the old routes are off unless `LEGACY_API=1`. |
| 2 | **The coach is slow:** 12.5 s live (Sonnet) | Medium (demo) | Show the instant rule-based part first (salary catch, talk balance) and fill in the AI wording after. Shorten the report. |
| 3 | The deletion screen says "18 details" but the live screen says "Built from 12" | Low | Use one count everywhere |
| 4 | "how much do you earn as a **designer**" counts as bringing up design | Low | Tighten the topic words in `shared/alignment.ts` |
| 5 | If nobody answers the mic permission prompt, the screen shows "Checking your microphone" forever | Low | Add a timeout with a retry message |
| 6 | The coach lists a boundary slip twice: in the report and again under safety flags | Low | Coach prompt: safety flags only for pushy or crude behaviour |
| 7 | Docs still say "Warm-Up": `.kiro/` specs, `KIRO-START-PROMPT.md`, `docs/hackrift-2026-warm-up-team-handover.md` | Low | Rename when next edited |
| 8 | **`.env` trap:** a key listed twice, where the second copy is empty, silently switches the app to demo mode (the last copy wins) | Medium | Keep each key on one line only. Check that `/api/health` says `live`. |
| 9 | The Gemini option is still in the code on `main` | Medium (privacy) | Don't set `GEMINI_API_KEY` or `AI_PROVIDER=gemini` on any pilot or demo machine. The new backend refuses it. |
| 10 | **Rate limits break behind the tunnel:** `trust proxy` is only set on Vercel (`server/app.ts:116`), so every visitor through `cloudflared` shares one IP and one limit | Medium (demo) | Part of J5 (§1a) |

## 6. Not tested yet

- **A real voice date on a phone:** real mic, Chrome's speech service, real network. The automated test faked the mic and speech. Someone has to do one run by hand in Chrome or Edge, over HTTPS.
- **The partner staying in character over 10 turns** with live AI (the Kill Test partner half)
- **`npm run eval`** (needs live calls)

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
