# Hearth Age world rendering

## What owns the picture

The world takes the existing isometric camera footprint and a visibility-filtered render snapshot. Zoom limits, pitch, pan, touch mapping, picking, unit state, attacks, resource sites, building foundations and the replay clock stay with their existing owners. The lighting and scenery code never sends a game command. None of the reference art is shipped.

### Light, contact and readability

- Fit the directional shadow camera to the four projected corners of the playing field, with clearance for the tallest roofs. Snap the projection to whole shadow texels so light stays on the ground while panning. The player camera follows the original target exactly.
- On High, close characters and wildlife reuse the same vertex-animation textures and fractional pose blend for the depth pass. Where the vertex indices match, the depth pass borrows a smaller triangle list from the existing distance kit. Full colour uses the original geometry. Stealth instances and distant groups skip that pass. Auto iPad and Medium retain the oriented contact shapes and receive shade. Low needs no shadow map.
- Warm sun, cool sky illumination and softer reflected light on exposed edges separate overlapping units. The existing atlas supplies surface gradients for straw bundles, weathered wood, hides and cloth. Firelight on High comes from up to eight visible completed halls. Hidden halls are removed from the shader inputs. Damage fire never receives a ground pool.
- The existing display pass filters diagonal edges, shades drifting clouds in world coordinates and compresses bright areas. Sunset and Blue hour remain photo presets. Low uses its existing direct render path. No extra full-screen targets.

### Ground and river

- A 512 × 512 procedural tile replaces a texture slot. Mipmaps integrate small stems and chips at a distance. Tablet and Medium presets use trilinear sampling for the overlapping ground layers. Upright rock faces keep their anisotropic filtering. Existing contact, slope, village wear and travel masks control grass, exposed rock, mud and beaten earth. Resource stamps follow known sites. A felled grove changes its shade without changing the map.
- The smooth river profile is a row lookup for continuous channels. Broader or disconnected waters use wind ripples. A 128 × 128 wave field and the profile add about 86 KiB on a typical graded map. The water reflects an approximation of the sky and bank masks. It receives the same directional shadow map and draws before ground markers. Low keeps its lightweight ground and water path.
- The graded water mesh follows the extent of the static wet mask in four-tile strips, with a texel of padding for linear filtering. Passability, ford reachability and resource access remain independent of this mesh. Trees turn toward the viewer for colour and toward the sun for depth.

## Reproduction

Run `npm ci`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:e2e` with the project's Playwright browsers installed. The normal browser suite starts on Low. The dedicated High test enters the built-in River Valley recording, takes command and checks both shader diagnostics and WebGL state. The app uses a reduced WebDriver drawing surface for automated browser runs.

For a manual check, use the example replay, take command and open the paused plan. Compare the close view with the wider view after a two-finger pinch. Resume, issue an attack move and pause. Check the minimap edge and fog, then rotate a paused photo through Daylight, Sunset and Blue hour. Leaving photo mode should restore the original view and tick.

For matched exports use the built-in River Valley recording, seed 1, with the ford checkpoint at tick 5460. At 20 simulation ticks per second the next 400 ticks supply 1,200 fixed-rate samples at 60 Hz. Preserve the recorded camera and orders. A separate overview still uses tick 5626 and camera (68.5, 53.8), yaw 35°, horizontal span 29 tiles. Compare against `d53bd7b`. Offline capture speed and the presentation rate of the MP4 are separate from live frame rates. The game's VRAM estimate covers character textures, building sheets and the directional map only.
