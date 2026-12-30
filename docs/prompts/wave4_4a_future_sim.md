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
