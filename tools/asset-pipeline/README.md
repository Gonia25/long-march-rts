# Bulk asset pipeline

One repeatable command turns CC0 glTF sources into era-styled, compressed `.glb` props with shared scale, warm palette, team-mask channels, and three LODs.

## Quick start

```bash
npm run assets:pipeline -- --era age01
```

Outputs land in `public/assets/<era>/pipeline/`:

| Artifact | Purpose |
|---|---|
| `manifest.json` | Catalog of ids, tags, LOD paths, triangle counts, placement hints |
| `glb/<id>_{close,combat,strategic}.glb` | Styled meshes (`COLOR_0` + `_TEAMMASK` accessors) |
| `age01_contact_sheet.jpg` | Offline preview grid for art review |

Sources are declared in `tools/asset-pipeline/catalog/<era>.sources.json`. Visual knobs live in `tools/asset-pipeline/eras/<era>.style.json` so Ages 2–18 can fork the same flow.

Download cache (not committed): `tools/asset-pipeline/.cache/`

## Adding assets

1. Pick a **CC0** model (Kenney, Quaternius, Poly Haven, or an existing file in-repo).
2. Append an entry to `catalog/age01.sources.json` with `id`, `category`, `sourceUrl`, and `license`.
3. Re-run `npm run assets:pipeline -- --era age01`.
4. Record the license in `docs/ASSETS_LICENSE.md`.

Keep new downloads under **25 MB per run** (the runner enforces this).

## Placing assets in-game

Use the manifest-driven loader (does not touch existing render layers):

```ts
import * as THREE from "three";
import {
  loadPipelineManifest,
  placePipelineAsset,
} from "../assets/pipelineAssetLoader";

const baseUrl = "/"; // or import.meta.env.BASE_URL
const manifest = await loadPipelineManifest(baseUrl, "age1");
await placePipelineAsset(baseUrl, manifest, "fence_simple", scene, {
  position: new THREE.Vector3(12, 0, 4),
  rotationY: Math.PI / 4,
  teamColor: "#2F6BFF",
});
```

`loadPipelineAsset` returns a cloned `THREE.Group` if you need custom parenting.

## Style parameters (per era)

`eras/*.style.json` controls:

- Target heights per `category` (`tree`, `rock`, `fence`, `unit`, …)
- Warm grade (temperature / saturation)
- Material buckets (`wood`, `thatch`, `fur`, `foliage`, `stone`, `banner`) and default team-mask weights
- LOD simplification ratios + meshopt quantization

Fork the JSON for `age02`, `age03`, etc., add a matching `catalog/*.sources.json`, and run with `--era age02`.