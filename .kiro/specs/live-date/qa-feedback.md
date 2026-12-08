# QA feedback: Live Date (7 Dec 2026)

Tested by a code review plus an automated click-through in headless Chromium, demo mode, at 390x844 and 1440x900, with a stubbed speech recogniser, stubbed speech output and a fake microphone. Not tested: a real mic, real Chrome or Edge voices, real face video in Chrome (verified with WebM copies), a live AI key.

## What works (keep it)

- Build passes; `npm run killtest:coach` 10/10.
- Full Mei Lin flow: Set the scene, partner speaks with the talk clip, mic opens by itself, the listen clip crossfades in, the turn sends after silence, the salary nudge fires once, tap-to-interrupt stops her and opens the mic, End leads to Date ended (turns, questions, nudges, hours left), Get coaching flags salary as crossed.
- Arjun shows the fallback portrait with no stand-in label; Nadia shows the generic partner; a browser without recognition gets "This date needs your voice".
- Consent: every endpoint uses `sharedView`; `standIn` stays out of `sharedFacts` and the prompt; detail count stays 12; the Deleted list adds the stand-in line only for Mei Lin.
- No typing path in practice; ending with nothing said doesn't use a session.
- Phone and laptop layouts match the board closely.

## Fix list, in order

### P0: can break the demo

1. **Speech output can hang the date.** `speak()` in `web/src/speech.ts` (about lines 302 to 363) has no watchdog. If Chrome never fires `onend` (known with the network "Google UK English" voices, long lines, flaky Wi-Fi, or garbage-collected utterances), the stage stays on "is talking" with the mic closed.
   - Add a timer of about `words * 450 / rate + 2500` ms that calls `finish()`; clear it on end and on cancel.
   - Keep the current utterance in a module-level variable so it can't be garbage-collected.
   - In `pickVoice`, prefer `localService` voices, then en-SG, then en-GB.
2. **Any error in the live stage blanks the whole app.** During testing, an exception thrown inside `speak()` (setting `u.voice`) unmounted everything to a black screen.
   - Wrap the body of `speak()` in try/catch and fall back to `simulate()`.
   - Add a small error boundary around `LiveDate` that shows "Something went wrong. Back to Mei Lin" instead of a black page.

### P1: noticeable bugs

3. **Mic stream leak in Set the scene** (`SceneSetup.tsx` about lines 57 to 86). In dev (StrictMode) `checkMic` runs twice and the first stream is never stopped. The same happens in production if the user taps Back before the permission prompt resolves. The mic stays captured during and after the date, and Bluetooth headsets drop to call-quality audio.
   - Use a per-call token. After `await getUserMedia`, if the token is stale or the component unmounted, stop the tracks and return. Check the token in the rAF tick too.
4. **Echo.** `open()` runs straight from the speech `onEnd` (`LiveDate.tsx` about lines 97 and 107). On laptop speakers the tail of her line can be transcribed as the user's turn.
   - Wait about 400 ms after `onEnd` before opening the mic.
5. **Slow fallback when the AI is slow.** Both providers use a 30 s timeout plus a retry (`server/llm.ts` lines 39 and 50), and `web/src/api.ts` has no timeout, so "thinking" can last up to about 60 s.
   - Persona replies: 10 s timeout, no retry (Claude: `maxRetries: 0`; Gemini: `timeout: 10_000`, `retryOptions: { attempts: 1 }`). Keep a longer timeout for the coach and brief.
   - Add a 15 s `AbortController` timeout to `sendChat` in `api.ts`, then use a demo reply.
6. **A dead mic still looks live.** After the recogniser gives up (`speech.ts` about lines 141 to 148), the stage still says "Your turn · listening" with a pulsing mic.
   - When failed, show "Mic stopped · tap to retry", stop the pulse, and make the mic button retry.
7. **The fallback portrait is a cartoon face.** Arjun and Nadia get an SVG face with eyes, mouth and a big initial letter, and the letter shows through under the status chip. This is not the Afterglow portrait on the board and breaks the "never cartoonish" rule.
   - Use the faceless lit silhouette from the board instead: head and shoulders in dark gradients, a lilac rim light, a soft glow ring that pulses while she talks, a gentle breathing motion. No eyes, mouth or initial.

### P2: polish

8. **Pause edge cases** (`LiveDate.tsx`):
   - `send()` doesn't ignore the paused phase (about line 133); "Try again" is shown while paused and reopens the mic. Ignore sends while paused and hide "Try again".
   - Pausing during her line and resuming skips the line. Save it and speak it on resume.
   - The timer keeps running during pause (about lines 175 to 178), so the Date ended duration includes paused time.
9. **Hold-to-talk input.**
   - Space is ignored whenever a button has focus (about line 210), and after one click the mic button keeps focus. Blur the mic on pointer-up, or don't skip buttons.
   - Touch: add `onPointerCancel`, `touch-action: none` and prevent the context menu so a long-press can't leave the recogniser running.
10. **Error copy.** "Couldn't reach the server. Is `npm run dev` still running?" (about line 153) shows for any non-410 error, including 400 and 429, and on the deployed site. Use "Couldn't reach AICupid. Check your connection and try again." and, for 429, use a demo reply quietly.
11. **Phone overlap.** On a short phone, a three-sentence caption plus a nudge, an error and a hint can grow over the top "Simulation" pill. Clamp the caption to 4 lines and give the top block `z-20`.
12. **Nadia's name.** The stage says "Practice partner", but the opener says "I'm Alex" (`opener.ts` line 9). Show "Alex · practice partner" on the stage, or drop the name from the opener.
13. **Face picker layout.** On a phone the picker is a 2-column grid, so 8 faces need scrolling. Use 4 columns, as on the board, so all 8 fit on one screen.

After each fix, run `npm run build` and `npm run killtest:coach`.
