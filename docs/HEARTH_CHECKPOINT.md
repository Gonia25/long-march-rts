# Hearth Age character checkpoint

The baseline is Gonia25/long-march-rts at 6373c029d8983767d996fac96af237e81e9f2ea6. This is a private rendering checkpoint. It adds four playable character variants, new motion handling, contact shadows, foliage, visibility and performance fixes. It does not change unit costs, attack damage, movement speed, pathfinding or balance.

## Character budget

| Actor | Previous triangles | Checkpoint | At strategic zoom |
|---|---:|---:|---:|
| Clubman | 1,898 | 1,481 | 419 |
| Male civilian | 1,764 | 1,976 | 419 |
| Female civilian | 2,820 | 1,991 | 420 |
| Rock Slinger | 1,620 | 1,973 | 420 |

Counts refer to the displayed character mesh, excluding the two-triangle ground ring and independently attached carried goods. The old distant characters were plain rectangles. Mesh simplification keeps the shared motion samples. If the simplifier is unavailable, the detailed animated mesh stays in use. The male civilian and slinger deliberately spend a few hundred more triangles on clothing, heads and equipment. All four stay below 2,000.

The 19-joint character files embed their own paint and tools. The runtime compacts them to a material atlas and samples shared animation frames. The Clubman position and normal textures together fell from 17,082 KiB to 650 KiB, excluding the color atlas. See src/render/age1/units/hearth.ts for supported clips, team dye, atlas layout and motion packing.

## Movement and impact

Walk phase follows distance traveled. The Clubman uses the worker's actual cooldown reset to show contact and face the target, then recovers and winds up. The first hit can be immediate. The worker now transmits a saturated cooldown in the former padding byte of each 32-byte entity record. The simulation remains authoritative. In the duel test the existing simulation strikes every 14 ticks (0.7 seconds at 20 Hz) despite a nominal 1.4 seconds in the data. Treat that discrepancy as a separate balance decision. Contact timing is tested for Clubmen only. The slinger has an authored throw and release, and the worker models have distinct work cycles.

A unit leaving line of sight no longer creates a death, a death cue or a duplicate ghost. The original crowded melee spacing is still visible. The models are designed for the game's isometric camera. Faces and some shoulder joints remain angular in close study views.

## Scene

The renderer keeps all the placements and submits a camera-sized subset of props with space for shadows. Trees and berry bushes use baked images of procedural 3D geometry on camera-facing cutouts. These preserve texture detail at the fixed 45-degree pitch with two triangles per instance. Tree crowns fade over visible characters. This technique assumes the current camera pitch. Re-bake or replace the cutouts for a freely tilting camera.

## Measurements

Three timed Tiny Great Plains battles per build. Seed 1, Medium, 20 Clubmen per team, attack-move, ordinary fog. Measurements span the first 12 seconds of mutual damage. The automated 1,366 × 1,024 Chromium viewport drew to the game's 683 × 512 test canvas. Timing used Chromium 158 and ANGLE SwiftShader on CPU, with no screenshot readback. The attack command can reach a different simulation tick in each run, so outcomes and visible counts vary. The numbers are pooled by frame, including shadow passes.

| Metric | Baseline | Checkpoint |
|---|---:|---:|
| Average submitted triangles per frame | 6,637,166 | 153,775 |
| Average draw calls | 50.11 | 47.33 |
| Mean frame time | 1,235.93 ms | 193.46 ms |
| Software-rendered frames per second | 0.81 | 5.17 |

The largest of 171 measured checkpoint frames contained 165,913 triangles. The opening village at high quality, 27 tiles and a 1,800 × 1,013 canvas went from 6,635,530 to 93,191 triangles. Most savings come from scenery. These figures do not establish frame rate, battery use or long-session stability on iPad Safari. For deployment, test on the target device at game resolution. The upper-right overlay reports FPS and draw calls during play.
