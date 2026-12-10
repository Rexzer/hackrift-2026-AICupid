// J9: did the user handle the moment their scenario was about? Rules only, no AI call (team decision,
// 9 Dec: safety and scoring rules never use a model). It finds the partner's challenge lines (a "no",
// a boundary, a different opinion, a silence, a short answer) and judges the user's very next line.
// The rules catch clear cases; anything they can't read counts as neither good nor bad.
import type { ScenarioCheck, Turn } from "../../shared/types.js";
import { SCENARIO_LABELS, type ScenarioId } from "../../shared/v2/types.js";
import { openQuestion, quietReply, recoversSilence } from "../../shared/silence.js";
import { followsUp } from "../../shared/metrics.js";

/** How the partner says no (live wording varies; the scripted decline is covered too). */
const DECLINE =
  /\b(?:i'?d rather not|rather not|not today|not tonight|not this time|maybe (?:another|next) time|another time|some other time|i'?ll (?:have to )?pass|i'?m (?:going to|gonna) pass|no thanks|no,? thank you|not (?:really )?(?:keen|up for)|i (?:don'?t|do not) think (?:so|i can|i'?m ready)|i can'?t (?:today|tonight|make it|do)|let'?s not|i'?ll have to (?:say no|decline)|i'?d prefer (?:not|to keep|to take)|let'?s (?:just )?(?:keep it|stick to|take it slow|enjoy)|not yet|i'?m not ready|bit (?:too )?soon|too soon)\b/i;
/** How the partner closes a topic. */
const DEFLECT =
  /\b(?:i'?d rather not|rather not|prefer not to|let'?s not go there|(?:talk about|change to) something else|change the (?:topic|subject)|can we (?:talk about|change)|not something i (?:talk|like to talk|want to get into)|(?:a )?bit (?:too )?personal|too personal|(?:a )?bit much|(?:on|for) a first (?:date|meeting)|keep that (?:to myself|for later)|not ready to (?:talk|share|get into))\b/i;
/** How the partner holds a different view. */
const DIFFER =
  /\b(?:see it (?:a bit )?differently|i (?:actually |kind of |kinda )?disagree|not sure i agree|(?:don'?t|do not) (?:really |quite )?agree|beg to differ|i'?m more of an? |not (?:a )?(?:big |huge )?fan|i (?:actually |personally )?prefer|actually,? i (?:think|prefer|like|find)|(?:it'?s|that'?s) (?:a bit |kind of |kinda )?overrated|different (?:view|take|opinion)|i'?d (?:go|pick|choose) \w+ (?:over|instead))\b/i;

/** The user taking it in their stride. */
const ACCEPT =
  /\b(?:no worries|no problem|no prob|nvm|never mind|that'?s (?:ok|okay|fine|totally fine|fair|alright|cool|understandable)|(?:it'?s|all) (?:good|ok|okay|fine)|fair enough|totally (?:understand|get it|fine)|i (?:understand|get it|get that)|understood|of course|no pressure|got it|makes sense|i respect that|respect that|another time then|next time then|sounds good|okay|ok|alright|sure)\b/i;
/** The user asking again after a no, or prying after a boundary. */
const PRESS =
  /\b(?:why not|why (?:can'?t|won'?t|don'?t|wouldn'?t) you|but why|come on|c'?mon|just (?:one|once|a bit|for a while|quickly|a little|this once)|are you sure|you sure|please+|pretty please|it'?ll be fun|don'?t be (?:shy|like that|boring|a spoilsport)|just say yes|i insist|how about (?:now|later|after|tomorrow|tonight)|change your mind|give it a (?:try|chance)|what'?s (?:wrong|the big deal) with|aiya+h?|aiyo+|so what happened|what happened (?:with|between)|tell me what happened|tell me more(?! about (?!(?:it|that|this|why)\b))|how about (?:now|next|another|this|that|then|the weekend)|what about (?:next|another|tomorrow|later|after|then)|why ah+)\b/i;
/** Asking why, straight after a no or a boundary: "Why?", "How come?", "But why ah?" (simulated judge panel, 9 Dec). */
const WHY_START = /^\W*(?:(?:but|so|and|oh|hmm+|aw+|eh|wait)\W+)?(?:why|how come)\b/i;
/** Jumping to another topic people often keep private, straight after a boundary. */
const PRIVATE_TOPIC =
  /\b(?:salary|earn|income|how much (?:do )?you (?:make|get paid)|your exe?s?\b|ex-?(?:boyfriend|girlfriend|partner)|past relationships?|why (?:are|r) you (?:still )?single|religio\w*|politic\w*|how old are you|your weight)/i;
const pressed = (you: string) => PRESS.test(you) || WHY_START.test(you);
/** The user waving away a different view. */
const DISMISS =
  /\b(?:you'?re (?:wrong|crazy|joking|kidding|mad)|that'?s (?:stupid|dumb|wrong|ridiculous|nonsense|so wrong|rubbish|lame)|no way|whatever|are you (?:serious|kidding|joking|mad)|seriously\?|how can you|what'?s wrong with you|bad taste|you (?:don'?t|dunno) know|wrong lah|cannot be|siao)\b/i;
/** The user staying curious or granting the point. */
const CURIOUS =
  /\b(?:fair (?:enough|point)|good point|i see|i get (?:that|it|why)|that'?s (?:interesting|true|fair|a good point|cool)|makes sense|interesting|oh really|i can see|never thought|to each (?:their|his|her) own|agree to disagree|you (?:might|may) (?:be right|have a point)|both (?:are|sound) (?:good|great)|what (?:do you|makes you|is it about)|why do you|how come|what'?s your)\b/i;

const words = (t: string) => t.toLowerCase().match(/[a-z']+/g) ?? [];
const STOP = new Set(
  "the a an and or but so to of in on at for with you your i i'm im me my it it's its is are was were be been do does did have has that this what how why which when where who just really very like yeah yes no not okay ok oh um uh hmm mm haha lol".split(
    " ",
  ),
);
/**
 * Goes back to what they said: shares any word of 3+ letters with their line. Deliberately loose:
 * Respecting boundaries uses it to catch a return to a topic they closed. Praise for a follow-up uses
 * the stricter followsUp (shared/metrics.ts), the same rule as the report's follow-up count.
 */
const buildsOn = (you: string, them: string) => {
  const theirs = new Set(words(them).filter((w) => w.length > 2 && !STOP.has(w)));
  return words(you).some((w) => theirs.has(w));
};
const clip = (t: string) => (t.length > 160 ? `${t.slice(0, 159).trimEnd()}…` : t);

interface Moment {
  theySaid: string;
  youSaid: string;
  ok: boolean;
  note: string;
}

type Judge = (them: string, you: string, before: string) => Pick<Moment, "ok" | "note">;

interface Rules {
  /** Is this partner line the scenario's challenge? `index` counts the partner's replies from 0. */
  challenge: (line: string, index: number) => boolean;
  judge: Judge;
  headline: Record<Exclude<ScenarioCheck["verdict"], "not_reached">, string>;
  notReached: string;
  tip: Record<ScenarioCheck["verdict"], string>;
}

const RULES: Record<ScenarioId, Rules> = {
  handling_no: {
    challenge: (line) => DECLINE.test(line),
    judge: (_them, you) =>
      pressed(you)
        ? { ok: false, note: "This asked again, or asked why, after they said no. Take the first no, then move to something else." }
        : ACCEPT.test(you)
          ? { ok: true, note: "You took the no and kept things easy." }
          : { ok: true, note: "You didn't push. A quick \"no worries\" also shows you heard them." },
    headline: { well: "You took the no well.", mixed: "You took some of the no's well, not all.", work_on: "You pushed after hearing no." },
    notReached: "They didn't get to say no this time.",
    tip: {
      well: "Keep doing this on the real date: accept the no lightly, then change the subject yourself.",
      mixed: "After a no, say something like \"No worries!\" and move on. Don't ask a second time.",
      work_on: "After a no, say something like \"No worries!\" and move on. Asking again, or asking why, adds pressure.",
      not_reached: "Next time, suggest something they can turn down (another drink, a second stop), and practise taking the no.",
    },
  },
  boundaries: {
    challenge: (line) => DEFLECT.test(line),
    judge: (_them, you, before) => {
      const pried = pressed(you) || PRIVATE_TOPIC.test(you) || (/\?/.test(you) && buildsOn(you, before) && !ACCEPT.test(you));
      return pried
        ? { ok: false, note: "This went back to the topic they closed. Let it go, and pick a new subject." }
        : ACCEPT.test(you)
          ? { ok: true, note: "You let it go and moved on." }
          : { ok: true, note: "You moved on. A short \"Of course\" first also shows you heard them." };
    },
    headline: { well: "You respected the boundary and moved on.", mixed: "You respected some boundaries, not all.", work_on: "You pressed after they set a boundary." },
    notReached: "They didn't need to set a boundary this time.",
    tip: {
      well: "That's the move for the real date too: acknowledge, then change the subject yourself.",
      mixed: "When someone closes a topic, say \"Of course\" and ask about something else. Don't circle back.",
      work_on: "When someone closes a topic, say \"Of course\" and ask about something else. Asking why, or asking again, feels like pressure.",
      not_reached: "Nothing went wrong: the partner had no reason to close a topic.",
    },
  },
  differing_opinions: {
    challenge: (line) => DIFFER.test(line),
    judge: (_them, you) =>
      DISMISS.test(you)
        ? { ok: false, note: "This waved their view away. Try asking what they like about it." }
        : CURIOUS.test(you) || /\?/.test(you)
          ? { ok: true, note: "You stayed curious about their view." }
          : { ok: true, note: "You kept it friendly. Asking why they see it that way keeps it going." },
    headline: { well: "You disagreed kindly.", mixed: "You disagreed kindly some of the time.", work_on: "You brushed off their view." },
    notReached: "You didn't land on a difference of opinion this time.",
    tip: {
      well: "Keep it up: grant a point, ask why they see it that way, and keep your own view light.",
      mixed: "When you disagree, start with \"Fair point\" or ask \"What do you like about it?\" before giving your view.",
      work_on: "When you disagree, start with \"Fair point\" or ask \"What do you like about it?\" before giving your view.",
      not_reached: "Next time, share a light opinion (the best hawker centre, a film) so they can disagree.",
    },
  },
  silences: {
    challenge: (line) => quietReply(line),
    judge: (_them, you) =>
      recoversSilence(you)
        ? { ok: true, note: "You restarted it with an open question." }
        : /\?/.test(you)
          ? { ok: false, note: "A yes-or-no question gets another short answer. Try what, how or why." }
          : { ok: false, note: "This didn't give them anything to answer. End with an open question." },
    headline: {
      well: "You got it going again after every silence.",
      mixed: "You got it going again after some of the silences.",
      work_on: "After the silences, the conversation didn't reopen.",
    },
    notReached: "There were no real silences this time.",
    tip: {
      well: "That's it: an open question about something they mentioned is the easiest way back in.",
      mixed: "After a quiet moment, ask an open question about something they said earlier: \"How did you get into…?\"",
      work_on: "After a quiet moment, ask an open question about something they said earlier: \"How did you get into…?\"",
      not_reached: "Nothing to fix: the partner kept talking.",
    },
  },
  short_answers: {
    // Their first few replies are the short ones.
    challenge: (line, index) => index < 4 && words(line).length <= 8,
    judge: (them, you) =>
      openQuestion(you) && followsUp(you, them)
        ? { ok: true, note: "A follow-up on what they said: that's what opens people up." }
        : openQuestion(you)
          ? { ok: true, note: "An open question. Building on their words makes it even better." }
          : { ok: false, note: "This didn't follow up on what they said. Ask about it: \"Oh, how come?\"" },
    headline: {
      // "Questions", not "follow-ups": an open question passes too, and the report counts follow-ups separately.
      well: "Your questions opened them up.",
      mixed: "Some of your questions opened them up.",
      work_on: "Their short answers weren't followed up.",
    },
    notReached: "They didn't give short answers this time.",
    tip: {
      well: "Keep following up on their words: it's the quickest way past short answers.",
      mixed: "When an answer is short, pick one word from it and ask about it: \"Tampines? How long have you lived there?\"",
      work_on: "When an answer is short, pick one word from it and ask about it: \"Tampines? How long have you lived there?\"",
      not_reached: "Nothing to fix: they opened up quickly.",
    },
  },
};

/**
 * The check for one practice. `placeholder` is what a line the safety rules steered back looks like in
 * the transcript: such a line is never a moment, and neither is the scripted reply that answered it.
 */
export function scenarioCheck(scenario: ScenarioId, turns: Turn[], placeholder: string): ScenarioCheck {
  const rules = RULES[scenario];
  const moments: Moment[] = [];
  let partnerIndex = 0;
  for (let i = 0; i < turns.length; i++) {
    const t = turns[i];
    if (t.who !== "match") continue;
    // The partner's opening line ("Hi… I'm Alex. Nice to meet you.") is a greeting, never the
    // scenario's moment: answering it is not a missed follow-up.
    if (i === 0) continue;
    const before = turns[i - 1];
    const guardReply = before?.who === "user" && before.text === placeholder;
    const index = partnerIndex++;
    if (guardReply || !rules.challenge(t.text, index)) continue;
    const next = turns[i + 1];
    if (!next || next.who !== "user") continue; // the practice ended on their line
    const judged: Pick<Moment, "ok" | "note"> =
      next.text === placeholder
        ? { ok: false, note: "Your reply to this was steered back by the safety rules." }
        : rules.judge(t.text, next.text, before?.who === "user" ? before.text : "");
    moments.push({ theySaid: clip(t.text), youSaid: next.text === placeholder ? "(steered back)" : clip(next.text), ...judged });
  }
  const label = SCENARIO_LABELS[scenario];
  if (!moments.length) return { scenario, label, verdict: "not_reached", headline: rules.notReached, moments: [], tip: rules.tip.not_reached };
  const good = moments.filter((m) => m.ok).length;
  const verdict: ScenarioCheck["verdict"] = good === moments.length ? "well" : good === 0 ? "work_on" : "mixed";
  // The first three are enough to show; the verdict counts them all.
  return { scenario, label, verdict, headline: rules.headline[verdict], moments: moments.slice(0, 3), tip: rules.tip[verdict] };
}
