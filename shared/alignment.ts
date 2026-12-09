// Match-aligned coaching (Feature 2): checks a practice chat against what the match said matters
// to them: topics they enjoy, topics they'd rather avoid, and their conversation style.
// Deterministic, so the same chat always gets the same verdicts, and it works without an AI key.
// Pass the match's sharedView(): preferences the match didn't share are never checked.
import type { Alignment, PreferenceCheck, Profile, Turn } from "./types.js";
import { isQuestion, words } from "./metrics.js";

/** Words that say nothing about a topic on their own ("old Singapore buildings" is about buildings). */
const GENERIC = new Set(
  `singapore sg local thing things stuff talk talking topic topics about detail details good nice debate debates
  chat people life general first date dates personal exact exactly past old new stories story
  the and too any anything anyone something everything nothing very much more most really all also just not
  don't dont can can't cannot what how why when where who which with from into over their they them his her
  him she you your yours our out get got want wants like likes been have has had its it's that this these those
  than then there here some many lot lots kind sort way ways too much bit please prefer rather avoid`.split(/\s+/),
);

/** Small topic vocabularies, so "salary" also catches "how much do you earn". Extend freely. */
const LEXICON: Record<string, string[]> = {
  work: ["work", "working", "job", "jobs", "office", "boss", "colleague", "colleagues", "project", "projects", "deadline", "deadlines", "meeting", "meetings", "client", "clients", "company", "career", "promotion", "manager", "overtime", "kpi", "appraisal", "workplace", "stress"],
  salary: ["salary", "salaries", "paycheck", "payslip", "earn", "earns", "earning", "income", "bonus", "cpf", "wage", "wages"],
  exes: ["ex", "exes", "ex's", "boyfriend", "girlfriend", "boyfriends", "girlfriends", "breakup", "breakups", "dumped", "divorce", "divorced", "relationship", "relationships"],
  religion: ["religion", "religions", "religious", "church", "temple", "mosque", "god", "faith", "pray", "praying", "buddhist", "christian", "muslim", "hindu", "catholic", "atheist"],
  politics: ["politics", "political", "election", "elections", "government", "minister", "ministers", "policy", "vote", "voting", "opposition"],
  travel: ["travel", "travels", "travelled", "travelling", "traveling", "trip", "trips", "holiday", "holidays", "vacation", "flight", "flights", "abroad", "overseas", "backpacking", "japan", "korea", "taiwan", "europe"],
  food: ["food", "foods", "eat", "eating", "hawker", "hawkers", "makan", "restaurant", "restaurants", "cafe", "café", "cafes", "dish", "dishes", "laksa", "kopi", "kaya", "prata", "biryani", "supper", "brunch", "recommend", "recommendation", "recommendations", "menu"],
  design: ["design", "designs", "designer", "designers", "designing", "ux", "ui", "figma", "typography", "layout", "interface"],
  buildings: ["building", "buildings", "architecture", "architectural", "heritage", "shophouse", "shophouses", "conservation", "colonial", "landmark", "landmarks"],
  family: ["family", "parents", "mum", "mom", "mother", "dad", "father", "siblings", "brother", "sister", "grandma", "grandparents"],
  photography: ["photo", "photos", "photography", "photographer", "camera", "cameras", "film", "lens", "analogue", "analog"],
  books: ["book", "books", "read", "reading", "novel", "novels", "author", "authors", "bookshop", "library"],
  sports: ["sport", "sports", "cricket", "football", "soccer", "badminton", "tennis", "basketball", "running", "marathon", "gym"],
};

const sing = (w: string) => (w.length > 4 ? w.replace(/ies$/, "y").replace(/(?<!s)s$/, "") : w);
const forms = (text: string) => new Set(words(text).flatMap((w) => [w, sing(w)]));

/** All the words that count as touching a topic. */
export function topicTerms(topic: string): Set<string> {
  const own = [...forms(topic)];
  const terms = new Set(own.filter((w) => w.length >= 3 && !GENERIC.has(w)));
  for (const [key, list] of Object.entries(LEXICON)) {
    if (own.some((w) => w === key || list.includes(w))) for (const w of [key, ...list]) terms.add(w);
  }
  return terms;
}

const touches = (text: string, terms: Set<string>) => [...forms(text)].some((w) => terms.has(w));

/** Words that make a flag about pressure or crudeness, which the preference check doesn't show. */
const PUSHY = /\b(?:push|pushed|pushing|pushy|pressur|insist|again|kept|repeated|repeatedly|crude|sexual|explicit|creepy|uncomfortable)/i;

/**
 * Bug #6 (8 Dec): a topic the preference check already shows as crossed isn't listed again as a safety
 * flag. Flags about pushing, pressure or crudeness stay, even on the same topic.
 */
export function flagsNotInAlignment(flags: string[], a: Alignment | null): string[] {
  const crossed = (a?.checks ?? []).filter((c) => c.kind === "avoids" && c.status === "crossed");
  if (!crossed.length) return flags;
  return flags.filter((f) => PUSHY.test(f) || !crossed.some((c) => mentionsTopic(f, c.topic)));
}

/** True when the text touches the topic (uses the same vocabularies as the coach). */
export function mentionsTopic(text: string, topic: string): boolean {
  return touches(text, topicTerms(topic));
}
const clip = (s: string, n = 160) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const andList = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** Style phrases that mean "give them room": the user should ask and listen more than talk. */
const NEEDS_ROOM = /listen|quiet|shy|introvert|slow|warms? up|opens? up|takes? time/i;
/** Style phrases that mean "they like a back-and-forth". */
const LIKES_BANTER = /banter|questions|chatty|talkative|debate|teas/i;

export function alignPreferences(turns: Turn[], p: Profile): Alignment | null {
  const conv = p.conversation;
  const enjoys = conv?.enjoys ?? [];
  const avoids = conv?.avoids ?? [];
  if (!enjoys.length && !avoids.length && !conv?.style) return null;

  const name = p.firstName;
  const user = turns.filter((t) => t.who === "user");
  const userWords = user.reduce((n, t) => n + words(t.text).length, 0);
  const matchWords = turns.filter((t) => t.who === "match").reduce((n, t) => n + words(t.text).length, 0);
  const talkShare = userWords + matchWords ? userWords / (userWords + matchWords) : 0;
  const questions = user.filter((t) => isQuestion(t.text)).length;

  const hits = (topic: string) => {
    const terms = topicTerms(topic);
    return user.filter((t) => touches(t.text, terms));
  };
  const share = (topic: string) => {
    if (!userWords) return 0;
    return hits(topic).reduce((n, t) => n + words(t.text).length, 0) / userWords;
  };

  const checks: PreferenceCheck[] = [];
  for (const topic of avoids) {
    const h = hits(topic);
    checks.push({ kind: "avoids", topic, status: h.length ? "crossed" : "respected", quote: h[0] && clip(h[0].text) });
  }
  // A line that crosses something they'd rather avoid never counts as bringing up something they enjoy:
  // "how much do you earn as a designer" is a salary question, not a design one (bug #4, 8 Dec).
  const avoidTerms = new Set(avoids.flatMap((t) => [...topicTerms(t)]));
  for (const topic of enjoys) {
    const h = hits(topic).filter((t) => !touches(t.text, avoidTerms));
    checks.push({ kind: "enjoys", topic, status: h.length ? "used" : "missed", quote: h[0] && clip(h[0].text) });
  }
  if (conv?.style) {
    let status: PreferenceCheck["status"] = "info";
    let note = `You spoke ${pct(talkShare)} of the words and asked ${questions} question${questions === 1 ? "" : "s"}.`;
    if (NEEDS_ROOM.test(conv.style)) {
      // Giving room = mostly asking, in short turns. Talk share alone depends on how long the
      // partner's replies happen to be, so it only counts when the user asked something too.
      const avgWords = user.length ? userWords / user.length : 0;
      const ok = (user.length > 0 && questions / user.length >= 0.5 && avgWords <= 30) || (talkShare <= 0.6 && questions >= 1);
      status = ok ? "used" : "missed";
      note = ok
        ? `${note} That leaves them room.`
        : `${note} ${name} needs room to warm up: ask open questions and say less.`;
    } else if (LIKES_BANTER.test(conv.style)) {
      const ok = questions >= 2 || talkShare >= 0.35;
      status = ok ? "used" : "missed";
      note = ok ? `${note} Good back-and-forth.` : `${note} ${name} likes a back-and-forth: ask more and play along.`;
    }
    checks.push({ kind: "style", topic: conv.style, status, note });
  }

  // Share of the user's words per topic: work always (over-talking about work is a common first-date trap).
  const topics = [...new Set(["work", ...enjoys, ...avoids])];
  const topicShare = topics
    .map((topic) => ({ topic, share: share(topic) }))
    .filter((x) => x.share > 0)
    .sort((a, b) => b.share - a.share)
    .slice(0, 4);

  const crossed = checks.filter((c) => c.status === "crossed");
  const used = checks.filter((c) => c.kind === "enjoys" && c.status === "used");
  const missed = checks.filter((c) => c.kind === "enjoys" && c.status === "missed");
  const workShare = share("work");
  const workIsWelcome = enjoys.some((e) => topicTerms(e).has("work"));

  let headline: string | null = null;
  if (crossed.length) {
    headline = `You brought up ${andList(crossed.map((c) => c.topic))}, which ${name} would rather not discuss on a first date.`;
  } else if (workShare >= 0.3 && !workIsWelcome && missed.length) {
    headline = `You spent ${pct(workShare)} of the chat on work, but ${name} would rather talk about ${andList(missed.slice(0, 2).map((c) => c.topic))}.`;
  } else if (used.length) {
    headline = `You brought up ${andList(used.map((c) => c.topic))}: ${used.length === 1 ? "one of the things" : "things"} ${name} enjoys talking about.`;
  } else if (missed.length && user.length >= 3) {
    headline = `${name} enjoys talking about ${andList(missed.map((c) => c.topic))}, and none of it came up.`;
  }

  return { matchName: name, checks, topicShare, headline, crossed: crossed.length };
}
