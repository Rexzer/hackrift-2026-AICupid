# AICupid: open items and decisions

Last updated **Tue 8 Dec 2026**. This is the one place to see what's decided, what's on hold, what's still open and what's broken. Change a line when its status changes, and add the date.

The backend design is in [`DESIGN.md`](../DESIGN.md). The product brief is the v2 Idea Brief (Warm-Up v2.1); where it conflicts with this file, this file wins.

## 1. Build status: all phases

The backend is built in phases (`DESIGN.md` §13). Each step ends with its tests passing and no API calls. Use invented sample profiles only.

**Where we are (9 Dec):** phase A is done and committed on `backend-v2` (`7fda94a`). Phase F (the app on `/api/v2`) is built and passes an automated two-phone browser run; what's left is the real two-phone run over HTTPS. Phase B has not started, apart from a basic server-side coach.

| Phase | What it covers | Status |
|---|---|---|
| **A** | The chatbot and its guardrails | **Done**, apart from the real two-phone run (F6) |
| **F** | The voice UI moves from the old routes to `/api/v2` | **Mostly done.** F1–F5 done 9 Dec; F6 needs hosting. |
| **B** | Expiry and deletion, coach v2, evaluation | Not started, apart from a basic v2 coach (B2) |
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

**Phase A in practice (8 Dec):**
- `npm test`: 57 tests pass with no API calls (51 from phase A, 6 for the phase F server pieces).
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
| F2 | Details screen: one row per detail with a "practice partner may use this" switch, and "fill with invented sample details" | **Done** 9 Dec. The "mutual brief" switch is left out while the brief is on hold; a worry is always private (the server enforces it). |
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
- The app says "the pair closes" rather than "is deleted", until the B1 deletion sweep exists.

**Changed for the team:**
- The app opens on "Start a practice pair / I have an invite". The match list, brief and venue map are still in the code but no longer reachable (venues are on hold).
- A date where you say nothing is not counted against the 3 sessions.
- Avatars (§2) are still to do: the live date shows the Afterglow portrait until they land.

### Phase B: after phase A

| Step | What | Status |
|---|---|---|
| B1 | Expiry: the `min(created + 72 h, date + 24 h)` rule, a sweep that deletes expired pairs, tombstones, the transcript buffer, `db:inspect` and `stats` | Not started. Part of the "never cut" core. Expiry is checked on every request today, but nothing is deleted yet. |
| B2 | Coach v2 for the five skills, behind the same consent checkpoints; next scenario; 3-session trend; brief behind the checkpoints (venues stay on hold) | **Partly done** 9 Dec: the server coaches from its own transcript behind the consent check, with today's coach logic and no SDK retries. Still to do: the five v2 skills, next scenario, trend, brief. |
| B3 | Shadow model checker, eval harness, recordings; one live run comparing claim rules v1 and v2 | Not started. Needs live calls, so run it on purpose. |

If time runs short, cut in this order: the trend chart, then the brief (reduced to a static list), then any live eval button. A1–A4 and B1 are never cut.

### Next steps, in order

1. **Commit and push phase F**, then have Codex review it (`codex exec review --base main`).
2. **Pick hosting** (§4, #1): the demo laptop with a Cloudflare tunnel is the recommendation. It's needed for F6.
3. **F6:** the two-phone live run over HTTPS, by hand in Chrome. These are the first planned live calls.
4. **B1:** expiry sweep and deletion (never cut). Transcripts are not yet deleted after coaching.
5. **Avatars** (frontend, in parallel).
6. **B2:** the rest of coach v2. It also fixes bugs #2 and #6 in §5.
7. **B3:** the eval, if time allows before the feature freeze (Thu 01:00).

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
| 3 | **`requirements.md` wording.** R2.4 says "the server stores nothing" and line 157 rules out storing transcripts. Both conflict with the new design. | Before the pitch | Change them to "stores shared details only until the window ends, and transcripts only until coaching" |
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
