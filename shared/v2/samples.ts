// Invented sample people, turned into v2 detail rows. Used by the demo seed script and by the
// "fill with sample details" button: phase A and F use invented profiles only (docs/open-items.md §3).
import type { Profile } from "../types.js";
import type { FieldInput } from "./types.js";

export interface SamplePerson {
  id: string;
  name: string;
  fields: FieldInput[];
}

/** Old-style sample profile -> v2 detail rows. Shared keys become practice details; the rest stay private. */
export function profileToFields(p: Profile, worry?: string): FieldInput[] {
  const shared = new Set<string>(p.shared);
  const out: FieldInput[] = [];
  const add = (kind: FieldInput["kind"], value: string | undefined, key: string, brief = false) => {
    if (value) out.push({ kind, value, partnerPractice: p.practicePass && shared.has(key), mutualBrief: brief && shared.has(key) });
  };
  add("occupation", p.occupation, "occupation");
  add("bio", p.bio, "bio");
  add("area", p.area, "area");
  for (const i of p.interests) add("interest", i, "interests", true);
  for (const v of p.values ?? []) add("value", v, "values");
  for (const e of p.conversation?.enjoys ?? []) add("enjoys", e, "conversation", true);
  for (const a of p.conversation?.avoids ?? []) add("avoids", a, "conversation");
  add("style", p.conversation?.style, "conversation");
  for (const d of p.dietary ?? []) add("dietary", d, "dietary");
  add("looking_for", p.lookingFor, "lookingFor");
  if (worry) out.push({ kind: "worry", value: worry, partnerPractice: false, mutualBrief: false });
  return out;
}
