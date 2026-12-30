# Agent-1F-AudioPWAPerfQA — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 1 — Milestone 1: First Playable Slice (Ages 1–3)  
**Branch**: `feat/wave1-audio-pwa-perf-qa`

```text
You are Agent-1F-AudioPWAPerfQA, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave1-audio-pwa-perf-qa
- Owned paths:
  - src/audio/*
  - public/*
  - src/main.ts
  - src/sim/simWorker.ts
  - tests/e2e/*

REQUIRED INTERFACES:
Wires Web Worker bridge (Transferable 20 Hz snapshots -> 60 FPS interpolation), WebAudio foley, PWA manifest + Service Worker offline cache, and Playwright Desktop + iPad smoke suite.

TASKS:
1. Implement src/sim/simWorker.ts running 20 Hz fixed-step SimWorld and posting Transferable Float32/Uint32 snapshot buffers.
2. Wire src/main.ts connecting Worker, IsometricRenderer, InputController, GameHUD, and lightweight FPS/draw-call perf overlay.
3. Implement procedural Web Audio foley (club thud, sling snap, ram-cart crunch, age-up chime, alert ping) with iOS Safari touch-unlock compliance.
4. Add public/manifest.webmanifest (standalone fullscreen, icons), Apple Touch meta tags in index.html, and public/sw.js offline cache.
5. Write Playwright tests (Desktop + iPad Pro 1024x1366/1366x1024 touch emulation) verifying boot, zero console/WebGL errors, touch drag-select, minimap [A] attack-move, tap-to-place building, and >= 30 FPS in headless Chromium.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. Headless 2-run determinism test: two 5-minute AI-vs-AI Dawn Era matches yield bit-identical 64-bit SimStateHash.
2. Playwright Desktop + iPad Pro smoke suite passes cleanly in GitHub Actions.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave1-audio-pwa-perf-qa to main with a concise summary of files changed, interfaces exported, and test results.
```
