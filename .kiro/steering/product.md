# Product: AICupid (HackRift 2026)

AICupid lets single Singaporeans (21 to 35) rehearse a confirmed first date with an AI built only from what their match chose to share, then coaches them against what that match said matters. Launch group: FirstDate pilot users (public officers). Unlike tools that build a persona from a profile uploaded without the match agreeing, AICupid only uses details the match opted in to share.

## The flow

1. Sign up: say your gender, then pick one of the 3 stylised 3D avatars for it and a voice (never your own photo).
2. Match card: a mock FirstDate-style match with its 72-hour window.
3. Consent from both sides: each person chooses what to share (interests, values, conversation preferences, topics to avoid, dietary or cultural needs, avatar). Nothing is taken from elsewhere.
4. Set the scene: setting, vibe, mic check.
5. Live date: voice only. The match's avatar talks and listens; subtitles show what she says; the user answers by speaking. Always labelled "Simulation, not your match".
6. Coach: scores the chat against the match's stated preferences and off-limits topics, plus talk balance and questions asked; quotes the match's preferences next to what the user said.
7. Date brief: talking points and real, independent local spots that fit both people, on a OneMap map.
8. Deletion: the match's shared details (and avatar choice) are deleted when the 72-hour window ends.

## Rules that must always hold

- Mutual opt-in. The partner only knows the match's shared details; unshared details are stripped on the server.
- Purpose limitation and 72-hour deletion (PDPA).
- No impersonation: always labelled "Simulation, not your match". The avatar is labelled as the match's chosen avatar, not their photo.
- No photo uploads, no face generation from photos, no voice cloning. Library avatars and stock voices only.
- No romantic or sexual role-play; the partner declines and steers back.
- Anti-dependency: 3 practice sessions per match; every session points to the real date.
- Voice only in practice: no typing path.
- Demo uses sample data only, never real FirstDate users.

## Deadlines (SGT)

- Hero working end to end: Wed 9 Dec, 01:30.
- Confidence test with about 10 people: Wed 9 Dec, 10:00 to 17:00.
- Feature freeze: Thu 10 Dec, 01:00. Code freeze: Thu 10 Dec, 07:40.
- Submit: Thu 10 Dec, 11:00.

## Cut order

1. Real lip-sync (stretch) first.
2. Laptop-specific layout.
3. Hands-free turn-taking (keep hold-to-talk).
Never cut: spoken practice, the consent screen, deletion, the simulation label, a clean UI on the demo screens.

## Kill test

- The partner stays in character using only 5 to 8 consented details.
- The coach correctly flags a chat that breaks the match's stated preferences (`npm run killtest:coach`, 10/10).
