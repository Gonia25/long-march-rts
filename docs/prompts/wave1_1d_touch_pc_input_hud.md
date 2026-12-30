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
