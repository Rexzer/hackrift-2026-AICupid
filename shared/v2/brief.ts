// The v2 brief (DESIGN.md §5.1, §12): talking points both people marked, shown only where the two match.
// Rules only: no AI call, and nothing is stored. Venues stay on hold (open-items §3).
import type { FieldKind } from "./types.js";

/** Kinds that can be a talking point: what someone likes. Never where they live, what they eat or avoid. */
export const BRIEF_KINDS: readonly FieldKind[] = ["interest", "enjoys"];
export const MAX_TALKING_POINTS = 5;

export interface TalkingPoint {
  /** Your own wording. */
  mine: string;
  /** The other person's matching talking point, in their words. */
  theirs: string;
}

const STOP = new Set([
  "about", "also", "being", "doing", "from", "good", "great", "have", "having", "into", "just", "like", "likes", "love", "loves",
  "make", "making", "more", "most", "much", "nice", "other", "really", "some", "stuff", "that", "their", "them", "they", "things",
  "this", "trying", "very", "what", "when", "where", "which", "with", "your",
  // Common words that say nothing about the topic: "time with my family" is not "spending time outdoors".
  "time", "times", "going", "weekend", "weekends", "want", "wants", "think", "spend", "spending", "place", "places",
  "around", "every", "getting", "people", "something", "anything", "things", "thing", "days", "night", "nights",
]);
const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/**
 * Content words, roughly stemmed (hiking, hikes and hike all match "hik"). Common words are in STOP, and
 * a stem must keep three letters, so leftovers like "go" (going) never pair unrelated talking points.
 */
const keys = (s: string) =>
  new Set(
    norm(s)
      .split(" ")
      .filter((w) => w.length >= 4 && !STOP.has(w))
      .map((w) => w.replace(/(ing|es|s|e)$/, ""))
      .filter((k) => k.length >= 3),
  );

/** Pairs each of your talking points with at most one of theirs: the same words, or a shared content word. */
export function matchTalkingPoints(mine: string[], theirs: string[]): TalkingPoint[] {
  const out: TalkingPoint[] = [];
  const used = new Set<number>();
  const seen = new Set<string>();
  for (const m of mine) {
    const nm = norm(m);
    if (!nm || seen.has(nm)) continue;
    seen.add(nm);
    const mk = keys(m);
    const j = theirs.findIndex((t, i) => !used.has(i) && (norm(t) === nm || [...keys(t)].some((k) => mk.has(k))));
    if (j < 0) continue;
    used.add(j);
    out.push({ mine: m, theirs: theirs[j] });
    if (out.length >= MAX_TALKING_POINTS) break;
  }
  return out;
}
