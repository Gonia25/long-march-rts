# Long March UI theme kit

This folder is the presentation layer for menus, lobby chrome, and HUD widgets. It does **not** start the simulation. Screens emit typed events; `main.ts` (owned by the integration agent) should listen and boot the match.

Live preview (after Pages deploy): `/long-march-rts/ui-preview.html`

## Adopt the theme

```ts
import { applyTheme, setThemeEra, themeEraFromAge } from "./ui/theme";

applyTheme({ era: "medieval" });
// later, when the local player ages up:
setThemeEra(document.documentElement, themeEraFromAge(world.age, registry.ages));
```

`applyTheme` injects self-hosted `@font-face` rules and the kit stylesheet. It does not edit `index.html`. Safe-area insets and 44px touch targets are built into the CSS.

## Adopt screens (do not start the sim here)

```ts
import { loadUiData, MainMenuScreen, SkirmishLobbyScreen } from "./ui/screens";

const data = await loadUiData();
const menu = new MainMenuScreen({
  onAction(action) {
    if (action === "skirmish") showLobby();
    // campaign / tutorial / multiplayer / mapEditor / options / credits
  },
});
menu.mount(app);

const lobby = new SkirmishLobbyScreen(data, {
  onBack() { showMenu(); },
  onStartSkirmish(settings) {
    // settings.populationCap, start/end age, map ids, slots, mode, toggles
    // all originate from /data/*.json. Hand off to the worker here.
  },
});
```

Other screens: `CampaignSelectScreen`, `OptionsScreen`, `PauseMenuScreen`, `StatsScreen`.

`loadUiData()` reads `/data/campaign.json`. If `data/campaign_historical.json` is added later, extend `loadHistoricalCampaign` in `src/ui/screens/loadUiData.ts` to fetch it; Campaign Select already renders a Historical tab when that payload is present.

## Adopt HUD chrome without rewriting Wave 1 logic

Keep `GameHUD` behaviour. Swap visuals by mounting kit widgets beside or instead of the current nodes:

| HUD piece | Kit factory |
|---|---|
| Resource strip | `createResourceBar(document, stocks)` — pass `registry.resources.types` names/colors and live stocks |
| Idle civilian / military | `createIdleCounter(document, "civilian" \| "military", count)` |
| Minimap frame | `createMinimapFrame(document, existingCanvas)` |
| Filter bar | `createFilterBar(document, controls.touch_controls.selection_filter_bar.toggles, active)` |
| Attack-move **A** | `createAttackMoveButton(document, labelFromControls)` |
| Era-up banner | `createEraBanner(...)` |
| Victory / defeat | `createEndScreen(...)` |
| Loading | `createLoadingScreen(...)` |
| Toasts / tooltips | `createToastHost` / `attachTooltip` |

Resource icons are procedural SVG keyed by resource id (`food`, `water`, `wood`, `stone`, `gold`, `copper`).

## Era palettes

Visual eras: `ancient`, `medieval`, `gunpowder`, `industrial`, `modern`, `future`. Map `ages.json` `era_index` 1–6 onto that list with `themeEraFromEraIndex`.

## Constraints for integrators

- Do not hardcode pop caps, age ranges, speeds, or starting stocks — read `UiData` from `loadUiData()`.
- Screens never construct a `SimWorld` or talk to the worker.
- Keep iPad budget: canvas backdrop DPR is capped, art is SVG/CSS/canvas.
