# Design: Live Date

## Overview

The practice screen becomes a voice-only live date. The Partner is shown as a looping video of the Match's chosen stand-in face: a `talk` clip while she speaks and a `listen` clip otherwise. The User answers by speaking. Hands-free turn-taking uses the browser's speech recognition. The Partner's voice is the browser's speech synthesis, as today. Subtitles show what she says.

This is mostly a front-end change on top of the existing app. The server, persona prompt, coach, brief, consent stripping and deletion stay as they are, with one new shareable detail (`standIn`).

Screens (all in `docs/design/screens/`):

| # | Screen | File | Status |
|---|---|---|---|
| 0 | Sign up: pick your stand-in | `00-sign-up-pick-stand-in.png` | New |
| – | Match card | existing `MatchList.tsx` | Keep, add a "Sign-up demo" entry point |
| – | Consent, both sides | existing `MatchSetup.tsx` | Keep, add the "Stand-in face" detail, move setting and vibe out |
| 1 | Set the scene | `01-set-the-scene.png` | New |
| 2 | Live: partner speaking | `02-live-partner-speaking.png` | New (replaces `Rehearsal.tsx`) |
| 3 | Live: your turn | `03-live-your-turn.png` | New |
| 4 | Live: thinking + nudge | `04-live-thinking-nudge.png` | New |
| 5 | Date ended | `05-date-ended.png` | New, then existing coach and brief |
| 6 | Voice needed | `06-voice-needed.png` | New |
| – | Laptop layout of 2 to 4 | `07-laptop-view.png` | New (responsive) |
| – | Whole flow | `08-wireframes-full-flow.png` | Reference |

## What is reused

| Piece | Where | Use |
|---|---|---|
| Consent stripping | `shared/consent.ts` `sharedView()`, `sharedFacts()` | Add `standIn`; everything else unchanged |
| Persona prompt | `server/persona.ts` | Unchanged. Replies are already 1 to 3 spoken sentences |
| AI providers | `server/llm.ts` | Unchanged. Gemini (`GEMINI_API_KEY`) or Claude, demo fallback |
| Opener | `shared/opener.ts` `openerFor()` | Partner's first spoken line |
| Speech out | `web/src/speech.ts` `speak()`, `pickVoice()` | Partner's voice, word ticks, `onEnd` drives turn-taking |
| Speech in | `web/src/speech.ts` `useRecognizer()` | Kept for hold-to-talk fallback |
| Live nudge logic | `shared/alignment.ts` `alignPreferences()` | Already used client-side in `Rehearsal.tsx`; move into the live stage |
| Session cap | `web/src/sessions.ts` | `sessionsUsed()`, `recordSession()` |
| Coach and brief | `CoachReport.tsx`, `DateBrief.tsx`, `/api/coach`, `/api/brief` | Unchanged; fed the spoken transcript |
| Afterglow portrait | `web/src/components/Avatar.tsx` | Fallback when there is no stand-in or the clip fails |
| Styling | `web/src/index.css` tokens, `web/src/components/ui.tsx` icons | All new UI uses these |

## Architecture

```
App.tsx (screen state)
├─ StandInPicker        (new, screen 0)      → onMeChange({ ...me, standIn })
├─ MatchList            (existing)
├─ MatchSetup           (existing, consent)  → onStart() opens SceneSetup
├─ SceneSetup           (new, screen 1)      → mic check, setting, vibe → LiveDate
│    └─ VoiceNeeded     (new, screen 6)      when no recognition or mic denied
├─ LiveDate             (new, screens 2–4)   replaces Rehearsal
│    ├─ StandInVideo    (new)  talk/listen clips, crossfade, fallback to Avatar
│    ├─ LiveStatusChip  (new)  talking / your turn / thinking
│    ├─ Subtitles       (new)  partner line, user's live words, toggle
│    ├─ NudgeToast      (new)  alignPreferences() crossed topic
│    └─ LiveControls    (new)  Subtitles · mic (interrupt / done) · End
├─ DateEnded            (new, screen 5)      → Get coaching / See brief
├─ CoachReport          (existing)
└─ DateBrief            (existing)
```

Add `"signup" | "scene" | "live" | "ended"` to the `Screen` union in `App.tsx`. Keep `report` and `brief`. Remove the `practice` screen once `LiveDate` works.

## Live date state machine

```
opening ──speak(opener) end──▶ userTurn
partnerSpeaking ──speak end──▶ userTurn
partnerSpeaking ──tap mic──▶ (cancel speech) userTurn          [interrupt]
userTurn ──1.2 s silence or tap──▶ thinking   (send turn)
userTurn ──no words──▶ userTurn               (reopen mic)
thinking ──reply──▶ partnerSpeaking           (speak reply)
any ──Pause──▶ paused ──Resume──▶ userTurn
any ──End──▶ ended
```

- `talk` clip only in `opening` and `partnerSpeaking`. `listen` clip in every other state.
- The mic is open only in `userTurn` (half-duplex, avoids echo from speakers).
- Store turns in a ref and state, as `Rehearsal.tsx` does, so `onEnd(turns, fidelity)` and the coach get the same `Turn[]`.

## Hands-free recognition: `useHandsFree()` in `web/src/speech.ts`

Add beside `useRecognizer()`; do not change the existing hook.

```ts
export function useHandsFree(opts: {
  onFinal: (text: string) => void;   // called once per user turn
  silenceMs?: number;                 // default 1200
  lang?: string;                      // default "en-SG"
}): {
  supported: boolean;
  listening: boolean;
  interim: string;                    // live words for the subtitle
  error: string | null;
  open(): void;                       // start a turn
  finish(): void;                     // end the turn now (tap)
  discard(): void;                    // "Misheard? Tap to say it again"
  close(): void;                      // stop without sending (End, Pause)
}
```

- `continuous = true`, `interimResults = true`.
- Restart the silence timer on every `onresult`. When it fires with text, stop and call `onFinal` once.
- Chrome ends a recognition session on its own after a while. If `onend` fires during a turn with no text, start again (at most 3 times), so the mic stays open.
- `no-speech` and `aborted` are not errors. Others set `error`, which the stage shows briefly before falling back to hold-to-talk.

## Stand-in face

### Library

`shared/standIns.ts`:

```ts
export interface StandInFace { id: string; label: string; talk?: string; listen?: string; poster?: string }
export const STAND_IN_FACES: StandInFace[] = [
  { id: "face-a", label: "A" },
  { id: "face-b", label: "B", talk: "/stand-ins/face-b/talk.mp4", listen: "/stand-ins/face-b/listen.mp4", poster: "/stand-ins/face-b/poster.jpg" },
  // face-c … face-h: no clips yet, shown as placeholders
];
export type StandInVoice = "warm" | "bright" | "calm";
```

Clips live in `web/public/stand-ins/<face-id>/` (Vite serves `web/public` at `/`, and the Vercel build copies it). Face B ships with this pack. More faces are added by generating clips with `docs/gemini-face-prompts.md` and dropping them in, with no code changes.

### `StandInVideo`

- Props: `face?: StandInFace`, `mode: "talk" | "listen"`, `className`.
- Renders two stacked `<video>` elements (talk and listen), both `muted autoPlay loop playsInline preload="auto"`, with `object-fit: cover` and `object-position: 50% 30%`. The active one has opacity 1, the other 0, with a 250 ms transition (0 ms under `prefers-reduced-motion`).
- On mount, call `video.play()` on both and ignore the promise rejection; set `muted = true` in code too, because React does not always reflect the `muted` attribute.
- If `face` has no clips, or either video fires `error`, render `<Avatar>` (the Afterglow portrait) instead.

### Data model changes

- `shared/types.ts`: add `"standIn"` to `ShareKey`; add `standIn?: { faceId: string; voice: StandInVoice }` to `Profile`.
- `shared/consent.ts`: label `standIn: "Stand-in face"`; `sharedView()` copies `standIn` only when shared. Do not add it to `sharedFacts()`, so it never enters the AI prompt. "Built from N shared details" should count shared keys excluding `standIn`.
- `server/app.ts`: add `"standIn"` to `SHARE_KEYS` and `standIn: z.object({ faceId: z.string().max(40), voice: z.enum(["warm","bright","calm"]) }).optional()` to `ProfileIn`.
- `data/sample-profiles/mei-lin.json`: add `"standIn": { "faceId": "face-b", "voice": "warm" }` and add `"standIn"` to `shared`. Leave Arjun without a stand-in (shows the Afterglow fallback) and Nadia not opted in.
- `App.tsx` `endWindow()`: the ended profile already drops everything; add "Their stand-in face choice" to the deletion record list.

### Voice choice

Map `standIn.voice` to `speak()` settings, on top of the profile's existing `voice.gender`:

| Voice | pitch | rate |
|---|---|---|
| warm | 1.0 | 0.98 |
| bright | 1.15 | 1.05 |
| calm | 0.92 | 0.92 |

## Screen notes

All screens follow Style A · Afterglow: black background, cards `#1D1D1F` radius 24 px, Inter Tight, lilac `#C4B5FD` pill buttons 54 px tall with dark text, blue text links ending " ›", mint `#7FD8BE` for consent and safety, content rising 24 px over 700 ms. Use the existing tokens and `ag-*` classes in `web/src/index.css`. Use stroke icons from `web/src/components/ui.tsx` (add Subtitles and Mic-off icons there). No emoji.

- **SceneSetup**: chips for setting and vibe (move them out of `MatchSetup`), a mic card with a live level meter (use `getUserMedia` + `AnalyserNode`; stop the stream before starting recognition), the speech-service note, then the start button.
- **LiveDate (phone)**: the face fills the top ~640 px; a black gradient scrim below it; the top bar (Pause, name + setting + practice N of 3, timer chip); the two pinned labels; the state chip and subtitle above the controls; controls row: Subtitles toggle (left), big mic button (centre: grey ring = tap to interrupt, lilac with halo = your turn / tap to finish, dimmed = mic off while thinking), End in soft red (right).
- **LiveDate (≥ 1024 px)**: the same pieces in a 16:10 rounded stage, as in `07-laptop-view.png`.
- **DateEnded**: as in `05-date-ended.png`.
- **VoiceNeeded**: as in `06-voice-needed.png`.

## Error handling

| Failure | Behaviour |
|---|---|
| No speech recognition (Firefox, some phones) | VoiceNeeded screen |
| Mic denied | VoiceNeeded screen, "Try the mic again" |
| Recognition error mid-turn | Short message under the subtitle, reopen once, then switch to hold-to-talk |
| AI error or timeout | Existing demo reply, marked "demo reply" |
| No AI key | Existing demo mode |
| Speech synthesis missing | Show subtitle, simulate speaking time (existing `simulate()` in `speak()`) |
| Face clip missing or fails | Afterglow portrait |
| Window expired (410 from API) | Existing message, then the Deleted screen |

## Accessibility

- All controls are real `<button>` or `<a>` with `aria-label` on icon-only buttons.
- Subtitles container is `aria-live="polite"`; the nudge is `role="status"`.
- Text contrast at least 4.5:1 (the tokens already pass on black and on `#1D1D1F`).
- `prefers-reduced-motion`: no crossfade, no pulsing rings.
- The video is decorative for screen readers (`aria-hidden`), because subtitles carry the content.

## Testing

- `npm run build` and `npm run killtest:coach` after every task.
- Manual script in Chrome or Edge, with headphones, in demo mode and then with a Gemini key:
  1. Pick face B at sign-up; open Mei Lin; consent shows "Stand-in face" shared.
  2. Set the scene; the level meter moves; start.
  3. Mei Lin's face talks and the opener is spoken with subtitles; the mic opens when she stops.
  4. Say a line mentioning salary; pause; the turn sends; "thinking" shows; the salary nudge appears.
  5. Tap the mic while she talks; she stops; your turn starts.
  6. End; Date ended shows the stats; Get coaching flags salary as crossed.
  7. Open Arjun: the Afterglow portrait shows (no stand-in shared).
  8. Firefox: VoiceNeeded screen.
  9. Laptop width: the stage layout matches `07-laptop-view.png`.

## Stretch: real lip-sync (Requirement 14)

Behind `LIPSYNC=1`, off by default, only after everything else works.

- Partner voice: add `/api/speak` that returns Gemini speech audio for a reply. Play it in an `<audio>` element instead of `speechSynthesis`.
- Face: Stork Live (free, unlimited minutes, 8 library faces, Apache-2.0 client, lip-sync computed on the viewer's device from an audio element, stream or AudioBuffer). Simli is the backup (about 50 free minutes a month).
- Fallback chain: lip-sync face → face clips → Afterglow portrait.

## Out of scope

- Real accounts, real FirstDate data, Singpass.
- Uploading or generating a face from a user's photo.
- A typed practice mode.
- Live Google Places (the curated spot list stays).
