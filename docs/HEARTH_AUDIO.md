# Hearth Age audio

## What to listen for

- Choose **Watch a battle** and **The raid**. A sling has a release, a moving pass and, on damage, a separate impact. A scout thrusts a spear in melee. Clubs, shields, flesh and timber have different attacks and decays. Listen for wheels and axle noise before a ram hits, then a short low resonance and falling splinters. Concurrent slings and clubs leave room for the ram.
- A fighter can call on the approach to a direct attack or on striking. Several nearby attackers on the same side can answer together. Pain and loss have separate cues. The warning horn follows local damage with a 16-second cooldown. Orders and elder reports temporarily pull other voices, music and effects down.
- The first local contact starts drums. Sustained combat opens their high frequencies and brings back a phrase from the peaceful score an octave lower. As fighting dies away the phrase recedes, the drums soften and a village theme returns after 12 simulation seconds. Victory and defeat each have a separate cue.
- Select a scout and a ram crew. Try move, hold and attack orders. Each has a separate performance for each task. A group has one speaker. Civilian voices follow the model and distinguish food, hunting, water, wood, stone, ore and building. A repeated order can get a short assent. Shaman healing lines require a nearby ally recovering health.
- Each of the 15 civilizations has its own elder greeting and recruitment signal. Six regional traditions share situational elder calls. Unit actors are shared across civilizations, with small changes in pitch by faction and individual.
- Listen near the woodline, spring and lodge, then rotate the camera. The direction of the birds and water follows visible terrain. Deer move through the stereo field and a second visible sheep can answer. A quiet hearth has fire, vessels and occasional work around idle villagers. A damaged, burning structure makes a stronger fire sound.
- Gathering begins with tool contact, then follows actual changes to the carried load. Different loads rustle, knock or splash at drop-off. A live hunt opens with a spear and changes to quieter cutting. Construction moves from setting foundations to fitting timber and finishing taps.
- Test the independent master, music, effects and voice levels. Pause lowers the world while leaving menu sounds audible. Hiding the tab suspends audio. Another tap resumes playback if the device requires a gesture.

## Implementation

The live engine reads fog-filtered snapshots. A sling destination requires a visible release and target. An arrival alone never authorizes a hit. Cooldown changes may reveal a visible attacker's motion but supply no hidden target. Confirmed destruction can be heard for a visible enemy structure. Only local attacks and losses drive the score and alarm. The all-revealed recording viewer feeds each advanced tick to the same observer, including frames that advance several ticks. Seeking clears audio history.

`src/audio/combat.ts` limits concurrent sounds by weapon and material, with one additional quieter attacker for depth. It bakes the resonant body of an impact once per match. `village.ts` handles work, animal movement, completion and footsteps. `soundscape.ts` locates audible features around the camera. `mix.ts` filters distant sources and shares two short outdoor reflections per positional effects or call bus. The call bus follows the voice slider. UI and final signals retain their separate pause behaviour.

`score.ts` alternates three original peaceful tracks. The war track loops between 6 and 38 seconds. The two answering phrases use the existing Journey and River recordings, with a high-pass filter to leave space for the drums. Contact and alerts follow simulation time. Fades, voice limits and throttles use the audio clock. Asset loading and audio variation never change simulation data or its random stream.

## Asset maintenance

- The nine self-hosted Hearth MP3s total 3,497,220 bytes. The four mono banks use 24 kHz. Five stereo score files use 32 kHz. Only the selected elder tradition is requested separately. Hardware-only decoding can consume more memory at a higher sample rate.
- `recordings.ts`, `contact.ts` and `regionalClips.ts` use gapless offsets and durations in seconds. Some WebKit decoders retain 1,105 samples of MP3 priming. `mix.ts` recognises measured padded lengths and advances starts and loop boundaries at the original asset rate. When replacing a bank, recheck both decoders and update the length table.
- Keep changed marker sets paired with a new cache key in `catalog.ts`. Vite uses the same key for the offline cache and fingerprints the build. The original procedural assets remain independent of the MP3s. See [asset provenance](ASSETS_LICENSE.md#audio).
- Run `npx vitest run src/audio`, `npm run typecheck`, `npm test` and `npm run build`. Check the mixer, touch orders, save/resume and the built-in battle on both Chromium and WebKit. Real hardware still matters for latency, interruption recovery and speaker balance.
