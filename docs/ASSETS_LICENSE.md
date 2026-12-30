# Asset licenses

All visual and audio assets in this repository are original procedural work or third-party libraries under permissive licenses. No ripped, extracted, or proprietary game art is used. Gameplay numbers live only in `/data/*.json`.

This file covers every asset present on `main` plus the Era V–VI procedural kits in `src/render/era5_6/`. Later waves that add CC0/MIT textures or glTF files must append rows here before merge.

## Summary

| Asset | Path | Origin | License |
|---|---|---|---|
| Age 1–3 unit, building, and resource meshes | `src/render/meshes.ts` | Original procedural Three.js geometry, vertex colors, `teamMask` | Original work, project license |
| Age 1 Hearth Age unit, cart, and wildlife kits + VAT clips | `src/render/age1/units/`, `public/assets/age1/units/` | Original procedural fallback meshes plus restyled CC0 Quaternius GLBs baked to VAT at runtime | Original work + CC0 (see table below) |
| Era V–VI unit, mercenary, building, and evolution-skin meshes | `src/render/era5_6/` | Original procedural Three.js geometry (angular sci-fi, rim-light ready) | Original work, project license |
| Graphic rim-outline and stealth shaders | `src/render/shaders.ts` | Original GLSL for Three.js `ShaderMaterial` | Original work, project license |
| Team-color palette | `src/render/teamColors.ts` | Original 8-color presentation palette | Original work, project license |
| Terrain plane and hemisphere/sun lighting | `src/render/IsometricRenderer.ts` | Original runtime Three.js scene setup | Original work, project license |
| Age 1 splat terrain, water, scatter, and lighting | `src/render/terrain/`, `src/render/lighting/` | Original shaders, layout, and procedural tree/rock/fern/reed meshes | Original work, project license |
| Procedural foley fallback | `src/audio/foley.ts`, `src/audio/audioEngine.ts` | Original Web Audio synthesis used when a sample fails to decode | Original work, project license |
| Age 1 SFX, ambience, and music | `public/assets/age1/audio/sfx/`, `ambience/`, `music/` | Original procedural synthesis (`scripts/generate_age1_audio.py`) | Original work, project license |
| Age 1 unit voices | `public/assets/age1/audio/voice/` | Original lines spoken with espeak-ng 1.51, then pitched/filtered locally | espeak-ng GPL-3.0-or-later tool; rendered clips original work, project license |
| PWA icons | `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/apple-touch-icon.png` | Original geometric mark (stepped gold L on dark field) generated for this project | Original work, project license |
| Web app manifest | `public/manifest.webmanifest` | Original PWA metadata | Original work, project license |
| Service worker | `public/sw.js` | Original offline cache script | Original work, project license |
| UI / HUD chrome | `src/ui/`, `index.html` | Original HTML/CSS; system font stack (`Palatino Linotype`, Palatino, Times New Roman, serif) | Original work; fonts are OS-provided, not bundled |
| Age 1 carved-wood HUD icons and portraits | `src/ui/hud/icons.ts`, `src/ui/GameHUD.ts`, `src/ui/hudStyles.ts` | Original procedural SVG glyphs and CSS frames | Original work, project license |
| Age 1 battlefield VFX | `src/render/vfx/` | Original instanced Three.js particles, rings, bars, scaffolds, and markers | Original work, project license |
| UI theme kit fonts | `public/fonts/` | Cinzel, Cormorant Garamond, Source Sans 3, Orbitron, Exo 2 (copied from the merged UI theme kit) | SIL Open Font License 1.1 |
| Three.js | `node_modules/three` (dependency) | https://github.com/mrdoob/three.js | MIT |
| TypeScript, Vite, Vitest, Playwright | devDependencies | Upstream projects | Apache-2.0 / MIT (see each package) |

## Procedural 3D meshes

Wave 1 (`src/render/meshes.ts`) builds Age 1–3 silhouettes at runtime from Three.js primitives (`BoxGeometry`, `CylinderGeometry`, `ConeGeometry`, `SphereGeometry`, `PlaneGeometry`). No `.glb` / `.gltf` files are committed.

Era V–VI (`src/render/era5_6/`) likewise builds Combat Walkers, swarm clusters, Grav-Skimmers, Orbital Gunships, Hover-Dreadnoughts, Singularity Core, the rest of the Age 13–18 roster, Era V–VI mercenaries, and Luminous-Cyber building skins from original procedural geometry. Kits expose `close` / `combat` / `strategic` LODs for InstancedMesh batching. Strategic LODs are team-tinted billboard impostors.

No KTX2, Basis, PNG albedo, or normal-map atlases are shipped yet. Texture VRAM is limited to the runtime shadow map documented in `docs/BUILD_PLAN.md`.

## CC0 / MIT textures

Age 1 environment maps live under `public/assets/age1/env/`. They were downloaded as 1K sources, resized to 512×512, and JPEG-compressed. ambientCG and Poly Haven assets are CC0 1.0; attribution is recorded here even though CC0 does not require it.

| filename | source URL | author | license | notes |
|---|---|---|---|---|
| `grass_diff.jpg`, `grass_nor.jpg`, `grass_rough.jpg` | https://ambientcg.com/view?id=Grass001 | Lennart Demes / ambientCG | CC0 1.0 | Ground grass splat |
| `lush_diff.jpg`, `lush_nor.jpg`, `lush_rough.jpg` | https://ambientcg.com/view?id=Grass004 | Lennart Demes / ambientCG | CC0 1.0 | Lush / yellow-green grass splat |
| `dirt_diff.jpg`, `dirt_nor.jpg`, `dirt_rough.jpg` | https://ambientcg.com/view?id=Ground037 | Lennart Demes / ambientCG | CC0 1.0 | Worn dirt with sparse grass |
| `path_diff.jpg`, `path_nor.jpg`, `path_rough.jpg` | https://ambientcg.com/view?id=Ground054 | Lennart Demes / ambientCG | CC0 1.0 | Packed-earth path, warmed in shader |
| `rock_diff.jpg`, `rock_nor.jpg`, `rock_rough.jpg` | https://ambientcg.com/view?id=Rocks006 | Lennart Demes / ambientCG | CC0 1.0 | Pebble / rock ground splat |
| `rock_mesh_diff.jpg` | https://ambientcg.com/view?id=Rock023 | Lennart Demes / ambientCG | CC0 1.0 | Albedo on instanced rock meshes |
| `mud_diff.jpg`, `mud_nor.jpg`, `mud_rough.jpg` | https://polyhaven.com/a/brown_mud_03 | Poly Haven | CC0 1.0 | Riverbank mud |
| `forest_diff.jpg` | https://polyhaven.com/a/forest_ground_04 | Rob Tuytel, Rico Cilliers / Poly Haven | CC0 1.0 | Mixed into lush/forest splat |
| `bark_diff.jpg` | https://polyhaven.com/a/bark_willow_02 | Charlotte Baglioni / Poly Haven | CC0 1.0 | Leafy tree trunks |
| `pine_bark_diff.jpg` | https://polyhaven.com/a/pine_bark | Dimitrios Savva / Poly Haven | CC0 1.0 | Pine trunks |

## CC0 Age 1 unit and wildlife glTF

Quaternius models, restyled at runtime (fur/hide palette, team-color cloth, tools). Converted/hosted copies noted where the download was not the original zip.

| filename | source URL | author | license | notes |
|---|---|---|---|---|
| `public/assets/age1/units/civilian_m.glb` | https://quaternius.com / codepawl/quaternius-glb `animatedman/ClothedMan` | Quaternius | CC0 1.0 | Male villager; Working/Walk/Idle clips |
| `public/assets/age1/units/civilian_f.glb` | https://quaternius.com / codepawl/quaternius-glb `animatedwomen/Female_Casual` | Quaternius | CC0 1.0 | Female villager / shaman body |
| `public/assets/age1/units/warrior_m.glb` | https://quaternius.com / codepawl/quaternius-glb `animatedmen/Male_Casual` | Quaternius | CC0 1.0 | Clubman, scout, hero body |
| `public/assets/age1/units/deer.glb` | https://quaternius.com Ultimate Animated Animals (via screenrove.com mirror) | Quaternius | CC0 1.0 | Deer herd mesh + eat/walk/gallop |
| `public/assets/age1/units/wolf.glb` | https://quaternius.com Ultimate Animated Animals (via screenrove.com mirror) | Quaternius | CC0 1.0 | Ambient wolf near wood |
| `public/assets/age1/units/boar.glb` | https://quaternius.com Farm Animal Pack pig, restyled | Quaternius | CC0 1.0 | Boar stand-in |
| `public/assets/age1/units/axe.glb` | Quaternius Survival Pack | Quaternius | CC0 1.0 | Stone/hand axe prop |
| `public/assets/age1/units/spear.glb` | Quaternius Medieval Weapons Pack | Quaternius | CC0 1.0 | Scout spear |
| `public/assets/age1/units/staff.glb` | Quaternius RPG Characters wizard staff | Quaternius | CC0 1.0 | Shaman staff |
| `public/assets/age1/units/log.glb` | Quaternius Survival Pack | Quaternius | CC0 1.0 | Carry-log prop source |

Do not import textures whose license is unknown, NC, or ripped from commercial games.

## Audio

Age 1 ships original `.ogg` (Opus) samples with `.m4a` (AAC) fallbacks under `public/assets/age1/audio/`. Sources:

| filename | source URL | author | license | notes |
|---|---|---|---|---|
| `sfx/*.ogg`, `sfx/*.m4a` | generated in-repo | Long March | Original work, project license | UI wood clicks, gather, build, combat, death, horn, fanfare |
| `ambience/*.ogg`, `ambience/*.m4a` | generated in-repo | Long March | Original work, project license | Birds, wind, stream beds; camera-weighted at runtime |
| `music/hearth_*.ogg`, `music/hearth_*.m4a` | generated in-repo | Long March | Original work, project license | Three Hearth Age loops: drums, flute, chant |
| `voice/*.ogg`, `voice/*.m4a` | espeak-ng + local SoX processing | Long March | Original work, project license; espeak-ng is GPL-3.0-or-later and is not redistributed | 4 select + 4 command lines for civilian, clubman, slinger, hunter, scout, shaman, ram, hero |

Runtime mixer, voice anti-spam, and snapshot observers live in `src/audio/`. Procedural Web Audio remains the decode fallback.

## Fonts and icons

The boot shell uses a CSS system serif stack. No webfont files are bundled. PWA icons are original PNGs under `public/icons/`.

### UI theme kit (self-hosted OFL fonts)

The UI kit in `src/ui/theme/` and `src/ui/screens/` uses original CSS/SVG/canvas chrome. Fonts are SIL Open Font License 1.1, latin subsets, self-hosted under `public/fonts/`. Full OFL texts are in `public/fonts/licenses/`.

| Asset | Path | Origin | License |
|---|---|---|---|
| Cinzel (latin variable) | `public/fonts/cinzel/cinzel-latin-variable.woff2` | Cinzel Project Authors, Google Fonts | SIL OFL 1.1 |
| Cormorant Garamond roman | `public/fonts/cormorant/cormorant-latin-variable.woff2` | Cormorant Project Authors | SIL OFL 1.1 |
| Cormorant Garamond italic | `public/fonts/cormorant/cormorant-latin-italic.woff2` | Cormorant Project Authors | SIL OFL 1.1 |
| Source Sans 3 (latin variable) | `public/fonts/source-sans/source-sans-latin-variable.woff2` | Adobe | SIL OFL 1.1 (Reserved Font Name Source) |
| Orbitron (latin variable) | `public/fonts/orbitron/orbitron-latin-variable.woff2` | Orbitron Project Authors | SIL OFL 1.1 (Reserved Font Name Orbitron) |
| Exo 2 (latin variable) | `public/fonts/exo2/exo2-latin-variable.woff2` | Exo 2 Project Authors | SIL OFL 1.1 |
| UI frames, resource icons, idle glyphs, menu silhouettes | `src/ui/theme/`, `src/ui/screens/menuBackdrop.ts` | Original procedural SVG/CSS/canvas | Original work, project license |

## Third-party code

- **Three.js** — MIT License. Copyright Three.js authors. Used for WebGL2 rendering, `InstancedMesh`, and geometry primitives.
- Application source in `src/` is original TypeScript written for Long March.

## Prohibited sources

The following are not used and must not be added: assets ripped from Empire Earth, Age of Empires, StarCraft, or any other commercial title; AI outputs trained as direct copies of those games; textures or models with unclear provenance.
