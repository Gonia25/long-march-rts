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
