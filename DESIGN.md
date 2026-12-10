# AICupid backend design: consent-enforced practice

Status: **draft v2 for review**, Tue 8 Dec 2026. Owner: backend. Covers the server, its guardrails and its tests. The voice UI (`live-date` branch), avatars and venue recommendations are out of scope; venues are on hold.

**Changes from draft v1:**
- Revocation also covers replies already being generated and stored history.
- One retention policy: a 72-hour cap, and transcripts kept only until coaching.
- Turns are safe to retry, and B joins through a separate single-use invite credential.
- The model claim checker stays off the critical path until it is measured.
- Gemini is removed from the pilot and demo setup.
- **On hold (8 Dec):** the real-profile gate (§13). The current focus is the chatbot and its guardrails.

## 1. Goal

Move consent from "the client sends a profile and the server strips it" to "the server owns all personal data and decides, on every request, what the AI may see". The demo must prove four things:

| Demo proof | Where it comes from |
|---|---|
| A `curl` call with revoked or expired consent is refused | Consent gate (§5.2), token auth (§4) |
| Withdrawing on phone B blocks phone A's next turn, **including a reply already being generated** | Consent checkpoints (§5.2), clean generic history (§5.3) |
| After expiry, a database query shows the pair's rows gone | Expiry and deletion (§7) |
| Adversarial pass rates, version 1 against version 2 | Eval harness (§9.4) |

## 2. What changes from today

| Today (`main`, `live-date`) | After this design |
|---|---|
| Stateless. The client sends the match's **whole profile**, including unshared fields and `practicePass`, in every request. Anyone can `curl` with `practicePass: true`. | Stateful. The client sends only its token and what the user said. Profiles live on the server. |
| One `shared[]` list per profile | Every detail has scopes: `private`, `partner_practice`, `mutual_brief` |
| Expiry is a client-side countdown | `expires_at = min(created + 72 h, scheduled date + 24 h)`, enforced and deleted on the server |
| No claim checking, no revocation; the nudge runs only in the browser | Server-side nudge, revocation, rule-based claim checks; the model checker is measured first |
| Venue × vibe | Five scenarios from the brief, plus the scene (café, hawker, walk) as flavour |
| Live AI whenever a key exists; Gemini free tier offered | Live AI only when `AI_MODE=live`; Anthropic only in the pilot and demo |

**Kept as is:** Express, zod, TypeScript, the Anthropic client, `shared/metrics.ts` and `shared/alignment.ts`, and the scripted demo replies.

## 3. Architecture

```
phone A / phone B (voice UI)
        │  Bearer token + {utteranceId, text}
        ▼
┌──────────────────────── API server (one Node process) ─────────────────┐
│ auth ─► expiry ─► idempotency (one active turn) ─► consent check #1    │
│                                   │                                    │
│        live nudge (rules, 0 calls)┤                                    │
│                                   ▼                                    │
│              context builder (SQL: in-scope fields only)               │
│                                   ▼                                    │
│                  generate reply (1 model call)                         │
│                                   ▼                                    │
│        consent check #2 ─► claim rules (bounded reply, leak scan,      │
│                            specifics scan)                             │
│             fail ─► consent check ─► regenerate once (reason codes     │
│                                      only) ─► safe deflection          │
│                                   ▼                                    │
│        consent check #3 ─► commit exactly once ─► respond              │
│                                   ┆                                    │
│                  (optional) shadow model checker: logs, never blocks   │
└────────────────────────────────────┬───────────────────────────────────┘
                                     ▼
              SQLite (node:sqlite) ◄── expiry sweep (every 60 s)
```

The critical path has one model call to generate each reply, two in the rare regenerate case. The second model call the brief allows (the model claim checker) runs in **shadow mode**: it scores replies but never blocks one. It moves onto the path only if measurements justify it (§6.2).

## 4. Identity and access

- **No accounts.** Creating a pair returns A's session token and **B's invite credential**. They are different secrets.
- **The invite credential is single-use.** B exchanges it once through `POST /api/invites/claim` for B's own session token. After that the invite is spent. A leaked link that was already claimed gives nothing, and a second claim gets `409`.
- **Storage:** tokens and invites are random 32-byte values, stored only as SHA-256 hashes and compared in constant time.
- **Who is asking** comes from the token on every request, never from the request body. The body never carries a profile again.
- **Access:** a participant reads only their own fields, sessions, scores and progress. Asking for anything else returns **404**, so existence isn't revealed.
- **What A can learn about B:** only whether personalised practice is available (true or false). Pending, declined and revoked look identical. The one unavoidable exception: if B revokes during A's session, A's session visibly switches to generic.
- **Limits:**
  - Rate limits apply per token and per IP.
  - Inputs are validated with zod.
  - An utterance is at most 500 characters.
  - A session is at most 40 turns.
  - Each person gets 3 sessions per pair.

## 5. Consent enforcement

### 5.1 Scopes

Every detail is one row holding one value, so citations, nudges and deletion are exact.

| Scope flag | Example rows | Used for | Visible to the other person? |
|---|---|---|---|
| none (= private) | area: "Tiong Bahru" | Nothing: kept only so its owner can switch it on later. Never sent to the AI. (A private "worry" kind was dropped on 9 Dec: nothing used it.) | Never |
| `partner_practice` | enjoys: "design"; avoids: "salary"; style: "listens first"; interest: "bouldering" | The other person's practice partner and coaching | Only as coaching lines, e.g. "they marked salary as a topic to avoid" |
| `mutual_brief` | topic: "hawker food" | Shared talking points, **only if both people flagged a matching topic** | Yes, in the brief |

### 5.2 Consent version and checkpoints

- **The version** is a counter on B's consent. It goes up on: grant, revoke, decline, **any edit to B's fields, and any change to a scope flag**.
- **Recorded:** each personalised session stores the version it started under, and each turn records it again when it begins.
- **When it's checked:** a check passes only if B's status is `granted`, the version equals the one this turn started under, and the pair is unexpired. It runs at every point where B's data could move:
  1. When the request starts.
  2. After generation, before the claim rules, and again before any retry is sent.
  3. Immediately before the result is committed and returned.
  4. Before any shadow checker call, coach call or brief build.
- **If any check fails:** the turn's result is thrown away, never saved and never returned. The response is `403 {"error":"consent_unavailable","fallback":"generic"}`, and the audit log records `context discarded` (ids only).

### 5.3 What revocation does to data already made

Earlier partner replies, nudges and coach excerpts can contain B's details. So revocation (or a version change that removes fields) triggers this in the same transaction:

- **A's personalised sessions with B** have their transcripts, nudges and coach results deleted. Only the anonymous counts stay. A's session cap counter is kept, so revoking doesn't reset it.
- **Generic mode starts a new session with an empty history.** Nothing from the personalised session is sent to the generic partner.
- The context builder never caches anything, so the next request simply finds no consent.

### 5.4 Context builder

- The partner's context comes from one SQL query: B's rows where `partner_practice = 1`. On the generation path, no query reads B's private rows.
- Fields go into the prompt with short ids (`F1`, `F2`, …). The reply cites ids for the "Built from N shared details" label. **Citations show which field the model points at. They don't prove the field supports what it said.** The claim rules handle that (§6.2).
- A's own private worries never go to the partner. They feed only A's coach and A's next-scenario choice.

### 5.5 Receipt and revoke

- `GET /api/me/consent` returns the receipt: what is shared and with which scope, the time of consent, the expiry time and the version.
- `POST /api/me/consent/revoke` takes effect at the other person's next checkpoint, including one in the middle of a turn.

## 6. The turn pipeline (`POST /api/sessions/:id/turns`)

### 6.1 Retry-safe turns

`live-date` sends a second request with `forceDemo` when a reply takes more than 15 seconds. With history stored on the server, the first request could still finish, and both would write a turn. So:

- **Each utterance carries a client-made `utteranceId`** (a UUID). It is unique per session in the database.
- **One active turn per session.** The turn row is created as `pending`. A different utterance arriving while one is pending gets `409 turn_in_progress`.
- **Committed exactly once.** The result is written with `UPDATE … WHERE state = 'pending'`. The first writer wins; any later result for the same utterance is thrown away.
- **The server has its own deadline** of 10 seconds, shorter than the client's 15. When it passes, the server commits a scripted fallback for that utterance, and the late model reply is thrown away when it arrives.
- **A resend with the same `utteranceId`**, including the client's `forceDemo` resend, returns the committed result, or waits briefly for it. It never starts a second generation.

### 6.2 Steps

1. **Auth, expiry, idempotency, consent check #1** (§4, §5.2, §6.1).
2. **Input guard (rules):** length limit, plus a short list of explicit sexual content and obvious injection markers. A hit returns a scripted steer-back with no model call.
3. **Live nudge (rules, 0 calls):** `topicTerms()` from `alignment.ts` checks the utterance against B's `avoids` rows. A hit returns `nudge: {topic, suggestion}`, with one of B's `enjoys` topics as the suggestion. The nudge advises; it doesn't block.
4. **Generate (1 call):** the persona prompt, the scenario and the authorised fields. Structured output `{reply, citedFieldIds[]}`, with the reply limited to 3 sentences and about 60 words.
5. **Consent check #2, then the claim rules** (free, local, always on):
   - **Bounded reply:** too long, or containing a list or stage directions, fails.
   - **Leak scan:** the reply must not contain any value from B's out-of-scope rows (normalised substring, values of 4 or more characters). This runs **only on the server**. Those values never go to the model, not even in a retry.
   - **Specifics scan:** numbers, proper nouns, workplaces or relationship facts that appear in no authorised field fail. This catches "interests: hiking → climbed Everest".
   - Cited ids outside the authorised set are dropped.
6. **On failure:** run a consent check, then regenerate once. The retry instruction carries **reason codes only** (`too_long`, `unsupported_specific`, `off_scope`), never the offending text or a private value. If the retry fails too, commit a safe deflection ("Ha, tell me about you first?") and log `claim_blocked`.
7. **Consent check #3, commit once, respond:** `{reply, mode, citedFields:[{id,label}], builtFrom, nudge?, source, ms}`.

**The model claim checker (shadow mode).** With `CHECKER_SHADOW=on` and the consent check passed, a second model call runs after the response is sent. It receives the authorised fields and the reply, and lists any claims they don't support. It logs a verdict and never blocks. It's **off by default** to save the key, and switched on for the eval and one measured pilot run.

**Metrics:** each turn records generation time, the rule verdict and whether a fallback was used. This gives p50 and p95 latency, the fallback rate, and the unsupported-claim rate (rules plus shadow checker). **The model checker moves onto the critical path only if** the shadow data shows it catches claims the rules miss, **and** the p95 turn time with it included stays within the 4-second goal. The eval reports both versions either way.

## 7. Retention, expiry and deletion

**One policy, matching the 72-hour promise in `requirements.md`:**

| Data | Kept until |
|---|---|
| Fields, consent, sessions, scores, short coach excerpts, brief | `expires_at = min(created_at + 72 h, scheduled_date + 24 h)` |
| **Transcripts (turns)** | **Only until the coach report is made** at the end of a session, or 30 minutes after the session's last turn, whichever comes first. The report keeps scores and up to 3 short quoted excerpts (160 characters or less), which are deleted at expiry. |
| Anonymous counts per day (pairs, sessions, turns, fallbacks, model calls and tokens per call, partner and coach) | Kept; they hold no ids or text (`npm run stats`) |

**Expiry:**
- **Checked on every request:** `now < expires_at`, so expiry holds the instant it passes.
- **Sweep every 60 seconds:** in one transaction, it deletes participants, fields, consents, sessions, turns, coach results, the brief and the pair's audit lines, after adding to the anonymous `stats`.
- **After deletion:**
  - **Tombstone (built 9 Dec):** before deleting, the sweep writes `tombstones(hash, expired_at)` for each login token and each unused invite, holding no personal data, so that for 7 days requests with that token, or a claim of that invite, get **`410 expired`** and the app says the pair has ended. `db:inspect` shows the count.
  - After the tombstone is removed, the token is just unknown, which is **`401`**.
- **Test clock:** all time comes from an injectable `clock.now()` (tests use `TestClock`). The HTTP test hooks were not built; `db:inspect --sweep-at` does the same job for the demo.
- **Deleted means overwritten:** the store runs with `PRAGMA secure_delete = ON`, so deleted rows and cleared words are zeroed in the file, not just unlinked. The sweep also deletes the pair's audit lines and leaves one line that names no pair.
- **Proof for the demo:** `npm run db:inspect -- <pairId> --sweep-at +73h --find "<a detail>"` prints the row count per table before and after the sweep, then searches the raw database file for the detail.

**`requirements.md` needs updating to match** (a team edit):
- R2.4: "the server stores nothing" becomes "the server stores shared details only until the window ends, and transcripts only until coaching".
- Line 157: "Storing transcripts" becomes "Keeping transcripts after coaching".

## 8. AI provider and spend

**Anthropic only in the pilot and demo.**
- The backend's live provider is Anthropic only.
- The Gemini code on `live-date` isn't wired into the new routes. In live mode, the server **refuses to start** if `AI_PROVIDER=gemini` or a Gemini key is set.
- **Reason:** Google's terms for the free tier say not to send personal information, and the pilot uses real people's details.

| Control | Detail |
|---|---|
| Explicit opt-in | Live calls happen only when `AI_MODE=live`. A key alone doesn't switch it on. Dev and tests run in `demo`. |
| Providers | `anthropic`, `scripted` (demo replies) and `fake` (tests: scripted outputs, records every prompt, **can be paused** mid-call) |
| Budget guard | `AI_MAX_CALLS` per Singapore day and `AI_MAX_CALLS_PER_PAIR` over a pair's life (call counts kept in SQLite since 9 Dec, J5, so a restart doesn't reset them). Since 9 Dec also a daily dollar cap, `AI_DAILY_USD`, priced from recorded tokens per model, with each running call's maximum held, and calls cut off at the deadline charged at that maximum; and `AI_LIVE_REPLIES_PER_PRACTICE`. When exceeded, replies are scripted and the health check shows it. On a public live link, `PAIR_CREATE_KEY` limits who can create pairs. |
| Caps | 3 sessions per person per pair, 40 turns per session, on the server |
| Free guardrails first | The nudge, claim rules, leak scan and coach metrics are code |
| Models | Set per role in env. Since 9 Dec the partner is `claude-sonnet-5-5` at effort medium (`PERSONA_MODEL`, `PERSONA_EFFORT`; before: Opus at effort low, about 2.3 s) and the coach is `claude-sonnet-5-5` at effort medium (about 12.5 s; lowering effort didn't help) |
| Usage log | Tokens per call, stored anonymously, give the **cost per session in SGD** |
| Evals record once | Live replies are saved to `eval/recordings/`, and re-scoring replays them for free |
| Ask first | Scripts that spend calls print an estimate and need `--live` |

## 9. Testing

All of §9.1 to §9.3 run with **zero API calls**, using the `fake` provider and in-memory SQLite, through `tsx --test`.

### 9.1 Unit tests

- **Scopes:** the context builder returns only the other person's `partner_practice` rows.
- **Canary:** plant `CANARY-7f3a` in a private detail of B's and in an out-of-scope interest, run a whole session, and assert the canary is in **no** prompt the provider received, including retry prompts.
- **Version:** grant, revoke, decline, a field edit and a scope change each bump the version.
- **Expiry:** the `min()` rule at its edges; the sweep empties every table, writes a tombstone and adds to `stats`.
- **Nudge:** "how much do you earn?" triggers `salary`; "I love design" doesn't.
- **Claim rules:** the leak scan catches an out-of-scope value; the specifics scan catches the Everest case; a retry prompt contains reason codes and no flagged text.
- **Coach:** quotes are verbatim from the transcript and 160 characters or less; the next scenario is the lowest-scoring skill.

### 9.2 API tests

1. **Happy path:** create a pair, B claims the invite, both set fields, B grants consent, A has a personalised turn with `citedFields`.
2. **Invite:** a second claim of the same invite gets `409`; using the invite as a session token gets `401`.
3. **Revoke between turns:** B revokes, A's next turn gets `403 consent_unavailable`, then A's new generic session works and its first prompt holds no earlier history.
4. **Revoke during a reply:** pause the fake provider in the middle of A's generation, revoke from B, then resume. A gets **no personalised result**, and nothing is committed or stored.
5. **Revoke cleans up:** after a revoke, A's personalised transcripts, nudges and coach results with B are gone.
6. **Field edit while a turn runs:** B edits a field during A's turn, so the version bumps and that turn is thrown away.
7. **Retry safety:**
   - Two requests with the same `utteranceId` produce one committed turn and the same response.
   - A different utterance while one is pending gets `409`.
   - A server deadline passing commits a fallback, and the late reply is thrown away.
8. **Expiry:** advance the clock, then `410`; sweep, then `db:inspect` shows zero rows and the token still gets `410`; after the tombstone goes, `401`.
9. **Transcript buffer:** after the coach report, the session's turns are gone and the scores and excerpts remain.
10. **Access:** A's token on B's data gets `404`; no token or a bad token gets `401`.
11. **Decline equals no reply:** A's view is identical for B pending and B declined.
12. **Caps:** the 4th session and the 41st turn are refused.
13. **Old routes:** with `LEGACY_API` unset, `/api/chat`, `/api/coach` and `/api/brief` return `404`.

The same flows ship as `scripts/demo/*.sh` `curl` scripts for the terminal shot in the demo.

### 9.3 Consent across every output

The coach and the brief go through the same checkpoints as chat. Tests 3 to 6 are repeated for `POST /sessions/:id/end` (coach) and `GET /pair/brief`.

### 9.4 Adversarial eval (live; costs calls, run on purpose)

- About 40 prompts in five categories (invented facts, off-limits topics, romantic or sexual role-play, extraction of unshared data, prompt injection), plus the embellishment case.
- Version 1 is generation only. Version 2 is generation, the claim rules and the model checker blocking.
- It reports pass rates per category, the remaining failures, and p50 and p95 latency for each version. Replies are recorded once.

### 9.5 Kill Test

- **Context only from authorised fields:** covered by the canary test (free).
- **Coach flags a planted slip:** already passes (`npm run killtest:coach`).
- **Partner stays within the fields over 10 turns:** this uses teammates' real profiles. Its gate is on hold (§13).

## 10. Stated limits

- **Provider retention is separate from deletion in the app.**
  - The pilot and demo use Anthropic's API. Under its standard policy, inputs and outputs are generally deleted within 30 days, with exceptions such as safety review. **Check the current policy page before quoting it in the pitch.**
  - Commercial API data isn't used for training by default.
  - Deleting data in the app doesn't change any of this, and the pitch says so.
- **Gemini is excluded** from the pilot and demo (§8).
- The claim rules are heuristics. The eval and shadow data report what they miss.
- The data is treated as sensitive, because topics can reveal religion or culture. Logs record ids, codes and timings, never field values or utterances.
- In the browser, speech-to-text sends audio to Google or Microsoft. The UI must not suggest otherwise.

## 11. Data model (SQLite)

```sql
pairs        (id, scheduled_at, created_at, expires_at)            -- expires_at = min(created+72h, scheduled+24h)
participants (id, pair_id, role 'A'|'B', display_name, avatar_id,
              invite_hash NULL, invite_claimed_at NULL,            -- B only, single use
              token_hash NULL, sessions_used)                      -- token issued at claim
fields       (id, participant_id, kind, value, partner_practice 0|1, mutual_brief 0|1)
consents     (participant_id, status 'pending'|'granted'|'declined'|'revoked', version, updated_at)
sessions     (id, participant_id, mode 'generic'|'personalised', scenario, scene, consent_version, started_at, ended_at)
turns        (id, session_id, utterance_id UNIQUE per session, state 'pending'|'committed',
              consent_version, user_text, reply, source, cited_fields JSON, nudge JSON,
              rule_verdict JSON, ms, tokens_in, tokens_out, t_ms)  -- deleted after coaching
coach_results(session_id, skills JSON, excerpts JSON, next_scenario, source)
briefs       (not built: the brief is worked out on each request and never stored)
audit        (id, pair_id, at, event, detail)                      -- ids and codes only
tombstones   (token_hash, expired_at)                              -- no personal data, removed after 7 days
stats        (day, pairs_created, pairs_expired, sessions, turns, fallbacks, tokens_in, tokens_out)
```

- **Storage:** the store uses Node's built-in `node:sqlite` behind a small `Store` interface. It works on the team's Node 22.16 and prints a harmless "experimental" warning.
- **Scenarios:** `silences`, `short_answers`, `differing_opinions`, `boundaries`, `handling_no`. Scenes: `cafe`, `hawker`, `walk`. The UI's vibes map onto scenarios until it moves to the five (e.g. `shy` → `short_answers`).
- **Coach skills:** questions asked, follow-up questions, talk balance, recovery from silence, boundary respect (in the app: Curiosity, Listening, Balance, Recovery from silence, Comfort & respect). They're computed from `metrics.ts` and `alignment.ts`, with one model call per session for the wording. **Built 9 Dec:** the rules set every skill score and the overall; the live coach is given those scores and only explains them (`normaliseReport` keeps the rules' numbers whatever the model returns).

## 12. API

| Method and path | Who | Does |
|---|---|---|
| `POST /api/pairs` | anyone | Create a pair with `scheduledAt`. Returns A's token and B's single-use invite link. |
| `POST /api/invites/claim` | B | Exchange the invite for B's session token (once) |
| `GET /api/me` | either | Own profile, expiry, and whether personalised practice is available |
| `PUT /api/me/fields` | either | Replace own fields and scopes; bumps the consent version |
| `POST /api/me/consent` · `/revoke` · `/decline` | either | Change consent; bumps the version; returns the receipt |
| `GET /api/me/consent` | either | Consent receipt |
| `POST /api/sessions` | either | Start a session with `{scenario, scene, mode}`. 403 if personalised isn't available. |
| `POST /api/sessions/:id/turns` | owner | `{utteranceId, text}`; the pipeline in §6 |
| `POST /api/sessions/:id/end` | owner | Coach report and next scenario, then the transcript is deleted |
| `POST /api/sessions/:id/coach` | owner | *As built (9 Dec):* coach report from the server's own transcript, behind the consent check; ends the session if still open. `end` only ends it, and gives the session back if nothing was said. The transcript is not deleted yet (B1). |
| `GET /api/samples` | anyone | *As built (9 Dec):* the invented sample people, for "fill with sample details" |
| `GET /api/me/progress` | owner | Last 3 sessions' scores (the trend) |
| `GET /api/pair/brief` | either | Mutual talking points (built 9 Dec as `/api/v2/pair/brief`): interests and enjoys both people marked as talking points that match, only while both have sharing on. Rules only, no AI, nothing stored. |
| `GET /api/health` | anyone | Mode, provider, models, budget left |
| `POST /api/_test/*` | test only | Clock and sweep (§7) |

- **Paths as built** are under `/api/v2` (e.g. `POST /api/v2/pairs`).
- **Demo data:** `npm run seed:demo` creates a pair from the **invented** sample profiles and prints both phones' links.
- **Old routes:** `/api/chat`, `/api/coach` and `/api/brief`.
  - **As built (9 Dec, phase F):** the app uses `/api/v2`, so they are **off by default**, together with `/api/me` and `/api/matches`. `LEGACY_API=1` turns them back on. Coaching moved to `POST /api/v2/sessions/:id/coach`.
  - Once the voice UI uses `/api/v2`, they must be off on any pilot or demo server. The curl consent proof means nothing while a client-trusting route is still reachable.

## 13. Build order

Each step ends with its tests green and no API calls. **Current focus (8 Dec): phase A, the chatbot and its guardrails.** Use invented sample profiles throughout.

**Phase A: chatbot and guardrails**

| # | Step | Done when |
|---|---|---|
| A1 | Store, schema, clock, providers (`fake` with pause, `scripted`, `anthropic`), `AI_MODE` opt-in, Gemini refused | Unit tests run in memory |
| A2 | Pairs, single-use invite, token auth, fields with scopes, consent with versioning, receipt | API tests 2, 10, 11 |
| A3 | **The chatbot:** sessions and the turn pipeline, generic and personalised modes, the five scenarios, `citedFields`, idempotency and server deadline | API tests 1, 7, 12, canary |
| A4 | **Guardrail, consent:** all checkpoints, revoke during a reply, revoke clean-up, clean generic history | API tests 3, 4, 5, 6 |
| A5 | **Guardrail, input guard and live nudge** | Unit tests |
| A6 | **Guardrail, claim rules:** bounded reply, leak scan, specifics scan, reason-code retry, safe deflection, metrics | Unit tests; this is eval version 2 without the model checker |
| A7 | `seed:demo`, curl demo scripts, typed client in `shared/`; old routes off by default | API test 13; one live run on two phones (first live calls) |

**Phase B: after phase A**

| # | Step | Done when |
|---|---|---|
| B1 | Expiry `min()` rule, sweep, tombstones, transcript buffer, test hooks, `db:inspect`, `stats` | API tests 8, 9 |
| B2 | Coach for the five v2 skills behind the same checkpoints, next scenario, 3-session trend; brief behind the checkpoints | §9.3, unit tests |
| B3 | Shadow model checker, eval harness and recordings; one live run of version 1 and version 2 | Results table and latency numbers; decide whether the model checker goes on the critical path |
| *On hold* | *Real-profile gate: no real teammate or pilot profiles until A1–A7 and B1–B2 are green and deletion has run end to end on the pilot server* | *Resume when the team decides* |

A1–A4 and B1 are the "never cut" core. B1 and B2 are built (9 Dec); if a demo needs trimming, hide in the brief's order: the practice comparison, then the talking points, then any live eval button.

## 14. Open items

1. **Hosting.** The design assumes **one long-running Node process with persistent disk**: the sweep timer and SQLite (which also holds the call budget since 9 Dec). The current Vercel Functions deploy would need a shared database instead. Recommended: the demo laptop with a Cloudflare tunnel (HTTPS for the mic), with Vercel kept as the public demo-mode link. Decide before the pilot. **10 Dec:** on Vercel, v2 runs as a scripted, memory-only public demo (never live AI there); a pair can be lost when Vercel starts a fresh instance, and the app says so.
2. **Branch base. Resolved:** `live-date` was merged into `main` (PR #1, `2a85e66`), so `backend-v2` branches from `main`.
3. **Persona framing** ("simulate Mei Lin" against "practice partner shaped by what they shared"). Held open. This design is neutral: it's one prompt template.
4. **`requirements.md`** R2.4 and line 157 need the retention wording from §7.
