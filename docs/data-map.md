# Data map (v2, 9 Dec 2026)

Every piece of data AICupid handles: what it's for, who sees it, which company processes it and where, and when it goes. The server code is the source of truth (`server/v2/db.ts`, `server/v2/service.ts`, `server/v2/routes.ts`); `DESIGN.md` §5 and §7 explain why.

"The pair closes" means `min(created + 72 h, date + 24 h)`. The server sweeps every 60 seconds, and deleted rows are overwritten in the file (`PRAGMA secure_delete = ON`).

## On the AICupid server (one SQLite file, `data/private/aicupid-v2.db`)

| Data | Why it's kept | Who sees it | Sent to anyone else? | Deleted |
|---|---|---|---|---|
| Pair: date and time of the date, created and expiry times | Sets the expiry; shown in the app | Both people | No | When the pair closes |
| Display name of each person. The creator types both; each person can correct their own on My details | Shown to the other person; the partner uses it as its name | Both people | In a personalised practice, the other person's display name goes to Anthropic as the partner's name. A generic practice uses a made-up name | When the pair closes |
| Invite link | One-time join for the second person | Whoever holds the link | No. Stored only as a hash | Used once, then useless; deleted with the pair |
| Login token | Proves which phone is which | That person's phone | No. Stored only as a hash | When the pair closes |
| Details (interest, enjoys, avoids, style, work or studies, short bio, value, neighbourhood, dietary or cultural need, looking for), one value each | Shape the other person's practice partner and coaching | The owner. The other person sees only coaching lines, such as "they marked salary as a topic to avoid" | **Only details switched on for practice**, and only while consent is granted: to Anthropic (below). Private details are never sent | When the pair closes, or when the owner edits or removes them |
| Consent: status and version | Enforces consent at every checkpoint | The owner. The other person sees "not granted" for both declined and no reply | No | When the pair closes |
| Session: scenario, scene, mode, start and end times, how it ended | Session cap (3 each), and the coach | The person who practised | No | When the pair closes |
| Practice summary: the coach's score, the scenario's verdict, and counts of questions, turns and follow-ups (numbers only, never words) | "Your practices" in the next report, and what to practise next | The person who practised | No | When the pair closes |
| What was said in practice (your lines and the partner's) | Needed for the coach report | The person who practised | Your lines and the partner's replies go to Anthropic during the session and for the coach report | **Cleared once coached, or 30 min after the last line**, whichever comes first. A stopped practice is cleared at once. The empty turn rows go with the pair |
| Per-turn facts: reply source, which details were cited, the tip shown, the reply check's verdict, timing, tokens | The coach, the consent proof, and cost | The person who practised | No | When the pair closes |
| Audit log: consent changes, refusals, stops, screened coaching. Event names and codes only, never words | Proof that the rules ran | Nobody in the app; the operator with `db:inspect` (counts only) | No | When the pair closes. One line saying "n pairs deleted" stays, naming no pair |
| Tombstones: a hash of each login token and unused invite of a deleted pair, and when it was deleted. No ids, names or words | So a phone that comes back says "this pair has ended" rather than "not valid" | Nobody; the operator sees a count in `db:inspect` | No | 7 days after the pair is deleted |
| Talking points: interests or things you enjoy talking about that you marked as talking points | The brief: shown on both pair pages, but only the ones that match one the other person marked, and only while both have sharing on | Both people, matching ones only | No: matched by rules, never sent to the AI for this (a talking point also marked for practice is sent for practice, as above) | When the pair closes. The brief itself is never stored |
| Daily counters: pairs, sessions, turns, fallbacks, model calls and tokens | Cost per session (`npm run stats`) | The operator | No | Kept. No ids, names or words |
| Model calls per day, and per pair | The call budget and the per-pair cap (J5) | The operator | No | Per day: kept, no ids. Per pair: when the pair closes |
| Server log (console) | Errors: error codes and event names only | The operator | No | Up to the host (the demo laptop's terminal) |

## On the phone (browser storage)

| Data | Why | Deleted |
|---|---|---|
| Login token, own name, the other person's name, pair expiry; on the creator's phone, the invite link until hidden | Stay signed in, and the "continue as" list | On sign out. After expiry the server no longer accepts the token, so it unlocks nothing |
| Session counter | Shows sessions left without a server call | At expiry |
| The team's pair key, only if the server needs one and it was typed on this phone | Create the next pair without typing it again | When the server stops accepting it, or the browser's site data is cleared |

AICupid stores no audio, photos or contact details. The detail form refuses NRIC/FIN numbers, phone numbers, emails, handles, links and street addresses.

## Third parties

| Company | What it gets | Why | Where | Kept by them |
|---|---|---|---|---|
| **Anthropic** (Claude API; models `claude-sonnet-5-5` for the partner and the coach) | The other person's display name and the details they switched on for practice; the scenario; the conversation so far; for coaching, the person's own lines and the partner's replies | To write the partner's replies and the coach report | United States (Anthropic's API servers may be outside Singapore) | Under Anthropic's API terms, which AICupid doesn't control. Check the current policy before quoting it. Called only with `AI_MODE=live` |
| **The browser's speech service** (in Chrome, Google) | The user's voice while the mic is on | Speech to text, done by the browser, not by AICupid | Per the browser vendor | Per the browser vendor. AICupid never receives audio, only the text |
| **Cloudflare** (only when the demo laptop is reached through `cloudflared`) | Encrypted traffic passing through | HTTPS so phones can use the mic | Cloudflare's network | Per Cloudflare's terms |
| **Vercel** (the public link) | A scripted public demo (10 Dec): pairs, details and practices in the function's memory only, never on disk, and no AI calls | A public page for judges | The serverless function's memory | Until Vercel stops that copy of the function, or the pair's normal expiry, whichever comes first |

Not used: Gemini or any other Google AI (the server refuses to start live with a Gemini key), analytics, ads and tracking.

## The app tells people

- The details screen: "Details switched on are sent to Anthropic's Claude AI (a US company) to shape the practice replies."
- The pair screen: who handles the details, that private details are never sent, and that everything is deleted when the pair closes.
- Practice setup: the browser's speech service (Google's, in Chrome) turns speech into text; the text goes to Anthropic; AICupid keeps no audio.

## How to check it

- `npm test`: deletion, idle clearing, secure delete, consent checkpoints, and the canaries (a private and an unshared detail never reach the AI).
- `npm run db:inspect -- <pairId> --sweep-at +73h --find "<a detail>"`: rows per table before and after the sweep, then a search of the raw database file for that detail.
