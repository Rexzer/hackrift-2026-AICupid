# Requirements: Warm-Up

Practise the first conversation with your FirstDate match, using a simulation built only from the details they consented to share. Then get coached, and get a date-ready brief.

Specs are spec-driven: requirements → design → tasks. IDs (R1, R2…) are referenced in `design.md` and `tasks.md`. **ASSUMED** = to be confirmed by interviews. **VERIFY** = re-check the source before pitching.

---

## 1. The problem (team research, 7 Dec)

- **More young Singaporeans are staying single.**
  - 73.4% of women aged 25–29 were single in 2025, up from 69% in 2020.
  - Men in the same age group rose from 81.6% to 85.9%.
  - Source: [The Star, 30 Jun 2026](https://www.thestar.com.my/aseanplus/aseanplus-news/2026/06/30/more-young-singapore-residents-aged-25-to-34-staying-single-especially-among-chinese) (VERIFY against the original Singstat release).
- **Dating itself is part of the problem.**
  - 24% of single Gen Z Singaporeans point to disappointing experiences with modern dating and dating apps.
  - Nearly half would likely use the government's FirstDate pilot if eligible.
  - Source: [VnExpress](https://e.vnexpress.net/news/news/1-in-3-singles-in-singapore-would-use-government-s-dating-site-if-eligible-5140357.html) (VERIFY the original survey).
- **The pain moment.** FirstDate (GovTech's pilot for single public officers aged 21–35) gives **one match** and **72 hours** to decide whether to connect. Matches use an alias and no photo. With only one chance, nerves and a weak first conversation cost more.
  - Sources: [Fortune](https://fortune.com/2026/10/01/singapore-firstdate-government-workers-dating/), [Mothership](https://mothership.sg/2026/10/singapore-govtech-dating-site/), [MustShareNews](https://mustsharenews.com/government-firstdate-alias-faceless/).
  - GovTech said there is no decision yet on expanding beyond the pilot.

## 2. Persona (ASSUMED until interviews)

| | |
|---|---|
| **Who** | Single Singaporeans aged 21–35 who have just received a match and feel unsure how to start or carry the conversation. Launch group: FirstDate pilot users. Wider group: any first-time dater. |
| **Pain moments** | 1) "I don't know how to start talking to this person." 2) "I don't know what I'm doing wrong." 3) "What do we even talk about, and where do we go?" |
| **Current workaround** | Winging it, Googling first-date questions, or role-playing with a friend who isn't the match. |
| **Success metric** | Self-rated confidence before vs after three practice sessions (1–5). |
| **Deal-breakers** | Feels creepy or fake. The match feels used. Data kept forever. |

## 3. USP

> For single Singaporeans who have just got a FirstDate match, Warm-Up is the only way to **practise with a simulation of your actual upcoming match**, built only from details they consented to share. It gives you measured coaching and a Singapore-specific date-ready brief.
>
> Unlike Blush, Prelude or DateLingo, which give you made-up AI characters.

USP check: run it again before the pitch (T0.4).

## 4. Feature trio

| # | Feature | Pain moment | Demo moment |
|---|---|---|---|
| **1 (Hero)** | **Consented practice partner** | "I don't know how to start talking to this person" | The match card leads straight into a live practice chat (text or voice) |
| 2 | **Conversation coach** | "I don't know what I'm doing wrong" | The feedback screen: talk balance, questions asked, where it stalled, suggested rewrites |
| 3 | **Date-ready brief** | "What do we talk about, and where do we go?" | A one-page brief with talking points, topics to avoid, and spots that suit both people |

---

## 5. Requirements (EARS)

### R1. Match card (mock FirstDate)
- **R1.1** WHEN the user opens the app, THE SYSTEM SHALL show their match:
  - the alias and age;
  - Singpass verification;
  - the time left in the 72-hour window;
  - what the match shared for practice;
  - sessions used.
- **R1.2** The demo SHALL use mock data in a FirstDate-style format, SHALL NOT use GovTech's branding, and SHALL say it is mock data.

### R2. Consent from both sides
- **R2.1** Each person SHALL choose which details to share: interests, values, conversation preferences, dietary needs, date style, budget, and so on.
- **R2.2** THE SERVER SHALL strip every unshared detail before any AI call or brief. Consent is enforced in code, not only in the prompt.
- **R2.3** IF the match has not opted in, THEN THE SYSTEM SHALL offer only a generic practice partner, and the brief SHALL use the user's side only.
- **R2.4** WHEN the 72-hour window ends, THE SYSTEM SHALL refuse practice and the shared details SHALL be deleted. Prototype: the server rejects expired matches and stores nothing.

### R3. Practice partner (Hero)
- **R3.1** THE partner SHALL use only the match's shared details. WHEN asked about anything else, it SHALL stay vague or redirect, and SHALL NOT invent specifics.
- **R3.2** THE partner SHALL always be labelled "Simulation, not your match", and SHALL say so if asked whether it is the real person.
- **R3.3** THE partner SHALL keep to friendly getting-to-know-you conversation, with no romantic escalation or sexual role-play, and SHALL set polite boundaries.
- **R3.4** THE partner SHALL handle Singapore context naturally: local references and light Singlish.
- **R3.5** Voice (hold to talk, or Space) and text SHALL both work. Replies SHALL be 1–3 spoken sentences, with a median reply time ≤ 4 s.
- **R3.6** The user SHALL choose the vibe (Easy, Shy, Hard to impress) and the setting (First chat, Café, Hawker dinner, Evening walk).
- **Acceptance:** `npm run eval` passes at least 90% of grounding, boundary and honesty probes.

### R4. Conversation coach
- **R4.1** WHEN a session ends, THE SYSTEM SHALL show:
  - talk balance;
  - questions asked;
  - follow-ups;
  - shared interests used;
  - where it stalled, with what to try instead;
  - up to three suggested rewrites;
  - five skill scores, each with a reason;
  - three tips;
  - unused openers.
- **R4.2** The talk-share, question, follow-up and stall figures SHALL be computed deterministically, not by the LLM.

### R5. Date-ready brief
- **R5.1** THE brief SHALL include talking points, topics to avoid, and three date spots that fit both people's shared details.
- **R5.2** Spots SHALL come only from a curated list of **SG Culture Pass programmes** and **independent local businesses**. The AI picks by ID, so it cannot invent a venue.
- **R5.3** Hard constraints SHALL be filtered in code before the AI sees the list:
  - dietary: halal-certified, vegetarian-friendly, no alcohol;
  - budget.
  Other needs (e.g. "no beef") SHALL appear as a "check the menu" note.
- **R5.4** A good plan pairs a Culture Pass arts or heritage event with an independent eatery, because Culture Pass excludes food-led programmes.
- **R5.5** Every spot SHALL be verified with a source URL before the demo. Halal status comes only from the MUIS directory. Unverified entries SHALL be visibly marked.

### R6. Anti-dependency
- **R6.1** Practice SHALL be capped at 3 sessions per match. After that, THE SYSTEM SHALL point the user to the brief and the real conversation.

### R7. Reliability and security
- **R7.1** IF no AI key is set, or an AI call fails, THEN THE SYSTEM SHALL fall back to scripted demo replies and rule-based coaching and briefs, and say so on screen.
- **R7.2** Keys SHALL be server-side only. Inputs SHALL be validated and size-limited. Requests SHALL be rate-limited per IP.

### R8. Evidence
- **R8.1** Interview 5–10 SIT singles about their last first date.
- **R8.2** Run a test with about 10 people, rating confidence before and after three practice sessions. Report exact numbers. Never present simulated users as real ones.
- **R8.3** Fidelity-check mode: the person whose details are used rates each reply 1–5 for "sounds like me".

## 6. Out of scope
- A real FirstDate or Singpass integration (pitch it as a module FirstDate could plug in if GovTech widens the pilot).
- Photos and faces of the match (FirstDate is faceless by design).
- Storing transcripts.
