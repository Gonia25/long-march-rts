# Era V–VI render archetypes

Owned by Agent-4D. Procedural Three.js InstancedMesh kits for Ages 13–18 (Era V Cybernetic, Era VI Transcendence). Gameplay numbers stay in `/data/*.json`.

## Register function

```ts
import { DataRegistry } from "../../sim/data/registry";
import {
  createArchetypeRegistry,
  registerEra56Archetypes,
} from "./render/era5_6";

const archetypes = createArchetypeRegistry();
registerEra56Archetypes(archetypes, dataRegistry);

const walker = archetypes.getUnit("combat_walker");
const core = archetypes.getBuilding("wonder_singularity_core");
const hydro = archetypes.getBuildingSkin("farm_plot", 5);
```

`registerEra56Archetypes(registry, data)` reads unit `era` / `age` / `pop` / `upgrade_line` / `armor_class`, mercenary `unlock_age`, building `age` / `footprint` / `category`, and `ages[].era_index` from the loaded registry. It does not hardcode costs, HP, speeds, or timers.

## What gets registered

- Every unit whose `era` is 5 or 6 (headline silhouettes: Combat Walkers, Lattice Swarm Titans / swarm clusters, Grav-Skimmers, Orbital Drop-Gunships, Stellar Hover-Dreadnoughts).
- Mercenaries whose `unlock_age` falls in Era V–VI (Bio-Nanite / Phantom / Singularity / Void saboteurs, Rogue Exo, Void Corsair).
- Buildings unlocked in Ages 13–18: Cyber Foundry, Orbital Shield Anchor, Orbital Tether, Singularity Core.
- Luminous-Cyber evolution skins (`getBuildingSkin(id, eraIndex)`) for every building unlocked before Era V, including Hydroponic Dome farms, Energy Barrier walls, Laser Turrets, and Nano-Repair Hubs documented in `buildings.json`.

## Mesh kit contract

Each kit matches Wave 1 `MeshKit`:

| LOD | Role |
|---|---|
| `close` | Detailed angular hull, energy accents, team panels |
| `combat` | Same silhouette, fewer greebles / segments |
| `strategic` | Team-tinted billboard impostor (2 tris) |

Geometries include `position`, `normal`, `color`, `uv`, and `teamMask`. Close/combat team coverage is fitted to the GDD 15–22% band. Draw with `createGraphicRimOutlineMaterial()` so rim-light and instance team colors apply. Stealth units use `createStealthTranslucentMaterial()`.

Build one `InstancedMesh` per registered id (plus a stealth batch where needed) to stay inside the iPad ≤120 draw-call budget.

## Integrator notes

This folder does not edit `src/main.ts`, `src/render/IsometricRenderer.ts`, or sim files. Wave 1 currently batches only Age ≤3 meshes; the playable-skirmish integrator should call `registerEra56Archetypes` and add batches for the returned kits.
