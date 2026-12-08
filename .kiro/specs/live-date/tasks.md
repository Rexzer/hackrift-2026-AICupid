# Implementation Plan: Live Date

Work top to bottom. After every task run `npm run build` and `npm run killtest:coach`; both must pass before moving on. Tasks 1 to 9 are the must-haves for the Wednesday 01:30 "Hero working" milestone. Tasks 10 to 12 polish. Task 13 is the stretch and the first thing cut.

Cut order if time runs short: drop task 13, then task 11 (laptop layout falls back to the phone layout centred), then hands-free in task 5 (keep hold-to-talk, which already works). Never cut: spoken practice, consent, deletion, the simulation label.

- [x] 1. Add the stand-in face to the data model
  - Add `"standIn"` to `ShareKey` and `standIn?: { faceId: string; voice: StandInVoice }` to `Profile` in `shared/types.ts`.
  - Create `shared/standIns.ts` with `STAND_IN_FACES` (face-a to face-h; only face-b has clips) and `StandInVoice`.
  - In `shared/consent.ts`: label "Stand-in face"; copy `standIn` in `sharedView()` only when shared; keep it out of `sharedFacts()`.
  - In `server/app.ts`: add `"standIn"` to `SHARE_KEYS` and the zod field to `ProfileIn`.
  - In `data/sample-profiles/mei-lin.json`: add `standIn` (face-b, warm) and add `"standIn"` to `shared`.
  - Check: Mei Lin's consent list shows "Stand-in face"; the persona prompt does not mention it.
  - _Requirements: 1.5, 2.1, 2.4, 13.1_

- [x] 2. Build `StandInVideo` with the Afterglow fallback
  - New `web/src/components/live/StandInVideo.tsx`: two stacked muted looping videos (talk, listen), crossfade on `mode`, `object-fit: cover`, `object-position: 50% 30%`.
  - Force `muted = true` and call `play()` on mount; on any `error`, or if the face has no clips, render the existing `Avatar` (Afterglow portrait).
  - Respect `prefers-reduced-motion`.
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.8, 12.4_

- [x] 3. Add `useHandsFree()` to `web/src/speech.ts`
  - Continuous recognition in `en-SG`, live interim text, 1.2 s silence ends the turn, `finish()`, `discard()`, `close()`, auto-restart up to 3 times if the browser ends recognition mid-turn.
  - Leave `useRecognizer()` (hold-to-talk) unchanged.
  - _Requirements: 5.3, 5.4, 5.5, 5.6, 5.10, 6.4, 12.5_

- [x] 4. Build the `LiveDate` stage (replaces `Rehearsal.tsx` in `App.tsx`)
  - New `web/src/components/live/LiveDate.tsx` with the state machine in `design.md`: opening, partnerSpeaking, userTurn, thinking, paused, ended.
  - Partner speaks the opener with `speak()`; on `onEnd` open the mic; send the turn with the existing `sendChat()`; speak the reply.
  - Mic closed while she speaks; tapping the mic while she speaks cancels speech and opens the mic.
  - Top bar (Pause, name, setting, practice N of 3, timer), pinned labels ("Simulation, not your match. Built from N shared details." and "<Name>'s chosen stand-in face · not her photo"), controls (Subtitles, mic, End).
  - Pass the stand-in face and voice; `StandInVideo` mode = talk only while she speaks.
  - Match the phone screens `02`, `03`, `04` in `docs/design/screens/`.
  - _Requirements: 4.5, 4.6, 4.7, 5.1, 5.2, 5.7, 5.8, 8.3, 13.3_

- [x] 5. Subtitles, live words and the "Misheard?" action
  - Partner subtitle (toggle, on by default) over a dark scrim; the User's live words always shown during their turn; "Misheard? Tap to say it again" calls `discard()`.
  - `aria-live="polite"` on the subtitle area.
  - _Requirements: 6.1, 6.2, 6.3, 6.4_

- [x] 6. Thinking state and live nudge
  - "<Name> is thinking" chip with dots; the User's last line as a small subtitle.
  - Run `alignPreferences(turns, sharedView(match))` after each user turn; on a crossed topic show the lilac nudge for about 5 s (`role="status"`); count nudges for the wrap-up.
  - _Requirements: 7.1, 7.2, 7.3, 7.4_

- [x] 7. Remove typing from practice
  - Delete the typed-message form and Send button; make sure no other typing path remains in practice. Keep the transcript as text for the coach.
  - Switch `App.tsx` from the `practice` screen to `live`, then remove `Rehearsal.tsx` once nothing imports it.
  - _Requirements: 8.1, 8.2, 8.3_

- [x] 8. `SceneSetup` and `VoiceNeeded` screens
  - `SceneSetup` (screen `01`): setting and vibe chips (moved out of `MatchSetup`), mic permission with a live level meter (`getUserMedia` + `AnalyserNode`, stop the stream before recognition starts), headphones tip, speech-service note, "Voice only" note, "Start the date · session N of 3" (or "Get your date-ready brief" when capped).
  - `VoiceNeeded` (screen `06`): shown when recognition is missing or the mic is denied; "Try the mic again"; link to the brief.
  - `MatchSetup` "Start practice" now opens `SceneSetup`.
  - _Requirements: 3.1 to 3.8, 10.1, 10.2, 10.3_

- [x] 9. `DateEnded` screen
  - Screen `05`: duration as a large gradient number, turns each, questions asked (`isQuestion()` from `shared/metrics.ts`), nudges; mint "The real thing is the goal" card; "Get coaching" runs the existing coach; "See my date brief ›".
  - Call `recordSession()` when the date ends.
  - _Requirements: 9.1 to 9.5, 13.5_

- [x] 10. `StandInPicker` (sign-up demo, screen `00`)
  - Grid of up to 8 faces from `STAND_IN_FACES`; faces with clips preview their `listen` loop; faces without clips are disabled placeholders; selected ring and check; Warm, Bright, Calm voices with a sample line; "Use this stand-in" stores `standIn` on `me` via `onMeChange`.
  - Reach it from a "Sign-up demo" link on the match card screen. No uploads, no photo capture.
  - Map the voice to pitch and rate as in `design.md`.
  - _Requirements: 1.1 to 1.8, 13.4_

- [x] 11. Laptop and projector layout
  - At 1024 px and wider, show the live stage as in `07-laptop-view.png`: face filling a large rounded stage, labels top left, subtitle, chip, nudge and controls overlaid at the bottom.
  - _Requirements: 11.1, 11.2_

- [x] 12. Deletion, docs and final checks
  - Add "Their stand-in face choice" to the Deleted list in `endWindow()` and `WindowEnded`.
  - Update `docs/requirements.md` R3.5 to the voice-only live date.
  - Run the manual test script in `design.md` (Chrome or Edge, headphones; demo mode, then with a Gemini key).
  - _Requirements: 2.5, 13.1, 13.2, 15.1, 15.2, 15.3_

- [ ] 13. (Stretch, off by default) Real lip-sync face
  - Only if 1 to 12 are done and tested. Behind `LIPSYNC=1`.
  - `/api/speak` returning Gemini speech audio; play via `<audio>`; drive a Stork Live face from it (Simli as backup); fall back to the face clips, then the Afterglow portrait.
  - _Requirements: 14.1 to 14.4_
