# HackRift 2026: AR First-Date Rehearsal Coach (working title)

Practise a first date before it happens. The app builds an AI persona of your match from what they wrote on their dating profile (prompts, answers, personality questions), puts it in an AR avatar you can talk to by voice, and coaches you on how the rehearsal went.

Planned as an add-on for **FirstDate** first, and for any dating app with verified profiles later.

## How it works (planned)

1. **Import.** Pull the match's profile answers, prompts and personality-question results. For the hackathon this is a mocked FirstDate-style import, and the demo says so.
2. **Persona.** An LLM builds a persona grounded only in what the match wrote. Nothing is scraped or invented.
3. **Rehearse.** You talk by voice to an AR avatar of the match, built from their profile photos.
4. **Coach.** After the session you get feedback on how the conversation went, and what to try on the real date.

## Design rules (proposed, to confirm as a team)

- The match's face and persona are used **only if the match opted in** ("let my matches practise with me"). Otherwise the avatar is generic.
- The persona uses only what the match entered on their profile.
- The avatar is always labelled as a practice persona and never claims to be the real person.
- The demo uses **our own team's photos and profiles**, never real users' data.
- API keys live in `.env`, which is never committed.

## Hackathon

- **HackRift 2026**, SITech Developers Club (SIT), Mon 7 to Fri 11 Dec 2026
- **Submission: Thu 10 Dec 09:00** (team target: Wed 23:30)
- Finals: Fri 11 Dec
- Rubric: Problem & Impact 25 · Prototype & Technical Execution 25 · Solution & Innovation 20 · Feasibility & Future Potential 15 · Demo & Pitch 15
- Must have meaningful AI functionality and evidence of impact (testing, feedback or simulation)

## Status

- [x] Idea locked (Mon 7 Dec)
- [ ] Spec: `docs/requirements.md`, `docs/design.md`, `docs/tasks.md`
- [ ] Tech stack and roles
- [ ] Kill Test (Tue 10:00)
- [ ] Walking skeleton (Tue 13:00)
- [ ] Hero working end to end (Tue 23:30)
- [ ] User testing with real people (Wed 10:00–13:00)
- [ ] Feature freeze and video (Wed 21:00)
- [ ] Submitted (Wed 23:30)
