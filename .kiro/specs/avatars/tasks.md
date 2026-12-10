# Tasks: avatar stand-ins

Work on a new branch `avatars`. After each task: `npm run build` and `npm run killtest:coach` (10/10), fix anything broken, tick the task, two-line summary. No new dependencies. Don't commit or push.

The code must work before the art exists: any avatar whose still is missing shows "Coming soon" in the picker and the silhouette on the stage.

- [x] 1. **Steering and spec notes.** Update `.kiro/steering/product.md`, the note at the top of `.kiro/specs/live-date/requirements.md`, and the pointer in `docs/gemini-face-prompts.md`, as listed in design.md "Docs and steering".
- [x] 2. **Library, profile gender and demo data.** Replace the faces in `shared/standIns.ts` with the six avatars (design.md table), add `gender`, `alt`, `still` and `avatarsFor()`. Add `gender` to `Profile` and the server schema (not a share key). Update the sample profiles and `data/sample-me.json`. Check: Mei Lin still shows 12 shared details and Arjun 8; neither `standIn` nor `gender` appears in the persona prompt.
- [x] 3. **Live stage.** Add `AvatarStill.tsx` and the three-case logic in `StandInVideo.tsx`; voice gender from the avatar in `LiveDate.tsx`; the male pitch tweak in `speech.ts`; `.ag-avatar-breathe` and the nod and glow styles in `index.css`. Check at 390x844 and 1440x900, with and without reduced motion, with a still present and with it missing (silhouette, no label).
- [x] 4. **Picker.** Gender first (Woman / Man), then only that gender's 3 avatars as stills, alt labels, Coming soon on a failed image, pick cleared when the gender changes, voice samples in the chosen gender, save stores `gender`. Check: Woman shows only F1 to F3, Man only M1 to M3; everything fits at 390x844.
- [x] 5. **Copy.** Every row of the copy table in design.md, plus comments in touched files. Grep `web/`, `server/` and `shared/` for "stand-in face" and "Face " labels and fix what's left. No em dashes in UI copy.
- [x] 6. **Art drop-in.** The art is already in `web/public/stand-ins/avatars/<id>/`: `still.jpg` for all six, plus `talk.mp4` and `listen.mp4` for all six avatars (trimmed to seamless loops, no audio; first `avatar-f1` only, now every avatar). Check each still is 1280x720 and 250 KB or less and each clip is 600 KB or less, list `talk` and `listen` in the library for each avatar (`...clips(id)`), and confirm the stage uses the clips for all six. An avatar missing a clip still works: talk only plays over the animated still, neither plays as the animated still.
- [x] 7. **Final check.** Full flow in demo mode: choose a gender and pick an avatar at sign-up, Mei Lin (F1, female voice), Arjun (M1, male voice), Nadia (silhouette, generic partner). Add a short "Avatars: real-device checks" section to `.kiro/specs/live-date/test-todo.md` (Chrome laptop and phone: avatar loads, voice gender matches, motion looks calm, reduced motion still).

Stop after task 4 so I can look at the stage and picker, then continue.
