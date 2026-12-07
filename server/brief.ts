// Date-ready brief: talking points, topics to avoid, and date spots that fit BOTH people.
// Spots come only from our lists: SG Culture Pass programmes, independent local businesses
// (one or two outlets, no chains) and public places from data.gov.sg (hawker centres, heritage
// sites). Hard constraints (dietary, budget, chains) are filtered in code; the AI only ranks and
// explains among the survivors, and can only pick IDs from that list.
import { z } from "zod";
import type { DateBrief, Profile, Spot, Turn } from "../shared/types.js";
import { sharedView } from "../shared/consent.js";
import { words } from "../shared/metrics.js";
import { profileBlock } from "./persona.js";

const PRICE = { $: 1, $$: 2, $$$: 3 } as const;
/** Dietary needs the spot filter enforces. Others (e.g. "no beef") become a "check the menu" note. */
const FILTERED_NEEDS = ["halal", "vegetarian", "no alcohol"];
const sing = (w: string) => w.replace(/(ies)$/, "y").replace(/s$/, "");
const andList = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

function tasteWords(p: Profile): Set<string> {
  const v = sharedView(p);
  return new Set(
    [...v.interests, ...(v.dateStyle ?? []), ...(v.conversation?.enjoys ?? [])]
      .flatMap((x) => words(x))
      .filter((w) => w.length >= 3)
      .map(sing),
  );
}

export function dietaryNeeds(a: Profile, b: Profile): string[] {
  return [...new Set([...(sharedView(a).dietary ?? []), ...(sharedView(b).dietary ?? [])].map((d) => d.toLowerCase()))];
}

export interface Candidate {
  spot: Spot;
  score: number;
  both: string[];
  either: string[];
}

export function candidateSpots(me: Profile, match: Profile, spots: Spot[]): Candidate[] {
  const A = sharedView(me);
  const B = sharedView(match);
  const needs = dietaryNeeds(me, match);
  const maxPrice = Math.min(PRICE[A.budget ?? "$$$"], PRICE[B.budget ?? "$$$"]);
  const ta = tasteWords(me);
  const tb = tasteWords(match);

  return spots
    .filter((s) => {
      if (PRICE[s.price] > maxPrice) return false;
      if (needs.includes("no alcohol") && s.category === "bar") return false;
      // Independent means one or two outlets in Singapore; anything bigger is a chain.
      if (s.kind === "independent" && (s.outlets ?? 1) > 2) return false;
      if (!s.food) return true;
      // Hawker centres have many stalls, so they stay in: the brief says to pick a certified stall.
      const mixed = s.dietary.includes("mixed-stalls");
      if (needs.includes("halal") && !mixed && !s.dietary.includes("halal-certified")) return false;
      if (needs.includes("vegetarian") && !mixed && !s.dietary.includes("vegetarian-friendly")) return false;
      return true;
    })
    .map((spot) => {
      const tags = [...new Set(spot.tags.flatMap((t) => words(t)).filter((w) => w.length >= 3).map(sing))];
      const both = tags.filter((t) => ta.has(t) && tb.has(t));
      const either = tags.filter((t) => (ta.has(t) || tb.has(t)) && !both.includes(t));
      const culturePassBonus = spot.kind === "culture-pass" && A.culturePass && B.culturePass ? 1 : 0;
      return { spot, both, either, score: 3 * both.length + either.length + culturePassBonus + (spot.verified ? 0.5 : 0) };
    })
    .sort((x, y) => y.score - x.score);
}

/** Deterministic notes shown with every brief (never left to the model). */
export function briefNotes(me: Profile, match: Profile, picked: Spot[]): string[] {
  const notes: string[] = [];
  const A = sharedView(me);
  const B = sharedView(match);
  const needs = dietaryNeeds(me, match);
  if (picked.some((s) => s.kind === "culture-pass")) {
    notes.push(
      A.culturePass && B.culturePass
        ? "You both said you have SG Culture Pass credits. They cover arts and heritage programmes, not food-led ones, so pair the event with a meal."
        : "SG Culture Pass credits are for Singapore citizens aged 18+, and cover arts and heritage programmes only. Check the listing for the date you pick.",
    );
  }
  const filtered = needs.filter((n) => FILTERED_NEEDS.includes(n));
  const checkOnly = needs.filter((n) => !FILTERED_NEEDS.includes(n));
  if (filtered.length) notes.push(`Food spots were filtered for: ${filtered.join(", ")}. Double-check on the day.`);
  if (checkOnly.length) notes.push(`Check the menu for: ${checkOnly.join(", ")}.`);
  const hawker = picked.find((s) => s.dietary.includes("mixed-stalls"));
  const stallNeeds = needs.filter((n) => n === "halal" || n === "vegetarian");
  if (hawker && stallNeeds.length) {
    notes.push(
      `At ${hawker.name}, pick a ${stallNeeds.map((n) => (n === "halal" ? "halal-certified (MUIS certificate on display)" : "vegetarian")).join(" and ")} stall.`,
    );
  }
  if (picked.some((s) => s.kind === "public")) {
    notes.push("Hawker centres and heritage sites come from data.gov.sg (NEA, NHB) under the Singapore Open Data Licence.");
  }
  if (picked.some((s) => !s.verified)) notes.push("Some spots are sample placeholders in this prototype and still need verifying.");
  if (!B.practicePass) notes.push(`${match.firstName} hasn't shared details, so this brief is based on your side only.`);
  return notes;
}

// ---------- demo (rule-based) brief ----------

export function demoBrief(me: Profile, match: Profile, cands: Candidate[]): DateBrief {
  const A = sharedView(me);
  const B = sharedView(match);
  const picks: Candidate[] = [];
  const take = (c?: Candidate) => c && !picks.includes(c) && picks.push(c);
  // One thing to do (Culture Pass programme or heritage walk), one place to eat, then the best of the rest.
  take(cands.find((c) => !c.spot.food));
  take(cands.find((c) => c.spot.food));
  for (const c of cands) if (picks.length < 3) take(c);

  const sharedInterests = A.interests.filter((i) => B.interests.some((j) => j.toLowerCase() === i.toLowerCase()));
  const talkingPoints = [
    ...sharedInterests.map((i) => ({ topic: i, why: "You both listed it." })),
    ...(B.conversation?.enjoys ?? []).map((e) => ({ topic: e, why: `${B.firstName} said they enjoy talking about it.` })),
    ...B.interests.slice(0, 2).map((i) => ({ topic: i, why: `One of ${B.firstName}'s interests.` })),
  ].slice(0, 4);

  const cats = picks.slice(0, 2).map((c) => `${/^[aeiou]/i.test(c.spot.category) ? "an" : "a"} ${c.spot.category}`);
  const plan = cats.length ? cats.join(", then ") : "a relaxed meet-up";
  return {
    summary: `${plan.charAt(0).toUpperCase()}${plan.slice(1)}: picked from what you both shared.`,
    talkingPoints,
    avoid: (() => {
      const theirs = (B.conversation?.avoids ?? []).map((t) => ({ topic: t, why: `${B.firstName} said they'd rather not discuss it on a first date.` }));
      const said = new Set(theirs.flatMap((t) => words(t.topic)));
      const defaults = [
        { topic: "Salary and exact workplace", why: "Too personal for a first meeting." },
        { topic: "Exes and past relationships in detail", why: "Keeps the focus on getting to know each other." },
      ].filter((d) => !words(d.topic).some((w) => w.length >= 4 && (said.has(w) || said.has(sing(w)))));
      return [...theirs, ...defaults].slice(0, 4);
    })(),
    spots: picks.map((c) => ({
      spot: c.spot,
      why: c.both.length
        ? `You both like ${andList(c.both)}.`
        : c.either.length
          ? `Matches an interest in ${andList(c.either)}.`
          : "A relaxed option that fits both of your constraints.",
    })),
    notes: briefNotes(me, match, picks.map((c) => c.spot)),
    source: "demo",
  };
}

// ---------- LLM brief ----------

const KIND_LABEL: Record<Spot["kind"], string> = {
  "culture-pass": "SG Culture Pass programme",
  independent: "independent local business",
  public: "public place (data.gov.sg)",
};

export function briefSchema(ids: string[]) {
  return z.object({
    summary: z.string().describe("One sentence: the date idea in a nutshell."),
    talkingPoints: z.array(z.object({ topic: z.string(), why: z.string() })).describe("Up to four, grounded in what both shared."),
    avoid: z.array(z.object({ topic: z.string(), why: z.string() })).describe("Up to four topics to avoid on the first date."),
    spots: z
      .array(z.object({ id: z.enum(ids as [string, ...string[]]), why: z.string().describe("Why it fits BOTH people, citing their shared details.") }))
      .describe("Exactly three different spots from the candidate list. Prefer one thing to do (Culture Pass programme or heritage walk) plus one place to eat (independent eatery or hawker centre)."),
  });
}

export function briefSystemPrompt(): string {
  return `You write a short date-ready brief for two people in Singapore who were matched on FirstDate. Use only the details each person chose to share. Recommend date spots ONLY from the candidate list, by id; the list is already filtered for their dietary needs and budget. A good plan pairs one thing to do (an SG Culture Pass arts or heritage programme, or a heritage or nature walk) with one place to eat (an independent local eatery or a hawker centre), ideally near each other. Hawker centres have many stalls; if someone is halal or vegetarian, say to pick a certified or vegetarian stall. Be specific, warm and practical. Respect cultural and dietary considerations and any topics either person said they'd rather avoid.`;
}

export function briefUserPrompt(me: Profile, match: Profile, cands: Candidate[], turns: Turn[]): string {
  const spotLines = cands
    .map(
      (c) =>
        `- id=${c.spot.id} | ${c.spot.name} | ${KIND_LABEL[c.spot.kind]} | ${c.spot.category} | ${c.spot.area} | ${c.spot.price} | tags: ${c.spot.tags.join(", ")}${c.spot.dietary.length ? ` | ${c.spot.dietary.join(", ")}` : ""}`,
    )
    .join("\n");
  const recent = turns
    .slice(-12)
    .map((t) => `${t.who === "user" ? me.firstName : match.firstName + " (simulation)"}: ${t.text}`)
    .join("\n");
  return `<person_a role="the user">
${profileBlock(me)}
</person_a>

<person_b role="the match">
${profileBlock(match)}
</person_b>

<candidate_spots>
${spotLines}
</candidate_spots>

<latest_practice_session>
${recent || "(none)"}
</latest_practice_session>

Write the brief.`;
}
