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
