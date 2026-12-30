/** Wave 1D HUD surface: iPad/Phone layouts + minimap border buttons. */

export { GameHUD } from "./GameHUD";
export type { GameHUDOptions, HudLayoutKind } from "./GameHUD";
export { drawMinimap, minimapNormFromEvent } from "./minimap";
export { HUD_CSS } from "./hudStyles";
export { CARVED_PANEL_CSS, ensureCarvedPanelStyles } from "./carvedPanel";
export { mountPowerSiloHud } from "./powerSiloHud";
export { MultiplayerLobby } from "./multiplayerLobby";
export { applyTheme, setThemeEra, themeEraFromAge } from "./theme";
export { createAgeEmblem, createCommandIcon, createPopIcon, createPortrait } from "./hud";
