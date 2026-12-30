# Agent-4B-MapsLobbyReplays — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 4 — Milestones 5 & 6: Cybernetic/Transcendence (Ages 13–18), Maps & WebRTC P2P  
**Branch**: `feat/wave4-maps-lobby-replays`

```text
You are Agent-4B-MapsLobbyReplays, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave4-maps-lobby-replays
- Owned paths:
  - src/sim/world/maps/*
  - src/sim/serialization/*
  - src/ui/lobby.ts
  - tests/sim/maps_replays.test.ts

REQUIRED INTERFACES:
Exports all 5 deterministic map generators, Lobby Start/End Age bracket UI, Save/Load, and Replay player.

TASKS:
1. Implement all 10 procedural map scripts (+ Random) across 6 sizes (Tiny-Gigantic up to 8p), 200-1200 pop (default 600), Diplomacy/Tribute/Shared Vision/Modes (incl. Warrior-Hero Regicide), 4-Mission Tutorial + 6-Mission Story Campaign (/data/campaign.json), Scenario/Map Editor, Statistics Screen, and Save/Load + Replays.
2. Build Lobby screen supporting Start/End Age (1-18) presets, Speed (0.85x/1.0x/1.35x), Pop Cap, Map selector, and Win Condition toggles.
3. Implement JSON/binary Save/Load and compact command-log Replay recorder/playback (<200 KB for 60 min).

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. Replaying a recorded 10-minute match reproduces the exact final 64-bit SimStateHash.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave4-maps-lobby-replays to main with a concise summary of files changed, interfaces exported, and test results.
```
