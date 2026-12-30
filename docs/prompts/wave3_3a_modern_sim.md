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
