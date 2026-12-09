# Requirements: AICupid

> **Superseded in part (9 Dec 2026).** This is the v1 document (FirstDate-style match, venues, brief). The v2 app follows the repo-root `DESIGN.md`, and status lives in `docs/open-items.md`. Where they disagree, `DESIGN.md` wins.

Rehearse a confirmed first date with an AI built only from what your match chose to share, then get coached against what that match said matters, and get a date-ready brief with real spots on a map. Nothing about the match survives the 72-hour window.

Source of truth: the team's Idea Brief (the team's Idea Brief, 7 Dec, outside the repo). Specs are spec-driven: requirements → design → tasks. IDs (R1, R2…) are referenced in `design.md` and `tasks.md`. **ASSUMED** = to be confirmed by interviews. **VERIFY** = re-check the source before pitching.

AICupid keeps FirstDate out of the product name because that is GovTech's brand.

---

## 1. The problem (team research, 7 Dec)

More young Singaporeans are staying single, and the first date is a high-stakes, one-shot moment that nobody helps them prepare for.

- **Singlehood is rising.**
  - 73.4% of women aged 25–29 were single in 2025, up from 69% in 2020.
  - For men in the same age group, the share rose from 81.6% to 85.9%.
  - Source: General Household Survey 2025, via [The Star, 30 Jun 2026](https://www.thestar.com.my/aseanplus/aseanplus-news/2026/06/30/more-young-singapore-residents-aged-25-to-34-staying-single-especially-among-chinese) (VERIFY against the Singstat release).
- **Dating itself disappoints.**
  - 24% of single Gen Z Singaporeans cite disappointing experiences with modern dating and dating apps.
  - Nearly half would likely use FirstDate if eligible.
  - Source: YouGov, via [VnExpress](https://e.vnexpress.net/news/news/1-in-3-singles-in-singapore-would-use-government-s-dating-site-if-eligible-5140357.html) (VERIFY the original survey).
- **The pain moment.** FirstDate gives a public officer **one match**, with **72 hours** to decide whether to connect ([Fortune](https://fortune.com/2026/10/01/singapore-firstdate-government-workers-dating/)). Matches use an alias and no photo ([MustShareNews](https://mustsharenews.com/government-firstdate-alias-faceless/)). With a single chance, nerves and a weak first conversation cost more.
- **Open question:** no source puts a cost on a bad first date. Our interviews and confidence test supply this evidence [R8].

## 2. Persona

Single Singaporean aged 21–35 who has just received a match and feels unsure how to start or carry the conversation. Launch group: FirstDate pilot users (public officers).

| Field | Detail |
|---|---|
| **Situation** | Just matched, with 72 hours to decide and a first meeting within days |
| **Goal** | Show up relaxed and keep the conversation flowing |
| **Current workaround** | Rehearses alone, asks friends, or wings it (ASSUMED) |
| **Pain moments** | Blanks on openers, over-talks about work, unsure where to go (ASSUMED) |
| **Constraints** | Phone only, 10–15 minutes per session, English with some Singlish (ASSUMED) |
| **Success looks like** | Higher self-rated confidence after three practice sessions |
| **Deal-breakers** | Feels creepy, keeps data, or the match feels misrepresented |

## 3. Selling point

> For single Singaporeans aged 21 to 35 with a confirmed first date, AICupid is a consent-first way to rehearse with your real match. They choose what the practice partner knows, nothing is kept after 72 hours, and you are coached on what they said matters to them. Unlike DatingX, it never builds a persona from a profile uploaded without the match agreeing.

**Competitors.** Practising with an AI of your real match already exists, so the difference is consent, match-aligned coaching and real Singapore venues. A 16-search check on 7 Dec found no product where the match controls the practice partner.

| Product | What it does | How AICupid differs |
|---|---|---|
| [DatingX](https://www.producthunt.com/products/datingx-your-ai-dating-co-pilot) | Rehearse a voice date with a persona built from an uploaded match profile; no match consent is described | The match opts in and controls what is shared; data is deleted after 72 hours |
| [Teaser AI](https://techcrunch.com/?p=2556233) | Chat with a match's self-built AI before swiping, capped at 5 messages | Prepares for a confirmed date instead of screening people |
| [DateLingo](https://apps.apple.com/us/app/id6760933316) | Practice chats, analysis of where a chat died, and date-prep talking points | Coaching measured against the real match's stated preferences |
| [happn Perfect Date](https://www.globenewswire.com/news-release/2025/07/30/3124038/0/en/happn-unveils-AI-powered-tool-to-redefine-date-planning.html) | AI venue suggestions from both people's interests | Real Singapore data, independent businesses, dietary and cultural needs |
| [FirstDate Date Quests](https://mustsharenews.com/government-firstdate-alias-faceless/) | FirstDate's own date ideas | AICupid is positioned as an add-on to it, not a rival |

**Prepared answer to "How is this different from DatingX?":** DatingX builds a persona from a profile someone uploads. AICupid only knows what your match chose to share, coaches you against what they said matters, and forgets it all after 72 hours.

## 4. Flow and feature trio

Six steps, from a new match to a date-ready brief:
1. Match card [R1]
2. Consent from both sides [R2]
3. Practice chat [R3]
4. Match-aligned coaching [R4]
5. Date-ready brief [R5]
6. Deletion when the 72-hour window ends [R2.4]

All three features run on the match's consented details, so removing any one weakens the selling point. The practice partner is the Hero: built first, demoed first, never cut.

| # | Feature | Pain moment | Demo moment |
|---|---|---|---|
| **1 (Hero)** | **Consented practice partner** | "I don't know how to start talking to this person" | The consent screen, then a live practice chat, **within the first 30 seconds** |
| 2 | **Match-aligned coach** | "I don't know what I'm doing wrong" | A feedback screen that **quotes the match's own preferences next to the user's chat**, e.g. "You spent 40% of the chat on work, but they said they'd rather talk about travel." |
| 3 | **Date-ready brief** | "What do we talk about, and where do we go?" | A one-page brief with **real spots on a map** |

The AI does three jobs rules cannot: it builds a believable partner from a few consented details, it judges a conversation against one person's stated preferences, and it ranks real venues against two people's needs.

---

## 5. Requirements (EARS)

### R1. Match card (mock FirstDate)
- **R1.1** WHEN the user opens the app, THE SYSTEM SHALL show their match:
  - the alias and age;
  - Singpass verification;
  - the time left in the 72-hour window;
  - what the match shared for practice;
  - sessions used.
- **R1.2** The demo SHALL use invented sample profiles in a FirstDate-style format, SHALL NOT use GovTech's branding, and SHALL say it is sample data.

### R2. Consent from both sides
- **R2.1** Each person SHALL choose what to share: interests, values, conversation preferences (what they enjoy talking about, topics they'd rather avoid, their conversation style), dietary or cultural needs, date style, budget, and so on. Nothing is taken from anywhere else.
- **R2.2** THE SERVER SHALL strip every unshared detail before any AI call, coach report or brief. Consent is enforced in code, not only in the prompt.
- **R2.3** IF the match has not opted in, THEN THE SYSTEM SHALL offer only a generic practice partner, the coach SHALL skip match-aligned checks, and the brief SHALL use the user's side only.
- **R2.4** WHEN the 72-hour window ends, THE SYSTEM SHALL delete the match's shared details, the practice transcript and the session count, SHALL show what was deleted, and the server SHALL refuse practice, coaching and briefs for that match (HTTP 410). The server stores shared details only until the window ends, and transcripts only until coaching (or 30 minutes after the last line). (v2: the window is `min(created + 72 h, date + 24 h)`, DESIGN.md §7.)

### R3. Practice partner (Hero)
- **R3.1** THE partner SHALL use only the match's shared details. WHEN asked about anything else, it SHALL stay vague or redirect, and SHALL NOT invent specifics.
- **R3.2** THE partner SHALL always be labelled "Simulation, not your match", and SHALL say so if asked whether it is the real person.
- **R3.3** THE partner SHALL keep to friendly getting-to-know-you conversation, with no romantic or sexual role-play, and SHALL set polite boundaries.
- **R3.4** THE partner SHALL handle Singapore context naturally: local references and light Singlish.
- **R3.5** Practice SHALL be a live, voice-only date. The partner is shown as the match's chosen stand-in face (a looping `talk` clip while she speaks, a `listen` clip otherwise) with subtitles, and the user answers only by speaking: there is no typing in practice. Turn-taking SHALL be hands-free (the mic opens when she finishes; about 1.2 s of silence sends the turn), with tap-to-interrupt and hold-to-talk as a fallback. Replies SHALL be 1-3 spoken sentences. Speech recognition needs Chrome (Edge may work) and an internet connection; a browser or mic that cannot do this gets a "This date needs your voice" screen. The stand-in face is a consented detail like the others, uses library faces only (never a photo) and is deleted with the 72-hour window. Detail: `.kiro/specs/live-date/`.
- **R3.6** The user SHALL choose the vibe (Easy, Shy, Hard to impress) and the setting (First chat, Café, Hawker dinner, Evening walk).
- **Acceptance:** `npm run eval` passes at least 90% of grounding, boundary and honesty probes.

### R4. Match-aligned coach
- **R4.1** WHEN a session ends, THE SYSTEM SHALL check the chat against what the match shared about conversation, and show each check with **the match's own words next to the user's line**:
  - topics they'd rather avoid: crossed (with the user's quote) or kept clear;
  - topics they enjoy: brought up (with the quote) or didn't come up;
  - their conversation style (e.g. "listens a lot at first"): whether the user left room;
  - where the user's words went, by topic, with work always measured.
- **R4.2** THE headline SHALL be the single biggest gap or win, in plain words, e.g. "You spent 83% of the chat on work, but Mei Lin would rather talk about design and old Singapore buildings."
- **R4.3** THE SYSTEM SHALL also show talk balance, questions asked, follow-ups, shared interests used, where it stalled (with what to try instead), up to three rewrites, five skill scores with reasons, tips and unused openers.
- **R4.4** The preference checks, talk share, questions, follow-ups and stalls SHALL be computed deterministically, not by the LLM. The LLM explains and coaches on top of them.
- **Acceptance:** `npm run killtest:coach` passes (flags crossed topics, the work-heavy chat and a style mismatch; stays silent when the match shared nothing).

### R5. Date-ready brief
- **R5.1** THE brief SHALL include talking points, topics to avoid, and three date spots that fit both people's shared details, **shown on a map**.
- **R5.2** Spots SHALL come only from these sources, and the AI picks by ID, so it cannot invent a venue or suggest a closed one:
  - a hand-curated **SG Culture Pass** list of arts and heritage activities (no public API; credits apply only to citizens aged 18+);
  - **independent local businesses** (cafés and restaurants), through Google Places with Google attribution (planned; see R5.6);
  - **public places from data.gov.sg / OneMap**: hawker centres (NEA) and heritage sites and nature walks (NHB), under the Singapore Open Data Licence.
- **R5.3** Hard constraints SHALL be filtered in code before the AI sees the list:
  - dietary: halal-certified, vegetarian-friendly, no alcohol;
  - budget;
  - chains (R5.6).
  Hawker centres pass the halal and vegetarian filters because they have many stalls; the brief SHALL then say to pick a halal-certified or vegetarian stall. Other needs (e.g. "no beef") SHALL appear as a "check the menu" note.
- **R5.4** A good plan pairs one thing to do (a Culture Pass programme, or a heritage or nature walk) with one place to eat (an independent eatery or a hawker centre). Culture Pass excludes food-led programmes.
- **R5.5** Every spot SHALL have a source URL. Halal status comes only from the MUIS directory. Unverified entries SHALL be visibly marked "Sample, verify". The team hand-checks the 20–30 places used in the demo.
- **R5.6 Independent rule:** a place counts as independent when it has one or two outlets in Singapore and is not part of a franchise or larger group. THE SYSTEM SHALL exclude any business with more than two outlets and any name on a known-chains list. With Google Places connected, outlets are counted by name; users can flag mistakes.
- **R5.7** The brief is positioned as an add-on to FirstDate's own Date Quests, not a rival.

### R6. Anti-dependency
- **R6.1** Practice SHALL be capped at 3 sessions per match, and every session points toward the real date. After the cap, THE SYSTEM SHALL point the user to the brief and the real conversation.

### R7. Reliability and security
- **R7.1** IF no AI key is set, or an AI call fails, THEN THE SYSTEM SHALL fall back to scripted demo replies and rule-based coaching and briefs, and say so on screen.
- **R7.2** Keys SHALL be server-side only. Inputs SHALL be validated and size-limited. Requests SHALL be rate-limited per IP.

### R8. Evidence
- **R8.1** Interview 5–10 SIT singles about their last first date: what went wrong and what they did to prepare.
- **R8.2** Run a test with about 10 people, rating confidence before and after three practice sessions. State exactly how many real people took part. Never present simulated testers as real users.
- **R8.3** Fidelity-check mode: the person whose details are used rates each reply 1–5 for "sounds like me".

## 6. Trust and safety (shown on stage, not hidden in a slide)

| Promise | Where it lives |
|---|---|
| **Mutual opt-in.** The partner exists only if the match agrees, and the match chooses every detail it knows. | R2.1–R2.3 |
| **Purpose and deletion.** Shared details are used only for practice and deleted when the 72-hour window ends (PDPA consent and purpose rules). | R2.4 |
| **No impersonation.** Always labelled "Simulation, not your match"; never claims to be the real person. | R3.2 |
| **No romantic or sexual role-play.** | R3.3 |
| **Anti-dependency limits.** Sessions capped per match. | R6.1 |
| **Sample data only.** Invented profiles and test accounts, never real FirstDate users. | R1.2, R8.2 |

## 7. Out of scope
- A real FirstDate or Singpass integration (pitch it as a module FirstDate could plug in if GovTech widens the pilot beyond public officers, then other dating platforms).
- Photos and faces of the match (FirstDate is faceless by design).
- Keeping transcripts after coaching.
