# Requirements: avatar stand-ins

Supersedes the "realistic stand-in face" parts of `.kiro/specs/live-date/requirements.md` and `.kiro/steering/product.md`. Everything else in the live date spec stays as it is.

## Why

Realistic faces are hard to produce as a consistent set, can look uncanny on the live stage, and can be mistaken for a real person. A small library of friendly, stylised 3D avatars (in the spirit of Memoji, but original) is quicker to make, reads clearly as a simulation, and still gives the live date a face to talk to.

## Requirement 1: Avatar library

**User Story:** As a person joining AICupid, I want to choose from a few friendly avatars, so that my match practises with a face that stands in for me without being me.

1. The system SHALL offer a library of 6 avatars: 3 women and 3 men, all adults, all in one consistent stylised 3D style, with the same lighting, framing and background.
2. Each avatar SHALL have a still image, a voice gender (female or male) and a short description for screen readers. An avatar MAY also have a talk clip and a listen clip.
3. No avatar SHALL be based on a real person, a photo, or an existing character or brand (including Apple's Memoji). The UI SHALL NOT use the word "Memoji".
4. IF an avatar's still image cannot load, THEN the picker SHALL show that tile as "Coming soon" and not let it be picked, and the live stage SHALL show the faceless Afterglow silhouette.

## Requirement 2: Gender and avatar at sign-up

**User Story:** As a person joining AICupid, I want to say my gender and then pick from the avatars for it, so that the avatar my match sees fits me.

1. WHEN the sign-up picker opens, it SHALL first ask "Your gender" with two choices, Woman and Man, before showing any avatars. IF the profile already has a gender, THEN that choice SHALL be preselected.
2. WHILE no gender is chosen, the picker SHALL show no avatars and the hint "Choose your gender to see your avatars."
3. WHEN the user chooses a gender, the picker SHALL show only that gender's 3 avatars, as still images in one row, with no video. The other gender's avatars SHALL NOT be offered.
4. IF the user changes their gender after picking an avatar, THEN the picker SHALL clear the avatar pick.
5. WHEN the user plays a voice sample, the sample SHALL use the chosen gender with the chosen style (Warm, Bright, Calm).
6. WHEN the user saves, the system SHALL store the gender on the profile (`gender`, and `voice.gender` to match), store the avatar in `standIn` (same field and share key as today), and add `standIn` to the shared list, as today.
7. Gender SHALL be sign-up information like name and age: it SHALL NOT be a share key and SHALL NOT be sent to the AI.

## Requirement 3: Avatar on the live stage

**User Story:** As someone practising, I want the match's avatar to look like it is talking and listening, so that the date feels like a conversation.

1. WHILE the partner is talking, the stage SHALL show the match's avatar talking: the talk clip if the avatar has clips, otherwise the still image with a small movement on each spoken word and a soft lilac glow that brightens.
2. WHILE the partner is listening or thinking, the stage SHALL show the listen clip if the avatar has clips, otherwise the still image with a slow breathing movement.
3. WHERE the user has turned on reduced motion, the still image SHALL not move.
4. The partner SHALL speak with the avatar's voice gender and the match's chosen voice style.
5. The stage label SHALL read "{Name}'s chosen avatar · not {her/his/their} photo".
6. IF the match has no avatar, did not share it, or did not opt in to practice (generic partner), THEN the stage SHALL show the faceless silhouette, as today.
7. The avatar SHALL fill the stage on phone (390x844) and laptop (1440x900) with no visible edge or seam between the image and the stage background.

## Requirement 4: Consent and deletion (unchanged rules)

1. The avatar SHALL stay the `standIn` share key: consented like other details, never sent to the AI, not counted in the shared-detail count, and deleted when the 72-hour window ends.
2. The consent screen SHALL label it "Avatar" and describe it as "Avatar {n}, {voice} voice". The deletion list SHALL say "Their avatar choice".

## Requirement 5: Demo data

1. Mei Lin SHALL have gender female and use avatar F1 with the Warm voice.
2. Arjun SHALL have gender male and use avatar M1 with the Calm voice and share it, so the demo shows a male avatar. His shared-detail count SHALL stay 8.
3. Nadia SHALL have gender female and stay a generic partner with the silhouette.
4. The sample "me" profile SHALL have no gender, so the sign-up demo shows the gender question.

## Requirement 6: Size and speed

1. Each still image SHALL be a 1280x720 JPG of 250 KB or less. Each clip, if any, SHALL be H.264, no audio, 720p, 600 KB or less.
2. The picker SHALL load only the still images it shows.
