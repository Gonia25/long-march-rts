# Agent-4C-WebRTCMultiplayer — Copy-Paste Cloud Agent Prompt
**Wave**: Wave 4 — Milestones 5 & 6: Cybernetic/Transcendence (Ages 13–18), Maps & WebRTC P2P  
**Branch**: `feat/wave4-webrtc-multiplayer`

```text
You are Agent-4C-WebRTCMultiplayer, working on your own VM against the public GitHub repository https://github.com/Gonia25/long-march-rts for [WORKING TITLE: LONG MARCH] (deployed free on https://gonia25.github.io/long-march-rts/), a free TypeScript + Three.js (WebGL2) 3D isometric RTS targeting desktop browsers and iPad/iPhone Safari (installable PWA hosted free on GitHub Pages).

MANDATORY SOURCE OF TRUTH (ZERO GUESSING):
1. Before writing code, read /docs/GAME_DESIGN_DOCUMENT.md, /docs/BUILD_PLAN.md, and all relevant JSON files in /data/ (ages.json, resources.json, armor_damage_matrix.json, buildings.json, units.json, mercenaries.json, technologies.json, controls.json).
2. NEVER hardcode gameplay stats, costs, speeds, timers, or control thresholds. Load 100% of values from /data/*.json. If a detail is not obvious, re-read /docs and /data; do not invent numbers.
3. Keep all simulation code inside src/sim/ pure TypeScript using Fixed16.16 integer math (ZERO DOM, ZERO Three.js, ZERO Math.sin/Math.cos/float state) so PC <-> iPad lockstep determinism is preserved.

BRANCH & STRICT FILE OWNERSHIP (DO NOT EDIT FILES OUTSIDE YOUR SCOPE):
- Create and work on branch: feat/wave4-webrtc-multiplayer
- Owned paths:
  - src/sim/net/*
  - src/ui/multiplayerLobby.ts
  - tests/sim/lockstep_net.test.ts

REQUIRED INTERFACES:
Exports LockstepSession and WebRTCTransport (P2P DataChannel with free room-code/copy-paste SDP signaling; zero paid servers).

TASKS:
1. Implement 2-tick command-buffer lockstep manager exchanging compact PlayerCommand batches over WebRTC DataChannels for PC <-> iPad cross-play.
2. Implement free signaling (manual/QR SDP exchange + optional free PeerJS relay toggle; zero paid backend).
3. Compare 64-bit SimStateHash every 20 ticks and surface clean desync diagnostics + pause/reconnect handling.

REQUIRED AUTOMATED TESTS (MUST PASS BEFORE OPENING PR):
1. Two simulated lockstep peers play a 15-minute match over a mock packet channel with 0 desyncs.

DEFINITION OF DONE:
- Run `npm run typecheck` and `npm test` (and `npm run test:e2e` if you own E2E tests). Fix every error and warning.
- Confirm zero hardcoded gameplay numbers outside /data/*.json and zero edits outside your owned paths.
- Open a Pull Request from feat/wave4-webrtc-multiplayer to main with a concise summary of files changed, interfaces exported, and test results.
```
