# Team roles (5 people)

Put a name next to each role. One owner per role. Anyone can help anywhere, but the owner decides.

| # | Role | Owns | Kill Test (Mon 7 Dec 18:00) and checks | Good fit if you… |
|---|---|---|---|---|
| 1 | **Lead / Integration** | Repo, server and `/api/*`, merging, the demo laptop, the clock and the cut levels. Runs the 15-minute check-ins. | Runs the timebox; calls PASS/FAIL | know Node/TS, stay calm |
| 2 | **AI & Evals** | Practice partner prompt (`server/persona.ts`), coach (`server/coach.ts`), `npm run eval`, the "N of M" number | **KT-partner: does the partner stay in character with only 5–8 consented details?** Also owns KT-coach (`npm run killtest:coach`, passing) | like prompt-tuning and testing |
| 3 | **Date-ready brief & spots data** | `server/brief.ts`, `data/date-spots.json` and `data/open-data-spots.json`: 20–30 hand-checked places (SG Culture Pass programmes, independent businesses with 1–2 outlets, data.gov.sg hawker centres and heritage sites), each with a URL, halal status from MUIS and veg options from menus; Google Places if time allows | **Brief check (Tue): sensible spots for 3 different pairs** | like research and local food/arts |
| 4 | **Frontend, voice & demo UX** | Screens on a phone and the projector, consent UI, coach visuals, the brief map, voice (stretch goal), the exact demo path; edits the video | **Voice check (P2): Singlish speech-to-text** | know React/Tailwind and have an eye for design |
| 5 | **Research, users & story** | Interviews and the confidence test (about 10 people), sourced numbers, USP check (DatingX, Teaser AI, DateLingo, happn Perfect Date, FirstDate Date Quests), the FirstDate/GovTech angle, consent/PDPA answers, pitch and video script; **presents on Friday** | Books interviewees for Tue 10:00–18:00 and testers for Wed 10:00–17:00 | like talking to people |

## Rules that keep a 5-person team fast
- **Main stays runnable.** Work on a branch, open a small PR, and the Lead merges. Never push a broken `main` after Tue 13:00.
- **Blocker timeout: 10 minutes.** Then simplify, mock it, or shout.
- **Every 15 minutes:** what's the most valuable thing I can *finish* in the next 15?
- **Feature freeze Thu 01:00, code freeze Thu 07:40.** After feature freeze, demo-path fixes only.
- **Secrets:** keys only in `.env`. Never in code, chats or screenshots.
- **Honesty:** simulated users and sample spots are never presented as real.
