# [WORKING TITLE: LONG MARCH] — Web 3D Technical Build Plan & Cloud-Agent Wave Architecture

*Source of truth for engineering, WebGL2 engine selection, iPad Safari 60 FPS performance budgets, deterministic Web Worker simulation, PWA offline packaging, GitHub Pages free hosting, and parallel cloud-agent execution across Waves 0–4. All gameplay constants live exclusively in `/data/*.json` and `/docs/GAME_DESIGN_DOCUMENT.md`.*

---

## 1. Platform & Tech Stack Decision

### Target Platform
- **Free 3D Web RTS** in **TypeScript (strict)** running smoothly in **desktop browsers** (Chrome, Edge, Safari, Firefox) and **iPad / iPhone Safari**.
- **Installable Progressive Web App (PWA)**: "Add to Home Screen" with fullscreen standalone mode (`display: "standalone"`), custom app icons, iOS status-bar meta tags, and **offline play** via Service Worker cache.
- **100% Free Hosting**: Public repository **`https://github.com/Gonia25/long-march-rts`**, deployed automatically via **GitHub Actions → GitHub Pages** at **`https://gonia25.github.io/long-march-rts/`** (zero paid servers).
- **Optional Future Wrappers** *(note only — not in Milestones 1–6)*: Can later be wrapped as a free Windows/macOS desktop download via **Tauri** or **Electron**, or as a native iOS/iPadOS store app via **Capacitor**, using the exact same Vite build output.

### 3D Engine Selection: **Three.js** *(Selected)* vs. Babylon.js
| Criterion | **Three.js (WebGL2)** *(SELECTED)* | Babylon.js |
|---|---|---|
| **Bundle & Cold-Start on iPad Safari** | **~160 KB gzipped**; fast cold start & minimal parse time on mobile Safari. | ~1.2 MB+ gzipped; heavier initial parse and memory footprint. |
| **iPad Memory Ceiling** | Minimal internal overhead; leaves maximum headroom under iOS Safari's ~1.5 GB WebGL tab limit. | Higher retained scene-graph & engine module memory. |
| **Instancing & Custom Shaders** | Direct, zero-overhead `InstancedMesh` / `BatchedMesh` + clean custom GLSL for graphic rim-outlines and 45% translucent stealth. | Strong, but carries built-in physics/editor subsystems our Web Worker SimCore does not need. |
| **AI Coding Agent Fluency** | Universally well-understood by cloud coding agents; crisp strict-TS types via `@types/three`. | Good, but larger API surface increases agent variance. |

### Core Tooling
- **Bundler**: **Vite 6** (fast HMR, clean ES modules, native Web Worker bundling, PWA plugin / static Service Worker).
- **Language**: **TypeScript 5 (strict: true, noUncheckedIndexedAccess: true)**.
- **Unit & Determinism Tests**: **Vitest** (runs headless deterministic simulation & JSON schema tests in < 3 seconds).
- **Browser & Touch Smoke Tests**: **Playwright** (automated Desktop Chrome/WebKit + iPad Pro & iPhone viewport emulation verifying canvas render, touch selection, Attack-Move, building placement, and zero console errors).

---

## 2. iPad Safari 60 FPS Performance Budgets & Free Art Pipeline

### Hard Performance Budgets (Enforced by Automated Telemetry in Wave 1+)
| Metric | iPad Target (60 FPS) | Desktop Target (60–144 FPS) | Enforcement Mechanism |
|---|---|---|---|
| **Active Army Count** | **600 default pop (up to 1,200 pop)** smooth on modern iPad via far-LOD billboard impostors & auto-quality scaling | **1,200 pop @ 60+ FPS** | Aggregated `InstancedMesh` + far-LOD billboard impostors (55–78t) + staggered AI ticks |
| **Draw Calls / Frame** | **$\le 120$ draw calls** | $\le 220$ draw calls | Instanced units, instanced resource props, merged terrain chunks |
| **Visible Triangles** | **$\le 180,000$ tris** | $\le 450,000$ tris | 3-tier LOD: Close (18–30t), Combat (30–55t), Strategic (55–78t) |
| **Texture VRAM** | **$\le 128\text{ MB}$** | $\le 256\text{ MB}$ | KTX2 / Basis Universal compressed atlases (ETC2/ASTC), max `1024×1024` per Era |
| **Shadow Map** | `1024×1024` PCFSoft | `2048×2048` PCFSoft | Single directional sun light; no dynamic point-light shadows |
| **Device Pixel Ratio** | Capped at `Math.min(dpr, 1.5)` | Capped at `Math.min(dpr, 2.0)` | Dynamic resolution scaler drops DPR to `1.0` if frame time > 18 ms |
| **Sim Worker Tick** | **$\le 12\text{ ms}$** per 50 ms tick | **$\le 8\text{ ms}$** per 50 ms tick | Flat TypedArray SoA buffers + zero per-tick GC allocations |

### Free & Legal 3D Art Asset Pipeline
- **Models**: Original **glTF 2.0 (`.glb`)** models — Milestone 1 uses clean procedural low-poly-to-detailed Three.js geometries (instantly readable silhouettes with crisp team-color panels); subsequent waves swap in lightweight original Blender `.glb` meshes.
- **Textures**: Exclusively **CC0 / MIT** PBR textures (Poly Haven, AmbientCG) or original AI-generated textures documented in `/docs/ASSETS_LICENSE.md`. **Zero ripped or third-party game assets.**

---

## 3. Core Technical Architecture

### 3.1 Deterministic Fixed-Step Simulation in a Web Worker (`src/sim/`)
- **Thread Isolation**: The entire RTS simulation runs in a dedicated **Web Worker** (`simWorker.ts`) at a fixed **20 Hz** (`50 ms` per tick). The main thread handles only Three.js rendering (60 FPS interpolation between ticks `N-1` and `N`), touch/mouse input, HUD, and audio.
- **Integer Fixed-Point Math**: Custom `Fixed` module using **signed 32-bit / BigInt 16.16 fixed-point integers** (`SCALE = 65536`, integer lookup tables for `atan2`/`sqrt`). **Zero `Math.sin`/`Math.cos` or floating-point nondeterminism inside `src/sim/`**, guaranteeing bit-identical simulation across Windows, macOS, and iPad Safari.
- **Zero-Allocation Snapshot Transfer**: Each tick, the worker posts compact `Transferable` `ArrayBuffer` snapshots (entity positions, facing, HP, state flags, stealth/visibility bitmask, player resources) to the main thread for instant `InstancedMesh` matrix updates.
- **Data-Driven Boot**: Loads all 13 JSON files from `/data/` (`ages.json`, `resources.json`, `armor_damage_matrix.json`, `buildings.json`, `units.json`, `mercenaries.json`, `technologies.json`, `controls.json`, `civ_bonus_pool.json`, `civilizations.json`, `maps.json`, `modes.json`, `campaign.json`) and validates schema integrity at startup.

### 3.2 Pathfinding, Fog of War & Revised Assassin State Machine
- **Flow-Field Pathfinding + Local Avoidance**: Cached Dijkstra integration fields on the `1×1` tile navgrid shared across selected squads, paired with deterministic integer separation steering and wide **3-tile auto-opening gates**.
- **Attack-Move Leash**: Units on Attack-Move scan within **7.0 tiles**, engage, and chase fleeing targets **at most 6.0 tiles** from engagement point (or **8.0 tiles** off their march corridor), then disengage and resume marching to the destination.
- **Fog of War & Stealth**: Per-player `Uint8Array` grid (`0=Unexplored, 1=Shroud, 2=Visible`) + elevation masking + Detector auras (Watchtower 9t, Scout Patrol 10t, Bastion Fort 11t, Sensor Drone 13t, Radar 18t).
- **Revised Assassin Logic**: No ability button — normal Attack/Attack-Move steers toward target's **rear 120° arc** (`1.50x` backstab bonus; front hit `1.00x` still works). Always cloaked (45% translucent to owner) until attacking; any attack breaks cloak and grants passive **+35% speed for 2.5s**; automatically re-stealths after **5.0s out of combat** (no attacking, no damage taken, outside enemy detectors). Tiers 4–5 auto-use a `3.0t` suppressed sidearm fallback (60% dmg, no backstab bonus) only when melee path is blocked.

### 3.3 Future Cross-Play Multiplayer (PC <-> iPad, Zero Paid Servers)
- **WebRTC Peer-to-Peer DataChannels** carrying deterministic lockstep `PlayerCommand` batches (2-tick command buffer = 100 ms jitter tolerance) + 64-bit FNV-1a `SimStateHash` verification every 20 ticks.
- **Free Signaling Option**: Copy-paste / QR-code room code via free public signaling relay (e.g., PeerJS free cloud or free-tier Cloudflare Worker) — zero paid game servers required.

---

## 4. Single GitHub Repository Structure

```text
long-march/
├── .github/workflows/
│   └── ci-deploy.yml             # Free GitHub Actions: typecheck, Vitest, Playwright, GH Pages deploy
├── docs/                         # Committed design docs (source of truth)
│   ├── EMPIRE_EARTH_BREAKDOWN.md
│   ├── GAME_DESIGN_DOCUMENT.md
│   ├── BUILD_PLAN.md
│   ├── AI_BUILD_PROMPT.md
│   └── ASSETS_LICENSE.md
├── data/                         # Committed machine-readable JSON (source of truth)
│   ├── ages.json
│   ├── armor_damage_matrix.json
│   ├── buildings.json
│   ├── controls.json
│   ├── mercenaries.json
│   ├── resources.json
│   ├── technologies.json
│   └── units.json
├── public/
│   ├── manifest.webmanifest      # PWA Add-to-Home-Screen manifest
│   ├── sw.js                     # Offline Service Worker cache
│   └── icons/                    # PWA & Apple Touch icons (192, 512, 180)
├── src/
│   ├── sim/                      # Pure TypeScript deterministic Web Worker sim (ZERO DOM/Three refs)
│   │   ├── math/                 # Fixed16.16 integer math, DeterministicRng, StateHash
│   │   ├── data/                 # DataRegistry loading /data/*.json
│   │   ├── world/                # TileMap, Elevation, MapGenerators, ResourceSites
│   │   ├── pathing/              # FlowFieldCache, LocalAvoidance, Gates
│   │   ├── systems/              # Gather, Production, Combat, AttackMoveLeash, StealthAssassin,
│   │   │                         # Morale, PowerGrid, AgeUp, Tech, Victory
│   │   ├── ai/                   # Fair-resource Fog-of-War Hierarchical Utility AI
│   │   ├── net/                  # CommandQueue, LockstepManager, WebRTC P2P transport (Wave 4)
│   │   └── simWorker.ts          # Web Worker entry + Transferable snapshot serializer
│   ├── render/                   # Three.js WebGL2 isometric renderer, InstancedMesh, LOD, shaders
│   ├── input/                    # Touch-first + PC mouse/hotkey controller (reads /data/controls.json)
│   ├── ui/                       # Minimal iPad Landscape & Phone HUD, Minimap + border buttons
│   ├── audio/                    # Web Audio procedural foley & era soundtrack
│   └── main.ts                   # App bootstrap, Worker bridge, PWA registration, perf overlay
├── tests/
│   ├── sim/                      # Vitest deterministic headless tests
│   └── e2e/                      # Playwright desktop + iPad Safari smoke tests
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 5. Parallel Cloud-Agent Wave Plan (1 GitHub Repo, PR Workflow)

Each cloud coding agent runs on its own VM against the single GitHub repo, works strictly inside its owned directories, passes local CI (`npm run typecheck && npm test`), and opens a Pull Request to `main`.

### **Wave 0 — Foundation & CI (1 Agent)**
- **`Agent-0-Foundation`**: Scaffolds Vite 6 + TypeScript strict + Vitest + Playwright, builds `src/sim/math/` (Fixed16.16, RNG, 64-bit StateHash), `src/sim/data/` (loads & validates all 8 `/data/*.json` files), base SoA `SimWorld` + `PlayerCommand` contracts, GitHub Actions CI (`.github/workflows/ci-deploy.yml`), and GitHub Pages deploy.
- **Gate**: PR merges cleanly; CI green; GitHub Pages serves shell page.

### **Wave 1 — Milestone 1: First Playable Slice — Dawn Era Ages 1–3 (6 Parallel Agents)**
*Goal: Complete playable slice on iPad Safari & PC — Home Base, Civilians, all 5 infinite resources with caps & drop-off bonuses, War Camp (Clubman), Sling Grounds (Rock Slinger), Cartwright Pit (Spiked Ram-Cart), River Valley map, touch + PC controls, basic Skirmish AI, PWA installable.*
1. **`Agent-1A-RenderingCamera`** — Owns `src/render/`. Three.js WebGL2 45° isometric camera (18–78t zoom), `InstancedMesh` + 3-tier LOD, procedural glTF Age 1–3 meshes (Home Base, Civilians, Clubman, Rock Slinger, Spiked Ram-Cart, 5 resource sites), graphic rim-outline & 45% stealth shaders, iPad perf budgets.
2. **`Agent-1B-UnitsCombatPathing`** — Owns `src/sim/pathing/`, `src/sim/systems/combat.ts`, `attackMove.ts`, `stealth.ts`, `fog.ts`. Flow-Field pathing, 3-tile auto-gates, Fog of War & detector grid, 10×10 armor/damage matrix, Spiked Ram-Cart +50% burst & 0.8s knockback, Attack-Move 6.0t leash, Assassin 5.0s-OOC stealth & rear-arc pathing engine.
3. **`Agent-1C-EconomyBuildings`** — Owns `src/sim/world/`, `src/sim/systems/gather.ts`, `production.ts`, `ageUp.ts`, `tech.ts`, `victory.ts`. River Valley map generator, 300k infinite sites with 6-civ caps & 8-Farm Silos, populated Home Base drop-off bonuses (+25%/+50%/+100% within 4t), tap-to-place buildings, Multi-build toggle (✓/X), tap-and-drag wall lines, 8.0t auto-continue building, Persistent Orders, Age 1→3 advancement & Conquest victory.
4. **`Agent-1D-TouchPCInputHUD`** — Owns `src/input/`, `src/ui/`. Touch-first controls (All/Military/Civilians filter, double-tap type/military select, drag rectangle + lasso, context tap, minimap-attached `[A]` Attack-Move + `[Idle Civ]` + `[Idle Mil]` + `[Alert]`, control groups `1–5` long-press/tap/double-tap, Multi-build toggle (✓/X), tap-and-drag walls, unobtrusive Idle Civ/Mil counters + Multi-select all (no auto-gather-when-idle), minimap tap/drag) + PC mouse/hotkey mirror + minimal iPad & Phone HUD.
5. **`Agent-1E-AIOpponent`** — Owns `src/sim/ai/`. Fair-resource Fog-of-War Hierarchical Utility AI (Economy, Tech/Age, CounterComp, TacticalSquad directors) running deterministically in the Web Worker.
6. **`Agent-1F-AudioPWAPerfQA`** — Owns `src/audio/`, `public/`, `src/main.ts`, `src/sim/simWorker.ts`, `tests/e2e/`. Web Worker bridge & 60 FPS snapshot interpolation, Web Audio foley, PWA manifest + Service Worker offline cache + iOS Home Screen meta tags, FPS/draw-call perf overlay, and Playwright Desktop + iPad smoke tests.
- **Integration Order**: Merge `1B` & `1C` → merge `1E` → merge `1A` & `1D` → merge `1F` (wires everything in `main.ts` + runs full Playwright & Vitest Milestone 1 acceptance gate).

### **Wave 2 — Milestone 2: Antiquity Era, Mercenary Guild & Revised Assassin (4 Parallel Agents)**
- **`Agent-2A-AntiquitySim`**: Ages 4–6 units/buildings/techs, Mercenary Guild (no hard cap), **Grand Academy** & **War Crucible** special upgrades (*Keen Watch*, *Shadow Stride*, *Swift Footwork*, *Twin Strike*), revised uncapped **Veiled Blade** Assassin (no ability button, 3.9 t/s base, 2 Pop, 1.50x rear backstab, +35% 2.5s passive escape, 5.0s OOC re-stealth), Scout Patrol & Watchtower detection, Dwellings Morale aura (max 5 = -40%), High-Ground combat modifiers, Heroes.
- **`Agent-2B-AntiquityArt`**: Era II visual upgrades, Mercenary Guild & Veiled Blade 45% translucent stealth visuals, Morale pip markers, Hero aura rings.
- **`Agent-2C-AntiquityAI`**: Upgrades AI to build Watchtowers/Detectors when losing units to Assassins (strictly respecting Fog of War), use Morale hubs, and field Heroes.
- **`Agent-2D-AntiquityQA`**: Vitest & Playwright Milestone 2 acceptance tests (Assassin stealth/5s-OOC/rear-backstab/detector reveal, Morale cap 5, High-Ground modifiers).

### **Wave 3 — Milestones 3 & 4: Powder & Sail + Mechanized Era (Ages 7–12) (4 Parallel Agents)**
- **`Agent-3A-ModernSim`**: Ages 7–12 units/buildings/techs (Gun Infantry, Artillery, Tanks, Airfields with 3-sortie bombers, Navy & Submarines), **Power Plant & Power Grid** (Low Power penalties), Radar Arrays, Strategic Silo (25s launch warning), Wonders (Grand Aqueduct, Sovereign Citadel, Global Observatory).
- **`Agent-3B-ModernRender`**: Era III–IV models/LODs, air altitude layer & shadows, naval wake shaders, Power Grid HUD bar, Strategic Silo countdown banner.
- **`Agent-3C-ModernAI`**: Upgrades AI for naval/air combined arms, Power Plant protection, and Radar/AA responses.
- **`Agent-3D-ModernQA`**: Vitest & Playwright Milestone 3–4 acceptance tests (Low Power -50% fire rate, Bomber rearm, Wonder countdown, AI fog-of-war fairness).

### **Wave 4 — Milestones 5 & 6: Cybernetic/Transcendence (Ages 13–18), Maps & WebRTC P2P (4 Parallel Agents)**
- **`Agent-4A-FutureSim`**: Ages 13–18 (Cyber Foundry, Combat Walkers, post-soldier Lattice War-Constructs, Swarm Drones, Orbital Gunships, Hover-Dreadnoughts, Orbital Shield Anchors intercepting warheads, Optical Ghost & Phase Reaver with 3.0t sidearm fallback, Singularity Core 5-min Ascendance Victory).
- **`Agent-4B-MapsLobby`**: All 10 procedural map generators (+ Random) & 6 map sizes (Tiny–Gigantic up to 8p) + 15 Civilizations & 100-pt Custom Civ Builder + Diplomacy/Tribute/Modes + 4-Mission Tutorial & 6-Mission Story Campaign + Scenario/Map Editor + Save/Load, Replays & Statistics Screen.
- **`Agent-4C-WebRTCMultiplayer`**: WebRTC P2P lockstep transport (PC <-> iPad cross-play), free room-code/QR signaling, 20-tick `SimStateHash` desync detection, reconnection/pause handling.
- **`Agent-4D-PolishPerfQA`**: Era V–VI StarCraft-inspired sleek sci-fi visuals & rim-light polish, 600-unit iPad / 1,200-unit Desktop 60 FPS stress benchmark, full Age 1→18 AI-vs-AI determinism verification, final PWA offline audit.

---

## 6. Automated Acceptance Tests & Definition of Done

A Wave is **DONE** only when:
1. `npm run typecheck` passes with zero TypeScript strict errors.
2. `npm test` (Vitest) passes 100% of unit, counter-matrix, economy, stealth, and 2-run identical `SimStateHash` determinism tests.
3. `npm run test:e2e` (Playwright Desktop + iPad Pro viewport) passes with zero console/WebGL errors and verified frame budget.
4. Zero hardcoded gameplay numbers exist outside `/data/*.json`.
5. GitHub Actions CI is green and GitHub Pages deploys cleanly.
