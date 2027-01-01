# March figures and vehicles

The live renderer calls `buildEraUnitKit(id)` on first sight of a later-age unit.
`wardrobe.ts` maps 146 regular IDs and 15 Guild IDs to their own costume,
period finish and modelling family. The Hearth layer retains its own cast,
including the cart and the two fitted civilian variants.
A model depicts the type in the visible snapshot. The renderer never infers an
upgrade, order, target or combat outcome from the owner's age.

## Art and construction

The Ages 02–06, 07–12 and 13–18 production boards and asset mappings in the
Long March handoff informed these original shapes. All geometry, pigments and
surface patterns use local recipes. The two figure renderers share the
face study in `../characterRelief.ts`. No reference sheet is loaded
by the game. Commander models use period dress and symbolic equipment.

- The Hearth arm, leg and face contours inform the section measurements
  in `anatomy.ts`, `countenance.ts` and `court.ts`. Sleeves and hands are fitted
  in the March bind pose. `stock.ts` supplies the mounts and hound,
  `carapace.ts` the articulated synthetic shells.
- Figures share sockets for the hands, bowstring, weapons and medical kit.
  Riders reuse the grips but have a seated body, saddle and alternating
  diagonal hoof pairs. Wagons, throwers, tracked hulls and walkers each have their own
  chassis. Naval profiles progress from lashed logs to carrier decks. Biplanes,
  swept wings and tandem rotors keep separate outlines.
- `Form` turns tapered sections, bevels, plates and doubled fabric into one
  indexed geometry per tier. Colour, team mask and UV use unsigned bytes.
  Normals and motion use signed bytes. Local coordinates use native half
  floats when supported. A vertex occupies 18 bytes on that path and
  24 on the fallback. Indexing uses three bytes per triangle up to 255
  vertices and six beyond that. The mask reserves two low bits for the
  finish. Painted parts have priority over borders when assigning team dye.
- The shared swatch sheet is a 256 × 256 single-channel texture generated
  locally with 29 padded samples. Twelve full panels, eight small insets
  and nine woven heraldic devices share the same sheet. The last strip
  stores distances to gilded threads. `relief.ts` combines corner-weighted
  normals and short-range surface occlusion at kit creation time. The
  colour channels carry the resulting shadows without a new draw pass.
  Opaque and concealed draws share it. The first visible material creates it,
  and the last releases it. The full mip chain uses 87,381 bytes.
- Close, combat and strategic geometry use the existing 30- and 55-tile
  boundaries. Across the roster, the mean is about 289, 102 and 16 triangles
  per actor, respectively. All 161 kits together occupy 1,266,930 bytes
  of vertex and index arrays (1,601,340 on Float32), up from 1,212,270
  and 1,533,480 respectively.

These totals count one copy of each later ID across all tiers. The baseline
is 258dffb (the merged Scorpion II finish). The counts exclude instance buffers, the separate Hearth cast,
optional inspection geometry, shadows, textures and driver overhead. Actual frame costs depend on the
visible roster, resolution, fill, culling and enabled shadow passes.

| Tier | Before triangles | Current triangles | Before vertices | Current vertices |
|---|---:|---:|---:|---:|
| Close | 43,210 | 46,481 | 37,212 | 39,103 |
| Combat | 16,510 | 16,351 | 13,672 | 13,825 |
| Strategic | 2,655 | 2,534 | 2,651 | 2,807 |

For the 17 later commanders, `buildHeroPortrait` can supply an extra
inspection mesh. At the normal camera's closest zoom the cap is three
visible commanders. The limit rises to twelve at 12 tiles or closer.
The renderer stays on the compact kit above 19 tiles, on Low, or below
34 render pixels per tile. Each inspection mesh is built on demand, uses
the existing motion and team streams, and is released with the archetype.
`portrait.test.ts` checks the 4,800-triangle and 128 KiB limits per mesh,
including on the floating-point fallback.

At strategic zoom the two feet retain separate phases. Mounted figures keep the rider's
equipment and a simplified pair of hooves. Vehicles carry exposed wheel
faces, and fishing tackle retains its pivot through the zoom change.

## Motion and input

Local forward is +Z. `marchRig` assigns a cycle length and motion family
to each model. `MarchPoses` measures movement in consecutive visible
snapshots and interpolates the gait at display time. Entry into view,
a gap over four ticks or a rewind resets the pose. A visible cooldown
reset starts a release unless the packet marks a delay. A cast, a support
gesture or a stationary fishing gain drives the corresponding equipment.

The visual heading follows the shortest arc across native waypoints. The
turn rate depends on the chassis. Interpolation retains the incoming tangent
when the next turn continues in the same direction. A reversal discards that
tangent immediately, and a confirmed release uses the actual aim. Only the
orientation changes. Travel, terrain, selection and collision still use the
native path. Fixed-wing models bank during travel and settle in place when
the game stops them. They have no extra orders, route smoothing or circling.

The four-float pose attribute is shared by every tier and by the depth pass.
On walking rigs, X stores stride plus four times the gait variant. On
foot and mounted rigs the next bits carry a signed turn weight in bands
of 16. The hat, head, hem and cape can trail a change of heading without
delaying the actor. Y stores signed foot lift plus the idle breath. On machines, X is a turning
angle or the rolling/rowing phase. Y stores the drive weight and stable
phase, including a signed hull roll for vessels, plus 2,048 times the
chassis variant. Z blends a negative guard or anticipation into a positive
confirmed action and back to readiness. W stores rig kind and hit or fall.
The eight walker profiles in `walkerProfiles.ts` share the fitted foot
travel between the close mesh, strategic silhouette and audio stride clock.

Each vertex stores three signed bytes. Ordinary points encode stride,
clearance and throw. Articulated parts use two offsets from a pivot in
1/64-tile steps and a tag. `ARM_MOTION` defines the arm tags. The drawing
hand, string centre and nock share a pivot, while the outer ends of the
strings follow the bow limbs. The close-tier arrow folds away on release
so it cannot remain nocked alongside the departing visual. Wheel faces,
tackle, propellers, the relay dish and siege arms use their own pivots.
Assign these after building the part and before scaling it with `Form.fit`.
Signed channels from −75 to −79 animate the head and cloth. The range
−115 to −127 carries local motion for links, vents, suspended fittings,
hull foam and other ornaments. These channels never establish a release.

Each later actor streams yaw and translation in four float values. Retain
Three's CPU matrix for bounds, selection and compatibility. Use the same
planar transform for the depth pass. When growing or changing LOD, copy
both the pose and transform attributes and preserve any pending writes.

The equipment and bearer share the instanced colour pass. The directional
shadow pass uses the same pose where shadows are enabled. Ground contacts
remain a separate layer. A confirmed loss may briefly retain the last
painted pose for a fall. These fading actors have no selection surface.

`rigCoverage.test.ts` checks the role bindings and footfall phases of all
161 later kits at all three zoom tiers, plus wheel clearance and grip
attachments. `nativePresentationAudit.test.ts` exercises representative
orders and snapshots in the simulation.

All 15 air units use the same flight level at every zoom. Hit testing uses the
fuselage and the projected ellipse of the ground ring, retaining a gap where
ground troops remain selectable. Rectangle and lasso selection follow the
fuselage. The renderer keeps the full height between the ring and the aircraft
in its culling bounds. The Nano-Medic remains a ground unit as defined in the
catalogue.

## Portraits and maintenance

The command and selection icons share one WebP sheet. The offline baker
rasterizes the actual close geometry or commander inspection cut with
its normals, colours and UVs,
a directional shadow map and fourfold linear supersampling. It uses a
representative blue livery and the Hearth-Timber architectural tradition
for the 38 later structures. These are static portraits. Regional variants,
damage states and visual evolutions remain in the world renderer.

Run these commands from the repository root after changing the models or
baked masonry texture.

```sh
node tools/era-portraits.mjs
npm test -- src/render/eraUnits tests/sim/input_targeting.test.ts src/render/selection.test.ts
```

The baker uses the existing Vite and Sharp development dependencies.
`src/ui/hud/eraPortraits.ts` lists the source IDs in atlas order. Append a new
ID there, supply its model and rebuild the sheet together. The atlas holds
16 × 13 cells of 64 × 64 pixels. The nine free cells leave room for additions.

## Hearth figures

Use Node 22.18 or newer to refit the six skinned bodies from the checked-in
masters. Run the portrait capture with Playwright Chromium installed or with
`CHROMIUM_PATH` set to the local browser executable.

```sh
node tools/hearth-figures.mjs tools/hearth-masters public/assets/age1/units civilian civilian_f clubman slinger scout shaman
node tools/hearth-portraits.mjs
```

`tools/hearth-anatomy.mjs` reuses the original limb and portrait sections.
The garments, hair, tools and dyes remain role specific. The shipped files
retain the 19-joint rigs, clip times and socket tracks. The six fitted poses
use the fourth half-float position lane for normal Z and an RG8 texture
for normal XY. The existing filter blends both samples in the same frame.
The ram operators are part of their vehicle. Scorpion II keeps his original
field and court files. Keep the exact GLB version queries synchronized in
`gltfKits.ts` and the production precache in `vite.config.ts`.
