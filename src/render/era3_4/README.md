# Era III–IV render (`src/render/era3_4`)

Wave 3B registers Powder & Sail + Mechanized meshes (Ages 7–12) without editing `src/main.ts`, `src/render/IsometricRenderer.ts`, or other agents' folders. The integrator (or a later wave) calls the register function below.

## Register function

```ts
import { DataRegistry } from "../../sim/data/registry";
import { registerEra34Archetypes, Era34RenderLayer } from "./era3_4";
import { mountPowerSiloHud } from "../../ui/powerSiloHud";

const { catalog, sink } = registerEra34Archetypes(registry);
const layer = new Era34RenderLayer(sink as Era34ArchetypeRegistry, scene);
layer.applyFrame(frame);

const hud = mountPowerSiloHud(host, registry);
hud.update({
  age: playerAge,
  powerGenerated,
  powerUsed,
  siloWarningRemainingS, // null when no launch is telegraphing
});
```

`registerEra34Archetypes(registry, sink?)`:

- Reads every Age 7–12 unit, Era III–IV building, and mercenary whose unlock/obsolete window overlaps Ages 7–12 from `DataRegistry`.
- Builds original procedural `MeshKit`s (`close` / `combat` / `strategic`) with vertex colors and `teamMask`.
- Registers them on `sink` (defaults to a new `Era34ArchetypeRegistry`).
- Returns `{ catalog, sink }`. Catalog also carries Power Grid and Strategic Silo numbers parsed from `buildings.json` `function` strings.

Prompt nicknames resolve through `ERA34_PROMPT_ALIASES` / `resolveEra34Id`:

| Prompt name | Data id |
|---|---|
| Musketeers | `line_musketeer` |
| Cannons | `field_cannon` |
| Ironclads | `ironclad` |
| Tanks | `main_battle_tank` (also `landship_tank`, `medium_ap_tank`, `heavy_he_tank`) |
| Airfields | `airfield` |
| Jets | `supersonic_jet` |
| Helicopters | `attack_heli` |
| Radar | `radar_array` |
| Power Plant | `power_plant` |
| Strategic Silo | `strategic_silo` |
| Shadow Duelist | `hero_a8` (Duchess Mireille the Duelist) |
| Trench Stalker | `hero_a10` (Major Orlov the Trench-Wolf) |

## Layer features

- **InstancedMesh** batches per unit / mercenary / `buildingId::architecture`.
- **3-tier LOD** uses the existing zoom bands (`close` / `combat` / `strategic` impostors).
- **Air altitude layer**: `armor_class === "air_unit"` instances are lifted by a render-only offset derived from that unit's JSON `vision_tiles` and `speed_tiles_s`. One instanced shadow blob batch sits on the ground.
- **Naval wakes**: one instanced wake batch; ribbon length scales with JSON `speed_tiles_s`.
- **Stealth**: `stealth_bio` kits get a second batch using the Wave 1 45% stealth material.

## HUD (`src/ui/powerSiloHud.ts`)

- Power Grid bar appears when `age >= power_plant.age` (Age 10 in current data).
- Fill is `powerUsed / max(powerGenerated, 1)`; low power when used exceeds generated.
- Strategic Silo banner shows while remaining warning time is in `(0, warningS]`, with `warningS` parsed from the silo `function` string (`25s visible warning` in current data).

## Assets

All meshes are original Three.js procedural geometry. No third-party textures are shipped in this folder. License notes belong in `docs/ASSETS_LICENSE.md` when the integrator adds that file.

## Tests

Vitest (`src/render/**/*.test.ts`):

- Archetype registration for every Age 7–12 unit/building and overlapping mercenaries.
- Prompt alias coverage for the Wave 3B named list.
- Air altitude > 0 and ground shadows; naval wakes issued for hulls.
- Power bar hidden before the plant age; silo banner uses the JSON warning duration.
- Combined ground + naval + air battle on an iPad Pro landscape viewport stays within the iPad draw-call budget (`<= 120`).
