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
