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
