# Agent-1C-EconomyBuildings — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 1 — Milestone 1: First Playable Slice (Ages 1–3)  
**Branch**: `feat/wave1-economy-buildings`

```text
You are Agent-1C-EconomyBuildings, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave1-economy-buildings
- Owned paths:
  - src/sim/world/*
  - src/sim/systems/gather.ts
  - src/sim/systems/production.ts
  - src/sim/systems/ageUp.ts
  - src/sim/systems/tech.ts
  - src/sim/systems/victory.ts
  - tests/sim/economy_buildings.test.ts

REQUIRED INTERFACES:
Exports generateRiverValleyMap(seed), stepGather(), stepProduction(), stepAgeUp(), stepTech(), stepVictory(), validateBuildingPlacement(), traceWallSegment(start, end).

TASKS:
1. Build deterministic River Valley map generator: central navigable river with shallow fords, 6-cap riverbank Water sites, inland Aquifer nodes, Stone Quarries, Gold Veins, Copper Seams, and Forage Groves.
2. Implement infinite 300,000-capacity resource sites with exact Civilian caps (6/site for Water/Stone/Gold/Copper, 1/Farm up to 8 Farms per Granary Silo) and 15-unit base carry load.
3. Implement populated drop-off bonuses within 4 tiles: Supply Outpost (0%), Regional Hub (10 civs -> +25%), Home Base (25 civs -> +50%, 50 civs -> +100%: 15 -> 30), Improved Granary Silo (8 civs -> +25%).
4. Implement building placement validation, Multi-build foundation queues, tap-and-DRAG wall line segment placement (all segments placed as foundations on release), Auto-Continue Building (any Civilian finishing a foundation/wall auto-moves to nearest unfinished friendly foundation/wall within 8.0 tiles), and Persistent Gather Orders (if target resource disappears/fills before arrival, Civilian marches to last location and auto-gathers nearest same-type resource within 10.0 tiles across all 6 resources (including depleting Wood), no wood).
5. Implement unit production queues, Age 1->3 Age-Up (requires 2 buildings of current age, deducts /data/ages.json costs), Age 1-3 Copper+Food eco techs, and Conquest victory.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. 7th Civilian assigned to a Gold Vein is rejected (strict 6-Civilian site cap).
2. Home Base populated with 50 Civilians within 4 tiles doubles drop-off load 15 -> 30; at 5 tiles away yields 15.
3. Advancing Age 1 -> Age 2 -> Age 3 deducts exact /data/ages.json costs and requires 2 buildings.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave1-economy-buildings to main with a concise summary of files changed, interfaces exported, and test results.
```
