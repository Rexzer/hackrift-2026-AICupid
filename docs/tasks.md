# Tasks

Owners = role numbers in `team-roles.md`. P0 = needed for the demo · P1 = clearly raises the score · P2 = nice to have · P3 = don't. IDs refer to `requirements.md`.

Hard stop: **Thu 10 Dec 09:00**. Team target: **submit Wed 23:30**.

## Done in the prototype (Mon 7 Dec)
- [x] Match card with alias, Singpass badge, 72-hour countdown, shared-detail count and sessions used [R1]
- [x] Consent from both sides. The server strips unshared details. A generic partner when the match hasn't opted in. HTTP 410 after the window [R2]
- [x] Practice partner: grounded, labelled as a simulation, no romance, boundaries, Singapore context, voice + text, vibes and settings [R3]
- [x] Coach: deterministic talk share, questions, follow-ups and stalls, plus AI skills, stalls, rewrites, tips and openers [R4]
- [x] Date-ready brief: dietary and budget filter in code, AI picks by ID from Culture Pass + independent spots, deterministic notes [R5]
- [x] 3 sessions per match cap [R6] · demo-mode fallback · validation and rate limit [R7] · fidelity-check mode [R8.3]
- [x] `npm run eval` grounding, boundary and honesty probes
- [x] Tested in demo mode: API end to end, plus a headless browser click-through of all four screens. **The live AI path hasn't been run yet (no key).**

## Tonight, Mon 7 Dec
- [ ] **T0.1 (all)** Clone, `npm install`, `npm run dev`, then practise with "Mei Lin" in demo mode.
- [ ] **T0.2 (1)** Put an `ANTHROPIC_API_KEY` in `.env`; check `/api/health` says `live`; do one full session live.
- [ ] **T0.3 (all)** Each person copies `data/profile-template.json` to `data/private/profiles/<you>.json` and fills it honestly, for KT1.
- [ ] **T0.4 (5)** Book about 10 testers for Wed. Re-verify the three statistics at their original sources. Check whether Blush, Prelude and DateLingo still work as described.
- [ ] **T0.5 (3)** Start the real spots list: 10+ verified entries (Culture Pass listings plus independent eateries), following the verification rules in `design.md` §4.
- [ ] **T0.6 (5)** Ask the organisers: submission fields, whether the build can change after Thu 09:00, the Friday pitch format, and whether pre-written code is allowed.

## Kill Test, Tue 8 Dec 10:00 (15-minute timebox, decided in advance)
- [ ] **KT1 (2) Partner fidelity.** Each teammate's simulation is chatted with by another teammate for 2 minutes in fidelity mode, and the owner rates each reply.
  - **PASS:** at least 3 of 5 owners average ≥ 4/5, and no invented specifics in at least 4 of 5 chats.
  - **FAIL:** tighten the prompt and retry once in 7 minutes.
- [ ] **KT2 (3) Brief quality.** Run 3 pairs of real teammate profiles.
  - **PASS:** both people in each pair would actually go to at least 1 of the 3 spots, with no dietary miss.
- [ ] **KT3 (4) Singlish speech-to-text.** 10 lines from 2 speakers.
  - **PASS:** at least 8 understood well enough for a sensible reply.
  - **FAIL:** lead with text and keep voice as a bonus.

## Tue 8 Dec
- [ ] **T1.1 (1) P0, by 13:00** Live end to end on the demo laptop; median reply ≤ 4 s [R3.5]
- [ ] **T1.2 (2) P0** Tune the partner on 5 teammate profiles; run `npm run eval`, target ≥ 90%
- [ ] **T1.3 (3) P0** 20–30 verified spots; brief checked on 3 pairs
- [ ] **T1.4 (4) P0** Polish the demo path; projector check; voice voices in Edge (en-SG)
- [ ] **T1.5 (5) P0** Interview script, tester consent form, confidence questionnaire
- [ ] **Hero working end to end by 23:30.** If not → **cut level 1**: drop P2 and any P1 not started.

## Wed 9 Dec
- [ ] **T2.1 (5, all) P0, 10:00–13:00** Confidence test with about 10 people: before (1–5), three sessions, after, one quote each. Log it in `docs/evidence.md` with exact numbers.
- [ ] **T2.2 (2) P1** Put the eval number in the pitch; add Langfuse tracing if there's time
- [ ] **T2.3 (4) P1** Before/after confidence chart in the pitch
- [ ] **T2.4 (1) P1** Server-side session cap (it's browser-only now)
- [ ] **Supporting features done by 16:00.** If not → **cut level 2**: text-only practice, rule-based brief.
- [ ] **21:00 feature freeze.** Shoot the video (under 2 minutes; the match card into practice within the first 20 s).
- [ ] **23:30 submit.** Check every field against the event page; test links in a private window.

## Thu–Fri
- [ ] Pitch rehearsals ×3 with Q&A drills. Questions to prepare:
  - "Isn't this impersonation?"
  - "What stops dependency?"
  - "Why not Blush?"
  - "What does GovTech gain?"
  - "PDPA?"
  - "Cost per user?"
  - "Are the spots real?"
- [ ] Finals code freeze 30 minutes before the pitch. Backup video on the laptop and a USB stick.

## P2 / P3 parking lot
- P2: hosted STT/TTS voices; post-date reflection; Mandarin/Malay/Tamil practice.
- P3: a real FirstDate/Singpass integration; accounts.
