# Team roles (5 people)

Put a name next to each role. One owner per role. Anyone can help anywhere, but the owner decides.

| # | Role | Owns | Kill Test (Tue 10:00) | Good fit if you… |
|---|---|---|---|---|
| 1 | **Lead / Integration** | Repo, server and `/api/*`, merging, the demo laptop, the clock and the cut levels. Runs the 15-minute check-ins. | Runs the timebox; calls PASS/FAIL | know Node/TS, stay calm |
| 2 | **AI & Evals** | Practice partner prompt (`server/persona.ts`), coach (`server/coach.ts`), `npm run eval`, the "N of M" number | **KT1: does the partner sound like the person and stay grounded?** | like prompt-tuning and testing |
| 3 | **Date-ready brief & spots data** | `server/brief.ts` and `data/date-spots.json`: 20–30 **verified** SG Culture Pass programmes and independent local businesses, each with a URL, halal status from MUIS and veg options from menus | **KT2: does the brief pick sensible spots for 3 different pairs?** | like research and local food/arts |
| 4 | **Frontend, voice & demo UX** | Screens, consent UI, coach visuals, voice in and out, projector readability, the exact demo path; edits the video | **KT3: Singlish speech-to-text** | know React/Tailwind and have an eye for design |
| 5 | **Research, users & story** | Interviews and the confidence test (about 10 people), sourced numbers, USP check (Blush, Prelude, DateLingo), the FirstDate/GovTech angle, consent/PDPA answers, pitch and video script; **presents on Friday** | Books testers for Wed 10:00–13:00 | like talking to people |

## Rules that keep a 5-person team fast
- **Main stays runnable.** Work on a branch, open a small PR, and the Lead merges. Never push a broken `main` after Tue 13:00.
- **Blocker timeout: 10 minutes.** Then simplify, mock it, or shout.
- **Every 15 minutes:** what's the most valuable thing I can *finish* in the next 15?
- **Feature freeze Wed 21:00.** After that, demo-path fixes only.
- **Secrets:** keys only in `.env`. Never in code, chats or screenshots.
- **Honesty:** simulated users and sample spots are never presented as real.
