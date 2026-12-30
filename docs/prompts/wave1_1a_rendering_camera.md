# Agent-1A-RenderingCamera — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 1 — Milestone 1: First Playable Slice (Ages 1–3)  
**Branch**: `feat/wave1-rendering-camera`

```text
You are Agent-1A-RenderingCamera, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave1-rendering-camera
- Owned paths:
  - src/render/*

REQUIRED INTERFACES:
Exports IsometricRenderer (WebGL2 Three.js, applySnapshot(buf), pickWorldTile(ndc), getUnitsInScreenRect/Lasso(), getPerfStats()) and IsometricCameraController (45-deg pitch, 18..78 tile zoom, pan, jumpToWorld).

TASKS:
1. Build Three.js WebGL2 renderer with 45-degree classic isometric camera supporting 18t (close) -> 36t (default) -> 78t (Empire Earth far zoom).
2. Use InstancedMesh batching per unit/building/resource archetype with 3-tier LOD (Close 18-30t, Combat 30-55t, Strategic 55-78t).
3. Create clean procedural glTF-ready meshes for Age 1-3 slice matching /docs/GAME_DESIGN_DOCUMENT.md Section 14: Hearth Home Base, Civilians, War Camp & Clubman, Sling Grounds & Rock Slinger, Cartwright Pit & Spiked Ram-Cart, plus all 6 distinct Age-1 resource sites (Food, Water, depleting Wood forests + Timber Yard, Stone, Gold, Copper) plus far-LOD billboard impostors (55-78t) for smooth 600-1200 pop on iPad and 6 regional civilization architecture variants.
4. Implement custom GLSL GraphicRimOutline shader (crisp defined silhouettes + 8 high-contrast team colors on 15-22% of silhouette) and 45%-alpha StealthTranslucent shader.
5. Enforce iPad 60 FPS budgets: <= 120 draw calls, <= 180k visible tris, <= 128 MB texture VRAM, 1024 shadow map on iPad, DPR cap 1.5 with dynamic scaling.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. Vitest unit tests for camera zoom clamp (18..78t), screen-rect/lasso projection math, and LOD tier switching.
2. Perf budget assertion helper verifying draw calls <= 120 and dynamic DPR throttling triggers above 18ms frame time.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave1-rendering-camera to main with a concise summary of files changed, interfaces exported, and test results.
```
