# AICupid: practise the conversation, not the person (HackRift 2026)

Two people with a first date coming up each rehearse it **by voice** with an AI practice partner. Each person decides which of their own details may shape the *other* person's practice, and **the server enforces it**: every line is checked against current consent, withdrawing stops the very next line, and everything is deleted when the pair closes.

**Status (10 Dec 2026):** `main` has everything: the v2 backend, the voice app, avatars, the live-AI spend cap and the fixes from both mock judging panels (PRs #1–#7 merged). 196 tests pass with no API calls.

## Try it

**Live demo: https://hackrift-2026-aicupid.vercel.app**. Open it in **Chrome** and allow the microphone: practice is voice-only.

1. **Start a practice pair:** your first name, your date's first name, switch on "I'm 18 or older", then **Create our pair**.
2. **Set up a practice date:** pick a scenario (for example *Short answers*), **Start the date** and talk to the practice partner. Tap **End** when you're done.
3. **Get coaching:** how the practised moment went (quoting both lines), five skills, and what to practise next.
4. **Consent between two people** (best on the long-running server below): open the invite link on a second phone, add a few details, switch them on and grant consent. The first person's next practice is then built from those details only, and withdrawing stops it at the very next line.

The live demo is a **scripted public demo**. It has no AI key and makes no AI calls: replies and coaching come from rules. Practice data is kept in memory only, and Vercel sometimes starts a fresh copy of the server, which clears it. If the app says the demo restarted, start a new pair. It is deployed from the `vercel-scripted-demo` branch (`main` plus that memory-only mode). The full version (live AI, data kept on disk until the pair expires, two phones) runs on one long-running server: see **Run it**.

## What it does

1. **Pair and invite.** One person creates a pair with the date's time and sends a one-time invite link. The phone keeps only its own login token.
2. **Details and consent.** Each person writes short details about themselves: interests, topics they enjoy, topics they'd rather avoid on a first date, conversation style, work, values. Every detail is **private** unless its owner switches it on for the other person's practice. They then grant consent, decline (which looks the same as no reply), or withdraw at any time. An interest can also be marked as a talking point: the ones both people marked that match show on both pair pages. Each person can correct the first name their date typed for them.
3. **Voice practice.** Pick one of five scenarios (awkward silences, short answers, differing opinions, respecting boundaries, handling a "no") and a scene. The partner is built **only** from what the other person switched on, and is always labelled "Practice partner, not your date". Without consent you get a generic partner who knows nothing about them. The scenario's moment (the "no" to a plan you suggest, the different view on an opinion you share, the silence, the boundary) is scripted, even with live AI, so it happens once you give it an opening. In "Respecting boundaries" the partner closes a topic their date said they'd rather avoid when you bring it up; the generic partner closes a sensitive question, or your second personal question. A live tip appears when you touch a topic they'd rather avoid (not in "Respecting boundaries", where the report says how it went). Each person can pick an illustrated avatar and voice for the partner their date practises with (never a photo). Three sessions per person.
4. **Coach report** after each session. It opens with how the practised moment went ("You took the no well"), quoting both lines. Then five skills (curiosity, listening, balance, recovery from silence, comfort and respect), the other person's stated preferences next to your own lines, rewrites, this practice next to your last two, and what to practise next. The rules set every score; the AI only words the advice. The first part shows while the rest is written.
5. **Deletion.** A transcript is cleared once coached, or 30 minutes after its last line. The whole pair is deleted at `min(created + 72 h, date + 24 h)`, or straight away when either person presses "Close this pair now".

## Guardrails (all on the server; details in `DESIGN.md` and `docs/open-items.md` §A8–A9)

- **Consent** is re-checked before a session starts, before and after every AI call, and when a reply is saved. A withdrawal or edit mid-reply throws the reply away and deletes what was built from the old details.
- **What the AI sees:** only the details marked for practice, passed as data, never as instructions. Private details never leave the server.
- **Reply checks:** a reply that invents a personal fact, mentions something not shared, runs too long or is unsafe is retried once, then replaced by a scripted line.
- **Safety rules, no AI:** seven kinds of harmful line (sexual, role-play, harassment, threats, coercion, prompt injection, fishing for details) get a scripted reply and never reach the model. A threat the user makes stops the practice. Repeated abuse is warned, then stopped. Every reply and every piece of coaching is screened. Profile text is screened too, including NRIC, phone numbers, emails and addresses.
- **Measured:** `npm test` (196 tests, no API calls) and `npm run eval:safety` (writes `docs/safety-eval.md`, including its known gaps).

## Run it

```bash
npm install
cp .env.example .env          # leave AI_MODE unset: demo mode, scripted replies, no API calls
npm run build && npm start    # app and API on http://localhost:8787
```

On Windows use Command Prompt (`copy .env.example .env`), or `npm.cmd` in PowerShell. Use **Chrome** and allow the microphone: practice is voice-only.

- **Live AI:** set `ANTHROPIC_API_KEY` **and** `AI_MODE=live`. A key alone never turns it on. A Gemini key stops the server from starting (Gemini is not used). Live AI is rationed, because the public demo runs on the team's key: `AI_DAILY_USD` caps the spend per Singapore day (default US$2, priced from the recorded token use), `AI_LIVE_REPLIES_PER_PRACTICE` caps live replies per practice (default 12), `AI_MAX_CALLS` caps model calls per day (default 300) and `AI_MAX_CALLS_PER_PAIR` per pair (default 80). All are kept in the database, so a restart doesn't reset them. Past a limit, replies turn scripted and the app says which limit was reached.
- **Before sharing a public live link:** set `PAIR_CREATE_KEY` in `.env`. Creating a pair then needs that key (the app asks once and remembers it); joining by invite doesn't.
- **Two phones:** the mic needs HTTPS. Run `cloudflared tunnel --url http://localhost:8787` and open the `https://…trycloudflare.com` address on both phones. A quick tunnel gets a new address each time it starts, and each phone's login belongs to one address, so keep it running for the whole test (and keep the laptop awake).

| Command | What it does |
|---|---|
| `npm run dev` | Web + API with hot reload (web on :5173) |
| `npm run build && npm start` | Production build served on :8787 |
| `npm test` | 196 tests. Fakes only, no API calls |
| `npm run typecheck` | TypeScript check |
| `npm run eval:safety` | Safety-rule eval, no AI. Rewrites `docs/safety-eval.md` |
| `npm run seed:demo` | Makes a demo pair on a running server and prints the tokens for the curl proof. Sends `PAIR_CREATE_KEY` from `.env` if the server needs one |
| `npm run db:inspect` | Deletion proof: rows per table for each pair, counts only. `-- <pairId> --sweep-at +73h --find "<a detail>"` runs the expiry sweep as if 73 h had passed, then searches the raw database file for that detail |
| `npm run stats` | Cost per session in US$ and S$, from anonymous token counters |
| `npm run evidence` | Generic vs personalised practice for the evidence round (J1): rules-set scores, numbers only. `-- --since 2026-12-09T10:00` limits it to one round. Run it before the pairs expire |
| `npm run deploy` | Vercel. From `main` it serves only the app shell (v2 is off on serverless); the public scripted demo is deployed from the `vercel-scripted-demo` branch |

### Demo proofs

```bash
npm start                                   # terminal 1
npm run seed:demo                           # copy the export line it prints
bash scripts/demo/consent-proof.sh          # 401 without a token; the live tip fires; B withdraws; A's next line gets 403
npm run db:inspect -- <pairId> --sweep-at +73h --find "<one of the details>"   # rows gone, value gone from the file
```

## Data and privacy

`docs/data-map.md` lists every piece of data: what it's for, who sees it, which company processes it and where, and how long it's kept. In short:

- Details marked for practice go to **Anthropic** (Claude, a US company) to write replies.
- Speech is turned into text by the browser's speech service (in Chrome, Google's). AICupid never receives audio.
- Everything else stays on the AICupid server and is deleted when the pair closes.

## What's here

| Path | What it is |
|---|---|
| `server/v2/` | The v2 backend: routes, practice service, consent checkpoints, safety rules, store (SQLite) |
| `shared/v2/` | API types and the typed client the app uses |
| `web/src/` | The app: pair screens (`components/v2/`) and the live voice date (`components/live/`) |
| `tests/v2/` | API, consent, safety, coach and retention tests |
| `scripts/` | `seed-demo`, `db-inspect`, `stats`, `safety-eval`, and `demo/consent-proof.sh` |
| `data/` | Invented sample people only. `data/private/` (git-ignored) holds the database |

## Docs

- `DESIGN.md`: the v2 design (consent model, checkpoints, retention, API)
- `docs/open-items.md`: **status and next steps**, per phase
- `docs/data-map.md`: data, purpose, processors and retention
- `docs/safety-eval.md`: what the safety rules catch and miss
- Older v1 docs (`docs/design.md`, `docs/requirements.md`, `docs/hackrift-2026-aicupid-team-handover.md`, `.kiro/specs/`) describe the earlier FirstDate-style app. Where they disagree with `DESIGN.md`, `DESIGN.md` wins.

**On hold (team decision, 8 Dec):** date-spot recommendations and the map. (The mutual brief is built as matching talking points; avatars are in `main` since 10 Dec.) The data.gov.sg spot data in `data/` is from that work: hawker centres (NEA) and heritage sites (NHB) under the [Singapore Open Data Licence](https://data.gov.sg/open-data-licence).

## Hackathon

HackRift 2026, SITech Developers Club (SIT), 7–11 Dec 2026.
- **Submit by Thu 10 Dec 11:00** per the Idea Brief. Earlier kickoff details said 09:00: confirm with the organisers, and treat 09:00 as the hard stop until then.
- Finals: Fri 11 Dec.
- Rubric: Problem & Impact 25 · Prototype & Tech 25 · Innovation 20 · Feasibility 15 · Demo & Pitch 15.
