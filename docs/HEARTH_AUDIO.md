# Hearth Age audio

## What to listen for

- Open a skirmish and switch between civilians. The selected character’s voice follows their model. A group has one speaker. A berry order, hunt, water run, woodcut, construction or mining job gets a matching reply. Repeating an order can produce a shorter acknowledgement.
- Compare two civilizations. Each has a different opening signal that returns on recruitment, plus subtle pitch variation. The underlying speakers are shared across civilizations.
- Pan past the lodge, woods, water and sheep, then rotate the camera. The stereo field follows the view. Pan away to quiet those sounds. A spooked deer makes a short burst of hoofbeats. Gathering from an inexhaustible spring or deposit still has work sounds.
- Start a fight. A local strike or damage starts percussion. Sustained fighting raises its level. After 12 simulation seconds without contact, a peaceful theme fades back in. The horn warns of damage to friendly units and buildings, with a 16-second cooldown. Victory and defeat each have a separate cue.
- Move the master, music, effects and voice sliders independently. Pause lowers the game mix while leaving menu sounds audible. Hiding the tab suspends audio. A new tap resumes playback if the device requires a gesture.

## How it works

The game sends fog-filtered presentation data to the observer in `src/audio/observer.ts`. It reads visible sling releases and cooldown resets for attacks, HP changes for hits, carrying changes for gathering and deposits, stride distance for footsteps, construction progress and confirmed losses. The observer never mutates the simulation. The mixer limits simultaneous feedback by choosing the nearest source in each group and spacing repeated sounds.

`src/audio/score.ts` alternates three original peaceful tracks with a loopable battle track. Combat and alerts follow simulation time. The mixer uses the audio clock for fades, dialogue ducking, voice cooldowns and transitions. Each layer can begin independently when its media is ready. A single failed file leaves the rest available. Procedural Web Audio covers essential warnings and combat effects if samples are missing.

## Asset maintenance

- `src/audio/recordings.ts` stores each MP3 slice as **start time and duration in seconds**, with silence between clips. Keep the indexes and audio files together. When replacing a bank, recheck every marker and bump the service worker cache version if its URL is unchanged.
- `src/audio/catalog.ts` contains the load list and civilization signals in the order of `data/civilizations.json`. The two civilian parts follow the same slot parity as the renderer. `src/audio/voiceBank.ts` maps tasks and speaker variants to the 86 available voice cues.
- The eight MP3s total 3.46 MB on disk. They decode to about 71 MB of PCM at native rates. The three mono banks use 24 kHz. The stereo music files use 32 kHz. Hardware-only decoders can use more memory at a higher sample rate. The battle track comes in on a downbeat and loops from 6 to 38 seconds.
- Run `npx vitest run src/audio` and `npm run typecheck`. The earlier procedural audio generator is independent of these recordings. The MP3s are the shipped media and have no build-time generation dependency. See [asset provenance](ASSETS_LICENSE.md#audio).
