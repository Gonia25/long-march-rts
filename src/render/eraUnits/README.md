# March figures and vehicles

The live renderer calls `buildEraUnitKit(id)` on first sight of a later-age unit.
`wardrobe.ts` maps 146 regular IDs and 15 Guild IDs to their own costume,
period finish and modelling family. The Hearth layer keeps its original actors.
A model depicts the type in the visible snapshot. The renderer never infers an
upgrade, order, target or combat outcome from the owner's age.

## Art and construction

The Ages 02–06, 07–12 and 13–18 production boards and asset mappings in the
Long March handoff informed these original shapes. All geometry, pigments and
surface patterns are authored in this directory. No reference sheet is loaded
by the game. Commander models use period dress and symbolic equipment.

- Figures share sockets for the hands, bowstring, weapons and medical kit.
  Riders reuse the grips but have a seated body, saddle and alternating
  diagonal hoof pairs. Wagons, throwers, tracked hulls and walkers each have their own
  chassis. Naval profiles progress from lashed logs to carrier decks. Biplanes,
  swept wings and tandem rotors keep separate outlines.
- `Form` turns tapered sections, bevels, plates and doubled fabric into one
  indexed geometry per tier. Colour, team mask and UV use unsigned bytes.
  Normals and motion use signed bytes. A complete vertex costs 24 bytes,
  with six more bytes of indices per triangle. Painted parts have priority
  over their borders when the compiler allocates the owner's dye.
- The shared swatch sheet is a 256 × 256 single-channel texture generated
  locally, with 16 padded fabric, skin, leather, metal and wood samples.
  Opaque and concealed draws share it. The first visible material creates it,
  and the last releases it. The full mip chain uses 87,381 bytes.
- Close, combat and strategic geometry use the existing 30- and 55-tile
  boundaries. Across the roster, the mean is about 285, 106 and 15 triangles
  per actor, respectively. The complete set of vertex and index arrays for
  all 161 kits totals about 1.59 MiB. These are mesh costs only. They exclude
  instance buffers, shadows, the rest of the scene and driver overhead.

For comparison, the original 22cbeb9 registry measurements and the indexed
kits below count one copy of each later ID. Actual scene totals also depend
on the visible mix, culling, ground contacts and shadow passes.

| Tier | Before triangles | Current triangles | Before vertices | Current vertices |
|---|---:|---:|---:|---:|
| Close | 34,840 | 45,932 | 104,520 | 37,319 |
| Combat | 23,184 | 17,048 | 69,552 | 13,410 |
| Strategic | 322 | 2,486 | 966 | 2,235 |

The close tier spends more triangles on silhouette and equipment while
sharing vertices across adjacent surfaces. Strategic actors gain a heading
and a three-dimensional profile, replacing the previous two-triangle cards.

## Motion and input

Local forward is +Z. `MarchPoses` uses the display tick for the gait and derives
a short release from a visible attack cooldown reset. Entry into view, gaps of more
than four ticks and rewind reset the pose. Three signed bytes per vertex describe stride,
clearance and throw, or an offset from a rotor, wrist or throwing-arm pivot.
The equipment animates in the same instanced colour pass as its bearer.
The directional shadow pass uses the unposed mesh. Ground contacts remain
a separate shared layer.

All 15 air units use the same flight level at every zoom. Hit testing uses the
fuselage and the projected ellipse of the ground ring, retaining a gap where
ground troops remain selectable. Rectangle and lasso selection follow the
fuselage. The renderer keeps the full height between the ring and the aircraft
in its culling bounds. The Nano-Medic remains a ground unit as defined in the
catalogue.

## Portraits and maintenance

The command and selection icons share one WebP sheet. The offline baker
rasterizes the actual close geometry with its normals, colours and UVs,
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
