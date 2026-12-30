# Long March — Integrated Architecture (Milestone 1)

This document is the stable module map for later waves. Gameplay numbers live only in `/data/*.json`. Simulation code in `src/sim/` is pure TypeScript: no DOM, no Three.js, and no `Math.sin` / `Math.cos` / floating-point state.

## Runtime split

| Layer | Path | Role |
|---|---|---|
| Data | `/data/*.json` | Source of truth for ages, resources, units, buildings, techs, civs, maps, modes, campaign, controls |
| Simulation | `src/sim/` | Deterministic Fixed 16.16 world, RNG, hash, DataRegistry, match tables |
| Worker | `src/sim/simWorker.ts` | 20 Hz loop, command ingest, LMR1 snapshots + fog plane |
| Renderer | `src/render/` | Three.js WebGL2 isometric camera, instancing, LOD, snapshot ingest |
| Era art | `src/render/era2`, `era3_4`, `era5_6` | Age 4–18 InstancedMesh archetypes registered by the renderer |
| Input / HUD | `src/input/`, `src/ui/` | Touch + PC controller, real camera picking, map placement validation, HUD, Power/Silo overlay |
| UI theme | `src/ui/theme/`, `src/ui/screens/` | `applyTheme` on boot, `setThemeEra` on age-up, MainMenu → SkirmishLobby → worker start |
| Net | `src/sim/net/` | Lockstep + WebRTC constructors via `registerLockstepNet()`; lobby UI exists for a later wave |
| Audio / PWA | `src/audio/`, `public/` | Procedural foley, manifest, service worker |
| Bootstrap | `src/main.ts`, `index.html` | Main menu, worker bridge, interpolation, victory/defeat overlay |

Vite `base` is `/long-march-rts/`. JSON files are served from `/long-march-rts/data/` in dev, preview, and the production `dist/` build.

## `src/sim/math`

Integer 16.16 math. `SCALE = 65536`. `Fixed` is a signed 32-bit integer (`real = fixed / SCALE`).

| Export | Meaning |
|---|---|
| `Fixed` | 16.16 integer |
| `fxFromInt(n)` | Whole number → Fixed |
| `fxFromJsonNumber(n)` | JSON number → Fixed at load time only |
| `fxMul` / `fxDiv` | 16.16 multiply / divide, round-to-nearest, BigInt intermediate |
| `fxDistSq(ax, ay, bx, by)` | Squared distance as Q32.32 `bigint` |
| `fxAtan2(y, x)` | CORDIC atan2 in 16.16 radians |
| `DeterministicRng` | xorshift32 PRNG (`nextU32`, `nextInt`, `nextFixed01`) |
| `computeSimStateHash64(world)` | 64-bit FNV-1a digest of the full SoA world, including match tables |

`DeterministicRng.nextInt` uses rejection sampling. Power-of-two bounds skip rejection because `2^32` is divisible by those bounds; the previous `>>> 0` truncation of `2^32` to `0` is gone.

Do not introduce `Math.sin`, `Math.cos`, `Math.atan2`, or `Math.sqrt` inside `src/sim/`.

## `src/sim/worldState.ts` and match tables

SoA `SimWorld` capacities:

- entities / buildings: **4096**
- resource sites: **8192** (`RESOURCE_SITE_CAPACITY`) so clustered forests fit Huge / Gigantic maps
- players: **8**

`SimWorld.match` (`MatchTables`) holds every formerly side-channel field:

- tile map (`tiles`, `elevation`, `occupied`) and per-tile `woodRemaining`
- economy: carry loads, gather progress, drop-off / build targets, populate counts, queues, researched bits, age-up building
- combat: leash / persist / stun / stealth timers, target kind
- fog and detector planes for every player
- lobby pop cap, map type/size ids, winner

`EconomySession` and `CombatPathingSession` are views over these tables. Combat/AI lookups are stored on the world object (`combatSession`, `aiRuntime`) rather than WeakMaps of extra sim state.

`serializeSimWorld` / `deserializeSimWorld` write the full SoA world, match tables, RNG state, and command queue.

Forests are dense per-tile wood fields. Gatherable wood sites are 4×4 clusters so site count stays inside iPad memory budgets while each tree still depletes from `woodRemaining`.

The navgrid is rebuilt from the match tile map: water is blocked, occupied building tiles are blocked, elevation comes from the map, and friendly gates remain auto-opening.

## System step order

`stepMatch` in `src/sim/step.ts` is the single 20 Hz pipeline:

1. **AI** — staggered directors enqueue `PlayerCommand`s for AI slots
2. **Gather** — gather / populate / drop-off / persistent gather
3. **Production** — build foundations, wall segments, construction, auto-continue, train queues
4. **Tech** — research queues
5. **Age-up** — Home Base age advancement
6. **Attack-move** — combat commands, 7.0t aggro, 6.0t chase leash, 8.0t corridor
7. **Pathing** — flow fields + local avoidance for military and civilians
8. **Combat** — data-driven armor/damage matrix
9. **Stealth + fog** — Unexplored / Shroud / Visible, detectors, assassin re-stealth
10. **Victory** — Conquest
11. **Tick increment**

Commands flow: input / AI → `enqueueCommand` → worker → `stepMatch`. Snapshots flow worker → main thread → renderer.

## Snapshot format (LMR1)

Little-endian `ArrayBuffer`:

| Offset | Field |
|---|---|
| 0 | magic `0x4C4D5231` (`LMR1`) |
| 4 | version `1` |
| 8 | tick `u32` |
| 12 | entityCount `u32` |
| 16 | buildingCount `u32` |
| 20 | resourceCount `u32` |
| 24 | entities: `slot u16`, `owner u8`, pad, `typeIndex u16`, `flags u16`, `posX/Y i32`, `facing i32`, `hp/hpMax i32`, pad `i32` (32 bytes) |
| … | buildings: `slot u16`, `owner u8`, pad, `typeIndex u16`, `flags u16`, `tileX/Y i32`, `hp/hpMax i32`, `buildProgress i32`, pad (32 bytes) |
| … | resources: `slot u16`, `resourceIndex u8`, pad, `tileX/Y i32`, `remaining i32`, pad (20 bytes) |
| … | `playerCivIndex` one `u8` per player |

The worker also transfers a fog plane (`Uint8Array`, `width * height`, values 0/1/2) for the local player. The renderer codec in `src/render/snapshot.ts` is the same LMR1 layout (`encodeRenderSnapshot`, `encodeDecodedSnapshot`, `decodeRenderSnapshot`).

Worker `ready` also sends map `tiles`, `occupied`, `elevation`, and aquifer nodes so input placement validation uses the real map.

## `src/sim/data`

`DataRegistry` loads and validates all 13 files. Fractional JSON fields are stored twice: the original number (for UI) and a `*Fx` Fixed value (for the sim).

`lobby_settings.starting_units` is an array; Standard start parses the first entry (`Home Base + 6 Civilians`).

## Tests and CI

- `npm run typecheck` — TypeScript strict + `noUncheckedIndexedAccess`
- `npm test` — Vitest: foundation, combat, economy, input, AI, render, Milestone 1 integration, 10-minute AI-vs-AI hash
- `npm run test:e2e` — Playwright Chromium desktop + WebKit iPad: menu → skirmish, select, place, train. Headless Chromium FPS is logged every run; CI/SwiftShader only asserts a 10 FPS floor, while Vitest keeps the draw-call/triangle budgets.
- `.github/workflows/ci-deploy.yml` — typecheck, unit tests, Playwright, Vite build; on `main`, deploy `dist/`
- Non-draft pull requests labeled `automerge` are squash-merged after the `test` job succeeds, then Pages is deployed with `workflow_dispatch` because `GITHUB_TOKEN` merges do not trigger `push` workflows.

## Ownership reminder for later waves

Milestone 1 owns the integrated contracts above. Later ages should extend systems and data, keep match state on `SimWorld.match`, and keep the step order stable unless this document is updated in the same change.
