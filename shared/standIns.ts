// The stand-in face library. A face is a looping pair of clips (talk, listen) that the match picked
// at sign-up. Library faces only: never a person's own photo. Faces without clips are placeholders.
export interface StandInFace {
  id: string;
  label: string;
  talk?: string;
  listen?: string;
  poster?: string;
}

export const STAND_IN_FACES: StandInFace[] = [
  { id: "face-a", label: "A" },
  {
    id: "face-b",
    label: "B",
    talk: "/stand-ins/face-b/talk.mp4",
    listen: "/stand-ins/face-b/listen.mp4",
    poster: "/stand-ins/face-b/poster.jpg",
  },
  { id: "face-c", label: "C" },
  { id: "face-d", label: "D" },
  { id: "face-e", label: "E" },
  { id: "face-f", label: "F" },
  { id: "face-g", label: "G" },
  { id: "face-h", label: "H" },
];

export type StandInVoice = "warm" | "bright" | "calm";

/** Pitch and rate for each stock partner voice (gender still comes from the profile's voice). */
export const STAND_IN_VOICES: Record<StandInVoice, { pitch: number; rate: number }> = {
  warm: { pitch: 1.0, rate: 0.98 },
  bright: { pitch: 1.15, rate: 1.05 },
  calm: { pitch: 0.92, rate: 0.92 },
};

export const faceById = (id?: string) => STAND_IN_FACES.find((f) => f.id === id);
