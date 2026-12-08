# Kiro starting prompt

Paste everything between the lines into Kiro's chat (Vibe or Spec mode both work). If Kiro lets you attach images, also attach the PNGs from `docs/design/screens/` (type `#` and pick the files, or drag them in).

---

You're building the "Live Date" feature for Warm-Up, our HackRift 2026 project. Submission is Thu 10 Dec 2026, 11:00 SGT, and the live date must work end to end by Wed 9 Dec, 01:30 SGT, because real testers use it on Wednesday morning.

This workspace already contains a working app: React 19 + Vite + Tailwind v4 front end in `web/`, an Express API in `server/`, shared logic in `shared/`. It has the match card, consent from both sides with server-side consent stripping, a practice partner, the match-aligned coach, the date brief with a OneMap map, 72-hour deletion, a 3-session cap, demo mode, browser speech in and out, the "Afterglow" visual style, and a Gemini or Claude provider switch. Build on it; don't rewrite what works.

The feature: practice becomes a voice-only live date. The match appears as a looping video of the stand-in face they picked at sign-up (a talk clip while she speaks, a listen clip otherwise), she speaks with subtitles, and the user answers only by speaking, with hands-free turn-taking. No typing anywhere in practice.

Before writing any code, read:
1. `.kiro/steering/product.md`, `tech.md`, `structure.md`
2. `.kiro/specs/live-date/requirements.md`, `design.md`, `tasks.md`
3. `docs/design/README.md` and the screens in `docs/design/screens/` (00 to 08)
4. The code the spec builds on: `web/src/App.tsx`, `web/src/components/Rehearsal.tsx`, `web/src/components/Avatar.tsx`, `web/src/speech.ts`, `shared/types.ts`, `shared/consent.ts`, `shared/alignment.ts`, `server/app.ts`

Then:
1. Run `npm install`, `npm run build` and `npm run killtest:coach` to confirm the baseline. On Windows use Command Prompt, or `npm.cmd` in PowerShell.
2. Tell me in a few bullet points anything in the spec that conflicts with the code or is unclear. Don't start coding until I reply.
3. After I reply, implement `tasks.md` in order, one task at a time. After each task, run `npm run build` and `npm run killtest:coach`, fix anything you broke, tick the task, and give me a two-line summary.
4. Stop after task 4 so I can try the live stage in Edge, then continue.

Rules:
- Tasks 1 to 9 are the must-haves. Task 13 (real lip-sync) only if everything else is done.
- Keep all profile data going through `sharedView()` in `shared/consent.ts`. Don't weaken consent stripping, deletion, the "Simulation, not your match" label, or the 3-session cap.
- Keep demo mode working with no API key.
- No typed replies in practice, no photo uploads, no voice cloning, no paid services.
- Use the Afterglow tokens and `ag-*` classes in `web/src/index.css` and the stroke icons in `web/src/components/ui.tsx`. No hard-coded colours, no emoji, no em dashes in UI copy.
- Ask before adding any new dependency (tasks 1 to 12 shouldn't need one).
- Don't commit or push; I'll do that.

---
