# Long March

An original 3D real-time strategy game for browsers on iPad and desktop, designed to span 18 ages.

[Play in the browser](https://gonia25.github.io/long-march-rts/) · [Hearth Age controls and screenshots](docs/LIVING_HEARTH.md) · [Game design](docs/GAME_DESIGN_DOCUMENT.md)

Choose **Play Hearth Age** for a one-on-one match in River Valley. Both sides stay in Age 1. **Learn to play** opens the two guided Hearth lessons, without enemy raids. **Skirmish** lets you choose a map, seed, starting conditions, ages and opponents.

## Development

Use Node.js 22 and run `npm ci`, then `npm run dev`. The app lives under `/long-march-rts/`.

Run `npm test` for the simulation, rendering and audio tests. Install Playwright's Chromium and WebKit browsers and run `npm run test:e2e` for browser checks. Run `npm run build` for the type-checked production build.
