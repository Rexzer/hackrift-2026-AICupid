# AICupid evidence round (J1)

**Status: not run yet.** Fill this in during and after the round. Write down only what happened: if a number is weak, the pitch says so. Judges ask "how many people, and what were the numbers?" (open-items §1a).

## What we ran

| | |
|---|---|
| Date and time (SGT) | _to fill_ |
| People who practised | _n_ (team members and outsiders counted separately) |
| Practices per person | _e.g. one generic, then one personalised, same scenario_ |
| Scenario(s) | _e.g. short answers_ |
| Where | _host URL, phones or laptops, quiet room or not_ |
| AI calls used | from the health check's `budgetLeft` before and after, or `npm run stats` |

Order matters: if everyone does generic first, the second practice may score higher just from practice. Split people into two equal groups: one does generic first, the other personalised first (the Idea Brief's counterbalanced test). Use the same scenario for both practices. The number of people must be even.

## Ratings after each practice (the gate's measure)

Right after **each** practice, before the coach report, each person rates 1 to 5 on paper or a form. After both practices, ask which one they preferred. Count boundary slips yourself: lines where the person raised a topic the other side marked "would rather not discuss" (the report's preference check lists them).

| Person | Group (G first / P first) | Generic: confidence | Generic: usefulness | Generic: feedback relevance | Personalised: confidence | Personalised: usefulness | Personalised: feedback relevance | Preferred (G / P) | Boundary slips (G / P) |
|---|---|---|---|---|---|---|---|---|---|
| P1 | | | | | | | | | |
| P2 | | | | | | | | | |

- **Confidence:** "How confident do you feel about this specific date now?"
- **Usefulness:** "How useful was this practice for preparing to meet this person?"
- **Feedback relevance:** "How relevant was the coach's feedback to this date?"

## Gate check (Idea Brief §3, decided before the results)

Personalisation stays only if all three hold. Fill in the measured value even when it falls short.

| Criterion | Threshold | Measured | Pass? |
|---|---|---|---|
| Added value | Personalised usefulness at least 1.0 point higher on average than generic, **and** at least 70% prefer personalised | mean P − mean G = _; prefer P = _ of _ (_%) | |
| Match-side willingness | At least 50% of interviewees would share preferences and boundaries (interview Q5) | _ of _ (_%) | |
| Coach accuracy | Two teammates each score 3 transcripts on the five skills and the scenario verdict; the coach agrees with both on at least 2 of 3 | _ of 3 | |

The Gate 2 time in the brief (Wed 9 Dec, 17:30) has passed. Record when the round actually ran, and say so on stage.

## The numbers

Paste the table from `npm run evidence -- --since <start of the round>`. Run it **before the pairs expire**: the expiry sweep deletes the sessions, and these numbers with them. **Never run `npm run db:inspect -- … --sweep-at +73h` on the live database before this:** it deletes every pair in that file. Point `V2_DB_PATH` at a copy for that demo.

These are the rules' skill scores, a secondary measure. The gate uses the ratings above.

_paste here_

Scores are set by the rules, not the AI, so generic and personalised are scored the same way. With under about 5 practices per mode, say the sample is small.

## Interviews

About 5, a few minutes each, right after the second practice. No names: use P1, P2, … Ask the same questions each time:

1. Did the personalised partner feel more like a real first date than the generic one? Why?
2. Which practice would you rather do the night before a real date?
3. Was anything uncomfortable or off-putting (the voice, the avatar, the coach, the consent steps)?
4. Did the coach report tell you something you'll actually use? What?
5. Would you share your details with a match so they could practise with you? What would stop you?

| Person | Q1 | Q2 | Q3 | Q4 | Q5 |
|---|---|---|---|---|---|
| P1 | | | | | |

## What it shows, and what it doesn't

_Two or three plain sentences, written after the round. Include anything that went wrong._
