// Consent is enforced in code, not just in the prompt: unshared details are stripped
// before anything reaches the AI or the brief.
import type { Profile, ShareKey } from "./types.js";

export const SHARE_LABELS: Record<ShareKey, string> = {
  occupation: "Work or studies",
  area: "Neighbourhood",
  bio: "Short bio",
  prompts: "Profile prompts",
  personality: "Personality answers",
  interests: "Interests",
  values: "Values",
  conversation: "Conversation preferences",
  dietary: "Dietary or cultural needs",
  dateStyle: "Date style",
  budget: "Budget",
  languages: "Languages",
  lookingFor: "Looking for",
  standIn: "Stand-in face",
};

export const SHARE_KEYS = Object.keys(SHARE_LABELS) as ShareKey[];

/** A copy of the profile containing only what the person consented to share. */
export function sharedView(p: Profile): Profile {
  const has = (k: ShareKey) => p.practicePass && p.shared.includes(k);
  return {
    id: p.id,
    firstName: p.firstName,
    alias: p.alias,
    age: p.age,
    pronouns: p.pronouns,
    verified: p.verified,
    practicePass: p.practicePass,
    shared: p.practicePass ? p.shared : [],
    occupation: has("occupation") ? p.occupation : undefined,
    area: has("area") ? p.area : undefined,
    bio: has("bio") ? p.bio : undefined,
    prompts: has("prompts") ? p.prompts : [],
    personality: has("personality") ? p.personality : [],
    interests: has("interests") ? p.interests : [],
    values: has("values") ? p.values : undefined,
    conversation: has("conversation") ? p.conversation : undefined,
    dietary: has("dietary") ? p.dietary : undefined,
    dateStyle: has("dateStyle") ? p.dateStyle : undefined,
    budget: has("budget") ? p.budget : undefined,
    languages: has("languages") ? p.languages : undefined,
    lookingFor: has("lookingFor") ? p.lookingFor : undefined,
    standIn: has("standIn") ? p.standIn : undefined,
    culturePass: p.culturePass,
    expiresAt: p.expiresAt,
    source: p.source,
    voice: p.voice,
  };
}

/** Human-readable lines for every shared detail (used in the UI and the prompts). */
export function sharedFacts(p: Profile): [string, string][] {
  const v = sharedView(p);
  const out: [string, string][] = [];
  if (v.occupation) out.push([SHARE_LABELS.occupation, v.occupation]);
  if (v.area) out.push([SHARE_LABELS.area, v.area]);
  if (v.bio) out.push([SHARE_LABELS.bio, v.bio]);
  for (const x of v.prompts) out.push([x.q, x.a]);
  for (const x of v.personality) out.push([x.q, x.a]);
  if (v.interests.length) out.push([SHARE_LABELS.interests, v.interests.join(", ")]);
  if (v.values?.length) out.push([SHARE_LABELS.values, v.values.join(", ")]);
  if (v.conversation?.enjoys?.length) out.push(["Enjoys talking about", v.conversation.enjoys.join(", ")]);
  if (v.conversation?.avoids?.length) out.push(["Would rather not discuss on a first date", v.conversation.avoids.join(", ")]);
  if (v.conversation?.style) out.push(["Conversation style", v.conversation.style]);
  if (v.dietary?.length) out.push([SHARE_LABELS.dietary, v.dietary.join(", ")]);
  if (v.dateStyle?.length) out.push([SHARE_LABELS.dateStyle, v.dateStyle.join(", ")]);
  if (v.budget) out.push([SHARE_LABELS.budget, v.budget]);
  if (v.languages?.length) out.push([SHARE_LABELS.languages, v.languages.join(", ")]);
  if (v.lookingFor) out.push([SHARE_LABELS.lookingFor, v.lookingFor]);
  return out;
}

/** "Built from N shared details": the stand-in face is shown, not told to the AI, so it is not counted. */
export function detailCount(p: Profile): number {
  return sharedView(p).shared.filter((k) => k !== "standIn").length;
}

export function hoursLeft(p: Profile, now = Date.now()): number {
  return p.expiresAt ? Math.max(0, (p.expiresAt - now) / 3_600_000) : 72;
}
