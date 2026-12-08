// The practice partner's first line. Scripted so every demo starts the same way.
import type { Profile, Scenario } from "./types.js";

/** The name the generic partner gives when the match has not opted in. The stage shows the same name. */
export const GENERIC_PARTNER_NAME = "Alex";

export function partnerName(p: Profile): string {
  return p.practicePass ? p.firstName : "your practice partner";
}

export function openerFor(p: Profile, s: Scenario): string {
  const name = p.practicePass ? p.firstName : GENERIC_PARTNER_NAME;
  if (s.vibe === "shy") return `Hi… I'm ${name}. Nice to finally meet you.`;
  const byVenue = {
    chat: `Hey! FirstDate says we have 72 hours to decide, so… hi, I'm ${name}. How's your week going?`,
    cafe: `Hey, you must be my FirstDate match! I'm ${name}. Sorry, have you been waiting long?`,
    hawker: `Hi! I'm ${name}. Okay, I already chope-d this table with a tissue packet, so we're safe.`,
    walk: `Hi, I'm ${name}! The breeze here is so nice tonight. Shall we walk this way?`,
  } as const;
  return byVenue[s.venue];
}
