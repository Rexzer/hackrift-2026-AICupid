# Requirements: Live Date (voice-only practice with a stand-in face)

> **Note:** `.kiro/specs/avatars/` replaces the realistic stand-in face in this spec. Wherever this document says "stand-in face", read "avatar": one of 6 stylised 3D avatars (3 women, 3 men), picked after the user says their gender. Everything else here still holds.

## Introduction

AICupid lets single Singaporeans (21 to 35) rehearse a confirmed FirstDate first date with an AI partner built only from what their match chose to share, then coaches them against what that match said matters. This spec replaces the current text-chat practice screen with a **live, voice-only date**: the partner appears as a looping video of a **stand-in face that the match picked at sign-up**, speaks out loud with subtitles, and the user answers only by speaking.

The existing app (in this repo) already has: the match card, consent from both sides, consent stripping on the server, the practice partner prompt, the coach, the date brief with OneMap, 72-hour deletion, the 3-session cap, demo mode, browser speech in and out, and the Afterglow visual style. Build on it. Do not rewrite what works.

Visual reference: `docs/design/screens/*.png` and the live board linked in `docs/design/README.md`.

## Glossary

- **App**: the AICupid web app (React + Vite in `web/`, Express API in `server/`).
- **User**: the person practising.
- **Match**: the FirstDate match the User is practising for. Always sample data in the demo.
- **Partner**: the AI simulation of the Match, built only from the Match's shared details.
- **Stand-in face**: a face from the App's face library, chosen by each person at sign-up. Shown to their match during practice. Never the person's own photo.
- **Face clip**: a short looping MP4 of a stand-in face. Each face has a `talk` clip and a `listen` clip.
- **Afterglow portrait**: the existing faceless lit-silhouette avatar (`web/src/components/Avatar.tsx`), used as the fallback.
- **Live stage**: the full-screen live date screen.
- **Turn**: one spoken utterance by the User or the Partner.

## Requirements

### Requirement 1: Pick a stand-in face at sign-up

**User Story:** As a person joining AICupid, I want to pick a realistic stand-in face and a voice, so that my match can practise with a face without ever seeing my photo.

#### Acceptance Criteria

1. WHEN a person reaches the stand-in step of sign-up THE App SHALL show the face library as a grid of tiles (up to 8), each previewing that face's `listen` clip on loop, muted.
2. WHEN a face has no clip yet THE App SHALL show a neutral placeholder tile for it and SHALL NOT let it be selected.
3. WHEN the person taps a face tile THE App SHALL mark it selected with a lilac ring and a check, and SHALL deselect any other tile.
4. THE App SHALL offer three partner voices (Warm, Bright, Calm), each with a play button that speaks a short sample line.
5. WHEN the person confirms THE App SHALL store `standIn: { faceId, voice }` on their profile.
6. THE App SHALL NOT offer any way to upload, capture or generate a face from the person's own photo.
7. THE App SHALL show the note: "Only shown in your match's practice, labelled as your stand-in. Never your photo."
8. For the demo, THE App SHALL treat sign-up as a demo step reachable from the first screen. No real accounts.

### Requirement 2: Stand-in face is part of consent

**User Story:** As a match, I want to decide whether my stand-in face is shared, so that I control how I appear in someone's practice.

#### Acceptance Criteria

1. THE App SHALL add "Stand-in face" as a shareable detail alongside the existing ones (interests, values, conversation preferences, topics to avoid, dietary or cultural needs).
2. WHEN the Match has shared their stand-in face THE Live stage SHALL show that face's clips.
3. IF the Match has not shared a stand-in face, or has not opted in to practice, THEN THE Live stage SHALL show the Afterglow portrait instead.
4. THE server SHALL strip `standIn` from any profile that did not share it, in `sharedView()`, the same way it strips other unshared details.
5. WHEN the 72-hour window ends THE App SHALL delete the stand-in choice for that match along with the other shared details, and the "Deleted" list SHALL say so.

### Requirement 3: Set the scene

**User Story:** As a User, I want to choose the setting and check my mic before the date, so that the date starts smoothly.

#### Acceptance Criteria

1. THE App SHALL let the User choose the setting (Café meet-up, Hawker dinner, Evening walk, First call) and the vibe (Easy, Shy, Hard to impress), reusing the existing scenario values.
2. WHEN the screen opens THE App SHALL request microphone access and show a live input level meter.
3. THE App SHALL show: "Headphones help: her voice won't be picked up as yours."
4. THE App SHALL show: "Your browser's speech service turns your voice into text. AICupid keeps no audio."
5. THE App SHALL show "Voice only: you answer by speaking. Subtitles show what she says."
6. WHEN the mic is working THE primary button "Start the date · session N of 3" SHALL be enabled.
7. IF the browser has no speech recognition, or mic access is denied, THEN THE App SHALL show the Voice needed screen (Requirement 10) instead of starting.
8. WHEN the User has used all 3 sessions for this match THE primary button SHALL become "Get your date-ready brief".

### Requirement 4: Live stage with the stand-in face

**User Story:** As a User, I want to see my match's stand-in face across from me, so that practice feels like a real date.

#### Acceptance Criteria

1. THE Live stage SHALL show the face clip full-bleed behind the controls, muted, looping, `playsInline`, with `object-fit: cover`.
2. WHILE the Partner is speaking THE Live stage SHALL play the `talk` clip.
3. WHILE the User is speaking, or the Partner is thinking, THE Live stage SHALL play the `listen` clip.
4. WHEN the state changes THE Live stage SHALL switch clips with a crossfade of about 250 ms, with both clips preloaded so there is no black frame.
5. THE Live stage SHALL always show, pinned near the top, "Simulation, not your match. Built from N shared details." with a mint shield icon.
6. WHEN a stand-in face is shown THE Live stage SHALL also show "<Name>'s chosen stand-in face · not her photo" (pronoun from the profile, or "their").
7. THE Live stage SHALL show the match's name, setting, "practice N of 3" and an elapsed timer.
8. IF a face clip fails to load or play THEN THE Live stage SHALL show the Afterglow portrait and carry on without an error dialog.

### Requirement 5: Hands-free turn-taking

**User Story:** As a User, I want to just talk, without pressing buttons, so that the date flows like a real conversation.

#### Acceptance Criteria

1. WHEN the date starts THE Partner SHALL speak its opening line (existing `openerFor()`), with subtitles.
2. WHILE the Partner is speaking THE App SHALL keep the mic closed, so speaker audio is not taken as the User's turn.
3. WHEN the Partner finishes speaking THE App SHALL open the mic automatically and enter "Your turn".
4. WHILE it is the User's turn THE App SHALL show the User's words live as they are recognised.
5. WHEN about 1.2 seconds of silence follow recognised speech THE App SHALL end the User's turn and send it.
6. WHEN the User taps the mic button during their turn THE App SHALL end the turn immediately and send it.
7. WHEN the User taps the mic button while the Partner is speaking THE App SHALL stop the Partner's speech and open the mic (interrupt).
8. WHEN the User's turn is sent THE App SHALL enter "Thinking" until the Partner's reply arrives, then speak it.
9. THE App SHALL offer hold-to-talk (hold the mic button or Space) as a fallback mode in a setting, reusing the existing recogniser.
10. WHEN a turn produces no recognised words THE App SHALL reopen the mic without sending anything.

### Requirement 6: Subtitles

**User Story:** As a User, I want subtitles, so that I can follow what the Partner says even in a noisy place.

#### Acceptance Criteria

1. WHILE the Partner is speaking THE Live stage SHALL show the Partner's current line as a large subtitle (about 21 px, weight 600) over a dark gradient scrim.
2. THE Live stage SHALL have a Subtitles toggle (on by default) that hides or shows the Partner's subtitles.
3. THE User's own recognised words SHALL always show during their turn, whatever the toggle says.
4. WHEN the User taps "Misheard? Tap to say it again" during their turn THE App SHALL discard the words so far and keep listening.

### Requirement 7: Thinking state and live nudge

**User Story:** As a User, I want a gentle tip when I go somewhere my match said to avoid, so that I learn in the moment.

#### Acceptance Criteria

1. WHILE waiting for the Partner's reply THE Live stage SHALL show "<Name> is thinking" with three pulsing dots, and the User's last line as a smaller subtitle.
2. WHEN the User's latest turn touches a topic the Match said they would rather avoid THE App SHALL show a lilac tip card: "<Name> would rather not talk about <topic>. Try asking about <topic they enjoy>."
3. THE App SHALL detect this with the existing deterministic `alignPreferences()` in `shared/alignment.ts`, on the client, using only the Match's shared view.
4. THE tip card SHALL fade out after about 5 seconds, and SHALL be announced to screen readers (`role="status"`).

### Requirement 8: Voice only

**User Story:** As the product owner, I want practice to be spoken only, so that users rehearse the real thing.

#### Acceptance Criteria

1. THE practice flow SHALL NOT contain any text input for the User's replies.
2. THE App SHALL remove the current typed-message form and "Send" button from practice, and SHALL NOT replace them with another typing path.
3. THE transcript SHALL still be recorded as text (from speech recognition) so the coach and brief work unchanged.

### Requirement 9: End the date

**User Story:** As a User, I want a short wrap-up, so that I know how it went and what to do next.

#### Acceptance Criteria

1. WHEN the User taps End THE App SHALL stop speech and the mic and show the Date ended screen.
2. THE Date ended screen SHALL show the duration (large gradient number), turns each, questions the User asked, and how many live nudges appeared.
3. THE Date ended screen SHALL show a mint card: "The real thing is the goal. Your chat with <Name> is still open for <hours> hours. Practice is capped at 3 sessions."
4. THE primary button SHALL be "Get coaching", which runs the existing coach. A blue link "See my date brief ›" SHALL open the existing brief.
5. WHEN the date ends THE App SHALL record the session against the 3-session cap (existing `recordSession()`).

### Requirement 10: Voice needed screen

**User Story:** As a User on an unsupported browser or with a blocked mic, I want to know how to fix it.

#### Acceptance Criteria

1. THE screen SHALL say "This date needs your voice." and explain there is no typing mode.
2. THE screen SHALL list: allow the microphone; use Chrome or Edge; find a quiet spot, ideally with headphones.
3. THE primary button "Try the mic again" SHALL retry permission. A link SHALL open the date brief instead.

### Requirement 11: Laptop and projector layout

**User Story:** As the pitch presenter, I want the live date to look good on a laptop and projector.

#### Acceptance Criteria

1. WHEN the viewport is at least 1024 px wide THE Live stage SHALL show the face clip filling a large rounded stage, with the subtitles, state chip, nudge and controls overlaid at the bottom, as in `07-laptop-view.png`.
2. THE layout SHALL keep the labels from Requirement 4.5 and 4.6 visible.

### Requirement 12: Fallbacks and resilience

**User Story:** As the team, we want the demo to survive bad Wi-Fi or a missing key.

#### Acceptance Criteria

1. IF no AI key is set THEN THE App SHALL run in demo mode with scripted replies, as today.
2. IF the AI call fails or times out THEN THE App SHALL use a demo reply and mark it "demo reply", as today.
3. IF speech output is unavailable THEN THE App SHALL still show the subtitle and simulate the speaking time before opening the mic.
4. IF the face clip fails THEN THE Afterglow portrait SHALL be shown (Requirement 4.8).
5. IF speech recognition errors mid-date THEN THE App SHALL show a short message and reopen the mic once, then offer hold-to-talk.

### Requirement 13: Trust and safety (must stay visible)

**User Story:** As a match, I want my details and likeness handled safely.

#### Acceptance Criteria

1. THE App SHALL keep the existing mutual opt-in, consent stripping, and 72-hour deletion working, including for `standIn`.
2. THE App SHALL NOT store any audio. Only the text transcript, in memory, deleted with the window.
3. THE Partner SHALL never claim to be the real Match, and SHALL decline romantic or sexual role-play (existing persona prompt).
4. THE App SHALL use only stock voices and library faces. It SHALL NOT clone a voice or build a face from a photo.
5. THE 3-session cap per match SHALL still apply, and the end of each session SHALL point to the real date.
6. THE demo SHALL use sample data only, never real FirstDate users.

### Requirement 14 (stretch, off by default): Real lip-sync face

**User Story:** As the team, if time allows, we want the face's mouth to match the Partner's words.

#### Acceptance Criteria

1. WHERE the `LIPSYNC` feature flag is on THE App MAY replace the face clips with a real-time talking-head service (Stork Live first, which is free with unlimited minutes; Simli as a backup), driven by the Partner's audio.
2. WHERE lip-sync is on THE Partner's voice SHALL come from Gemini audio output, because the face must lip-sync to real audio and browser speech does not expose its audio.
3. IF the lip-sync service fails to load THEN THE App SHALL fall back to the face clips, then to the Afterglow portrait.
4. THIS requirement SHALL NOT block Requirements 1 to 13, and is the first thing cut.

### Requirement 15: Keep the build green

#### Acceptance Criteria

1. AFTER each task `npm run build` (type check plus Vite build) SHALL pass.
2. AFTER each task `npm run killtest:coach` SHALL still pass 10 of 10.
3. THE team's `docs/requirements.md` R3.5 SHALL be updated from "text chat must work on a phone" to the voice-only live date.
