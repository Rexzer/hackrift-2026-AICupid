# Making more stand-in faces

> The library now uses stylised 3D avatars, not realistic faces. For new avatars see [avatar-prompts.md](avatar-prompts.md). This page only covers the old realistic faces.

Each face needs two short looping clips: `talk.mp4` (she speaks) and `listen.mp4` (she listens and nods). Make them in the Gemini app (Veo), not with the API key: video generation is not part of the free API tier.

Save them as `web/public/stand-ins/<face-id>/talk.mp4` and `listen.mp4`, add a `poster.jpg` (one frame), and fill in the clip paths for that face in `shared/standIns.ts`. No other code changes.

Use fictional people only, never a real or famous person. Keep the same face, framing and background across a face's two clips.

## Talking clip

> A photorealistic 8-second video of a fictional [woman/man] in their mid-20s, Singaporean, not resembling any real or famous person. Head and shoulders, centred, at eye level, looking straight into the camera as if on a video call during a relaxed first date. [She/He] talks naturally and warmly, with small head movements and a friendly smile. Background: a cosy café at dusk with warm, softly blurred lights. The camera is completely still, with no zoom or movement. [She/He] starts and ends in the same neutral, relaxed pose so the clip loops seamlessly. Natural skin and soft lighting, no text, no logos, no music.

## Listening clip

> Same person, same café, same framing and still camera, 8 seconds. [She/He] listens attentively with mouth closed, nods gently, smiles slightly and blinks naturally. Starts and ends in the same pose so it loops seamlessly. No text, no logos, no music.

## Cleaning a clip for the app (optional, needs ffmpeg)

Remove audio and blend the end into the start so the loop has no jump (0.6 s crossfade):

```
ffmpeg -i in.mp4 -filter_complex "[0:v]split[a][b];[a]trim=start=0.6,setpts=PTS-STARTPTS[m];[b]trim=0:0.6,setpts=PTS-STARTPTS[h];[m][h]xfade=transition=fade:duration=0.6:offset=<length minus 1.2>,format=yuv420p[v]" -map "[v]" -an -c:v libx264 -crf 26 -movflags +faststart out.mp4
```

Face B in this pack was made this way from two Gemini clips (landscape 1280 x 720; the app crops it to the face).
