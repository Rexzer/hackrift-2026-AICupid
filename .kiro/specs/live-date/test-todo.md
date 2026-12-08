# Manual test checklist: Live Date

Everything here needs a real microphone, a real browser, or a real deployment. The automated pass (headless Chrome with a stubbed recogniser, demo mode, three matches, session cap, 72-hour deletion) already covers the click-through flow, so these items are about what the stub cannot show.

Setup: `npm.cmd run dev`, open http://localhost:5173. Use headphones unless the item says otherwise. "Demo mode" means no API key in `.env`.

## Chrome (primary browser)

### Speech in
- [ ] **Recognition accuracy (en-SG).** Speak three normal sentences on your turn. Your words should appear live under "You:" and be recognisable. Note any systematic mishearing (Singapore place names, Singlish).
- [ ] **Silence timing (1.2 s).** Say a sentence, then stop. About 1.2 s later the turn should send and "Mei Lin is thinking" should show. A short mid-sentence pause (under 1 s) should not cut you off.
- [ ] **Long pause with no speech.** Stay silent on your turn for 30 s or more. The mic should keep reopening ("Listening…" stays), with no error and no turn sent.
- [ ] **Tap when you're done.** Speak, then tap the mic before the pause. The turn sends at once. Tap with nothing said: a hint "Nothing heard yet…" shows and the mic stays open.
- [ ] **"Misheard? Tap to say it again."** Speak a line, tap the link: your words clear and the mic keeps listening.
- [ ] **Interrupt.** Tap the mic while Mei Lin is mid-sentence. She stops at once and "Your turn · listening" shows.
- [ ] **Real "network" error, retry, then hold-to-talk.** Start a date, then switch off Wi-Fi (or block `google.com` speech traffic). Expect a short "Speech service hiccup, trying again." message, one retry, then "The browser's speech service can't be reached…" with "Switch to hold-to-talk" and "Try again". Turn Wi-Fi back on and tap "Try again": the mic should work.
- [ ] **Hold-to-talk with Space.** After switching to hold-to-talk, hold Space (focus not on a button), speak, release. Your words send on release. Holding the mic button on screen does the same.
- [ ] **language-not-supported fallback.** Hard to trigger. If you can (a profile with an unsupported language setting), the date should retry once with en-US and carry on. Otherwise mark as not reproducible.
- [ ] **Mic denied, then re-allow.** Block the mic (lock icon, Microphone: Block), reload, open Set the scene. "This date needs your voice." should show. Allow the mic, click "Try the mic again": the Set the scene page returns with the level bar.
- [ ] **Mic unplugged mid-date.** Unplug a USB mic or headset during your turn. Expect an error message and the hold-to-talk offer; no crash. Plug it back in and tap "Try again".
- [ ] **Level meter.** On Set the scene the bar moves when you speak. Start the date: recognition still gets the mic (the meter releases it).

### Speech out and echo
- [ ] **Mei Lin's voice.** She should sound female and a little warm (stand-in voice "warm": pitch 1.0, rate 0.98). Compare Bright and Calm in the sign-up demo (Play buttons): Bright higher and quicker, Calm lower and slower.
- [ ] **Echo without headphones.** Take headphones off and run a date on laptop speakers. Her voice should not be taken as your turn (the mic is closed while she speaks). Note any case where her last words leak in.
- [ ] **Natural/online voices with no word boundaries.** Subtitles and the face should still follow her speech even if the browser voice sends no word events.

### Video
- [ ] **Autoplay, muted.** Opening the live stage shows moving video with no click. The page should make no sound from the video.
- [ ] **Crossfade with real clips.** While she talks the talk clip plays; when your turn starts it fades to the listen clip in about 0.25 s with no black flash.
- [ ] **Poster while loading.** Throttle the network (DevTools, Slow 3G) and open the stage: the face-b poster image shows before the video starts.
- [ ] **Clip failure.** In DevTools, block `/stand-ins/face-b/talk.mp4`. The stage should fall back to the grey portrait with no error dialog, and the "chosen stand-in face" label should disappear.
- [ ] **Arjun and Nadia.** Arjun (no stand-in shared) and Nadia (no opt-in) show the grey portrait, with no stand-in label. Nadia reads "Generic partner".

### Flow and screens
- [ ] **Sign-up demo.** On the match list click "Sign-up demo: pick your stand-in". Only face B is selectable; the other seven tiles are greyed "Coming soon". Face B's tile preview plays muted on loop. There is no upload or camera option anywhere. Pick a voice, press Play, confirm "Use this stand-in". On a match page, "What you share" shows "Stand-in face" with a switch.
- [ ] **Consent for the face.** On Mei Lin's page, the "What Mei Lin shared" list shows "Stand-in face". Her page says 12 details, not 13.
- [ ] **Set the scene.** Chips use "First chat", "Café meet-up", "Hawker dinner", "Evening walk". The Fidelity switch is here. Start button reads "Start the date · session N of 3".
- [ ] **Nudge.** On a date say something about salary. A lilac tip shows for about 5 s ("Mei Lin would rather not talk about salary. Try asking about design."), once per topic.
- [ ] **Date ended.** Duration, turns, questions, live nudges (with topic), mint card with hours left. "Get coaching" opens the coach; "See my date brief" opens the brief.
- [ ] **"Turns" wording.** The Turns row reads "You 1, Mei Lin 2" when counts differ (she opens, so she is usually one ahead). Decide if you want "N each" instead.
- [ ] **"demo reply" label.** In demo mode the small "demo reply" label shows under every reply. Decide if that is too noisy for the pitch.
- [ ] **Fidelity rating.** Turn the Fidelity switch on, finish a date: "Sounds like me" 1 to 5 shows on Date ended; the coach report shows "Fidelity check". With the switch off, no rating row.
- [ ] **3-session cap.** Complete 3 dates for one match: the match page then offers only "Get your date-ready brief".
- [ ] **End with nothing said.** Start a date and tap End without speaking: you return to the match page and the session count does not increase.
- [ ] **72-hour deletion.** On a match page choose "skip to the end of the 72-hour window". The Deleted list shows the details, the transcript line, "Their stand-in face choice" (Mei Lin only) and the session count. "Reset demo" brings the match back.
- [ ] **Subtitles toggle.** Turn Subtitles off: her line is hidden, your own words still show on your turn.
- [ ] **Pause and resume.** Pause stops her voice and closes the mic. Resume goes back to your turn (or speaks a reply that arrived while paused).
- [ ] **Tab title and branding.** The tab says "AICupid · practise before your first date". No "Warm-Up", "HackRift" or "prototype" anywhere in the UI. The "Simulation, not your match" label shows on every live stage.

### Layout and accessibility
- [ ] **Laptop and projector (16:10).** At 1366x768 and 1920x1080, and with the browser zoomed to 125 %, the live stage is a rounded 16:10 box with labels top left, subtitle and controls at the bottom, nothing cut off. Check on the actual projector at its native resolution.
- [ ] **Window resize.** Drag from laptop width to phone width during a date: the layout switches without losing the date.
- [ ] **Phone layout.** On a real phone (Chrome Android) the stage fills the screen, buttons are easy to tap, and the page does not scroll during the date.
- [ ] **Reduced motion.** Turn on "Reduce motion" in the OS. The crossfade should be instant and the pulsing mic ring should stop.
- [ ] **Keyboard.** Tab reaches Pause, Subtitles, the mic and End in order, with visible focus. Space on the focused mic button taps it.
- [ ] **Screen reader.** Subtitles and the nudge are announced (aria-live and role="status").

## Edge

- [ ] **Recognition works at all.** Edge has had speech recognition outages on some versions. Run a full date. If recognition fails you should see the error message and the hold-to-talk offer, not a silent dead mic.
- [ ] **Clip codec.** face-b `talk.mp4` and `listen.mp4` play (H.264). Check the picker tile preview and the live stage.
- [ ] **Voices.** Edge usually offers more natural en-SG voices. Check that Mei Lin sounds right and that the subtitle follows her.
- [ ] **VoiceNeeded wording.** Block the mic: the screen recommends Chrome first, then Edge.
- [ ] **Firefox or Safari.** "This date needs your voice." with Chrome advice shows instead of a broken stage.

## Venue and demo machine

- [ ] **Wi-Fi dependency.** Chrome speech recognition needs internet. Test on the venue network, and test on a phone hotspot as the fallback. Time one full date.
- [ ] **Latency.** With a live API key, how long between your last word and her voice starting? Aim for under about 4 s.
- [ ] **Microphone and speakers.** Test the venue mic and speakers (or a USB speaker and headset) before the pitch; check the system default input is the one you want.
- [ ] **Audience noise.** Try a date with background chatter. If recognition is poor, use headphones with a mic, or hold-to-talk.
- [ ] **Autoplay and permissions.** First visit on the demo machine: the mic permission prompt appears once at Set the scene. Pre-allow it for the demo URL.
- [ ] **Fullscreen on the projector.** F11 on the live stage; the stage fills the screen and nothing else shows.
- [ ] **Fallback plan.** Know how to switch to hold-to-talk and how to use demo mode with no key if the AI quota runs out.

## Deployed build (Vercel)

- [ ] **Deploy.** `npm run deploy` (run it yourself; it needs your Vercel login). Open the production URL in Chrome.
- [ ] **Clips served.** `/stand-ins/face-b/talk.mp4`, `listen.mp4` and `poster.jpg` load (DevTools, Network) and play with the right content type.
- [ ] **Demo mode without a key.** With no key set the header chip reads "Demo mode: scripted replies" and a full date works.
- [ ] **Real provider, Gemini.** Add `GEMINI_API_KEY`, redeploy. The chip reads "Live AI". Replies are not labelled "demo reply". Check the free-tier rate limits over a 5-minute date (about 17 requests).
- [ ] **Real provider, Claude.** Same with `ANTHROPIC_API_KEY` (Claude wins if both keys are set; `AI_PROVIDER=gemini` forces Gemini).
- [ ] **60 s function limit.** A slow reply must still arrive within the 60 s function limit, or fall back to a demo reply labelled "demo reply".
- [ ] **No private data.** Confirm the deployed API returns only the three sample matches.
- [ ] **Branding.** The deployed tab title and page text say AICupid. The Vercel project is still named `hackrift-2026-aicupid`; rename it in Vercel if the URL is shown to the audience.

## Not planned in this checklist

- Real lip-sync (task 13, stretch) is not built.

## QA fixes P0 to P2: real-device checks

These behaviours were checked in headless Chrome with a stubbed recogniser and stubbed speech output (not ticked in the lists above, since a stub is not a real mic or voice). Please confirm them for real.

### Chrome (laptop)
- [ ] **Pause mid-line, resume.** Pause while Mei Lin is speaking, wait, resume. She should say the whole line again from the start, then your turn. Pause while "thinking": resume goes back to "thinking" and her reply is spoken when it arrives.
- [ ] **Pause timing.** Pause for 30 s mid-date, resume, then End. Date ended should show the time you were actually on the date, not including the pause. The timer chip on the stage stops while paused.
- [ ] **Speaking while paused.** Talk while paused: nothing is sent, nothing appears in "You:". "Try again" and "Switch to hold-to-talk" do not show while paused.
- [ ] **Space after a click (hold-to-talk).** Switch to hold-to-talk. Click and release the mic button once with the mouse, then hold Space: it should start listening straight away (the button no longer keeps focus). Release Space sends your words.
- [ ] **Mic stopped look.** After a real recognition failure the chip reads "Mic stopped. Tap to retry", the mic button is outlined (not filled lilac, no pulse), and tapping it brings the mic back.
- [ ] **Silhouette.** Arjun and Nadia show a dark head-and-shoulders silhouette with a tapered neck, a lilac rim light, slow breathing, and a glow ring that pulses while they talk. No face, no letter. With "Reduce motion" on it stays still.
- [ ] **Nadia's name.** The header reads "Alex · practice partner" and the chip "Alex · practice partner is talking", matching "I'm Alex" in her opener. No stand-in label.
- [ ] **Voice choice.** On a machine with installed (offline) voices she should use one of them rather than a network voice. Check her voice still sounds female and warm. With Wi-Fi off, she should still speak.
- [ ] **Mic opens after a beat.** The mic opens about half a second after she finishes, with no echo of her last word on laptop speakers.
- [ ] **Slow reply.** With a real key and a throttled network, a reply that takes over about 10 to 15 s is replaced by a "demo reply" and the date goes on.
- [ ] **Error copy.** Stop the server mid-date: "Couldn't reach AICupid. Check your connection and try again." shows (no mention of `npm run dev`).

### Phone (real touch device)
- [ ] **Long-press the mic in hold-to-talk.** Press and hold the mic for 3 s or more, then release; also drag your finger off the button and release. No context menu or text selection appears, and recognition always stops (the chip leaves "listening").
- [ ] **Interrupted touch.** While holding the mic, pull down the notification shade or switch app. Back in the app, the mic is not left listening.
- [ ] **Caption on a short phone.** A long reply shows at most 4 lines and never covers the "Simulation, not your match" pill or the stand-in label.
- [ ] **Stand-in picker.** At 390x844 all 8 faces show in two rows of four on one screen, with the voice choices below. Tiles are easy to tap; the seven grey ones do nothing.
- [ ] **Tap targets.** Pause, Subtitles, mic and End are all easy to hit with a thumb.

### Edge
- [ ] **Silhouette and pause** behave as in Chrome (no `localService` voices means it may pick a network voice; her line should still end, even if the browser forgets to report it, within a few seconds of the watchdog).

## Avatars: real-device checks

The avatar flow was checked in headless Chrome (real H.264 playback and layout, but a stubbed recogniser and stubbed speech output, no real microphone, voice or touch screen), so nothing below is ticked. Mei Lin (avatar F1) uses talk and listen clips; the other five avatars use an animated still. Older checklist items above that mention "face-b", the "chosen stand-in face" label or the realistic faces are superseded by this section.

### Chrome (laptop)
- [ ] **Sign-up picker.** From the match list open "Sign-up demo: pick your avatar". You first see only "Your gender" (Woman / Man) and "Choose your gender to see your avatars." Woman: three avatars in one row, no video. Man: a different three. Switching gender after picking clears the pick and disables "Use this avatar".
- [ ] **Voice samples by gender.** Press Play on Warm, Bright and Calm for each gender: Woman sounds female, Man sounds male. On a machine with no clearly male voice the pitch is lowered a little instead, so note what you hear.
- [ ] **Save and consent.** Pick an avatar, save, open a match page: "What you share" lists "Avatar" with a switch and "Avatar N, <voice> voice". Switch it off and confirm Mei Lin-style practice would then show no avatar.
- [ ] **Mei Lin (F1, clips).** She talks with the talk clip and the listen clip fades in (about a quarter second, no black flash) when she stops. Mouth movement looks natural, loops show no jump, the clips play without a click (autoplay muted).
- [ ] **Arjun (M1, animated still).** The avatar breathes slowly while he listens, nods slightly on each spoken word and a soft lilac glow brightens while he talks. His voice is male. His page says "8 details", Mei Lin's "12".
- [ ] **Nadia.** The faceless silhouette, "Alex · practice partner", no avatar label.
- [ ] **Label.** The stage shows "<Name>'s chosen avatar · not her/his photo" under the "Simulation, not your match" pill on every avatar.
- [ ] **Reduced motion.** With "Reduce motion" on in the OS: stills do not breathe or nod, clips cross-cut with no fade.
- [ ] **Broken files.** In DevTools block `/stand-ins/avatars/avatar-f1/talk.mp4`: Mei Lin shows the animated still and keeps the label. Block `still.jpg` as well as the clips: the silhouette shows with no avatar label. In the picker a blocked still shows "Coming soon" and cannot be picked.
- [ ] **Older saved value.** If a browser or profile still carries the old `face-b` stand-in, the picker preselects your gender, shows no pick and keeps "Use this avatar" disabled; nothing crashes, and the stage shows the silhouette.
- [ ] **Deletion.** "skip to the end of the 72-hour window" on Mei Lin lists "Their avatar choice".
- [ ] **Speed.** Network tab: the picker loads only the three stills of the chosen gender (none before choosing); clips load only on the live stage, only for Mei Lin.

### Phone (real device, Chrome Android and Safari iOS)
- [ ] **Framing.** On the live stage the whole head and shoulders sit between the labels and the caption, fading softly at the top and bottom, with nothing overlapping the "Simulation, not your match" pill. Check on a 375x667 phone as well as a 390x844 one.
- [ ] **Picker.** After choosing a gender "Use this avatar" is visible without scrolling at 390x844; on a short phone it needs at most a small scroll. Tiles and Play buttons are easy to tap.
- [ ] **Clips on iOS.** Mei Lin's clips autoplay inline (no fullscreen player, no play button) and stay muted.
- [ ] **Voices.** Mei Lin sounds female and Arjun male on the phone's built-in voices; note anything that does not match.

### Edge
- [ ] **Clips and voices.** Mei Lin's H.264 clips play, and each avatar gets a voice of the right gender.

### Deployed build (Vercel)
- [ ] **Assets.** `/stand-ins/avatars/<id>/still.jpg` loads for all six avatars and `avatar-f1/talk.mp4` and `listen.mp4` return a video content type. Demo mode with no key still runs the whole flow.
