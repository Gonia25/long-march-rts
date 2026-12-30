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
