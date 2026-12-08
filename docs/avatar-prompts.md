# Making the avatars in Gemini

Six original avatars: 3 women (F1 to F3) and 3 men (M1 to M3). Stills are required. Talk and listen clips are optional: an avatar without clips still works, using the still with gentle motion.

Don't type "Memoji" or name any app, brand or character in the prompts. The avatars must be original.

## 0. Lock the art style (optional, 5 minutes)

To compare looks before committing, ask Gemini for a style test:

> Make a 2x2 grid of four original stylised 3D cartoon portraits of the same friendly woman in her late twenties, each in a slightly different style: (1) soft rounded clay-like 3D, (2) glossy animated-film 3D with big expressive eyes, (3) flatter, simpler 3D with matte pastel shading, (4) semi-realistic 3D with subtle features. Same pose in all four: head and shoulders, facing the camera, calm warm smile, mouth closed. Deep charcoal background fading to black, gentle lilac rim light from the left. No text, no logos, not based on any real person or existing character.

Pick the one you like, then add a few words from it to the style prompt below (for example "soft clay-like" or "glossy animated-film").

## 1. Make F1 first

In the Gemini app, ask for an image with the style prompt below, followed by F1's description. Regenerate until you like it. F1 sets the style for the whole set.

**Style prompt (use for every avatar):**

> An original stylised 3D cartoon character portrait in a soft, rounded, friendly style: smooth matte skin, large expressive eyes, simple clean shapes, like a polished animated-film avatar. Adult in their late twenties. Head and shoulders, facing the camera, centred, calm warm smile, mouth closed. Soft studio light with a gentle lilac rim light from the left. Plain background: deep charcoal (#141318) fading to pure black at the edges, with a faint lilac glow behind the head. Landscape 16:9. The character sits in the middle third of the frame, eyes about 38% from the top, shoulders visible, nothing cut off at the top of the head. No text, no logos, no props, not based on any real person or existing character.

## 2. Make the other five from F1

Attach the F1 image you picked and say:

> Same art style, lighting, framing and background as the attached image, but a different original character: [description]. Keep everything else identical.

## Descriptions

| Avatar | Description |
|---|---|
| F1 | a woman with shoulder-length straight black hair with a side part, light-medium skin, small gold hoop earrings, cream knit top |
| F2 | a woman with long wavy dark-brown hair, warm brown skin, thin round glasses, sage-green blouse |
| F3 | a woman wearing a dusty-rose hijab, medium-brown skin, light grey cardigan |
| M1 | a man with short textured black hair, light skin, navy crew-neck T-shirt |
| M2 | a man with wavy dark hair, deep brown skin, a short neat beard, olive overshirt |
| M3 | a man with short black hair in a neat side part, medium skin, black-rimmed glasses, light-blue Oxford shirt |

## 3. Optional: talk and listen clips

Only after all six stills are done (video generations are limited on the free plan). Start a video from the still (attach it as the first frame), 8 seconds.

**Talk:**
> Animate this exact character. They are talking warmly to someone just off camera at eye level: natural mouth movement as if speaking, small head movements, occasional blinks. Static camera, same framing, background unchanged. No text, no music.

**Listen:**
> Animate this exact character listening attentively: mouth closed with a slight smile, gentle nods, blinks, a small breathing movement. Static camera, same framing, background unchanged.

## 4. Hand-off

Download each at the largest size and name them `f1.png`, `f2.png` ... `m3.png` (clips: `f1-talk.mp4`, `f1-listen.mp4` and so on). Claude can crop and compress them to the right size (1280x720 JPG of 250 KB or less; clips trimmed to a seamless loop, no audio, H.264 720p) and put them in `web/public/stand-ins/avatars/avatar-<id>/` as `still.jpg`, `talk.mp4` and `listen.mp4`.
