# AICupid: open items and decisions

Last updated **Tue 8 Dec 2026**. This is the one place to see what's decided, what's on hold, what's still open and what's broken. Change a line when its status changes, and add the date.

The backend design is in [`DESIGN.md`](../DESIGN.md). The product brief is the v2 Idea Brief (Warm-Up v2.1); where it conflicts with this file, this file wins.

## 1. Current focus

**Phase A of the backend: the chatbot and its guardrails** (`DESIGN.md` §13). Use invented sample profiles only.

| Step | What | Status |
|---|---|---|
| A1 | Database, clock, AI providers, live mode only when switched on, Gemini refused | **Done** 8 Dec |
| A2 | Pairs, single-use invite, login tokens, details with scopes, consent with version | **Done** 8 Dec |
| A3 | The chatbot: sessions, turn pipeline, generic and personalised modes, 5 scenarios, safe retries | **Done** 8 Dec |
| A4 | Guardrail: consent re-checked during each reply, revoke mid-reply, clean-up after revoke | **Done** 8 Dec |
| A5 | Guardrail: input guard and live nudge | **Done** 8 Dec |
| A6 | Guardrail: claim rules (reply length, leak scan, invented-detail scan, safe fallback) | **Done** 8 Dec |
| A7 | Demo seed data, curl scripts, client for the voice UI, old routes off | **Partly done:** seed, curl proof and typed client are done. The old routes stay **on** until the voice UI moves to `/api/v2` (`LEGACY_API=0` switches them off). The two-phone run is still to do. |

**Phase A in practice (8 Dec):**
- `npm test`: 51 tests pass with no API calls.
- The curl consent proof passes with the old routes off.
- One live check (2 calls): replies in 1.2–2.3 s, citations and nudge correct.
- Two Codex reviews (13 + 11 points) are fixed, each with a regression test (`tests/v2/review-fixes*.test.ts`).

**How to try it:**
1. `LEGACY_API=0 PORT=8788 npm start`.
2. `npm run seed:demo -- http://localhost:8788`, then copy the `export …` line it prints.
3. `bash scripts/demo/consent-proof.sh`.

Notes:
- The proof refuses to run while `/api/chat` is reachable.
- Live AI needs `AI_MODE=live` in `.env`.
- **v2 is off on Vercel** (returns 503), because each serverless instance has its own empty memory. It runs only on the long-running host.
- Node 22.13 or newer is required.

**Next:** the voice UI moves from `/api/chat` to `/api/v2` using `shared/v2/client.ts` (frontend). Then phase B.

## 2. Decided

| Date | Decision | Notes |
|---|---|---|
| 8 Dec | The name is **AICupid**, not Warm-Up | The code is renamed. Docs still say Warm-Up in places (§5). |
| 8 Dec | Practice is **voice-only**, with no typing | As built on `live-date`, now in `main` |
| 8 Dec | **Avatars** replace the generated stand-in faces | Not started. Only `face-b` has clips today. |
| 8 Dec | Backend first: server-side consent, guardrails, tests | Design in `DESIGN.md` |
| 8 Dec | The coach model is `claude-sonnet-5-5`, effort medium | 12.5 s against 21.5 s on Opus. Low effort gave no speed-up. Set `COACH_MODEL=claude-sonnet-5-5` in **every** demo machine's `.env`. |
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
| 1 | **Anyone can fake consent.** `curl` with `practicePass: true` is accepted, because the client sends the whole profile. | High (it's the USP) | Backend phase A replaces it |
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
