# Later architecture and battle feedback

## Architecture

The playable renderer constructs a building kit on first use and reuses its instances. The entry point is `src/render/era2/architecture.ts`. Its four sets of builders cover the 38 building IDs introduced after Hearth. A 2 × 2 farm plot gains rows of mechanized crops and a riveted hopper at Age 9, then a greenhouse at Age 13. The clinic changes at Age 14. Both get their final skins at Age 16.

The 4 × 4 Home Base and 2 × 2 Dwelling also change their appearance with the owner’s era. The same home still performs the same jobs. `src/render/era2/capitals.ts` pairs each public landmark with a smaller residential style. Background houses share the dwelling kit. The original Hearth buildings remain through Age 3 and in older recordings that lack an owner age.

| Ages | Landmark | Dwelling |
| --- | --- | --- |
| 4–6 | Fortified hall with drum towers and a roof lantern | Stone cottage with timber braces |
| 7–9 | Vaned exchange and colonnade | Plastered house with slate roof |
| 10–12 | Copper-domed assembly and four clock faces | Brick row house with dormer trim |
| 13–15 | Glazed forum and sky-lit chamber | Stepped apartment and service tower |
| 16–18 | Ring court with swept silver buttresses | Stacked residential pod |

These are presentation keys. They never add an upgrade command, change costs or alter the existing placement rectangles.

The six regional palettes vary stone, roof, pitch, trim and metal. The game supplies team dyes and civilization seals. A close kit adds details such as winding gear, parapets, observation windows, cooling fins and docking collars. The combat kit is also the strategic kit. Major forms cast shadows while small light sources, inserts and ornaments share the same visible draw. Each later wall family connects using its own visible members and the same neighbor rules as the palisade.

The project’s original `public/assets/eras/masonry.webp` atlas contains 16 procedurally painted surfaces at 512 × 512 overall. Run `node tools/era-masonry.mjs` after `npm ci` to rebuild it. The script uses a local seed and generates every pixel. The game uses one shared mipmapped texture and its existing flag sheet. Low detail uses the structural vertex lighting path. The higher detail shader extracts shallow relief from that same color sample. The PWA precaches the atlas.

## Battle feedback

`src/render/vfx/eraEffects.ts` attaches feedback to the visible actor and its cached mesh bounds. The renderer sees the same fog-filtered snapshots used to draw units. Movement creates a measured stride, paired wheel or track marks, or a short foam wake. Aircraft and hover units skip ground dust. The shared particle batch also draws fletching, falling stone, powder flashes, short tracers, pulses and beams. Armor sheds fragments, hull damage kicks up spray, and masonry and metal structures shed their own material.

Instant damage is shown on the HP-change or confirmed removal tick. The visible attacker's cooldown reset, heading and reach provide a likely direction. In a dense formation several attackers may fit, and this is a visual estimate. A source can expose only one path that tick. If attribution is unavailable, the victim still responds. Hearth sling releases keep their explicit recorded timing. Recovery requires a real HP increase and a compatible, in-range ally or completed friendly clinic. Signs use the current lens and baked kit bounds, including after a paused pan.

Movement yields capacity to hits and construction. The existing particle pool holds 384 instances on Low and Auto iPad and 1,024 otherwise. Later contact, recovery and motion effects draw from a per-tick allowance within that pool. A busy view can omit some cosmetic traces. Gameplay has no dependency on the effect count.

## Checks

Run `npx vitest run src/render/era2/architecture.test.ts src/render/era2/capitals.test.ts src/render/vfx`. The architecture sweep checks the six traditions, both detail levels, wall connections, nondegenerate faces, material ownership and footprint bounds. The contact tests cover loss of sight, matching HP changes, replay reset, slow draws, concurrent hits, flight bounds, support eligibility, paired marks and camera alignment.

For a visual check, use a River Valley skirmish and start in Age 6, 11, 14 or 18. Inspect the settlement at 18, 25 and 36 tiles across. Rotate through a quarter turn and select a tower or tall wonder. Compare moving hulls, tracked vehicles and aircraft in the same view. When checking attacks, compare the frame of actual damage with the brief impact and watch for a second spurious hit when it fades.
