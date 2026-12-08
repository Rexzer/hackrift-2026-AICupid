# Tasks

Owners = role numbers in `team-roles.md`. P0 = needed for the demo · P1 = clearly raises the score · P2 = nice to have · P3 = don't. IDs refer to `requirements.md`. Timeline from the Idea Brief (7 Dec).

**Deadline: confirm it.** The Idea Brief says **submit by Thu 10 Dec 11:00 SGT**. The kickoff details we had earlier said **09:00**. Until the organisers confirm (T0.6), treat 09:00 as the hard stop. The 07:40 code freeze below works for both.

| Milestone | When (SGT) |
|---|---|
| Kill Test | Mon 7 Dec, 18:00 |
| Feature Zero slice | Tue 8 Dec, 06:00 (done: the first build runs end to end) |
| User interviews | Tue 8 Dec, 10:00–18:00 |
| **Hero working** (halfway to the deadline) | **Wed 9 Dec, 01:30** |
| Confidence test | Wed 9 Dec, 10:00–17:00 |
| Coach and brief working | Wed 9 Dec, 18:15 |
| Feature freeze | Thu 10 Dec, 01:00 |
| Code freeze | Thu 10 Dec, 07:40 |
| **Submit** | **Thu 10 Dec, 11:00** (or 09:00: confirm) |

## Done in the first build (Mon 7 Dec)
- [x] Match card with alias, Singpass badge, 72-hour countdown, shared-detail count and sessions used [R1]
- [x] Consent from both sides, including topics to avoid and dietary or cultural needs. The server strips unshared details. A generic partner when the match hasn't opted in [R2.1–R2.3]
- [x] Deletion: the end of the window wipes the match's details, the transcript and the session count, and shows what was deleted. The server answers 410 for chat, coach and brief. Demo control: "skip to the end of the 72-hour window" [R2.4]
- [x] Practice partner: grounded, labelled as a simulation, no romance, boundaries, Singapore context, text + voice, vibes and settings [R3]
- [x] **Match-aligned coach:** the match's own words next to the user's line (avoids crossed or kept clear, enjoys brought up or missed, style fit), topic share with work always measured, headline like "You spent 83% of the chat on work, but…" [R4]
- [x] Date-ready brief with a **OneMap map**. Spots: 2 verified Culture Pass venues, **20 real public places from data.gov.sg** (10 hawker centres, 10 heritage and nature walks), and sample independent placeholders. Dietary, budget and chain filters in code; the AI picks by ID [R5]
- [x] 3 sessions per match cap [R6] · demo-mode fallback · validation and rate limit [R7] · fidelity-check mode [R8.3]
- [x] Phone layout: the practice screen fits a 390 × 844 phone with the label, chat and input visible
- [x] Deployed to Vercel: https://hackrift-2026-aicupid.vercel.app (demo mode, no key)
- [x] Tested in demo mode: API end to end, `npm run killtest:coach` (10/10), and a headless browser click-through of every screen. **The live AI path hasn't been run yet (no key).**

## Kill Test, Mon 7 Dec 18:00 (decided in advance)
Two checks from the Idea Brief:
- [x] **KT-coach (2).** The coach correctly flags a chat that breaks the match's stated preferences. `npm run killtest:coach`: **PASS, 10/10** in demo mode (deterministic checks; the live AI only adds wording on top).
- [ ] **KT-partner (1, 2).** The practice partner stays in character using only 5–8 consented details. Needs an `ANTHROPIC_API_KEY` in `.env`.
  - Each teammate fills `data/private/profiles/<you>.json` with 5–8 shared details; another teammate chats for 2 minutes in fidelity mode, and the owner rates each reply.
  - **PASS:** at least 3 of 5 owners average ≥ 4/5, and no invented specifics in at least 4 of 5 chats.
  - **FAIL:** narrow it to text only with a fixed list of preferences, and retry once.

## Tonight, Mon 7 Dec
- [ ] **T0.1 (all)** Clone, `npm install`, `npm run dev`, then practise with "Mei Lin" in demo mode (or open the Vercel link on your phone).
- [ ] **T0.2 (1)** Put an `ANTHROPIC_API_KEY` in `.env`; check `/api/health` says `live`; do one full session live. Then run KT-partner.
- [ ] **T0.3 (all)** Each person copies `data/profile-template.json` to `data/private/profiles/<you>.json` and fills it honestly (5–8 shared details), for KT-partner.
- [ ] **T0.4 (5)** Book about 10 testers for Wed 10:00–17:00 and 5–10 interviewees for Tue. Re-verify the three statistics at their original sources. Re-check DatingX, Teaser AI, DateLingo and happn still work as described.
- [ ] **T0.5 (3)** Hand-check the 20 data.gov.sg places (open, date-appropriate) and add independent eateries: each with a URL, outlet count (1–2) and halal status from MUIS. Target 20–30 demo places in total, following `design.md` §4.
- [ ] **T0.6 (5)** Ask the organisers: **the exact deadline (09:00 or 11:00?)**, submission fields, whether the build can change after the deadline, the Friday pitch format, and whether pre-written code is allowed.

## Tue 8 Dec
- [ ] **T1.1 (1) P0, by 13:00** Live end to end on the demo laptop and on a phone; median reply ≤ 4 s [R3.5]
- [ ] **T1.2 (2) P0** Tune the partner on 5 teammate profiles; run `npm run eval`, target ≥ 90%
- [ ] **T1.3 (3) P0** Brief checked on 3 real teammate pairs. PASS: both people would go to at least 1 of the 3 spots, with no dietary miss.
- [ ] **T1.4 (3) P1** Google Places for independent cafés and restaurants: key with billing set up, outlet count by name, known-chains list, Google attribution [R5.6]. **First thing cut** if behind.
- [ ] **T1.5 (4) P0** Polish the three demo screens (consent → practice, coach, brief with map) on a phone and on the projector
- [ ] **T1.6 (5) P0, 10:00–18:00** Interviews; tester consent form and confidence questionnaire ready for Wed
- [ ] **T1.7 (4) P2** Voice: Singlish speech-to-text check (10 lines, 2 speakers, ≥ 8 understood). Text is the default; voice is the stretch goal.

## Wed 9 Dec
- [ ] **Hero working end to end by 01:30.** If not → **cut level 1** (below).
- [ ] **T2.1 (5, all) P0, 10:00–17:00** Confidence test with about 10 people: before (1–5), three sessions, after, one quote each. Log it in `docs/evidence.md` with exact numbers.
- [ ] **T2.2 (2) P1** Put the eval number in the pitch
- [ ] **T2.3 (4) P1** Before/after confidence chart in the pitch
- [ ] **T2.4 (1) P1** Server-side session cap (it's browser-only now)
- [ ] **Coach and brief working by 18:15.** If not → **cut level 2**.

## Thu 10 Dec
- [ ] **01:00 feature freeze.** Shoot the video (under 2 minutes; consent then live practice within the first 30 s; the coach quoting the match's preferences; the brief map).
- [ ] **07:40 code freeze.**
- [ ] **Submit** (09:00 or 11:00, see top). Check every field against the event page; test links in a private window.
- [ ] Pitch rehearsals ×3 with Q&A drills. Questions to prepare:
  - "How is this different from DatingX?" (prepared answer in `requirements.md` §3)
  - "Isn't this impersonation?"
  - "What stops dependency?"
  - "What does GovTech gain? Doesn't this compete with Date Quests?"
  - "PDPA?"
  - "Cost per user?"
  - "Are the spots real? What counts as independent?"
- [ ] Finals (Fri 11 Dec): code freeze 30 minutes before the pitch. Backup video on the laptop and a USB stick.

## Cut order (from the Idea Brief)
1. **Feature 3 first:** drop the live Google Places connection and use only the hand-curated list (Culture Pass + data.gov.sg + hand-checked independents).
2. **Feature 2 next:** keep preference matching and talk balance; drop the other metrics.
3. **Never cut:** the Hero, the consent screen, deletion, or a clean UI on the three demo screens.

## P2 / P3 parking lot
- P2: hosted STT/TTS voices; post-date reflection; Mandarin/Malay/Tamil practice; users flagging a chain wrongly marked independent.
- P3: a real FirstDate/Singpass integration; accounts.
