// The avatar library: six friendly, stylised 3D avatars (3 women, 3 men), all adults, one consistent style.
// An avatar is what the match picked at sign-up to stand in for them. Library avatars only: never a
// person's own photo, a real person or an existing character. This replaces the older realistic faces.
export interface StandInFace {
  /** e.g. "avatar-f1". Saved on profiles as `standIn.faceId`, so keep ids stable. */
  id: string;
  /** "1" to "6", used in "Avatar 1, warm voice". */
  label: string;
  /** Voice gender for the partner. */
  gender: "female" | "male";
  /** Screen-reader description. */
  alt: string;
  /** Still image, always present in the library. If it fails to load the picker shows "Coming soon" and the stage the silhouette. */
  still: string;
  /** Looping clips. List them only for an avatar whose files are in its folder. All six library avatars have both. `talk` alone is still allowed (the stage plays it over the animated still), and so is no clip at all (the animated still). */
  talk?: string;
  listen?: string;
}

const still = (id: string) => `/stand-ins/avatars/${id}/still.jpg`;
/** Clip paths, for an avatar whose talk.mp4 and listen.mp4 are both in its folder (all six library avatars). */
const clips = (id: string) => ({ talk: `/stand-ins/avatars/${id}/talk.mp4`, listen: `/stand-ins/avatars/${id}/listen.mp4` });

export const STAND_IN_FACES: StandInFace[] = [
  { id: "avatar-f1", label: "1", gender: "female", alt: "Avatar with shoulder-length straight black hair, a side part, small gold hoop earrings and a cream knit top", still: still("avatar-f1"), ...clips("avatar-f1") },
  { id: "avatar-f2", label: "2", gender: "female", alt: "Avatar with long wavy dark-brown hair, round glasses and a sage-green blouse", still: still("avatar-f2"), ...clips("avatar-f2") },
  { id: "avatar-f3", label: "3", gender: "female", alt: "Avatar wearing a dusty-rose hijab and a light grey cardigan", still: still("avatar-f3"), ...clips("avatar-f3") },
  { id: "avatar-m1", label: "4", gender: "male", alt: "Avatar with short textured black hair and a navy T-shirt", still: still("avatar-m1"), ...clips("avatar-m1") },
  { id: "avatar-m2", label: "5", gender: "male", alt: "Avatar with wavy dark hair, a short neat beard and an olive overshirt", still: still("avatar-m2"), ...clips("avatar-m2") },
  { id: "avatar-m3", label: "6", gender: "male", alt: "Avatar with short side-parted black hair, black-rimmed glasses and a light-blue shirt", still: still("avatar-m3"), ...clips("avatar-m3") },
];

export type StandInVoice = "warm" | "bright" | "calm";

/** Pitch and rate for each stock partner voice (voice gender comes from the avatar or the profile). */
export const STAND_IN_VOICES: Record<StandInVoice, { pitch: number; rate: number }> = {
  warm: { pitch: 1.0, rate: 0.98 },
  bright: { pitch: 1.15, rate: 1.05 },
  calm: { pitch: 0.92, rate: 0.92 },
};

/** The avatar for a saved id. An older saved id (the retired realistic faces) finds nothing, and callers fall back to the silhouette. */
export const faceById = (id?: string) => STAND_IN_FACES.find((f) => f.id === id);

/** The three avatars for one gender. */
export const avatarsFor = (gender: "female" | "male") => STAND_IN_FACES.filter((f) => f.gender === gender);
