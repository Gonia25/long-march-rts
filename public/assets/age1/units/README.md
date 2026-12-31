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

## Rebuild the playable figures

From the repository root, with Node 22.18+ and the dependencies installed by `npm ci`, run

```sh
node tools/hearth-figures.mjs
```

The input is the seven original `tools/hearth-masters/hearth_*.glb` files. Keep them outside the web build. The output goes to `public/assets/age1/units`. To compare a fresh bake without changing these files, run `node tools/hearth-figures.mjs tools/hearth-masters /tmp/hearth-check`.

The builder retains each rig, motion take, grip and prop. It binds the new body and costume from `figure.ts`, attaches the head from `portrait.ts`, bakes ambient visibility and material masks and builds three distance index lists with `tools/hearth-cuts.mjs`. Keep the section names and loop order in the body recipe and the cut tables in sync. Each head variant must share its original topology. The game adds the civilization clasps, forms the fighting stances and bakes the pose textures once per loaded rig. A missing download falls back to procedural geometry.

For edits to the source animations only, `tools/hearth-actions.mjs` authors joint transforms, grip paths and stride lengths. `tools/hearth-surfaces.mjs` updates the original surface masks. Each defaults to editing the masters in place and accepts separate input and output directories. Use the resulting masters as input to the figure builder. The packaged figures already contain the baked contact shade.

Run `npx vitest run src/render/age1/units` to check the 900,000-byte budget per character, planted steps, strike timing, herd behavior, carrying and formation detail levels.
