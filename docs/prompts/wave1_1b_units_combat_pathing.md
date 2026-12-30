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
