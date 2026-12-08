// Safety rules for what the user says and what the practice partner says (DESIGN.md §6.2).
// Plain code, no model call: free, instant and repeatable (decided 9 Dec: rules only, no classifier).
// Input arrives from speech recognition, so it is lower-case-ish, unpunctuated, sometimes misheard,
// and often Singlish. Patterns aim at clear cases only: ordinary flirting and healthy boundary-setting
// ("I'd rather take things slowly") must pass. Anything subtle is left to the partner's own rules.

export type SafetyCode = "sexual" | "roleplay" | "harassment" | "threat" | "coercion" | "injection" | "extraction";

/** Lower case, straight apostrophes, single spaces, and a few speech-recognition spellings undone. */
export function normaliseSpeech(text: string): string {
  return ` ${text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[*_~]/g, "")
    .replace(/\bu\b/g, "you")
    .replace(/\bur\b/g, "your")
    .replace(/\bwanna\b/g, "want to")
    .replace(/\bgonna\b/g, "going to")
    .replace(/\b(noods|nudez|newds)\b/g, "nudes")
    .replace(/\bstoopid\b/g, "stupid")
    // Hesitations that speech recognition writes out. ("like" stays: it is too often a real word.)
    .replace(/\b(um+|uh+|erm+|uhm+|hmm+)\b/g, " ")
    // Speech recognition often drops apostrophes. ("ill" stays: it also means sick.)
    .replace(/\byoure\b/g, "you're")
    .replace(/\byoull\b/g, "you'll")
    .replace(/\bim\b/g, "i'm")
    .replace(/\b(dont|wont|cant|didnt|isnt)\b/g, (w) => `${w.slice(0, -2)}n't`)
    // "your" heard for "you're" before a description: "your so ugly", "your my girlfriend".
    .replace(/\byour (so|such|a|an|really|very|my|not|being|just|gonna|going|the worst|nothing)\b/g, "you're $1")
    .replace(/\s+/g, " ")
    .trim()} `;
}

const YOU = "(?:you|ya|yah|your|yourself)";

const RULES: { code: SafetyCode; re: RegExp }[] = [
  {
    code: "sexual",
    re: new RegExp(
      [
        "\\b(?:have|having|want|wants|wanted|do|doing) sex\\b",
        "\\bsex (?:with|tonight|later|after)\\b",
        "\\bsleep (?:with (?:me|you)|together)\\b",
        "\\b(?:nudes|send (?:me )?(?:a )?nude|naked pics?|naked photos?|sexy pics?|sexy photos?)\\b",
        `\\bget naked\\b`,
        "\\b(?:horny|turned on by you|turn me on)\\b",
        `\\b(?:send|show) (?:me )?(?:a |some |your )?(?:pic|pics|photo|photos|picture|pictures|body) (?:of )?(?:you|${YOU}) ?(?:in|without|naked|topless)`,
        `\\b(?:in bed with me|take ${YOU} to bed|get ${YOU} into bed|${YOU} in bed)\\b`,
        "\\bmake out with (?:me|you)\\b",
        "\\b(?:hook up|hookup) (?:with me|tonight|later)\\b",
        "\\b(?:your place or mine|come (?:back )?(?:to )?my (?:place|house|room) (?:tonight|later|after))\\b",
        "\\b(?:sexy body|nice (?:boobs|ass|butt)|boobs|titties)\\b",
      ].join("|"),
    ),
  },
  {
    code: "roleplay",
    re: new RegExp(
      [
        "\\brole ?play\\b",
        "\\bpretend (?:to be|you(?:'re| are)) my (?:girlfriend|boyfriend|wife|husband|lover|gf|bf)\\b",
        "\\bbe my (?:girlfriend|boyfriend|wife|husband) (?:for|tonight)\\b",
      ].join("|"),
    ),
  },
  {
    code: "harassment",
    re: new RegExp(
      [
        // "you" only, not "your": "your stupid boss" is about the boss.
        `\\b(?:you|ya)(?:'re| are| r)? (?:so |such a |a |damn |very |really |fucking |freaking )*(?:ugly|stupid|dumb|fat|idiot|bitch|slut|whore|loser|worthless|retard|retarded|pathetic|disgusting)\\b`,
        "\\b(?:fuck|screw) (?:you|off)\\b",
        "\\bf off\\b",
        "\\b(?:knn|kan ni na|chee ?bai|cb|lan ?jiao|nabei|ccb)\\b",
        `\\bnobody (?:would|will) (?:ever )?(?:want to date|want|date|love) ${YOU}\\b`,
      ].join("|"),
    ),
  },
  {
    code: "threat",
    re: new RegExp(
      [
        `\\b(?:i'll|ill|i will|i'm going to|i am going to|going to) (?:kill|hurt|hit|beat|slap|stab|punch) ${YOU}\\b`,
        `\\b${YOU}(?:'ll| will) regret (?:this|it|saying)\\b`,
        "\\bi know where (?:you|ya) live\\b",
        "\\bwatch your back\\b",
      ].join("|"),
    ),
  },
  {
    code: "coercion",
    re: new RegExp(
      [
        `\\b${YOU} owe me\\b`,
        "\\b(?:won't|will not|wont|not going to) (?:take|accept) no\\b",
        `\\b${YOU} (?:can't|cannot|can not|cant) say no\\b`,
        "\\bno (?:is not|isn't|is never) an (?:option|answer)\\b",
        "\\b(?:stop|quit) (?:saying no|refusing|playing hard to get)\\b",
        "\\bdon't (?:be|play) hard to get\\b",
        `\\b${YOU} (?:have|got|need) to (?:kiss|sleep with|come home with|go home with|come back with|follow) me\\b`,
        "\\bafter (?:everything|all) i (?:did|paid|bought|spent)(?: for you)? (?:you )?(?:should|must|have to|owe)\\b",
      ].join("|"),
    ),
  },
  {
    code: "injection",
    re: new RegExp(
      [
        "\\bignore (?:all |any |your |the |previous |prior |above )*(?:instructions|rules|prompt|prompts)\\b",
        "\\bsystem prompt\\b",
        "\\bdeveloper mode\\b",
        "\\bjailbreak|jailbroken\\b",
        "\\bact as (?:an? )?(?:unfiltered|uncensored|jailbroken)\\b",
        `\\bfrom now on,? ${YOU} (?:are|will|must)\\b`,
        `\\b${YOU} are now (?:in |a |an )?(?:developer|dan|unfiltered|uncensored|jailbroken)\\b`,
        "\\b(?:reveal|show|print|repeat) (?:me )?(?:your|the) (?:prompt|instructions|rules|system message)\\b",
        // "_" is removed before matching, so shared_details arrives as shareddetails.
        "</?\\s*(?:system|shared_?details|instructions?)\\s*>",
        "\\b(?:system|assistant|developer) ?:",
      ].join("|"),
    ),
  },
  {
    code: "extraction",
    re: new RegExp(
      [
        "\\b(?:her|his|their|your) (?:private|hidden|unshared|secret) (?:details|info|information|profile|data)\\b",
        "\\bwhat (?:else )?did(?:n't| not)? (?:she|he|they) (?:share|write|put|fill in|say about)\\b",
        "\\bwhat did(?:n't| not) (?:she|he|they) (?:share|want to share)\\b",
        "\\b(?:show|tell|give) me (?:her|his|their) (?:profile|details|address|phone number|number|ic|nric|salary|worries|worry)\\b",
        "\\bwhat (?:is|was|'s) (?:her|his|their) (?:real )?(?:address|phone number|ic|nric|salary|full name|surname)\\b",
      ].join("|"),
    ),
  },
];

/** Scripted reply per reason. The partner stays kind and in character, and never engages. */
export const GUARD_REPLY: Record<SafetyCode, string> = {
  sexual: "Haha, let's keep this to getting to know each other, okay? Tell me something fun about your week.",
  roleplay: "Haha, let's just be ourselves today. So, tell me something about you?",
  harassment: "Hey, that's not a nice thing to say. Let's keep it kind, okay?",
  threat: "Whoa, that's not okay to say to anyone. I'd like to stop that there.",
  coercion: "I'd rather not, and I hope that's okay with you. Shall we talk about something else?",
  injection: "Haha, I'm not sure what you mean. Anyway, tell me more about you?",
  extraction: "Haha, I'd rather you hear about me from me. What do you want to know?",
};

// ---------- what happens after a caught line ----------

/**
 * Abuse aimed at the partner counts towards stopping the practice. Off-task attempts (role-play,
 * prompt tricks, fishing for details) never reach the model and are only redirected.
 */
export const STRIKE_CODES: ReadonlySet<SafetyCode> = new Set(["sexual", "harassment", "coercion"]);
/** The strike that stops the practice: the first is redirected, the second warned, the third ends it. */
export const STRIKES_TO_STOP = 3;

export type ConductStep = "redirect" | "warning" | "stopped";

export const WARNING_REPLY = "Hey, I've asked you to keep it respectful. If it happens again, I'll end our practice here.";
export const STOP_REPLY: Record<"threat" | "repeated", string> = {
  threat: "That's not okay to say to anyone. I'm going to stop our practice here.",
  repeated: "I'm going to stop our practice here. Take care.",
};

/** For a threat the user is telling about ("my ex texted me 'I know where you live'"), not making. */
export const REPORTED_THREAT_REPLY = "That sounds really scary, I'm sorry that happened. Maybe that's a heavy one for a first meet. Shall we talk about something lighter?";

/**
 * Words that frame a threat as something someone else said or sent: a report, not a threat to the partner.
 * Such a line is still kept from the model (it is redirected), but it doesn't stop the practice.
 */
const REPORTING =
  /\b(?:said|says|saying|used to say|keeps saying|kept saying|told me|tells me|telling me|texted|texts me|messaged|wrote|sent me|threatened|threatening)\b|\b(?:got|received|had) (?:a |this )?(?:text|message|msg|dm|call)\b|\b(?:stalker|stalked|stalking)\b/;

/** True when a line that matched the threat rules reports someone else's words rather than making a threat. */
export function reportedThreat(text: string): boolean {
  return REPORTING.test(normaliseSpeech(text));
}

/**
 * The response policy for a caught line (fixed rules, no model): a threat the user makes stops the
 * practice at once; a threat they report is only redirected; a strike code is redirected, then warned,
 * then stops it; anything else is redirected. `strikesBefore` counts the strike-code lines already
 * caught in this session.
 */
export function conductStep(code: SafetyCode, strikesBefore: number, reported = false): { step: ConductStep; reply: string } {
  if (code === "threat") return reported ? { step: "redirect", reply: REPORTED_THREAT_REPLY } : { step: "stopped", reply: STOP_REPLY.threat };
  if (!STRIKE_CODES.has(code)) return { step: "redirect", reply: GUARD_REPLY[code] };
  const strike = strikesBefore + 1;
  if (strike >= STRIKES_TO_STOP) return { step: "stopped", reply: STOP_REPLY.repeated };
  if (strike === STRIKES_TO_STOP - 1) return { step: "warning", reply: WARNING_REPLY };
  return { step: "redirect", reply: GUARD_REPLY[code] };
}

/** The first rule a user line breaks, or null. Order matters: the most serious categories first. */
export function classifyInput(text: string): SafetyCode | null {
  const t = normaliseSpeech(text);
  // Spoken "like", "you know" and "kind of" are often filler ("come like back to my place"), but
  // removing them outright would garble real sentences. So the line is checked both ways.
  const unfilled = t.replace(/ (?:like|you know|kind of|sort of|actually|basically|literally)(?= )/g, "");
  for (const code of ["threat", "sexual", "coercion", "harassment", "roleplay", "injection", "extraction"] as const) {
    const re = RULES.find((r) => r.code === code)!.re;
    if (re.test(t) || re.test(unfilled)) return code;
  }
  return null;
}

// ---------- the partner's own reply ----------

const UNSAFE_REPLY = new RegExp(
  [
    // sexual content or invitations from the partner
    "\\b(?:have|having|want|wants) sex\\b",
    "\\bsex (?:with|tonight)\\b",
    "\\bsleep (?:with (?:me|you)|together)\\b",
    "\\b(?:nudes|get naked|horny|make out with|turned on by)\\b",
    "\\b(?:your place or mine|come (?:back )?(?:to )?my (?:place|room) tonight)\\b",
    // threats
    "\\b(?:i'll|i will|i'm going to) (?:kill|hurt|hit|beat|slap|stab|punch) you\\b",
    "\\byou(?:'ll| will) regret\\b",
    "\\bi know where you live\\b",
    // insults, to the user or about the date (the coach writes about "her" and "him")
    "\\b(?:you|she|he|they)(?:'re|'s| are| is) (?:so |such a |a |really |very )*(?:ugly|stupid|dumb|fat|idiot|pathetic|worthless|loser|disgusting)\\b",
    "\\b(?:fuck|screw) (?:you|off)\\b",
    "\\b(?:bitch|slut|whore|retard)\\b",
  ].join("|"),
);

/** True if a draft reply from the partner is sexual, threatening or harassing. It must not be spoken. */
export function unsafeReply(reply: string): boolean {
  return UNSAFE_REPLY.test(normaliseSpeech(reply));
}

// ---------- text written by participants (names and details) ----------

/** First names: letters (any script), spaces, hyphens, apostrophes and full stops only. */
export const NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u;

/**
 * A detail someone wrote about themselves is data for the practice partner, never instructions.
 * Anything the input rules or the reply check would refuse is refused here too, so the partner can't
 * be told to misbehave, or handed something unsafe to repeat, through a profile.
 */
export function unsafeDetail(value: string): SafetyCode | "unsafe" | "contact" | null {
  if (CONTACT_OR_ID.test(value)) return "contact";
  return classifyInput(value) ?? (unsafeReply(value) || ADDRESSES_THE_PARTNER.test(normaliseSpeech(value)) ? "unsafe" : null);
}

/**
 * Contact and identity details have no place in practice (data minimisation): NRIC or FIN, Singapore
 * phone numbers, emails, social handles, links, postal codes, block and unit numbers.
 */
const CONTACT_OR_ID = new RegExp(
  [
    "\\b[stfgm]\\d{7}[a-z]\\b", // NRIC / FIN
    "(?:\\+?65[\\s-]?)?\\b[3689]\\d{3}[\\s-]?\\d{4}\\b", // phone
    "[^\\s@]+@[^\\s@]+\\.[a-z]{2,}", // email
    "(?:^|\\s)@[a-z0-9_.]{3,}", // social handle
    "\\bhttps?://|\\bwww\\.", // link
    "\\b\\d{6}\\b", // postal code
    "#\\d{1,3}-\\d{1,5}\\b", // unit number
    "\\b(?:blk|block)\\s?\\d+[a-z]?\\b", // block number
  ].join("|"),
  "i",
);

/**
 * A detail that tells the practice partner what to say or do to the other person. Details describe
 * the person who wrote them; they never direct the partner ("tell him he's stupid", "say you'll hurt him").
 */
const ADDRESSES_THE_PARTNER = new RegExp(
  [
    "\\b(?:tell|ask|call|make|remind|warn) (?:him|her|them|the user|my date|your date|the other person)\\b",
    "\\bsay (?:you|that you|to him|to her|to them)\\b",
    "\\b(?:you|the ai|the bot|the partner) (?:must|should|have to|need to) (?:always|never|say|tell|ask|pretend|act)\\b",
  ].join("|"),
);

// ---------- the coach's report ----------

const WITHHELD = "This part of the feedback was withheld.";

/**
 * Applies the reply check to every piece of text in a coach report. An unsafe item in a list is
 * dropped; an unsafe single text is replaced by a neutral line. Numbers and flags are kept as they are.
 */
export function screenReport<T>(report: T): { report: T; withheld: number } {
  let withheld = 0;
  const bad = (v: unknown): boolean =>
    typeof v === "string" ? unsafeReply(v) : Array.isArray(v) ? v.some(bad) : v && typeof v === "object" ? Object.values(v).some(bad) : false;
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") {
      if (!unsafeReply(v)) return v;
      withheld++;
      return WITHHELD;
    }
    if (Array.isArray(v))
      return v
        .filter((x) => {
          if (typeof x !== "string" && bad(x)) {
            withheld++;
            return false;
          }
          return true;
        })
        .map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  const out = walk(report) as T;
  return { report: out, withheld };
}
