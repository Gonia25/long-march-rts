# Actors, architecture and battle feedback

## Actors

The seven Primal unit types use the fitted Hearth cast and ram cart. Civilian workwear and cargo come from visible assignments. Head turns, cape motion and small garment movements are baked alongside existing poses. The two civilian bodies share a single roster entry.

The remaining 161 types share the instancing and pose paths described in [March figures and vehicles](../src/render/eraUnits/README.md). Each has a close-view secondary animation channel. Of those, 147 carry at least one such channel into combat zoom and 20 into strategic zoom. The regular movement and role-specific action channels remain active across tiers. A reaction, sleeve or ornament cannot change the path or supply a damage event.

## Architecture

The renderer constructs the first visible kit of each style on demand. The 49 initial designs use the Hearth builders and the four builder groups in `src/render/era2/architecture.ts`. The presentation cache in `src/render/era2/buildingStyle.ts` chooses between a civic kit, a dedicated greenhouse or clinic, a period refit and the initial model. The same key places the health meter above the displayed roof. A recording without an owner age uses its original model.

The architectural families share wall, roof, lathe and panel constructors. Timber yards gain handling equipment, stores change from open racks to enclosed depots and wells become pumping stations. Towers keep their role and walls still join on the original placement grid. A match can draw the same type at different ages for different owners. The five wonders and the palisade retain their own profiles.

| Styles per regional tradition | Count |
|---|---:|
| Initial catalogue | 49 |
| Early additions to the Home Base and Dwelling at ages 2 and 3 | 4 |
| Home Base and Dwelling from age 4 through 18 | 30 |
| Retained designs for 41 other building types | 449 |
| Mechanized farm styles at ages 9 through 12 | 4 |
| Greenhouse and advanced clinic styles | 4 |

The farm becomes a greenhouse at age 13. The clinic changes at age 14. Both gain their final styles at age 16. The Home Base moves from a roof lantern to a columned portico and a fortified court. Clock faces, roof gardens, astronomical models and a vaulted luminous gate distinguish later seats of government. These changes do not affect jobs, upgrade costs or footprints.

For moving structures, `architecturalMotion.ts` shares a clock and local transforms between the color and depth passes. Each moving finish fits in the existing finish byte. The Orbital Tether sends staggered capsules through the tower. The Singularity Core adds counter-rotating crescent vanes, an animated filament field and pulsing inlaid courses to the existing orb and ring motif. All these effects use existing geometry batches and pooled particles. There are no extra actors or point lights.

The six regional palettes vary stone, roof, pitch, trim and metal. The game supplies team dyes and civilization seals. A close kit adds details such as winding gear, parapets, observation windows, cooling fins and docking collars. The combat kit is also the strategic kit. Major forms cast shadows while small light sources, inserts and ornaments share the same visible draw. Each later wall family connects using its own visible members and the same neighbor rules as the palisade.

The project’s original `public/assets/eras/masonry.webp` atlas contains 16 procedurally painted surfaces at 512 × 512 overall. Run `node tools/era-masonry.mjs` after `npm ci` to rebuild it. The script uses a local seed and generates every pixel. The game uses one shared mipmapped texture and its existing flag sheet. Low detail uses the structural vertex lighting path. The higher detail shader extracts shallow relief from that same color sample. The PWA precaches the atlas.

## Battle feedback

`src/render/vfx/eraEffects.ts` attaches feedback to the visible actor and its cached mesh bounds. The renderer sees the same fog-filtered snapshots used to draw units. Movement creates a measured stride, paired wheel or track marks, or a short foam wake. Aircraft and hover units skip ground dust. The shared particle batch also draws fletching, falling stone, powder flashes, short tracers, pulses and beams. Armor sheds fragments, hull damage kicks up spray, and masonry and metal structures shed their own material.

Instant damage is shown on the HP-change or confirmed removal tick. The visible attacker's cooldown reset, heading and reach provide a likely direction. In a dense formation several attackers may fit, and this is a visual estimate. A source can expose only one path that tick. If attribution is unavailable, the victim still responds. Hearth sling releases keep their explicit recorded timing. Recovery requires a real HP increase and a compatible, in-range ally or completed friendly clinic. Signs use the current lens and baked kit bounds, including after a paused pan.

Movement yields capacity to hits and construction. The existing particle pool holds 384 instances on Low and Auto iPad and 1,024 otherwise. Later contact, recovery and motion effects draw from a per-tick allowance within that pool. A busy view can omit some cosmetic traces. Gameplay has no dependency on the effect count.

## Checks

Run `npx vitest run src/render/age1 src/render/eraUnits src/render/era2 src/render/vfx`. The architecture sweep checks the six traditions, both detail levels, wall connections, nondegenerate faces, material ownership and footprint bounds. The contact tests cover loss of sight, matching HP changes, replay reset, slow draws, concurrent hits, flight bounds, support eligibility, paired marks and camera alignment.

For a visual check, use a River Valley skirmish and start in Age 6, 11, 14 or 18. Inspect the settlement at 18, 25 and 36 tiles across. Rotate through a quarter turn and select a tower or tall wonder. Compare moving hulls, tracked vehicles and aircraft in the same view. When checking attacks, compare the frame of actual damage with the brief impact and watch for a second spurious hit when it fades.
