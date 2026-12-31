# Hearth Age world rendering

## What owns the picture

The world takes the existing isometric camera footprint and a visibility-filtered render snapshot. Zoom limits, pitch, pan, touch mapping, picking, unit state, attacks, resource sites, building foundations and the replay clock stay with their existing owners. The lighting and scenery code never sends a game command. None of the reference art is shipped.

### Light, contact and readability

- Fit the directional shadow camera to the four projected corners of the playing field, with clearance for the tallest roofs. Snap the projection to whole shadow texels so light stays on the ground while panning. The player camera follows the original target exactly.
- On High, close characters and wildlife reuse the same vertex-animation textures and fractional pose blend for the depth pass. Fitted humans cast from a smaller articulated outline with separate feet, hands and weapon. After the shadow draw the renderer restores the current colour index list. Stealth instances and distant groups skip that pass. Auto iPad and Medium retain the oriented contact shapes and receive shade. Low needs no shadow map.
- Warm sun, cool sky illumination and softer reflected light on exposed edges separate overlapping units. The existing atlas supplies surface gradients for straw bundles, weathered wood, hides and cloth. Firelight on High comes from up to eight visible completed halls. Hidden halls are removed from the shader inputs. Damage fire never receives a ground pool.
- The existing display pass filters diagonal edges, shades drifting clouds in world coordinates and compresses bright areas. Sunset and Blue hour remain photo presets. Low uses its existing direct render path. No extra full-screen targets.

### Village and formations

- Each roof uses the slope and profile of its regional kit. The shelter, doorway, thatch courses, tied crown and standard share one indexed building batch per kit. The same instance transform sets the visible roof and cooking vent. Only huts from observed settlements with a completed hall can emit cooking smoke. Smoke from actual damage takes priority in the existing pool.
- The material atlas carries wood grain, reed ends and the shadows below the eaves. Static palisades, logs and hide racks share the building material. Low and tablet presets evaluate broad lighting at the vertices. On Low the terrain contact channel carries the projected eaves and rails, with no extra light or depth pass.

### Buildings and stockades

The hall, dwelling and eight working buildings are assembled from rings, shaped beams, fitted panels and short indexed strips. The smoke collar, layered roof, doorway, sill and entry posts follow the same local coordinates from construction to damage. The low screens around a settlement use the same hewn timbers as its defences. Only an actual palisade wall participates in a defensive run.

- A visible panel meets its same-owner neighbour at the shared edge, including the rope height. Corners cut between the two edge midpoints. A junction can use several short panels on one building slot. A missing or enemy tile ends the run. Plain panels and panels with standards have separate batches so the poles and cloth are only submitted where visible. The irregular spacing never changes which tiles block movement.
- A 32 × 32 height field baked once per kit measures shelter beneath projecting roofs and rails. The surface byte and shelter byte travel with each vertex. The depth pass uses the first section of the same index buffer, skipping fine lashings and chips. The colour pass restores the entire range. Both tiers use the same owner attribute. Pinching between them rebinds existing buffers.
- Culling includes the shadow projected by the joint bounds of both tiers. On a static view, unchanged building snapshots reuse their instance data. Fog, construction, repairs, a change in ownership or civilization and a changed hut plan invalidate the retained values. A camera move rechecks the view independently.
- In the close camera band, joinery smaller than a device pixel switches to the combat mesh below 29 drawing-buffer pixels per tile and back at 33. The wider camera bands always retain dimensional buildings. The camera settings, resolution governor and selection rules are unchanged.
- The installed building sheet is [timberwork.webp](../public/assets/age1/buildings/README.md). Each building uses one surface sample per fragment. A separate 256 × 256 sheet supplies the fifteen existing seals on the cloth. A burning offering bowl and a hall entrance use the same fire batch and pulse. Unfinished scaffolds have no firelight.

### Hearth figures

The seven [human rigs](../public/assets/age1/units/README.md) have fitted bodies, sculpted heads and role-specific gear. The shoulder straps, pelts, hems, legs and hands follow the original skeleton. The two ram operators share the cart draw and keep their hands on the moving handle. Each operator bends the arms and braces the legs against the cart stroke.

- At load time the renderer adjusts the stance in the original idle, travel and melee keys. A two-bone solve keeps the ankle height and toe rotation through the weight transfer. The upper body releases the guard through the authored strike. The civilian work and carry actions, casts, falls and simulation timing remain unchanged.
- Each non-hero human has two profiles. Only displaced points need extra pose columns. Two 16-bit addresses per vertex select the profile by a stable unit seed in both light and shadow. The draw count and animation sampler count stay the same. Clubmen, slingers and scouts also have a second watchful idle.
- A shared strip of seams, pelt, skin shading and windings fills free space in the prop atlas. Each fitted rig uses a 512-pixel square sheet, 384 on Low. The material uses baked contact shade, skin and clothing masks, regional pigment, team dye and the existing 15 clasps. The ram retains its timber sheet.
- The desktop and tablet paths choose index lists using the actual drawing-buffer width per tile, the existing zoom limits and visible group size. Hysteresis keeps the list stable during small pinch adjustments. Three lists built offline keep joints, weapon grips and footwear distinct. Dense formations can still use the lighter crowd outlines. All lists share the same animation and fractional pose. For poses occupying a single texture row, linear filtering at texel centres blends adjacent rows. Other formats retain explicit interpolation.

### Ground and river

- A 512 × 512 procedural tile supplies fine detail. Run `node tools/hearth-grain.mjs` to regenerate `hearthland.jpg` from the existing local CC0 scans. Its three linear channels carry meadow, shale and soil variation. A separate grass normal remains on the graded path. Mipmaps integrate small stems and chips at a distance. All presets use trilinear sampling for the overlapping ground layers. Upright rock faces keep their anisotropic filtering. Existing contact, slope, village wear and travel masks control grass, exposed rock, mud and beaten earth. Resource stamps follow known sites. A felled grove changes its shade without changing the map.
- The smooth river profile is a row lookup for continuous channels. Broader or disconnected waters use wind ripples. A 128 × 128 wave field and the profile add about 86 KiB on a typical graded map. The water reflects an approximation of the sky and bank masks. It receives the same directional shadow map and draws before ground markers. Low keeps its lightweight ground and water path.
- The graded water mesh follows the extent of the static wet mask in four-tile strips, with a texel of padding for linear filtering. Passability, ford reachability and resource access remain independent of this mesh. Trees turn toward the viewer for colour and toward the sun for depth.

The ground mesh keeps fixed world UVs. Only rows intersecting the padded camera bounds are submitted on graded presets. Opaque objects write depth before the ground. Large receivers use three fixed, hardware-filtered shadow comparisons. The renderer updates the feathered exploration mask when visibility changes. Entity visibility still comes directly from the simulation.

Tree crowns share one instanced batch and low plants share another when both atlases load. A byte per instance selects the species. UV bounds trim transparent corners before rasterization and preserve the root and wind phase during felling. The mesh fallback remains available if an atlas fails to load.

## Reproduction

Run `npm ci`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:e2e` with the project's Playwright browsers installed. The normal browser suite starts on Low. The dedicated High test enters the built-in River Valley recording, takes command and checks both shader diagnostics and WebGL state. The app uses a reduced WebDriver drawing surface for automated browser runs.

For a manual check, use the example replay, take command and open the paused plan. Compare the close view with the wider view after a two-finger pinch. Resume, issue an attack move and pause. Check the minimap edge and fog, then rotate a paused photo through Daylight, Sunset and Blue hour. Leaving photo mode should restore the original view and tick.

For matched exports use the built-in River Valley recording, seed 1, with the ford checkpoint at tick 5460. At 20 simulation ticks per second the next 400 ticks supply 1,200 fixed-rate samples at 60 Hz. Use the same camera path for both exports and preserve the recorded orders. A separate overview still uses tick 5626 and camera (68.5, 53.8), yaw 35°, horizontal span 29 tiles. Use `56d5b772c441b6d432f62b4d9d721160859131b2` as the baseline for the village and formation pass. At the same tick a wider view centres on (64, 50.5), yaw 45°, span 39 tiles. The settlement view centres on (30.5, 49.5), yaw 45°, span 23 tiles. The ford uses tick 5290, (49, 72.5), yaw 30°, span 23 tiles. Offline capture speed and the presentation rate of the MP4 are separate from live frame rates. The game's VRAM estimate covers character textures, building sheets and the directional map only.

For the fitted character comparison, use `7c673601ff1459e19de5b6d56374338e1526d7a5` as the baseline. On High at 1280 × 720, tick 5626 has simulation fingerprint `3054015390294956288`. The replay export camera centres on (70.29908854, 55.24940683), yaw 45°, span 18.11212384. Compare this frame and the 29-tile overview above. The export frame went from 129,877 to 116,749 visible triangles at 67 draws and the overview from 122,176 to 108,094 at 72 draws. The in-game texture estimate fell from 94.32 to 61.56 MiB. These are scene counters. Measure frame time separately in the running app.

For the architecture comparison use `817f65e551131567d6721b276041c3120989cd20` as the Hour 3 baseline. On River Valley at tick 5626, compare the High settlement at (30.5, 49.5), yaw 45°, span 23 and the High overview at (68.5, 53.8), yaw 35°, span 29. The wide Auto iPad view centres on (64, 50.5), yaw 45°, span 39. These use the same 1280 × 720 replay and the ordinary camera pitch.

The separately supplied native benchmark arranges a scene for art review. Keep its original inputs and runner, with seed 1, High, 1280 × 524, centre (48, 48), yaw 20°, pitch 39° and span 30. Compare the five snapshots from ticks 1004 through 1020 at four-tick intervals. Check every field of `info` except the renderer counters, including the orders, hashes and entity poses. This fixture and the normal game replay serve different purposes. Fixed-rate sampling in either export does not measure device FPS.
