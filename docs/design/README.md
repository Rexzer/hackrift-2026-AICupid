# Design: Style A · Afterglow, live date

Live board (interactive screens and wireframes, press Play on screen 1): https://claude.ai/artifact/LRabrM2eVj3ncRdHFd7Geu

The PNGs in `screens/` are renders of that board. Where a video plays on the board, the PNG shows a still frame.

| File | Screen |
|---|---|
| `screens/00-sign-up-pick-stand-in.png` | Sign up: pick your stand-in face and voice |
| `screens/01-set-the-scene.png` | Set the scene: setting, vibe, mic check |
| `screens/02-live-partner-speaking.png` | Live date: partner speaking (talk clip, subtitles) |
| `screens/03-live-your-turn.png` | Live date: your turn (listen clip, your live words) |
| `screens/04-live-thinking-nudge.png` | Live date: thinking, with the live nudge |
| `screens/05-date-ended.png` | Date ended: stats, then coaching |
| `screens/06-voice-needed.png` | No mic or unsupported browser |
| `screens/07-laptop-view.png` | Live date at laptop/projector width |
| `screens/08-wireframes-full-flow.png` | Low-fi wireframes of the whole app |

The existing match card, consent, coach and brief screens were already restyled in this style; see the running app.

## Tokens (already in `web/src/index.css`)

| Token | Value | Use |
|---|---|---|
| `bg` | `#000000` | page |
| `card` | `#1D1D1F` | cards, frosted bars (72% alpha + blur) |
| `fill` | `#2C2C2E` | secondary fill, inactive chips |
| `fg` | `#F5F5F7` | text |
| `muted` | `#A1A1A6` | secondary text |
| `hairline` | `#38383A` | separators, bar tracks |
| `field` | `#48484A` | input borders |
| `lilac` | `#C4B5FD` | buttons, your highlights, bars, pins, glow (text on it: `#1D1D1F`) |
| `lilac-soft` | `#DDD3FE` | soft lilac text |
| `mint` | `#7FD8BE` | consent and safety |
| `link` | `#2997FF` | text links ending " ›" |
| `alert` | `#FF6961` | errors, End button, crossed lines |

Type: Inter Tight 400/500/600/700. Headlines 600 to 700, letter-spacing -0.035em, line-height about 1.06, a 14 px lilac eyebrow above. Body 15 to 17 px.

Shapes: cards radius 24 px, no borders; pill buttons 54 px tall; iOS-style grouped lists with 0.5 px hairlines; switches 51 x 31, mint when on.

Motion: content rises 24 px and fades in over 700 ms with `cubic-bezier(.16,1,.3,1)`; bars grow in; soft blurred lilac glow behind headlines (opacity about 0.15). Turn it off under `prefers-reduced-motion`.

## Live stage details

- Face clip full-bleed (phone: top ~640 px), `object-fit: cover`, `object-position: 50% 30%`, black gradient scrim under the subtitles.
- Pinned labels: mint shield + "Simulation, not your match. Built from N shared details." and a smaller lilac line "<Name>'s chosen stand-in face · not her photo".
- State chip: lilac waveform "is talking", mint dot "Your turn · listening", lilac dots "is thinking".
- Controls: Subtitles toggle (lilac tint when on), mic (76 px: grey with lilac ring = tap to interrupt; solid lilac with halo = your turn; dimmed = mic off while thinking), End (soft red).
- Nudge: frosted lilac-tinted card with a bulb icon, slides up, fades after about 5 s.
