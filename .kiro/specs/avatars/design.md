# Design: avatar stand-ins

Small change on top of the live date. Reuse the existing stand-in pipeline (`shared/standIns.ts`, `StandInVideo`, `StandInPicker`, the `standIn` share key). No new dependencies.

## Data model (`shared/standIns.ts`)

Replace the eight `face-a` to `face-h` entries with six avatars. Keep the type name, `faceById`, the voices and the `standIn.faceId` field, so consent, the server schema and saved profiles need no migration.

```ts
export interface StandInFace {
  id: string;                 // "avatar-f1"
  label: string;              // "1" to "6", used in "Avatar 1, warm voice"
  gender: "female" | "male";  // voice gender for the partner
  alt: string;                // screen-reader description, e.g. "Avatar with shoulder-length black hair and gold hoop earrings"
  still: string;              // "/stand-ins/avatars/avatar-f1/still.jpg"
  talk?: string;              // optional loops
  listen?: string;
}
```

| id | label | gender | look (for `alt`) |
|---|---|---|---|
| avatar-f1 | 1 | female | shoulder-length straight black hair, side part, small gold hoops, cream knit top |
| avatar-f2 | 2 | female | long wavy dark-brown hair, round glasses, sage-green blouse |
| avatar-f3 | 3 | female | dusty-rose hijab, light grey cardigan |
| avatar-m1 | 4 | male | short textured black hair, navy T-shirt |
| avatar-m2 | 5 | male | wavy dark hair, short neat beard, olive overshirt |
| avatar-m3 | 6 | male | short side-parted black hair, black-rimmed glasses, light-blue shirt |

Add `avatarsFor(gender)` that returns the library entries for one gender.

## Profile gender (`shared/types.ts`, `server/app.ts`)

- Add `gender?: "female" | "male"` to `Profile`: set at sign-up, like name and age.
- Add `gender: z.enum(["female", "male"]).optional()` to the profile schema in `server/app.ts`.
- Gender is not a share key. Don't add it to `SHARE_KEYS`, `sharedFacts()` or the persona prompt lines in `server/persona.ts`. The voice code may read it on the client.

Files: `web/public/stand-ins/avatars/<id>/still.jpg`, plus `talk.mp4` and `listen.mp4` when they exist. Only list `talk` and `listen` for an avatar whose clips are in the folder.

The realistic `face-b` files stay in `web/public/stand-ins/face-b/` but are no longer in the library. Do not delete them.

## Live stage (`web/src/components/live/StandInVideo.tsx`)

All six library avatars have both a `talk` and a `listen` clip. Four cases, in order:
1. The avatar has `talk` and `listen` (all six): the two-video crossfade, with `poster={face.still}`.
2. Fallback, **only a `talk` clip** (the avatar lists no `listen` clip, or its `listen` clip fails to load or play): `AvatarStill` is the base layer with `talking={false}`, so it breathes, and the talk video sits on top. The video fades in (250 ms) while the avatar speaks and out when it stops. It keeps playing muted underneath so it never restarts with a flash. A talk clip that fails to load or play drops to case 3.
3. The avatar has only `still`, **or its talk clip fails to load or play**: `AvatarStill` (below). A clip failure keeps the avatar on stage as the animated still; it does not drop to the silhouette.
4. No avatar, an older saved avatar id that is no longer in the library, or the **still image itself** fails (cases 2 and 3 need it): `AvatarFill` (the silhouette), and call `onFail` so the stage drops the avatar label.

Below 1024 px the avatar (clips or still, every case above except the silhouette) sits in a framed box: `top: 12%`, `height: 56%` of the stage, full width, with the media `object-cover object-[50%_35%]` inside and a vertical fade mask (`transparent 0%`, `black 12%`, `black 72%`, `transparent 100%`), so the whole head and shoulders show between the labels at the top and the caption at the bottom. From 1024 px it fills the stage with no mask. The silhouette is not framed this way.

`AvatarStill` (new, in `web/src/components/live/AvatarStill.tsx`):
- An `<img>` covering the stage: `object-cover object-[50%_35%]`, `alt=""` (the stage is `aria-hidden`; the label says whose avatar it is).
- Listening or thinking: a slow breathing scale, 1.000 to 1.012 over 5 s, ease-in-out, infinite (`.ag-avatar-breathe` in `index.css`).
- Talking: on each `wordTick`, a small nod, `translateY(-3px) scale(1.006)` for about 120 ms, then back. Drive it from `wordTick` with a CSS transition, not by remounting the image (that flickers).
- Talking: a soft radial lilac glow over the lower half (`--color-lilac` at about 12% opacity, screen blend) that fades in while talking and out when she stops.
- `prefers-reduced-motion`: no breathing, no nod; the glow may still fade.
- `onError` on the image: fall back to case 3. (A failing clip is different: it falls back to this component.)

The stage background stays `bg-bg`. The art has a dark background that fades to black at the edges (see `docs/avatar-prompts.md`), so there is no seam.

## Voice

- `LiveDate.tsx`: `voiceProfile.voice.gender` becomes `face?.gender ?? profile.gender ?? profile.voice?.gender`. The avatar and the profile agree, because avatars are filtered by gender at sign-up.
- `StandInPicker.tsx`: `play()` uses the gender chosen in the picker.
- `pickVoice` in `speech.ts` already filters by gender and falls back to any English voice. Small extra: if the gender is male and the chosen voice's name doesn't match the male pattern, lower the pitch by 0.1 (not below 0.8).

## Picker (`web/src/components/StandInPicker.tsx`)

Two steps on one screen, top to bottom: gender, then avatars, then voice.

- **Gender:** a `radiogroup` labelled "Your gender" with two pill buttons, Woman and Man (same pill style as the voice choices). Preselect `me.gender` if set.
- **Avatars:** hidden until a gender is chosen; until then show the hint "Choose your gender to see your avatars." in `text-muted`. Then `avatarsFor(gender)` in `grid grid-cols-3 gap-2 sm:gap-3`, tiles `aspect-[3/4]`, each an `<img src={f.still}>` with `object-cover object-[50%_35%]`. No `<video>`.
- Changing the gender clears the picked avatar.
- `aria-label`: "Avatar {label}: {alt}". Picked tile: lilac ring and the check badge, as now.
- An image that fails to load turns its tile into "Coming soon", disabled (keep the current Coming soon styling).
- Save: `{ ...me, gender, voice: { ...me.voice, gender }, standIn: { faceId, voice }, shared: [...] }`. The button stays disabled until both a gender and an avatar are chosen.
- The gender choice, the three tiles and the voice section fit at 390x844 without scrolling past the voice section.

## Copy changes

| Where | Now | New |
|---|---|---|
| Picker headline | Pick your stand-in. | Pick your avatar. |
| Picker intro | Your match practises with a face and a voice that stand in for you. Choose from the library below. | Your match practises with an avatar and a voice that stand in for you. |
| Picker footnote | Only shown in your match's practice, labelled as your stand-in. Never your photo. | Only shown in your match's practice, labelled as your avatar. Never your photo. |
| Picker button | Use this stand-in | Use this avatar |
| Picker gender label (new) | | Your gender |
| Picker gender options (new) | | Woman / Man |
| Picker hint before gender (new) | | Choose your gender to see your avatars. |
| Picker hint | Pick a face to continue. | Pick an avatar to continue. |
| Match list link | Sign-up demo: pick your stand-in | Sign-up demo: pick your avatar |
| Live stage label | {Name}'s chosen stand-in face · not her photo | {Name}'s chosen avatar · not her photo |
| Consent label (`SHARE_LABELS.standIn`) | Stand-in face | Avatar |
| Consent detail | Face B, warm voice / Face B, shown to you in practice... | Avatar 1, warm voice / Avatar 1, shown to you in practice and labelled as an avatar, not their photo |
| Deletion list | Their stand-in face choice | Their avatar choice |

Also update code comments that say "stand-in face" in the files you touch.

## Demo data

- `data/sample-profiles/mei-lin.json`: `"gender": "female"`, `"standIn": { "faceId": "avatar-f1", "voice": "warm" }`.
- `data/sample-profiles/arjun.json`: `"gender": "male"`, add `"standIn": { "faceId": "avatar-m1", "voice": "calm" }` and `"standIn"` to `shared`.
- `data/sample-profiles/nadia.json`: `"gender": "female"`, nothing else.
- `data/sample-me.json`: no `gender`, so the sign-up demo starts at the gender question. It is set when the user saves.

## Docs and steering

- `.kiro/steering/product.md`: flow step 1 becomes "Sign up: say your gender, then pick one of the 3 stylised 3D avatars for it and a voice (never your own photo)". The no-impersonation rule: "The avatar is labelled as the match's chosen avatar, not their photo." The rule "Library faces and stock voices only" becomes "Library avatars and stock voices only".
- `.kiro/specs/live-date/requirements.md`: add a note at the top that `.kiro/specs/avatars/` replaces the realistic stand-in face.
- `docs/gemini-face-prompts.md`: add a line at the top pointing to `docs/avatar-prompts.md`.

## What must not change

`sharedView()` consent stripping; `standIn` never in `sharedFacts()` or the prompt; `detailCount()` excludes `standIn` (Mei Lin 12, Arjun 8); the "Simulation, not your match" label; the 3-session cap; deletion; demo mode; voice only.
