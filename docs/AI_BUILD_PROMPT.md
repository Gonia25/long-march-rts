# [WORKING TITLE: LONG MARCH] — Cloud-Agent Wave Prompts (`https://github.com/Gonia25/long-march-rts`)

*Orchestrates parallel cloud coding agents on separate VMs against **`https://github.com/Gonia25/long-march-rts`** (docs committed under `/docs/`, 13 JSON data files under `/data/`, deployed free on `https://gonia25.github.io/long-march-rts/`). Each agent works strictly inside its owned directories, passes CI (`npm run typecheck && npm test`), and opens a PR to `main`.*

## Wave Execution & PR Merge Order

| Wave | Agents | Parallel? | Merge Order & Goal | Prompt Files |
|---|---|---|---|---|
| **Wave 0** | 1 Agent (`Agent-0-Foundation`) | Sequential | Merge first: Vite + TS strict + Fixed16.16 SimCore + 13 `/data/*.json` loaders + CI + GitHub Pages deploy | `prompts/wave0_0_foundation.md` |
| **Wave 1** | 6 Agents (`1A`–`1F`) | **6 Parallel VMs** | Merge `1B` & `1C` → `1E` → `1A` & `1D` → `1F`. Delivers **Milestone 1** (Ages 1–3, 6 resources incl. depleting Wood, Spiked Ram-Cart, 600-pop iPad impostors, Drag-Walls/Multi-Build/Persistent Orders, PWA) | `prompts/wave1_1a_*.md` – `1f_*.md` |
| **Wave 2** | 4 Agents (`2A`–`2D`) | **4 Parallel VMs** | Merge `2A` → `2B` & `2C` → `2D`. Delivers **Milestone 2** (Ages 4–6, 15 Civs + Custom Civ Builder, Priests/Calamities, Warrior Heroes, Mercenary Guild uncapped Assassin, Grand Academy, War Crucible, 10-Archer test) | `prompts/wave2_2a_*.md` – `2d_*.md` |
| **Wave 3** | 4 Agents (`3A`–`3D`) | **4 Parallel VMs** | Merge `3A` → `3B` & `3C` → `3D`. Delivers **Milestones 3–4** (Ages 7–12, Hitman Poisoner/Marksman Branch, Sniper line, Tanks/Air/Navy, Power Grid, Wonders) | `prompts/wave3_3a_*.md` – `3d_*.md` |
| **Wave 4** | 4 Agents (`4A`–`4D`) | **4 Parallel VMs** | Merge `4A` & `4B` → `4C` → `4D`. Delivers **Milestones 5–6** (Ages 13–18 Saboteurs/Mechs/Singularity, all 10 Maps + 6 Sizes, Diplomacy/Modes, Tutorial & Story Campaigns, Scenario Editor, WebRTC P2P Cross-Play) | `prompts/wave4_4a_*.md` – `4d_*.md` |

---

# Agent-0-Foundation — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 0 — Foundation & CI (Merge First)  
**Branch**: `feat/wave0-foundation`

```text
You are Agent-0-Foundation, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave0-foundation
- Owned paths:
  - package.json
  - tsconfig.json
  - vite.config.ts
  - index.html
  - .github/workflows/ci-deploy.yml
  - src/sim/math/*
  - src/sim/data/*
  - src/sim/types.ts
  - src/sim/worldState.ts
  - tests/sim/foundation.test.ts

REQUIRED INTERFACES:
Exports Fixed16.16 integer math (Fixed, fxFromInt, fxMul, fxDiv, fxDistSq, fxAtan2), DeterministicRng, computeSimStateHash64(), DataRegistry (loads & validates all 8 /data/*.json files), SoA SimWorld (capacity 4096), and PlayerCommand union types.

TASKS:
1. Scaffold Vite 6 + TypeScript 5 (strict: true, noUncheckedIndexedAccess: true) + Vitest + Playwright (Chromium + WebKit/iPad Pro viewport).
2. Implement pure-TS Fixed16.16 integer math (SCALE = 65536) with ZERO Math.sin/Math.cos/float state in src/sim/.
3. Implement DataRegistry loading all 13 /data/*.json files (ages, resources, armor_damage_matrix, buildings, units, mercenaries, technologies, controls, civ_bonus_pool, civilizations, maps, modes, campaign) with strict runtime schema validation.
4. Define clean SoA SimWorld buffers (entities, buildings, resourceSites, players, commandQueue) and 64-bit FNV-1a SimStateHash.
5. Create .github/workflows/ci-deploy.yml (free GitHub Actions): runs npm run typecheck, npm test, Playwright smoke test, Vite build, and deploys dist/ to GitHub Pages on push to main.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. DataRegistry loads all 13 /data/*.json files with 0 errors and exact expected counts (18 ages, 6 resources, 34 buildings, 151 units incl. 18 Warrior Heroes, 15 mercenaries, 63 techs, 15 civs, 10 maps + Random, 6 modes, 4 tut + 6 story missions).
2. Fixed16.16 arithmetic & DeterministicRng produce bit-identical outputs and SimStateHash across repeated runs.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave0-foundation to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-1A-RenderingCamera — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 1 — Milestone 1: First Playable Slice (Ages 1–3)  
**Branch**: `feat/wave1-rendering-camera`

```text
You are Agent-1A-RenderingCamera, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave1-rendering-camera
- Owned paths:
  - src/render/*

REQUIRED INTERFACES:
Exports IsometricRenderer (WebGL2 Three.js, applySnapshot(buf), pickWorldTile(ndc), getUnitsInScreenRect/Lasso(), getPerfStats()) and IsometricCameraController (45-deg pitch, 18..78 tile zoom, pan, jumpToWorld).

TASKS:
1. Build Three.js WebGL2 renderer with 45-degree classic isometric camera supporting 18t (close) -> 36t (default) -> 78t (Empire Earth far zoom).
2. Use InstancedMesh batching per unit/building/resource archetype with 3-tier LOD (Close 18-30t, Combat 30-55t, Strategic 55-78t).
3. Create clean procedural glTF-ready meshes for Age 1-3 slice matching /docs/GAME_DESIGN_DOCUMENT.md Section 14: Hearth Home Base, Civilians, War Camp & Clubman, Sling Grounds & Rock Slinger, Cartwright Pit & Spiked Ram-Cart, plus all 6 distinct Age-1 resource sites (Food, Water, depleting Wood forests + Timber Yard, Stone, Gold, Copper) plus far-LOD billboard impostors (55-78t) for smooth 600-1200 pop on iPad and 6 regional civilization architecture variants.
4. Implement custom GLSL GraphicRimOutline shader (crisp defined silhouettes + 8 high-contrast team colors on 15-22% of silhouette) and 45%-alpha StealthTranslucent shader.
5. Enforce iPad 60 FPS budgets: <= 120 draw calls, <= 180k visible tris, <= 128 MB texture VRAM, 1024 shadow map on iPad, DPR cap 1.5 with dynamic scaling.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. Vitest unit tests for camera zoom clamp (18..78t), screen-rect/lasso projection math, and LOD tier switching.
2. Perf budget assertion helper verifying draw calls <= 120 and dynamic DPR throttling triggers above 18ms frame time.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave1-rendering-camera to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-1B-UnitsCombatPathing — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 1 — Milestone 1: First Playable Slice (Ages 1–3)  
**Branch**: `feat/wave1-units-combat-pathing`

```text
You are Agent-1B-UnitsCombatPathing, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave1-units-combat-pathing
- Owned paths:
  - src/sim/pathing/*
  - src/sim/systems/combat.ts
  - src/sim/systems/attackMove.ts
  - src/sim/systems/stealth.ts
  - src/sim/systems/fog.ts
  - tests/sim/combat_pathing.test.ts

REQUIRED INTERFACES:
Exports stepPathing(), stepCombat(), stepAttackMove(), stepStealthAndFog() operating deterministically on SimWorld using Fixed16.16 math only.

TASKS:
1. Implement cached Dijkstra Flow-Field pathfinding + deterministic integer local avoidance + wide 3-tile auto-opening friendly gates.
2. Implement Combat pipeline loading 10x10 multipliers from /data/armor_damage_matrix.json, cross-age damage bonus (+10%/age cap +40%, -8%/age cap -32%), high-ground modifiers (-20% uphill, +1 range downhill), and Spiked Ram-Cart first-hit +50% burst & 0.8s knockback.
3. Implement Attack-Move with exact leash from /data/controls.json (7.0t aggro, 6.0t max chase leash, 8.0t corridor max) AND Persistent Orders for military units: if an attack target dies/is destroyed before arrival, units continue to the target's last location and hold in Aggressive Guard Stance.
4. Implement Fog of War grid (Unexplored/Shroud/Visible) + Detector aura grid (Watchtower 9t, Scout 10t, etc.) + revised Assassin stealth engine (no ability button, invisible until attack, 5.0s out-of-combat re-stealth, rear 120-deg arc pathing for 1.50x backstab, passive +35% 2.5s escape boost).

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. Spiked Ram-Cart (wood-framed) wins 1v1 vs Rock Slinger; AND 10-Archer Acceptance Test: a Veiled Blade dropped into 10 Composite Bowmen (0 min range) kills 1 (2 w/ Twin Strike), reveals, and dies to 1 archer volley (<0.6s) with +50% burst and loses 1v1 vs Clubman.
2. Attack-Move units engage enemy within 7.0t, stop chasing after 6.0t leash, and resume marching to destination.
3. Stealth unit breaks cloak on attack, gains passive +35% speed for 2.5s, and re-stealths after exactly 5.0s (100 ticks) out of combat.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave1-units-combat-pathing to main with a concise summary of files changed, interfaces exported, and test results.
```

---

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

---

# Agent-1D-TouchPCInputHUD — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 1 — Milestone 1: First Playable Slice (Ages 1–3)  
**Branch**: `feat/wave1-touch-pc-input-hud`

```text
You are Agent-1D-TouchPCInputHUD, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave1-touch-pc-input-hud
- Owned paths:
  - src/input/*
  - src/ui/*
  - tests/sim/input_controls.test.ts

REQUIRED INTERFACES:
Exports InputController (binds Touch + PC Mouse/Keyboard strictly from /data/controls.json, emits PlayerCommand[]) and GameHUD (minimal iPad Landscape & Phone HUD + Minimap with border buttons).

TASKS:
1. Implement Touch-first controls (1 finger = select/command, 2 fingers = camera pan + 18..78t pinch zoom): All/Military/Civilians filter bar, double-tap unit (all of type on screen; all military on screen if Military filter active), one-finger drag rectangle + freeform lasso respecting filter.
2. Implement context tap: ground=Move, enemy=Attack, resource=Gather, own damaged building w/ Civilians=Repair, Home Base/Silo=Populate.
3. Implement Empire Earth-style Minimap with outer-border [A] Attack-Move and [Alert], plus small unobtrusive Idle Civ & Idle Mil counter badges (NO auto-gather-when-idle setting). Normal tap cycles one at a time; with Multi-select toggle ON, tapping selects ALL idle Civilians/Military anywhere on the map (even off-screen) with a visible Cancel/Deselect button. Minimap tap jumps, drag scrolls.
4. Implement Control Groups 1-5 (450ms long-press saves, tap selects, double-tap jumps camera), tap-to-place standard buildings + Multi-build toggle (tap multiple spots until another building, Checkmark confirm, or X cancel), and tap-and-DRAG wall lines (release places all wall foundations). NO ability-drag.
5. Implement full PC mouse + hotkey mirror (A, S, H, Tab, Shift+Tab, Space, F1/F2/F4, Ctrl+1..9, QWER/ASDF/ZXCV) and minimal iPad Landscape & Phone responsive HUD layouts.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. Unit tests verifying filter bar rules on double-tap & drag-select, 450ms long-press vs tap vs double-tap control groups, and tap-and-drag wall placement, Multi-build confirm/cancel, and Multi-select all idle civilians commands.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave1-touch-pc-input-hud to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-1E-AIOpponent — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 1 — Milestone 1: First Playable Slice (Ages 1–3)  
**Branch**: `feat/wave1-ai-opponent`

```text
You are Agent-1E-AIOpponent, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave1-ai-opponent
- Owned paths:
  - src/sim/ai/*
  - tests/sim/ai_opponent.test.ts

REQUIRED INTERFACES:
Exports stepAIOpponent(world, playerId, difficulty) emitting deterministic PlayerCommand[] using ONLY the AI player's own Fog of War grid.

TASKS:
1. Implement Fair-Resource Hierarchical Utility AI (Easy 0.75x, Normal 1.0x zero cheating, Hard 1.15x, Brutal 1.35x) strictly obeying Fog of War (never reacts to unseen/cloaked units).
2. Implement 4 directors: EconomyDirector (maintains 40-50% Civilians, populates Hubs within 4t, builds Silo + 8 Farms), TechAgeDirector (queues Copper+Food eco techs & Age-Ups), CounterCompDirector (reads /data/armor_damage_matrix.json against scouted enemies), TacticalSquadDirector (attack-move waves with leash, flanking, retreat).

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. Normal AI reaches Age 2 by ~5:00 in headless simulation and trains counter units matching scouted enemy composition.
2. AI never targets or reacts to an enemy cloaked unit outside its detector radius.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave1-ai-opponent to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-1F-AudioPWAPerfQA — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 1 — Milestone 1: First Playable Slice (Ages 1–3)  
**Branch**: `feat/wave1-audio-pwa-perf-qa`

```text
You are Agent-1F-AudioPWAPerfQA, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave1-audio-pwa-perf-qa
- Owned paths:
  - src/audio/*
  - public/*
  - src/main.ts
  - src/sim/simWorker.ts
  - tests/e2e/*

REQUIRED INTERFACES:
Wires Web Worker bridge (Transferable 20 Hz snapshots -> 60 FPS interpolation), WebAudio foley, PWA manifest + Service Worker offline cache, and Playwright Desktop + iPad smoke suite.

TASKS:
1. Implement src/sim/simWorker.ts running 20 Hz fixed-step SimWorld and posting Transferable Float32/Uint32 snapshot buffers.
2. Wire src/main.ts connecting Worker, IsometricRenderer, InputController, GameHUD, and lightweight FPS/draw-call perf overlay.
3. Implement procedural Web Audio foley (club thud, sling snap, ram-cart crunch, age-up chime, alert ping) with iOS Safari touch-unlock compliance.
4. Add public/manifest.webmanifest (standalone fullscreen, icons), Apple Touch meta tags in index.html, and public/sw.js offline cache.
5. Write Playwright tests (Desktop + iPad Pro 1024x1366/1366x1024 touch emulation) verifying boot, zero console/WebGL errors, touch drag-select, minimap [A] attack-move, tap-to-place building, and >= 30 FPS in headless Chromium.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. Headless 2-run determinism test: two 5-minute AI-vs-AI Dawn Era matches yield bit-identical 64-bit SimStateHash.
2. Playwright Desktop + iPad Pro smoke suite passes cleanly in GitHub Actions.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave1-audio-pwa-perf-qa to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-2A-AntiquitySim — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 2 — Milestone 2: Antiquity Era & Mercenary Guild (Ages 4–6)  
**Branch**: `feat/wave2-antiquity-sim`

```text
You are Agent-2A-AntiquitySim, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave2-antiquity-sim
- Owned paths:
  - src/sim/systems/morale.ts
  - src/sim/systems/heroes.ts
  - src/sim/systems/mercenaries.ts
  - tests/sim/antiquity.test.ts

REQUIRED INTERFACES:
Exports stepMorale(), stepHeroes(), stepMercenaries() enabling Ages 4-6 content from /data/*.json.

TASKS:
1. Enable all Age 4-6 buildings, units, and technologies from /data/buildings.json, units.json, technologies.json.
2. Implement Mercenary Guild (NO hard unit cap on Assassins; 2 Pop, Gold-heavy cost), Grand Academy (eco/building/civic techs), War Crucible (special upgrades: Keen Watch +3.0t detection, Tempered Plate, Shadow Stride +20% cloaked speed, Swift Footwork +15% base speed, Twin Strike +1 adjacent bio kill within 1.6t), and 15 Civilizations + 100-pt Custom Civ Builder (/data/civilizations.json, civ_bonus_pool.json), Hearth Sanctuary Priests (heal/convert) & Calamity Seers (blocked by Grand Academy 16t ward), Age 1-6 Warrior Heroes (no Strategist Heroes), and uncapped Veiled Blade Assassin -> Age 7 Hitman Branch (Poisoner w/ 2.5s stealth grace vs Silenced Marksman) -> Age 13 Saboteur detonators with carried-over War Crucible upgrades.
3. Implement Dwellings Morale aura (max 5 Morale = -40% incoming damage within 14t of Home Base) and Vanguard Commander / Field Tactician Heroes (+2 Morale aura / healing aura, +22% per-Era scaling).

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. Veiled Blade one-shots Composite Bowman from rear, triggers +35% 2.5s passive escape, stays visible if taking damage, re-stealths after 5.0s OOC, and deals <= 15% damage to Catapult/Watchtower.
2. Watchtower (9t) and Scout Patrol (10t) reveal Veiled Blade; 5 Dwellings cap Morale at 5 (-40% dmg).

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave2-antiquity-sim to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-2B-AntiquityArt — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 2 — Milestone 2: Antiquity Era & Mercenary Guild (Ages 4–6)  
**Branch**: `feat/wave2-antiquity-art`

```text
You are Agent-2B-AntiquityArt, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave2-antiquity-art
- Owned paths:
  - src/render/era2/*

REQUIRED INTERFACES:
Registers Era II InstancedMesh archetypes, Morale pip badges (1-5 dots), Hero aura rings, and Veiled Blade 45% translucent stealth visuals.

TASKS:
1. Add Era II procedural glTF-ready meshes (Mercenary Guild, Grand Academy, War Crucible, Bastion Fort, Field Clinic, Phalanx, Horse Archer, Cataphract, Lancer, Crossbow, Trebuchet, Veiled Blade, Heroes).
2. Render crisp 1-5 green Morale pips beneath units and subtle detector range rings when placing Watchtowers.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. iPad draw-call budget stays <= 120 with mixed Era I-II armies of 400 units.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave2-antiquity-art to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-2C-AntiquityAI — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 2 — Milestone 2: Antiquity Era & Mercenary Guild (Ages 4–6)  
**Branch**: `feat/wave2-antiquity-ai`

```text
You are Agent-2C-AntiquityAI, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave2-antiquity-ai
- Owned paths:
  - src/sim/ai/antiquityTactics.ts
  - tests/sim/ai_antiquity.test.ts

REQUIRED INTERFACES:
Extends CounterCompDirector and EconomyDirector with Era II tactics.

TASKS:
1. Teach AI to build Dwellings inside Home Base Morale auras, construct Mercenary Guilds, and train Heroes in Age 6.
2. Add fair anti-Assassin reaction: only after observing >= 2 Assassin kills in its own vision, AI queues Watchtowers, Scout Patrol detectors, and researches Keen Watch at the War Crucible.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. AI builds detectors after observing 2 Assassin kills, never before.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave2-antiquity-ai to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-2D-AntiquityQA — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 2 — Milestone 2: Antiquity Era & Mercenary Guild (Ages 4–6)  
**Branch**: `feat/wave2-antiquity-qa`

```text
You are Agent-2D-AntiquityQA, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave2-antiquity-qa
- Owned paths:
  - tests/e2e/milestone2.spec.ts
  - tests/sim/milestone2_integration.test.ts

REQUIRED INTERFACES:
End-to-end Milestone 2 acceptance & determinism verification.

TASKS:
1. Write headless Age 1->6 AI-vs-AI determinism test verifying identical SimStateHash across 2 runs.
2. Write Playwright test verifying Mercenary Guild placement, Veiled Blade 45% translucency, and Morale pip rendering on iPad viewport.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. 100% of Wave 1 + Wave 2 tests pass in CI.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave2-antiquity-qa to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-3A-ModernSim — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 3 — Milestones 3 & 4: Powder & Sail + Mechanized Era (Ages 7–12)  
**Branch**: `feat/wave3-modern-sim`

```text
You are Agent-3A-ModernSim, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave3-modern-sim
- Owned paths:
  - src/sim/systems/powerGrid.ts
  - src/sim/systems/airNaval.ts
  - src/sim/systems/wonders.ts
  - tests/sim/modern_era.test.ts

REQUIRED INTERFACES:
Exports stepPowerGrid(), stepAirUnits(), stepNavalUnits(), stepWonders() for Ages 7-12.

TASKS:
1. Enable all Age 7-12 units, buildings, techs, and Wonders (Grand Aqueduct, Sovereign Citadel, Global Observatory) from /data/*.json.
2. Implement Age 10+ Power Grid (Power Plant +100 Power; Low Power halves powered turret fire rate & Radar radius).
3. Implement Airfields (6 slots, Dive Bomber 3-sortie rearm), Attack Helicopters, Submarines (submerged stealth + Aegis Destroyer 12t Sonar), and Strategic Silo (180s CD, 25s global launch warning).

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. Destroying Power Plants below demand triggers Low Power (-50% turret fire rate, -50% Radar range).
2. Dive Bomber returns to Airfield after 3 sorties; Wonder 10-min countdown cancels if destroyed.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave3-modern-sim to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-3B-ModernRender — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 3 — Milestones 3 & 4: Powder & Sail + Mechanized Era (Ages 7–12)  
**Branch**: `feat/wave3-modern-render`

```text
You are Agent-3B-ModernRender, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave3-modern-render
- Owned paths:
  - src/render/era3_4/*
  - src/ui/powerSiloHud.ts

REQUIRED INTERFACES:
Registers Era III-IV meshes, air altitude layer + ground shadows, naval wakes, Power Grid HUD bar, and Strategic Silo countdown banner.

TASKS:
1. Add Era III-IV InstancedMesh archetypes (Musketeers, Cannons, Ironclads, Tanks, Airfields, Jets, Helicopters, Radar, Power Plant, Strategic Silo, Shadow Duelist, Trench Stalker).
2. Add Power Grid bar (appears Age 10+) and telegraphed Strategic Silo 25s warning banner to HUD.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. Draw calls <= 120 with combined ground + naval + air battle on iPad viewport.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave3-modern-render to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-3C-ModernAI — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 3 — Milestones 3 & 4: Powder & Sail + Mechanized Era (Ages 7–12)  
**Branch**: `feat/wave3-modern-ai`

```text
You are Agent-3C-ModernAI, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave3-modern-ai
- Owned paths:
  - src/sim/ai/modernTactics.ts
  - tests/sim/ai_modern.test.ts

REQUIRED INTERFACES:
Extends AI directors for Era III-IV combined arms.

TASKS:
1. Add Power Plant budgeting, Anti-Tank/Anti-Air counter ratios, Radar/SAM placement, and naval/air strike coordination.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. AI recovers from Low Power by queuing replacement Power Plants and counters enemy bombers with AA/Fighters.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave3-modern-ai to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-3D-ModernQA — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 3 — Milestones 3 & 4: Powder & Sail + Mechanized Era (Ages 7–12)  
**Branch**: `feat/wave3-modern-qa`

```text
You are Agent-3D-ModernQA, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave3-modern-qa
- Owned paths:
  - tests/e2e/milestone3_4.spec.ts
  - tests/sim/milestone3_4_integration.test.ts

REQUIRED INTERFACES:
Milestone 3 & 4 automated acceptance suite.

TASKS:
1. Headless Age 1->12 determinism test + Low Power, Strategic Silo warning, and Submarine Sonar verification.
2. Playwright iPad test verifying Power Grid bar, Airfield sorting, and 60 FPS budget.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. All Wave 1-3 tests green in CI.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave3-modern-qa to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-4A-FutureSim — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 4 — Milestones 5 & 6: Cybernetic/Transcendence (Ages 13–18), Maps & WebRTC P2P  
**Branch**: `feat/wave4-future-sim`

```text
You are Agent-4A-FutureSim, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave4-future-sim
- Owned paths:
  - src/sim/systems/futureTech.ts
  - src/sim/systems/shieldAnchor.ts
  - tests/sim/future_era.test.ts

REQUIRED INTERFACES:
Enables Ages 13-18 units, buildings, techs, Shield Anchors, Tiers 4-5 Assassin sidearm fallback, and Singularity Core victory.

TASKS:
1. Enable all Age 13-18 content from /data/*.json (Cyber Foundry, Combat Walkers, post-soldier Lattice War-Constructs, Swarm Drones, Grav-Skimmers, Orbital Gunships, Hover-Dreadnoughts, Singularity Avatars).
2. Implement Optical Ghost & Phase Reaver automatic 3.0t suppressed sidearm fallback (60% dmg, no backstab bonus, breaks stealth) when melee path is blocked.
3. Implement Orbital Shield Anchor (12t dome, 1800 HP, intercepts 1 Strategic Warhead, 45s recharge) and Singularity Core 5-minute Ascendance Victory.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. Phase Reaver deals 0.15x to Lattice War-Constructs (light_machine) and uses 3.0t sidearm only when melee-blocked.
2. Orbital Shield Anchor intercepts 1 Strategic Warhead and enters 45s recharge; Singularity Core wins after 5:00.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave4-future-sim to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-4B-MapsLobbyReplays — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 4 — Milestones 5 & 6: Cybernetic/Transcendence (Ages 13–18), Maps & WebRTC P2P  
**Branch**: `feat/wave4-maps-lobby-replays`

```text
You are Agent-4B-MapsLobbyReplays, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave4-maps-lobby-replays
- Owned paths:
  - src/sim/world/maps/*
  - src/sim/serialization/*
  - src/ui/lobby.ts
  - tests/sim/maps_replays.test.ts

REQUIRED INTERFACES:
Exports all 5 deterministic map generators, Lobby Start/End Age bracket UI, Save/Load, and Replay player.

TASKS:
1. Implement all 10 procedural map scripts (+ Random) across 6 sizes (Tiny-Gigantic up to 8p), 200-1200 pop (default 600), Diplomacy/Tribute/Shared Vision/Modes (incl. Warrior-Hero Regicide), 4-Mission Tutorial + 6-Mission Story Campaign (/data/campaign.json), Scenario/Map Editor, Statistics Screen, and Save/Load + Replays.
2. Build Lobby screen supporting Start/End Age (1-18) presets, Speed (0.85x/1.0x/1.35x), Pop Cap, Map selector, and Win Condition toggles.
3. Implement JSON/binary Save/Load and compact command-log Replay recorder/playback (<200 KB for 60 min).

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. Replaying a recorded 10-minute match reproduces the exact final 64-bit SimStateHash.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave4-maps-lobby-replays to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-4C-WebRTCMultiplayer — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 4 — Milestones 5 & 6: Cybernetic/Transcendence (Ages 13–18), Maps & WebRTC P2P  
**Branch**: `feat/wave4-webrtc-multiplayer`

```text
You are Agent-4C-WebRTCMultiplayer, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave4-webrtc-multiplayer
- Owned paths:
  - src/sim/net/*
  - src/ui/multiplayerLobby.ts
  - tests/sim/lockstep_net.test.ts

REQUIRED INTERFACES:
Exports LockstepSession and WebRTCTransport (P2P DataChannel with free room-code/copy-paste SDP signaling; zero paid servers).

TASKS:
1. Implement 2-tick command-buffer lockstep manager exchanging compact PlayerCommand batches over WebRTC DataChannels for PC <-> iPad cross-play.
2. Implement free signaling (manual/QR SDP exchange + optional free PeerJS relay toggle; zero paid backend).
3. Compare 64-bit SimStateHash every 20 ticks and surface clean desync diagnostics + pause/reconnect handling.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. Two simulated lockstep peers play a 15-minute match over a mock packet channel with 0 desyncs.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave4-webrtc-multiplayer to main with a concise summary of files changed, interfaces exported, and test results.
```

---

# Agent-4D-PolishPerfQA — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 4 — Milestones 5 & 6: Cybernetic/Transcendence (Ages 13–18), Maps & WebRTC P2P  
**Branch**: `feat/wave4-polish-perf-qa`

```text
You are Agent-4D-PolishPerfQA, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave4-polish-perf-qa
- Owned paths:
  - src/render/era5_6/*
  - tests/e2e/release_benchmark.spec.ts
  - docs/ASSETS_LICENSE.md

REQUIRED INTERFACES:
Completes Era V-VI StarCraft-inspired sleek sci-fi visuals, final PWA offline audit, and 600-unit iPad / 1,200-unit Desktop benchmark.

TASKS:
1. Add Era V-VI sleek angular sci-fi InstancedMesh archetypes (Combat Walkers, Swarm Clusters, Grav-Skimmers, Orbital Gunships, Hover-Dreadnoughts, Singularity Core) with crisp rim-light and team-color accents.
2. Create docs/ASSETS_LICENSE.md documenting all procedural/CC0/MIT assets.
3. Run full Age 1->18 AI-vs-AI determinism test, 600-unit iPad & 1,200-unit Desktop frame-budget benchmark, and PWA offline Service Worker verification.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. All Wave 0-4 Vitest + Playwright tests pass; GitHub Pages deployment serves installable offline-capable PWA.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave4-polish-perf-qa to main with a concise summary of files changed, interfaces exported, and test results.
```

