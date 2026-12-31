# Hearth Age orders and combat presentation

The control contract lives in [controls.json](../data/controls.json). Keep the gesture vocabulary, filters, timing thresholds and command schemas there. These changes sit on either side of the existing simulation worker. The simulation remains authoritative for combat, movement, visibility and planning legality.

## Following a gesture

1. The picker projects the last presented unit positions with their visual offsets. A single affine ground projection serves the entire press or selection sweep. Touch has a wider tolerance than pen and mouse. The foot and body help disambiguate crowded units.
2. The controller keeps the pressed identity through small movements. At release it checks the current visible set, owner and type, and verifies a structure's original tile. A vanished target consumes the tap. A selection sweep previews matching friendlies with the existing rings. The preview never owns an order.
3. Each completed gesture flushes its commands at the microtask boundary, before waiting for the next WebGL draw. Multiple wall segments stay in one batch. The plan stores each batch as one undo step. Execute passes those orders inside the normal resume message. The next paint consumes only feedback.
4. The camera samples a pair of touches together, flushing the final coordinates on lift. A cancelled gesture, lost capture or replacement finger cannot finish an old order. Normal foundations are tap-only. A drag still lays walls. Build-grid scrolling is native to the panel.
5. A control group tap uses the actual event timestamps. The live hold timer starts on receipt so a congested event queue cannot make an arriving press look old. The configured hold time is unchanged.

## Following a strike

The existing character pose atlas carries alternate anticipation and recovery poses with shared contact and sling release landmarks. The ram crew move with the cart in the same batch. Contact effects use visible health changes, projectile arrivals and confirmed casualties. A cooldown alone cannot create hit debris. Particle and debris pools stay bounded, and landing grit waits for the fall. The renderer owns these details. No extra combat events, random draws in the simulation, audio layers or saved state are required.

## Repeating the checks

Run from the project root with the Playwright Chromium and WebKit browsers installed.

```sh
npm run typecheck
npx vitest run tests/sim/input_controls.test.ts tests/sim/input_targeting.test.ts src/render/age1/units src/render/vfx src/render/visibleSnapshot.test.ts
npm run test:e2e -- tests/e2e/raid-controls.spec.ts --workers=1
npm run build
```

The browser case enters the built-in battle through Watch a battle and Take command. It touches the real group buttons, attack-move controls, map, Hold, Undo and Execute. It observes outbound worker messages without writing orders or modifying the replay. When profiling input, time pointer release to the command post and count intervening animation frames. Separately measure frame time on the same tick, camera, selection and browser. Neither measure gives physical touch-to-display latency.

For visual comparison, replay the River Valley ford checkpoint from tick 5460 through 5859 with the same camera, visibility, frame cadence and game mix. Inspect the timber strike around frame 498 at 60 frames per second. A fixed-rate replay export says nothing about live device FPS.
