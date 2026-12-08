# Planning brief (original)

Kept for context. Where this brief and `.kiro/specs/live-date/` differ, the spec wins: since this brief, the team decided practice is voice only (no text chat) and the partner is shown as the match's chosen realistic stand-in face.

**Pitch:** AICupid lets single Singaporeans (21 to 35) rehearse a confirmed first date with an AI built only from what their match chose to share, then coaches them against what that match said matters. Launch group: FirstDate pilot users (public officers). Unlike DatingX, it never builds a persona from a profile uploaded without the match agreeing.

**Flow (six steps):**
1. Match card (mock FirstDate-style card).
2. Consent from both sides: each person chooses what to share (interests, values, conversation preferences, topics to avoid, dietary or cultural needs); nothing taken from elsewhere.
3. Practice chat (now: voice-only live date) with a partner built from the match's shared details, always labelled "Simulation, not your match".
4. Match-aligned coaching after each session: scores the chat against the match's stated preferences and off-limits topics, plus talk balance and questions asked; quotes the match's preferences next to the user's chat.
5. Date-ready brief: talking points plus real, independent local date spots that fit both people. Sources: a hand-curated SG Culture Pass list; Google Places for cafes/restaurants (with Google attribution); OneMap and data.gov.sg for hawker centres, parks, museums. Independent rule: one or two outlets in Singapore, not a franchise; count outlets via Google Places, exclude known chains, let users flag mistakes. The AI only picks from fetched places (never invents).
6. Deletion: the match's shared details are deleted when the 72-hour window ends.

**Feature trio:** (1, Hero, never cut) consented practice partner; (2) match-aligned coach; (3) date-ready brief.

**Trust and safety (must be visible):** mutual opt-in; purpose limitation and 72-hour deletion (PDPA); no impersonation, always labelled simulation; no romantic or sexual role-play (partner declines); anti-dependency limits (practice sessions capped per match, e.g. 3, and every session points to the real date); demo uses sample data only, never real FirstDate users.

**Kill test:** partner stays in character using only 5 to 8 consented details; coach correctly flags a chat that breaks the match's stated preferences.

**Cut order if short of time:** drop live Google Places first (keep curated list), then trim coach metrics to preference matching and talk balance. Never cut the Hero, the consent screen, deletion, or a clean UI on the demo screens.

**Evidence plan (not code):** interviews with 5 to 10 SIT singles, and a before/after confidence test with about 10 people over three sessions.

**Style A · Afterglow:** Apple-website feel, dark, lilac. See `docs/design/README.md`.

**Submission:** Thu 10 Dec 2026, 11:00 SGT.
