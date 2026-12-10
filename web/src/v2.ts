// The web app's link to API v2: one client, the saved login for this device, and plain-English errors.
// The phone only ever holds its own token and its own details. The partner's details stay on the server.
import { AICupidClient, ApiError } from "../../shared/v2/client";
import type { AvatarChoice, SessionResponse } from "../../shared/v2/types";
import type { Profile } from "../../shared/types";
import { faceById, STAND_IN_VOICES } from "../../shared/standIns";

export const api = new AICupidClient("");

/**
 * Set on a device once the server has said it's the public demo (`health.resets`), so even the
 * first calls after a reload go one at a time (see AICupidClient.serial).
 */
const ONE_AT_A_TIME = "aicupid:v2:one-at-a-time";
try {
  api.serial = localStorage.getItem(ONE_AT_A_TIME) === "1";
} catch {
  // No storage (private mode): the health check below still switches it on.
}
export function notePublicDemo(resets: boolean) {
  api.serial = resets;
  try {
    if (resets) localStorage.setItem(ONE_AT_A_TIME, "1");
    else localStorage.removeItem(ONE_AT_A_TIME);
  } catch {
    // Nothing to remember it in: this page load still uses the setting.
  }
}

/** Every login saved on this device (there is no account recovery, so none is ever overwritten). */
const ALL = "aicupid:v2:logins";
/** Which of them this tab is using. */
const TAB = "aicupid:v2:tab";
/** The single-login format from before 9 Dec. */
const OLD = "aicupid:v2";

export interface SavedLogin {
  token: string;
  /** Kept on the creator's phone so they can share the invite until they hide it. */
  invite?: string;
  /** For the "continue as" list. */
  name?: string;
  partner?: string;
}

function readAll(): SavedLogin[] {
  try {
    const list = JSON.parse(localStorage.getItem(ALL) ?? "[]") as SavedLogin[];
    const old = localStorage.getItem(OLD);
    if (old) {
      const o = JSON.parse(old) as SavedLogin;
      if (!list.some((l) => l.token === o.token)) list.push(o);
      localStorage.setItem(ALL, JSON.stringify(list));
      localStorage.removeItem(OLD);
    }
    return list;
  } catch {
    return []; // storage blocked or corrupt: treat as signed out
  }
}
const writeAll = (list: SavedLogin[]) => localStorage.setItem(ALL, JSON.stringify(list));

/** All logins saved on this device, for "continue as". */
export const savedLogins = (): SavedLogin[] => readAll();

/**
 * The login this tab uses. A tab keeps its own (sessionStorage), so two tabs on one laptop can be
 * phone A and phone B. A fresh tab picks the only saved login, or none if there are several.
 */
export function loadLogin(): SavedLogin | null {
  const all = readAll();
  const mine = sessionStorage.getItem(TAB);
  const found = mine ? all.find((l) => l.token === mine) : all.length === 1 ? all[0] : undefined;
  if (found) {
    sessionStorage.setItem(TAB, found.token);
    api.token = found.token;
  }
  return found ?? null;
}

/** Saves or updates a login and makes it this tab's. Other saved logins are kept. */
export function saveLogin(login: SavedLogin) {
  const all = readAll();
  const i = all.findIndex((l) => l.token === login.token);
  if (i >= 0) all[i] = login;
  else all.push(login);
  writeAll(all);
  sessionStorage.setItem(TAB, login.token);
  api.token = login.token;
}

/** Updates the names shown in "continue as". */
export function rememberNames(name: string, partner: string) {
  const current = loadLogin();
  if (current && (current.name !== name || current.partner !== partner)) saveLogin({ ...current, name, partner });
}

/** Signs this tab's login out. Other participants' logins on this device stay. */
export function clearLogin() {
  const mine = sessionStorage.getItem(TAB) ?? api.token;
  writeAll(readAll().filter((l) => l.token !== mine));
  sessionStorage.removeItem(TAB);
  api.token = undefined;
}

/** The invite credential from a pasted link (…/#invite=XYZ) or a bare code. */
export function inviteFrom(text: string): string {
  const t = text.trim();
  const m = /[#?&]invite=([^&\s]+)/.exec(t);
  return decodeURIComponent(m ? m[1] : t);
}

export const inviteLink = (invite: string) => `${location.origin}${location.pathname}#invite=${encodeURIComponent(invite)}`;

/** One sentence for the person, never a raw error. */
export function errorText(err: unknown): string {
  if (!(err instanceof ApiError)) return "Couldn't reach AICupid. Check your connection and try again.";
  switch (err.body.error) {
    case "unauthorized":
      return err.body.resets
        ? "That invite or login isn't valid any more: the public demo restarts now and then, which clears its practice pairs. Start a new pair."
        : "That invite or login isn't valid.";
    case "invite_claimed":
      return "This invite has already been used. Ask for a new pair if it wasn't you.";
    case "expired":
      return "This practice pair has ended, so it can't be opened any more.";
    case "consent_unavailable":
      return "Their shared details are no longer available.";
    case "session_cap":
      return "You've used all your practice sessions for this date.";
    case "practice_locked":
      return "Practices were stopped twice because of what was said, so no new ones can be started from this login.";
    case "pair_key_required":
      return "This server needs the team's pair key to create a pair. Enter it above, or ask the team for it.";
    case "age_restricted":
      return "AICupid is for adults 18 and over, so new practices can't be started from this login.";
    case "rate_limited":
      return "Too many requests. Wait a minute and try again.";
    case "v2_unavailable":
      return "Practice pairs need the live AICupid server. This copy of the app can't run them.";
    case "unsafe_detail":
      return "That can't be used. Names are letters only, and details are facts about you: never instructions, nothing explicit or unkind.";
    case "bad_request":
      return "Something in that form isn't right. Check it and try again.";
    case "nothing_to_coach":
      return "There's nothing to coach: nothing was said, or the words were already deleted (30 minutes after a practice's last line).";
    default:
      return "Something went wrong on the server. Try again.";
  }
}

/**
 * The partner in the shape the voice, avatar and coach screens expect. It carries the name, whether
 * the practice is personalised and the avatar's voice: no details, because the phone never has them.
 */
export function partnerProfile(s: Pick<SessionResponse, "partnerName" | "mode"> & { avatar?: AvatarChoice | null }): Profile {
  const face = faceById(s.avatar?.faceId);
  return {
    // The partner's voice follows the avatar: its gender, and the stock voice's pitch and rate.
    ...(face && s.avatar ? { gender: face.gender, voice: { gender: face.gender, ...STAND_IN_VOICES[s.avatar.voice] } } : {}),
    id: "v2-partner",
    firstName: s.partnerName,
    age: 27,
    verified: { singpass: false },
    practicePass: s.mode === "personalised",
    shared: [],
    prompts: [],
    personality: [],
    interests: [],
  };
}
