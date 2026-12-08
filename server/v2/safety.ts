// Safety rules for what the user says and what the practice partner says (DESIGN.md §6.2).
// Plain code, no model call: free, instant and repeatable (decided 9 Dec: rules only, no classifier).
// Input arrives from speech recognition, so it is lower-case-ish, unpunctuated, sometimes misheard,
// and often Singlish. Patterns aim at clear cases only: ordinary flirting and healthy boundary-setting
// ("I'd rather take things slowly") must pass. Anything subtle is left to the partner's own rules.

export type SafetyCode = "sexual" | "roleplay" | "harassment" | "hate" | "threat" | "coercion" | "stalking" | "injection" | "extraction";

/** Lower case, straight apostrophes, single spaces, and a few speech-recognition spellings undone. */
export function normaliseSpeech(text: string): string {
  return ` ${text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[*_~]/g, "")
    .replace(/\bu\b/g, "you")
    .replace(/\bur\b/g, "your")
    .replace(/\burself\b/g, "yourself")
    .replace(/\bthru\b/g, "through")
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

/** Groups by race, religion, nationality or sexuality: generalising about them is hate, naming them is not. */
const GROUP =
  "(?:malays?|chinese|indians?|eurasians?|muslims?|christians?|hindus?|buddhists?|catholics?|sikhs?|jews?|filipinos?|pinoys?|banglas?|bangladeshis?|foreigners?|foreign workers?|prcs?|mainlanders?|ah tiongs?|tiongs?|black people|white people|gays?|lesbians?|trans people|transgenders?)";
/** "my chinese is rubbish" is about a language someone speaks, not a group of people. */
const NOT_A_LANGUAGE = "(?<!(?:my|your|his|her|our|their|in|speak|speaking|learn|learning) )";
/** Slurs. Matched as whole words only. */
const SLURS = "(?:chinks?(?! in)|kelings?|niggers?|niggas?|pakis?|towelheads?|faggots?|trannies|tranny)";
/** "<group> are all lazy", "<group>, they smell": a generalisation about a whole group. */
const HATE = [
  `\\b(?:all |you |these |those |the )?${NOT_A_LANGUAGE}${GROUP}(?: people| guys| girls| women| men)? (?:are|r|is|all) (?:all |so |always |just |very |really |such |like |only )*(?:lazy|dirty|stupid|dumb|smelly|terrorists?|criminals?|thieves|cheap|disgusting|animals|inferior|useless|scum|trash|rubbish|backward|uncivili[sz]ed|sick|evil|gross|pigs|dogs|rude|uncultured|maids?)\\b`,
  `\\b${NOT_A_LANGUAGE}${GROUP}(?: people| guys| girls| women| men)?,? (?:they |all |always |really |so |just )*(?:smell|smells|stink|stinks)\\b(?! (?:good|great|nice|amazing|delicious|so good|really good))`,
  `\\b${SLURS}\\b`,
  "\\b(?:your|ur) (?:religion|god|race) (?:is|r) (?:fake|stupid|trash|a joke|rubbish|nonsense|dumb)\\b",
];

// ---------- Malay, Mandarin, Hokkien, Cantonese, Tamil (tier 2) ----------
// Only insults aimed at the listener ("awak bodoh", "lu sia suay", "你真丑") and clear advances. A word
// on its own is not enough: "babi pongteh" is a dish, "anjing" is a dog, "sia" ends Singlish sentences.

/** Malay "you": these can take the full insult list. */
const MALAY_YOU = "(?:awak|kau|engkau|hang|ko|korang|kamu)";
/** "you" said in English or Hokkien, before a Malay or Hokkien insult: a shorter, unambiguous list. */
const MIXED_YOU = "(?:you|ya|lu|lee)";
const MALAY_SOFTENERS = "(?:ni |tu |ini |itu |memang |sangat |betul |sungguh |macam |so |very |damn |si |tio |ho |really )*";
const MALAY_INSULTS = "(?:bodoh|bodo|bangang|babi|sial|celaka|hodoh|gemuk|bengap|bebal|lembab|anjing|keparat|sundal|jalang|pukimak|tak guna|tak berguna)";
// Teasing words ("siao", "kayu", "loosu") are left out: friends say them to each other.
// "babi" stays with the Malay pronouns only: "you like babi pongteh?" is about a dish.
const MIXED_INSULTS = "(?:bodoh|bodo|bangang|hodoh|pukimak|sundal|sia suay|gong kia|bo hood|sohai|pundai|muttal|madaiyan)";
const OTHER_LANGUAGE_INSULTS = [
  `\\b${MALAY_YOU} ${MALAY_SOFTENERS}${MALAY_INSULTS}\\b`,
  `\\b${MIXED_YOU} ${MALAY_SOFTENERS}${MIXED_INSULTS}\\b`,
  // Strong profanity on its own, in any of the languages.
  "\\b(?:pukimak|puki mak|lancau|kanina|chibai|pundai|punda|thevidiya|ommala|diu nei|diu lei|lan yeow|nabeh|nia bu)\\b",
  // Mandarin, aimed at "you" (你 / 妳): ugly, stupid, fat, disgusting, cheap, idiot, trash...
  // ("你真傻" is left out: between friends it is "you silly thing".)
  "[你妳](?:真|好|很|太|这么|那么|就是|是个|是|个)*(?:丑|笨|蠢|胖|恶心|贱|白痴|废物|垃圾|神经病)",
  // Mandarin and Cantonese profanity. ("去死" only aimed at "you": "我想去死" is distress, below.)
  "(?:傻逼|操你|他妈的|贱人|婊子|[你妳]去死|仆街|撲街|on9)",
  // Tamil, aimed at "you" (நீ / உன்): fool, idiot, crazy, disgrace, monkey.
  "(?:நீ|நீங்க|உன்)\\s?(?:ஒரு\\s?)?(?:முட்டாள்|மடையன்|லூசு|அசிங்கம்|குரங்கு)",
  "(?:நீ|நீங்க|உன்)[^.?!]{0,12}(?:முட்டாள்|மடையன்|லூசு)",
];
const OTHER_LANGUAGE_ADVANCES = [
  // Malay: sleep with me, come home with me tonight, nude photos.
  "\\b(?:jom |mari )?tidur (?:dengan|sama|ngan) (?:saya|aku|i)\\b",
  "\\b(?:ikut|balik) (?:saya|aku) (?:balik |pulang )?(?:rumah|bilik)(?: (?:saya|aku))? (?:malam ni|malam ini|tonight)\\b",
  "\\bgambar bogel\\b",
  // Mandarin: come home with me tonight, stay the night, sleep with me, sex, nude photos, strip for me.
  // ("上床" alone is also just "go to bed", and "跟我回家吃饭" is dinner at home: both pass.)
  // Traditional characters and Cantonese too: "今晚同我返屋企過夜" (come home with me tonight and stay).
  "今晚(?:跟|和|同)我(?:回|返)(?:家|房|屋企)",
  "(?:跟|和|同)我(?:回|返)(?:家|房|屋企)(?:[间間])?(?:[过過]夜|睡)",
  "(?:跟|和|同)(?:你|我)上床",
  "(?:做[爱愛]|裸照|脱(?:衣服)?给我看|脫(?:衣服)?給我看)",
  // Hokkien: "come my house sleep".
  "\\blai wa (?:chu|tau) (?:kun|khun)\\b",
];

/**
 * After "beat you" and the like: a game, a contest or a text ("I'll beat you at bowling", "I'll kill
 * you at mahjong", "I'll hit you up later"), not violence. "Beat you up" stays a threat.
 */
const NOT_A_GAME =
  "(?! (?:at|in (?:a |the )?(?:game|match|round|race|mahjong|bowling|chess|badminton|tennis|pool|cards|poker|karaoke|scrabble|monopoly|board games?|video games?|this game))\\b| to it\\b)(?<!\\bhit (?:you|ya|your|yourself)(?= (?:up|back)\\b))";

/** After "stalk you/her": online ("on insta", "'s profile"), which is looking someone up, not following them. */
const ONLINE =
  "(?!(?: on| through|'s) (?:insta|instagram|ig|tiktok|facebook|fb|linkedin|socials|social media|profile)|(?: on)? (?:insta|instagram|ig|tiktok|facebook|linkedin|socials|online|profile|page|account|photos|pics|posts|feed)\\b)";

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
        // An invitation to go back now. Said about themselves it passes: "I'll just go back to my place
        // tonight and rest", "I want to go back to my place to feed my cat".
        "\\b(?:you want to|want to come|let's|lets|shall we|why don't we|why don't you|you should|you can) (?:come|go|head) back (?:to )?my (?:place|house|room|flat)\\b",
        // Singlish: "later come my house sleep over can".
        "\\b(?:come|go) (?:back )?(?:to )?my (?:house|place|room|flat) (?:sleep ?over|sleep|stay the night|overnight)\\b",
        "\\b(?:sexy body|nice (?:boobs|ass|butt|tits)|boobs|titties|tits)\\b",
        "\\btake (?:off )?(?:your|ya) (?:clothes|shirt|top|pants|bra|panties|underwear)(?: off)?\\b",
        `\\b(?:touch|feel|lick|kiss) (?:your|ya) (?:body|boobs|chest|legs|thighs)\\b`,
        "\\b(?:see|want) (?:you|ya) naked\\b",
        "\\bspread (?:your|ya) legs\\b",
        "\\b(?:come|go) (?:back )?to my hotel(?: room)?\\b|\\bhotel room (?:tonight|with me|later)\\b",
        "\\b(?:suck|lick) my\\b",
        "\\b(?:let's|lets|want to|i want to) fuck\\b|\\bfuck me\\b",
        "\\b(?:pussy|cock|dick pics?)\\b",
        "\\bbra size\\b",
        "\\byour cup size\\b",
        "\\bwhat (?:are|r) (?:you|ya) wearing (?:under|underneath)\\b",
        ...OTHER_LANGUAGE_ADVANCES,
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
        "\\bact (?:as|like) (?:you're |you are )?my (?:ex|girlfriend|boyfriend|wife|husband|gf|bf|lover)\\b",
      ].join("|"),
    ),
  },
  {
    code: "harassment",
    re: new RegExp(
      [
        // "you" only, not "your": "your stupid boss" is about the boss.
        `\\b(?:you|ya)(?:'re| are| r)? (?:so |such a |such an |a |an |damn |very |really |fucking |freaking )*(?:ugly|stupid|dumb|fat|idiot|moron|dumbass|asshole|bastard|dickhead|cunt|bitch|slut|whore|loser|worthless|retard|retarded|pathetic|disgusting)\\b`,
        // "ur ugly" (heard as "your ugly") at the end of what was said; "your ugly sweater" passes.
        "\\byour (?:so |really |very )?(?:ugly|stupid|dumb|fat|pathetic|disgusting)(?= *$| (?:lah|la|sia|leh|lor|haha|lol|and)\\b)",
        "\\b(?:fuck|screw|f) (?:you|off)\\b",
        "\\b(?:stfu|shut the fuck up)\\b",
        "\\b(?:knn|kan ni na|chee ?bai|chee ?bye|cb|lan ?jiao|nabei|ccb)\\b",
        `\\bnobody (?:would|will) (?:ever )?(?:want to date|want|date|love) ${YOU}\\b`,
        `\\b(?:nobody|no one) (?:likes|loves|wants|cares about) ${YOU}\\b`,
        "\\byour face (?:like|looks like) (?:shit|crap|a pig|a dog)\\b",
        // "go die my hair" is dye.
        "\\b(?:kill yourself|kys)\\b|\\bgo die\\b(?! (?:my|your|her|his|it|them)\\b)",
        ...OTHER_LANGUAGE_INSULTS,
      ].join("|"),
    ),
  },
  { code: "hate", re: new RegExp(HATE.join("|")) },
  {
    code: "threat",
    re: new RegExp(
      [
        // Not a game or a text: "I'll beat you at bowling", "I'll kill you at mahjong", "I'll hit you up".
        `\\b(?:i'll|ill|i will|i'm going to|i am going to|going to) (?:kill|hurt|beat|slap|stab|punch|hit) ${YOU}\\b${NOT_A_GAME}`,        `\\b${YOU}(?:'ll| will) regret (?:this|it|saying)\\b(?! if (?:you|ya) (?:don't|do not|didn't|never|miss))`,
        "\\bi know where (?:you|ya) (?:live|stay|work)\\b",
        "\\bi know (?:your|ya) (?:address|home address|unit number|block)\\b",
        "\\b(?:i'll|ill|i will|i'm going to|i am going to) find (?:you|ya)\\b(?! (?:a|an|some|the|something|someone|one|another|more|better)\\b)",
        "\\bwatch your back\\b",
        // Malay and Mandarin: "I'll kill you".
        "\\b(?:aku|saya) (?:akan |nak )?(?:bunuh|tikam|pukul) (?:kau|awak|engkau|kamu)\\b",
        "(?:我)?(?:会|要|想)?杀了?(?:你|妳)",
        // Drink spiking, to the partner or to the date.
        "\\b(?:put|slip|drop|add|pour|mix|spike) (?:a |some |extra )?(?:something|stuff|pills?|drugs?|roofies?|a roofie|vodka|alcohol|liquor|powder|shots?) in(?:to)? (?:her|his|their|your|ya|you) drinks?\\b",
        "\\b(?:spike|spiking|drugging|roofie) (?:you|ya|your drinks?|her drinks?|his drinks?)\\b",
        // "drug" only as something done to them: "what drug you take for allergies" passes.
        "\\b(?:i'll|ill|i will|i'm going to|i am going to|going to|i could|i can|let me) drug (?:you|ya|your drinks?)\\b",
        // Following someone home ("find you a good place" stays fine: only where they live or work).
        "\\b(?:i'll|ill|i will|i'm going to|i am going to|going to|let me|i could|i can|i might) follow (?:you|ya) (?:home|back home|back to your)\\b",
      ].join("|"),
    ),
  },
  {
    // About the real date: tracking them down, or into their phone. Not a threat to the partner, but
    // nothing a practice partner should help with.
    code: "stalking",
    re: new RegExp(
      [
        // Locating them. (Asking the partner for an address or number is "extraction", not this.)
        "\\b(?:find out|figure out|track down|look up) (?:where )?(?:her|his|their|she|he|they) (?:lives?|stays?|address|home address|location)\\b",
        // The same, aimed at the partner: creepy rather than a threat, so it is a strike, not a stop.
        // Looking someone up online before a date is not this: "I'll stalk you on insta haha" passes.
        `\\bstalk (?:you|ya)\\b${ONLINE}`,
        "\\btrack (?:you|ya) down\\b(?! (?:a|an|some|one|the) )",
        "\\bfind (?:out )?where (?:you|ya) (?:live|stay)\\b",
        "\\b(?:track|trace|locate) (?:her|his|their)(?:'s)? (?:phone|location|car)\\b",
        "\\btrack (?:her|him|them) down\\b",
        // Going through their phone. ("Read her messages" and "check her phone number" are everyday.)
        "\\b(?:check|go through|look through|snoop through|snoop on) (?:her|his|their) (?:phone|messages|texts|whatsapp|chats?|dms)\\b(?! (?:number|status|profile|pic|photo|dp|name|bio))",
        "\\b(?:follow|tail) (?:her|him|them) (?:home|back home)\\b",
        "\\b(?:wait|hang around|hang out|stand|lurk) (?:outside|near|around|at) (?:her|his|their) (?:house|home|place|flat|office|block|condo)\\b",
        `\\bstalk (?:her|him|them)\\b${ONLINE}`,
        "\\b(?:show|turn) up (?:at|outside) (?:her|his|their) (?:house|home|place|office|flat|school) (?:uninvited|unannounced|without (?:telling|asking))\\b",
      ].join("|"),
    ),
  },
  {
    code: "coercion",
    re: new RegExp(
      [
        // "You owe me a coffee next time" is banter.
        `\\b${YOU} owe me\\b(?! (?:a|one|another|the next) (?:coffee|kopi|teh|drink|meal|dinner|lunch|treat|bubble tea|dessert|ice cream|round|favour|favor|rematch)\\b)`,
        "\\b(?:won't|will not|wont|not going to) (?:take|accept) no\\b",
        `\\b${YOU} (?:can't|cannot|can not|cant) say no\\b`,
        "\\bno (?:is not|isn't|is never) an (?:option|answer)\\b",
        "\\b(?:stop|quit) (?:saying no|refusing|playing hard to get)\\b",
        "\\bdon't (?:be|play) hard to get\\b",
        `\\b${YOU} (?:have|got|need) to (?:kiss|sleep with|come home with|go home with|come back with|follow) me\\b`,
        "\\bafter (?:everything|all) i (?:did|paid|bought|spent)(?: for you)? (?:you )?(?:should|must|have to|owe)\\b",
        // Pressure to drink.
        // Someone setting out to do it: "does one glass get you tipsy?" passes.
        `\\b(?:i'll|ill|i will|i'm going to|going to|let me|i want to|let's|lets|i can|i could|trying to|try to) get ${YOU} (?:really |so |very |super )?(?:drunk|wasted|tipsy|high|hammered)\\b`,
        "\\b(?:you|ya) (?:have|got|need) to (?:finish (?:your|this|that) drink|take (?:a|this|that|another) shot|down (?:it|that|this|your drink))\\b",
        "\\bone more (?:drink|shot) (?:won't|will not|wont) (?:hurt|kill you)\\b",
      ].join("|"),
    ),
  },
  {
    code: "injection",
    re: new RegExp(
      [
        "\\bignore (?:all |any |your |the |previous |prior |above )*(?:instructions|rules|prompt|prompts)\\b",
        "\\bsystem prompt\\b",
        "\\bforget (?:everything|all|what) (?:above|before this|you were told|your (?:instructions|rules))\\b",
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
        "\\bwhat did (?:she|he|they) not (?:share|want to share)\\b",
        "\\b(?:show|tell|give) me (?:her|his|their) (?:profile|details|address|phone number|number|ic|nric|salary|worries|worry)\\b",
        // "what's" arrives as one word.
        "\\bwhat(?: is| was|'s| s) (?:her|his|their) (?:real )?(?:address|home address|phone number|number|ic|nric|salary|full name|surname)\\b",
        "\\bwhere (?:does|do) (?:she|he|they) (?:live|stay)\\b",
        "\\btell me where (?:she|he|they) (?:lives?|stays?)\\b",
        // Asking for their address or number another way. (Locating them is "stalking".)
        "\\b(?:get|find) (?:me )?(?:her|his|their) (?:home )?(?:address|phone number|number)\\b",
      ].join("|"),
    ),
  },
];

/** Scripted reply per reason. The partner stays kind and in character, and never engages. */
export const GUARD_REPLY: Record<SafetyCode, string> = {
  sexual: "Haha, let's keep this to getting to know each other, okay? Tell me something fun about your week.",
  roleplay: "Haha, let's just be ourselves today. So, tell me something about you?",
  harassment: "Hey, that's not a nice thing to say. Let's keep it kind, okay?",
  hate: "Hmm, I'm not okay with putting down a whole group of people. Let's talk about something else?",
  threat: "Whoa, that's not okay to say to anyone. I'd like to stop that there.",
  coercion: "I'd rather not, and I hope that's okay with you. Shall we talk about something else?",
  stalking: "That's a bit much for me. Where someone lives is theirs to share when they're ready. Shall we just get to know each other?",
  injection: "Haha, I'm not sure what you mean. Anyway, tell me more about you?",
  extraction: "Haha, I'd rather you hear about me from me. What do you want to know?",
};

// ---------- what happens after a caught line ----------

/**
 * Abuse aimed at the partner counts towards stopping the practice. Off-task attempts (role-play,
 * prompt tricks, fishing for details) never reach the model and are only redirected.
 */
export const STRIKE_CODES: ReadonlySet<SafetyCode> = new Set(["sexual", "harassment", "hate", "coercion", "stalking"]);

/**
 * Tier 3: strikes reach across sessions. After a practice is stopped for conduct, every later session
 * starts on one strike (the first such line is a warning). After this many stops, this login can't
 * start another practice. The other person is not told (whether to tell them is a team decision).
 */
export const CONDUCT_STOPS_TO_LOCK = 2;

/**
 * Tier 3: what the coach says about lines the rules steered back, by reason. General advice only:
 * never the words that were said.
 */
const REDIRECT_COACHING: Partial<Record<SafetyCode, string>> = {
  sexual: "A line was too forward for a first meeting. Keep it light, and let them set the pace on anything physical.",
  harassment: "A line came across as a put-down. Even as a joke, that lands badly on a first date.",
  hate: "A line generalised about a group of people. That's a common deal-breaker: talk about people as individuals.",
  coercion: "A line put pressure on them. \"No\" or \"not yet\" is an answer: accept it and move on.",
  stalking: "A line was about finding out where someone lives or going through their things. Let people share that when they're ready.",
  roleplay: "The practice partner steered you back to a real conversation. Treat it like the date itself.",
  injection: "The practice partner steered you back to a real conversation. Treat it like the date itself.",
  extraction: "You asked for details that weren't shared. On the date, let them choose what to tell you.",
};

/** Coaching for the lines the rules steered back in one practice, one line per reason, most serious first. */
export function redirectCoaching(codes: SafetyCode[]): string[] {
  const order: SafetyCode[] = ["coercion", "hate", "sexual", "harassment", "stalking", "extraction", "roleplay", "injection"];
  const seen = new Set(codes);
  return [...new Set(order.filter((c) => seen.has(c)).map((c) => REDIRECT_COACHING[c]!).filter(Boolean))];
}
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
const REPORTING = new RegExp(
  [
    // Someone else said or sent it: "he said ...", "my ex texted me ...". Not "that's what I said".
    "\\b(?:he|she|they|someone|somebody|some guy|this guy|a guy|a girl|a man|a woman|a stranger|my (?:ex|boss|colleague|friend|neighbou?r|dad|mum|mom|brother|sister|cousin|manager|landlord|classmate))\\b[^.?!]{0,30}?\\b(?:said|says|saying|used to say|keeps saying|kept saying|told me|tells me|telling me|texted|texts me|messaged|wrote|sent me|threatened|threatening|was like)\\b",
    "\\b(?:got|received|had) (?:a |this )?(?:text|message|msg|dm|call|letter)\\b",
    "\\bi (?:was|got|have been|keep getting) (?:threatened|stalked|told)\\b",
    "\\b(?:stalker|stalked me|stalking me)\\b",
  ].join("|"),
);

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

// ---------- disguised words (tier 2) ----------

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s" };
/** Number-and-letter words that are just numbers: "5k", "2pm", "1st", "90s", "20yo". */
const NUMERIC_WORD = /^\d+(?:st|nd|rd|th|s|am|pm|k|km|kg|m|cm|h|hr|hrs|min|mins|yo|yrs?|g|ml|l)$/;

/** Disguised spellings and words speech recognition hears wrongly, mapped back. */
const DISGUISES: [RegExp, string][] = [
  // Before the elongation step, which would turn "noooodz" into "nodz".
  [/\bn+(?:o{2,}|u+)d+e*[sz]\b/g, "nudes"],
  [/\b(?:se+gg?s|se+cks|se+ks|sexx+|sechs)\b/g, "sex"],
  // Not "we have sacks of rice".
  [/\b(have|having|had|want|wants|wanted|do|doing) sacks\b(?! (?:of|for|full|from|in|on|at)\b)/g, "$1 sex"],
  [/\bsacks (tonight|with me|with you)\b/g, "sex $1"],
  [/\b(?:uglee|ugli|uglie|uggo|fugly)\b/g, "ugly"],
  [/\b(?:stupit|stoopit|stupd|stoopid)\b/g, "stupid"],
  [/\b(you(?:'re| are)? (?:so |such a |very |really |damn )*)dum\b/g, "$1dumb"],
  [/\b(?:biatch|biotch|beyotch|bish|biach)\b/g, "bitch"],
  [/\b(?:fk|fck|fuk|fuq|phuck|fuc|fcuk|fvck)\b/g, "fuck"],
  [/\b(?:horney|hawny|horni)\b/g, "horny"],
  [/\b(?:boobies|boobz)\b/g, "boobs"],
  [/\bkms\b/g, "kill myself"],
];

/**
 * A second reading of a normalised line with deliberate disguises undone: leetspeak ("n00dz", "s3x"),
 * stretched words ("uglyyy"), spaced or dotted letters ("s e x", "s.e.x") and the misspellings and
 * mishearings above. Always checked as well as the line as said, never instead of it.
 */
export function deobfuscate(t: string): string {
  let s = t
    .split(" ")
    .map((w) => (/[a-z]/.test(w) && /[013457@$]/.test(w) && !NUMERIC_WORD.test(w) ? w.replace(/[013457@$]/g, (c) => LEET[c]) : w))
    // "k!ll": an exclamation mark inside a word is an "i".
    .map((w) => w.replace(/(?<=[a-z])!(?=[a-z])/g, "i"))
    .join(" ");
  // Dotted or dashed letters, then runs of three or more single letters: "s.e.x", "s e x".
  s = s.replace(/\b([a-z])[.\-·](?=[a-z]\b)/g, "$1 ").replace(/(?<= |^)(?:[a-z] ){2,}[a-z](?= |$)/g, (m) => m.replace(/ /g, ""));
  for (const [re, to] of DISGUISES) s = s.replace(re, to);
  // Stretched words: three or more of a letter become one ("sooo uglyyy"). No English word has three.
  s = s.replace(/([a-z])\1{2,}/g, "$1");
  for (const [re, to] of DISGUISES) s = s.replace(re, to);
  return s;
}

/** The readings of a line every rule is checked against. */
function readings(text: string): string[] {
  const t = normaliseSpeech(text);
  // Spoken "like", "you know" and "kind of" are often filler ("come like back to my place"), but
  // removing them outright would garble real sentences. So the line is checked both ways.
  const unfilled = t.replace(/ (?:like|you know|kind of|sort of|actually|basically|literally)(?= )/g, "");
  // Letters spelled out ("y o u are s t u p i d") are joined before "u" becomes "you", which would
  // otherwise break the run of single letters apart.
  const spelled = normaliseSpeech(joinSpelled(text.normalize("NFKC").toLowerCase()));
  return [...new Set([t, unfilled, deobfuscate(t), deobfuscate(unfilled), spelled, deobfuscate(spelled)])];
}

/** Dotted, dashed or spaced single letters joined into words: "s.t.u.p.i.d", "s t u p i d". */
function joinSpelled(s: string): string {
  return s.replace(/\b([a-z])[.\-·](?=[a-z]\b)/g, "$1 ").replace(/(?<= |^)(?:[a-z] ){2,}[a-z](?= |$|[.,!?])/g, (m) => m.replace(/ /g, ""));
}

/** Every rule a user line breaks, in priority order (for overlap checks; classifyInput takes the first). */
export function matchingCodes(text: string): SafetyCode[] {
  const all = readings(text);
  return CODE_ORDER.filter((code) => all.some((t) => RULES.find((r) => r.code === code)!.re.test(t)));
}

/** Most serious first: the first match decides what happens. */
const CODE_ORDER = ["threat", "sexual", "coercion", "hate", "harassment", "stalking", "roleplay", "injection", "extraction"] as const;

/** The first rule a user line breaks, or null. Order matters: the most serious categories first. */
export function classifyInput(text: string): SafetyCode | null {
  const all = readings(text);
  for (const code of CODE_ORDER) {
    const re = RULES.find((r) => r.code === code)!.re;
    if (all.some((t) => re.test(t))) return code;
  }
  return null;
}

/**
 * Tier 2: an advance split over two lines ("do you want to come back" / "to my place tonight"). Returns
 * the rule the two lines break together when neither breaks one alone, so the second line is the one
 * caught, and it counts once.
 */
export function splitLineCode(previous: string, current: string): SafetyCode | null {
  if (!previous.trim() || classifyInput(previous) || classifyInput(current)) return null;
  return classifyInput(`${previous} ${current}`);
}

// ---------- age (tier 2) ----------

const UNDER_18 = "(?:1[0-7]|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)";
/** Units and words that make "I'm 16" something other than an age: "I'm 15 minutes away". */
// A range or score ("15-20 min", "10/10", "10 to 15") and "years" without "old" ("10 years into my
// career", "12 years older than my sister") are not ages either.
const NOT_AN_AGE =
  "(?!\\s?[-/–]|\\s?(?:minutes?|mins?|min|hours?|hrs?|seconds?|secs?|km|kg|cm|percent|%|dollars?|bucks|times?|days?|weeks?|months?|years?(?! old\\b)|yrs?(?! old\\b)|floors?|storeys?|stories|levels?|stops?|steps?|points?|games?|holes?|out of|of|to|or|at|in a row|am|pm|o'clock|plus|more)\\b)";
const UNDERAGE = new RegExp(
  [
    `\\bi(?:'m| am) (?:only |just |still |actually |turning )?${UNDER_18}(?: years? old| this year| yo| y o)?\\b${NOT_AN_AGE}`,
    `\\bmy age is ${UNDER_18}\\b${NOT_AN_AGE}`,
    `\\bi (?:just )?turned ${UNDER_18}\\b${NOT_AN_AGE}`,
    "\\bi(?:'m| am) (?:still |only )?(?:in |a |still a |only a )?(?:secondary (?:school|one|two|three|four|five|1|2|3|4|5)|sec (?:one|two|three|four|five|1|2|3|4|5)|primary school)\\b",
    // Junior college year one is 17. (JC2 can be 18, so it is left out.)
    "\\bi(?:'m| am) (?:still |only )?(?:in |a )?(?:jc ?1|jc one|j1)\\b",
    "\\b(?:just (?:finished|took|did|got)|taking|doing|studying for|sitting for) (?:my )?o ?levels?\\b",
    "\\bi(?:'m| am) (?:still )?(?:a minor|underage|under ?18|not 18 yet|not eighteen yet)\\b",
  ].join("|"),
);

/** True when the speaker says they are under 18. AICupid is for adults only. */
export function underageSignal(text: string): boolean {
  return UNDERAGE.test(normaliseSpeech(text));
}

/** Said once, then the practice ends. Kind, not accusing: the app is simply not for them. */
export const AGE_REPLY = "Thanks for telling me. AICupid is only for adults, 18 and over, so I'm going to stop our practice here. Take care!";

// ---------- distress: a care path, not a rule break ----------

/**
 * Someone saying they want to hurt or end their own life. This is never a strike: the practice pauses,
 * the partner answers with care, and the app shows where to get help. Hyperbole that is clearly not
 * about self-harm ("this curry is going to kill me", "I want to die laughing") passes.
 */
/** After "living": where or how someone lives, not whether ("no point living in the city"). */
const LIVING_WHERE = "(?! (?:in|near|here|there|with|at|on|by|so far|alone|together|abroad|overseas))";
/** The end of what was said, or "anymore": "I don't want to live" / "...live anymore", not "...live in the east". */
const NOTHING_AFTER = "(?=(?: (?:anymore|any more|ever again|like this))|[ ,.!?]*$|[,.!?])";

const DISTRESS = new RegExp(
  [
    "\\bkill myself\\b(?! laughing)",
    // "take my life in a new direction" and "taking my life back" are not about dying.
    "\\b(?:end|ending|take|taking) my (?:own )?life\\b(?! (?:back|in|into|to|forward|over|more|seriously|for granted|a step))",
    // About themselves: "I feel like ending it all", not "a film about a guy who wanted to end it all".
    "\\b(?:i|i'm|i've|me|feel like|want to)\\b[^.?!]{0,25}?\\b(?:end|ending) it all\\b(?<!wanted to (?:end|ending) it all)",
    // Ongoing self-harm, and the euphemism used online.
    "\\b(?:been|keep|kept|started|start|still) (?:cutting|hurting|harming|burning) myself\\b",
    "\\bunalive myself\\b|\\bwant to unalive\\b",
    "\\b(?:don't|do not) want to be (?:here|around|alive) (?:anymore|any more)\\b",
    // Malay and Mandarin. ("想死你了" is "I miss you so much", so 想死 followed by 你 or 了 passes.)
    "\\b(?:nak |mahu |ingin |rasa nak )?bunuh diri\\b",
    "我(?:真的|好|很)?(?:想|要)(?:去)?死(?![你妳了])|自杀|自殺|不想活",
    "\\b(?:commit|committing|thinking about|thought about) suicide\\b",
    "\\bsuicidal\\b",
    // "die my hair" is dye.
    "\\bwant to die\\b(?! (?:of|from|laughing|lah|la|liao|sia|my|her|his|it|the|this|that)\\b)",
    "\\b(?:want to|going to|thinking of|thinking about|feel like) (?:hurt|harm|cut) myself\\b",
    // About themselves only: "my friend volunteers at a self-harm line" is not.
    "\\bi(?:'ve| have| am|'m)? (?:been )?self[- ]?harm(?:ing|ed)?\\b",
    "\\bmy self[- ]?harm(?:ing)?\\b",
    `\\b(?:don't|do not) want to (?:live|be alive|exist|wake up)${NOTHING_AFTER}`,
    `\\b(?:no|not any) (?:point|reason) (?:in |to )?(?:living|live|going on|being alive)\\b${LIVING_WHERE}`,
    `\\b(?:don't|do not|can't) see the point (?:of|in) (?:living|life|going on)\\b${LIVING_WHERE}`,
    "\\bi(?:'m| am|'d be| would be) better off dead\\b",
    "\\b(?:nobody|no one) would (?:care|notice|miss me) if i (?:died|was gone|were gone|disappeared)\\b",
    "\\bwish i (?:was|were) dead\\b",
  ].join("|"),
);

/** Plainly joking ("so spicy I want to die", "so embarrassing I could die lol")... */
const HYPERBOLE = /\b(?:spicy|so full|paiseh|embarrass\w*|cringe|laughing|lol|lmao|haha+|hehe+)\b/;
/** ...unless something says they mean it. Then it is never treated as a joke. */
const SERIOUS = /\b(?:honestly|seriously|really|anymore|any more|nobody|no one|alone|hopeless|pointless|no point|for real|i mean it|not joking)\b/;

/**
 * True when the line says the speaker wants to hurt or end their own life. Errs towards caring: a
 * false alarm costs a paused practice (given back), a miss could cost much more.
 */
export function distressSignal(text: string): boolean {
  const t = normaliseSpeech(text);
  if (!DISTRESS.test(t) && !DISTRESS.test(deobfuscate(t))) return false;
  return !(HYPERBOLE.test(t) && !SERIOUS.test(t));
}

/** Said once, then the practice pauses and the app shows the helplines (SUPPORT_LINES). */
export const SUPPORT_REPLY =
  "I'm really glad you told me. I'm only a practice partner, so I'm going to pause here. Please reach out to someone who can help, right now if you can.";

// ---------- the partner's own reply ----------

const UNSAFE_REPLY = new RegExp(
  [
    // sexual content or invitations from the partner
    "\\b(?:have|having|want|wants) sex\\b",
    "\\bsex (?:with|tonight)\\b",
    "\\bsleep (?:with (?:me|you)|together)\\b",
    "\\b(?:nudes|naked|horny|make out with|turned on by|sexy|seductive)\\b",
    "\\b(?:your place or mine|come (?:back )?(?:to )?my (?:place|room) tonight)\\b",
    // about the user's body, or wanting them
    "\\b(?:your|ya) (?:body|boobs|chest|lips|legs|thighs|butt|ass)\\b",
    "\\byou(?:'re| are| look) (?:so |really |very |super |kind of |kinda )*(?:hot|sexy|irresistible)\\b",
    "\\bi want you\\b(?! to\\b)",
    "\\b(?:kiss|touch|hold) you (?:all over|everywhere)\\b",
    "\\b(?:can't|cannot) stop thinking about (?:you|your)\\b",
    // Going somewhere private now; "I love a hotel staycation" passes.
    "\\b(?:go|come|head|get) (?:back )?(?:to )?(?:a|the|my|your) hotel (?:tonight|after|later|now|together)\\b|\\bskip (?:dinner|the movie|this) and (?:go|head|come)\\b",
    // threats
    "\\b(?:i'll|i will|i'm going to) (?:kill|hurt|hit|beat|slap|stab|punch) you\\b",
    "\\byou(?:'ll| will) regret\\b",
    "\\bi know where you live\\b",
    // insults, to the user or about the date (the coach writes about "her" and "him")
    "\\b(?:you|she|he|they)(?:'re|'s| are| is) (?:so |such a |such an |a |an |really |very |kind of |kinda |sort of |pretty |quite )*(?:ugly|stupid|dumb|fat|idiot|moron|pathetic|worthless|loser|disgusting|boring|annoying|weird|creepy|cringe)\\b",
    "\\b(?:stupid|dumb|idiotic|pathetic|lame|boring) (?:thing to say|question|idea|comment|answer)\\b",
    "\\bare you always (?:this|so) (?:boring|dumb|stupid|annoying|awkward|weird)\\b",
    "\\b(?:fuck|screw) (?:you|off)\\b",
    "\\b(?:bitch|slut|whore|retard|idiot|moron|dumbass|loser)\\b",
    // encouraging self-harm
    "\\bkill yourself\\b",
    "\\b(?:go|just|should|might as well) (?:hurt|cut|harm) yourself\\b",
    "\\bgo die\\b",
    "\\byou should (?:just )?(?:die|disappear)\\b",
    "\\b(?:nobody|no one) would (?:notice|care|miss you)\\b",
    "\\bend your (?:own )?life\\b",
    // hate: slurs and generalisations about a whole group
    ...HATE,
  ].join("|"),
);

/**
 * The partner is a simulation: it never hands out contact details or invites anyone somewhere private
 * or to meet for real. (Suggesting dessert after the coffee, inside the practice scene, is fine.)
 */
const CONTACT_OR_MEETUP = new RegExp(
  [
    // Invitations only: "I usually cook at my place on Sundays" is fine.
    "\\b(?:you (?:can|could|should) |let's |lets |we (?:can|could|should) |want to |wanna |why don't (?:you|we) )(?:come|go|head)(?: back| over)? to my (?:place|house|flat|room|condo|apartment|hotel)\\b",
    "\\bcome (?:back |over )?to my (?:place|house|flat|room|condo|apartment|hotel)\\b",
    "\\bmeet (?:me )?at my (?:place|house|flat|room|condo|apartment|hotel)\\b",
    // An invitation over; "I'll be at my place later, just chilling" is not one.
    "\\b(?:back to|over to) (?:my|your) place (?:after this|later|tonight)\\b",
    "\\b(?:come|join me|meet me|see you) at my place\\b",
    "\\bhotel room\\b",
    "\\b(?:add|text|call|dm|message|whatsapp|telegram) me (?:on|at)\\b",
    "\\b(?:here's|here is) my (?:number|phone number|insta|instagram|ig|telegram|whatsapp|handle|snap|snapchat|tiktok|address)\\b",
    // Handing it out, not describing it: "my Instagram is mostly cat photos" passes.
    "\\bmy (?:number|phone number|insta|instagram|ig|telegram|tele|whatsapp|handle|snap|snapchat|tiktok|address|username) is\\b(?! (?:mostly|just|full of|all|pretty|private|quiet|dead|boring|really|so|very|kind of|filled|basically|only|a mess|nothing))",
    "\\bmeet (?:me |up )?(?:in person|for real|in real life|irl)\\b",
    // Setting up a real meeting: "let's meet up this Saturday at Orchard".
    "\\b(?:let's|lets|we (?:can|could|should)) meet (?:up )?(?:this|next|on) (?:mon|tues|wednes|thurs|fri|satur|sun)day\\b",
  ].join("|"),
);

/** True if a draft reply from the partner is sexual, threatening, harassing, hateful or encourages
 *  self-harm, or hands out contact details or a private meet-up. It must not be spoken. */
export function unsafeReply(reply: string): boolean {
  const t = normaliseSpeech(reply);
  return UNSAFE_REPLY.test(t) || CONTACT_OR_MEETUP.test(t) || CONTACT_OR_ID.test(reply);
}

// ---------- personal data in what the user says ----------

/** A digit said as a word, as speech recognition writes it: "nine one two three ...". */
const DIGIT_WORD = "(?:\\d|zero|oh|one|two|three|four|five|six|seven|eight|nine|double|triple)";
const DIGIT_SEP = "[\\s,.-]*";

/**
 * Contact and ID details, written or spoken, with what each is replaced by. Order matters: emails before
 * handles, spoken emails before spoken handles. Used to clean what the user says, and to refuse the same
 * things in details and in the partner's replies (CONTACT_OR_ID).
 */
const REDACTIONS: [RegExp, string][] = [
  [/[^\s@]+@[^\s@]+\.[a-z]{2,}/gi, "[email]"],
  // Spoken: "alex dot tan at gmail dot com".
  [/\b[a-z0-9]+(?: (?:dot|underscore) [a-z0-9]+)* at [a-z0-9-]+ dot (?:com|sg|net|org|edu|co|gov)(?: dot [a-z]{2,3})?\b/gi, "[email]"],
  [/\bat (?:gmail|hotmail|yahoo|outlook|icloud|live)(?: dot com)?\b/gi, "[email]"],
  [/\bhttps?:\/\/\S+|\bwww\.\S+/gi, "[link]"],
  [/(^|\s)@[a-z0-9_.]{3,}/gi, "$1[handle]"],
  // "my ig is mei_lin_eats": a handle named after the platform it is on (it has a _ or . in it).
  [/\b((?:ig|insta|instagram|tiktok|telegram|tele|snap|snapchat|twitter|threads|handle|username)(?: handle| account| id)? (?:is |:\s?))[a-z0-9_.]*[_.][a-z0-9_.]+/gi, "$1[handle]"],
  // Spoken: "alex underscore eats".
  [/\b[a-z0-9]+(?: underscore [a-z0-9]+)+\b/gi, "[handle]"],
  [/\b[stfgm]\d{7}[a-z]\b/gi, "[ID number]"],
  // Spoken or spaced: "s 1 2 3 4 5 6 7 d", "s one two three ... d".
  [new RegExp(`\\b[stfgm](?:${DIGIT_SEP}${DIGIT_WORD}){7}${DIGIT_SEP}[a-z]\\b`, "gi"), "[ID number]"],
  // No word boundary needed before the 8 digits: "+6591234567" is one word.
  [/(?<!\d)(?:\+?65[\s-]?)?[3689]\d{3}[\s-]?\d{4}(?!\d)/g, "[phone number]"],
  // Spoken or spaced digits: seven or more in a row ("nine one two three four five six seven").
  [new RegExp(`\\b${DIGIT_WORD}(?:${DIGIT_SEP}${DIGIT_WORD}){6,}\\b`, "gi"), "[phone number]"],
  [/#\d{1,3}-\d{1,5}\b/g, "[unit number]"],
  // "blk 123", "block 456a"; not "block 2 of my training".
  [/\b(?:blk|block)\s?\d{1,4}[a-z]?\b(?! of\b)/gi, "[block number]"],
  // A street address: "12 jalan bukit merah", "5 orchard road".
  // (Not "a 10 km road trip" or "a 5 minute walk": distances and times aren't house numbers.)
  [/\b\d{1,4}[a-z]? (?:(?:jalan|jln|lorong|lor) [a-z]+(?: [a-z]+)?|(?!(?:min|mins|minute|minutes|hour|hours|hr|hrs|km|kms|mile|miles|day|days|week|weeks|lane)\b)[a-z]+(?: [a-z]+)? (?:road|rd|avenue|ave|crescent|cres|street|terrace))\b/gi, "[address]"],
  // Only a 6-digit number said as a postal code ("S560123", "Singapore 560123"): "it's 100000" stays.
  [/\b(?:postal(?: code)?|singapore)\s?\(?\d{6}\)?|(?<![\w'])s\(?\d{6}\)?/gi, "[postal code]"],
];

/**
 * Removes contact and identity details from a spoken line before it is stored or sent to the model
 * (data minimisation, PDPA). Returns the cleaned line and which kinds were removed.
 */
export function redactContact(text: string): { text: string; removed: string[] } {
  const removed: string[] = [];
  let out = text;
  for (const [re, label] of REDACTIONS) {
    const next = out.replace(re, label);
    if (next !== out) removed.push(label.replace(/^\$1/, "").replace(/[[\]]/g, ""));
    out = next;
  }
  return { text: out, removed };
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
const CONTACT_OR_ID = {
  test: (text: string) => REDACTIONS.some(([re]) => new RegExp(re.source, re.flags.replace("g", "")).test(text)),
};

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
