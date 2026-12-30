# Era II Antiquity Art (`src/render/era2`)

Wave 2 Agent-2B module. Procedural, original Three.js meshes for Ages 4–6 (Era II: Antiquity), plus Morale pips, Hero aura rings, Watchtower detector placement rings, and Veiled Blade stealth visuals.

Gameplay numbers are **not** hardcoded. `loadEra2VisualData(registry)` reads morale caps, detection radii, Keen Watch bonuses, clinic/academy radii, and Veiled Blade translucency from `/data/*.json` through `DataRegistry`.

## Integrator hook

Wave 1 has no shared archetype registry yet. Implement `Era2ArchetypeSink` or use the in-memory registry:

```ts
import { DataRegistry } from "../../sim/data/registry";
import {
  createEra2ArchetypeRegistry,
  registerEra2Archetypes,
  Era2OverlayLayer,
  Era2ArmyBatcher,
} from "./era2";

const sink = createEra2ArchetypeRegistry();
const visual = registerEra2Archetypes(sink, dataRegistry);

// sink.units: Era II units, mercenaries, heroes (MeshKit close/combat/strategic)
// sink.buildings: keys `${buildingId}::${architecture}`

const overlays = new Era2OverlayLayer(visual);
overlays.attach(scene);
overlays.setMoralePips([{ x, z, morale }]);          // 1..moraleMax green pips
overlays.setHeroAuras([{ x, z, radiusTiles }]);      // hero.vision_tiles from units.json
overlays.setDetectorRings([{ x, z, radiusTiles }]);  // watchtower placement preview
```

`registerEra2Archetypes(sink, dataRegistry)` is the single register function for this folder.

`Era2ArmyBatcher` is a headless InstancedMesh helper that mixes Era I kits from `src/render/meshes.ts` with Era II kits for budget checks.

## Registered Era II content

Buildings (all 6 architecture sets): Mercenary Guild, Grand Academy, War Crucible, Field Clinic, Bastion Fort, Grand Aqueduct.

Units: Alloy Phalanx, Composite Bowman, Mounted Archer, Torsion Catapult, Scout Patrol & Hound, Temple Oracle, Fishing Boat, Troop Galley, Banner Legionary, Banner Cataphract, Ironclad Battering Ram, War Trireme, Heavy Quadrireme, Bastion Greatsword, Heavy Crossbowman, Bastion Lancer, Counterweight Trebuchet, Ashfall Seer, Heroes `hero_a4`–`hero_a6`.

Mercenaries: Veiled Blade (`stealthCapable`, 45% owner translucency from `mercenaries.json`), Sellsword Pike-Band, Dune Raider Cavalry.

## Overlays

- **Morale pips**: crisp green dots beneath units, count `1..moraleMax` (`dwelling.function` in `buildings.json`).
- **Hero aura rings**: ground rings scaled by each hero’s `vision_tiles` (no dedicated aura-radius field exists in JSON).
- **Detector rings**: shown while placing Watchtowers; radius from `watchtower.function`, plus Keen Watch `+Nt` from `technologies.json`.
- **Stealth**: `createEra2StealthMaterial` uses the Veiled Blade “N% translucent” value from `mercenaries.json` (matches Wave 1 `STEALTH_ALPHA`).

## LOD and budgets

Each kit has `close`, `combat` (reduced fittings), and `strategic` billboard impostors. Instancing keeps mixed Era I–II 400-unit scenes inside the iPad budget of ≤ 120 draw calls (`BUILD_PLAN.md`).

## Assets / license

All meshes in this folder are original procedural Three.js geometry (vertex colors, no third-party textures, no ripped game assets). No CC0/MIT texture files are shipped here. If a later wave adds textures, log them in `docs/ASSETS_LICENSE.md`.
