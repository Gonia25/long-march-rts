# Hearth Age unit assets

The seven human models are self-contained game rigs from the project's character workshop. They retain the rights of the original owner-supplied materials. See [the asset register](../../../../docs/ASSETS_LICENSE.md) for provenance and the source of each CC0 wildlife model.

| File | In-game role |
|---|---|
| `hearth_civilian.glb`, `hearth_civilian_f.glb` | Workers with tools and two-handed load grips |
| `hearth_clubman.glb` | Clubman with stone club and team sash |
| `hearth_slinger.glb` | Rock Slinger with hood, pouch and sling |
| `hearth_scout.glb` | Trail Scout with spear |
| `hearth_shaman.glb` | Hearth Shaman with staff and healing gesture |
| `hearth_scorpion.glb` | Scorpion II |
| `deer.glb`, `wolf.glb` | Restyled Quaternius wildlife |
| `boar.glb` | Quaternius farm pig with boar features added in the renderer |

The spiked ram cart and sheep are generated in `src/render/age1/units/`. The remaining human and prop GLBs here are legacy assets.

## Rebuild character motion and surface masks

With dependencies installed, run these commands from the repository root.

```sh
node tools/hearth-actions.mjs
node tools/hearth-surfaces.mjs
```

These passes update the seven existing `hearth_*.glb` files in place. Each accepts optional source and output directories as the first and second arguments. To test a rebuild in a scratch directory, pass the output of the action pass as the source for the surface pass.

The first pass authors joint transforms, grip paths and stride lengths. The second bakes ambient visibility and masks for skin, hair and cloth into a normalized four-byte vertex attribute. The game bakes pose textures once per loaded rig, adds civilization emblems, and shares animation data across detail levels. A missing download falls back to procedural geometry.

Run `npx vitest run src/render/age1/units` to check the 900,000-byte budget per character, planted steps, strike timing, herd behavior, carrying and formation detail levels.
