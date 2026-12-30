# Long March — Wave 0 Architecture

This document is the stable module map for later waves. Gameplay numbers live only in `/data/*.json`. Simulation code in `src/sim/` is pure TypeScript: no DOM, no Three.js, and no `Math.sin` / `Math.cos` / floating-point state.

## Runtime split

| Layer | Path | Role |
|---|---|---|
| Data | `/data/*.json` | Source of truth for ages, resources, units, buildings, techs, civs, maps, modes, campaign, controls |
| Simulation | `src/sim/` | Deterministic Fixed 16.16 world, RNG, hash, DataRegistry |
| Bootstrap | `src/main.ts`, `index.html` | Wave 0 Pages shell: title + DataRegistry counts |
| Later waves | `src/render/`, `src/input/`, `src/ui/`, `src/audio/`, `src/sim/simWorker.ts` | Renderer, controls, HUD, audio, 20 Hz worker |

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
| `computeSimStateHash64(world)` | 64-bit FNV-1a digest of the SoA world |

Do not introduce `Math.sin`, `Math.cos`, `Math.atan2`, or `Math.sqrt` inside `src/sim/`.

## `src/sim/data`

`DataRegistry` loads and validates all 13 files:

`ages`, `resources`, `armor_damage_matrix`, `buildings`, `units`, `mercenaries`, `technologies`, `controls`, `civ_bonus_pool`, `civilizations`, `maps`, `modes`, `campaign`.

```ts
const registry = await DataRegistry.load(async (fileName) => { /* read JSON */ });
registry.counts();
registry.unitsById.get("clubman");
registry.damageMultiplierFx("ranged_arrow", "light_bio");
```

Fractional JSON fields are stored twice: the original number (for UI) and a `*Fx` Fixed value (for the sim). Cross-references (building ids, armor/damage classes, civ bonus ids, upgrade chains) are checked at load. Validation throws `DataValidationError` with a full issue list.

## `src/sim/types.ts`

`PlayerCommand` is the lockstep command union:

`move`, `attack`, `attackMove`, `gather`, `build`, `repair`, `populate`, `stop`, `holdPosition`, `train`, `research`, `ageUp`, `rally`, `stance`.

Positions on commands are `Fixed`. Entity references are SoA slot indices.

## `src/sim/worldState.ts`

SoA `SimWorld` with capacity **4096** for entities, buildings, and resource sites:

- `entities` — units and mercenaries (`posX/Y`, `facing`, `hp`, orders, flags)
- `buildings` — structures (`tileX/Y`, `hp`, build progress, queue)
- `resourceSites` — gather nodes (`resourceIndex`, `remaining`, `gatherers`)
- `players` — age, pop, civ index, 6-channel stockpiles
- `commandQueue` — pending `PlayerCommand`s

Helpers: `createSimWorld`, `spawnEntity`, `spawnBuilding`, `spawnResourceSite`, `enqueueCommand`, `computeSimStateHash64`.

`createSimWorld` zeroes buffers. Match setup in later waves must copy starting stocks, pop caps, and ages from `DataRegistry` / lobby settings.

## Tests and CI

- `npm run typecheck` — TypeScript strict + `noUncheckedIndexedAccess`
- `npm test` — Vitest: DataRegistry counts + Fixed/RNG/hash determinism
- `npm run test:e2e` — Playwright Chromium desktop + WebKit iPad Pro landscape smoke
- `.github/workflows/ci-deploy.yml` — typecheck, unit tests, Playwright, Vite build; on `main`, deploy `dist/` with `configure-pages`, `upload-pages-artifact`, and `deploy-pages`

## Ownership reminder for later waves

Wave 0 owns the foundation contracts above. Later agents should extend new directories (`src/sim/systems/`, `src/render/`, …) and treat these exports as stable.
