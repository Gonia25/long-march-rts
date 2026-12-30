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
