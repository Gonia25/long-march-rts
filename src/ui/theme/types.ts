/** Presentation-only theme types. Gameplay numbers never live here. */

export const THEME_ERA_IDS = [
  "ancient",
  "medieval",
  "gunpowder",
  "industrial",
  "modern",
  "future",
] as const;

export type ThemeEraId = (typeof THEME_ERA_IDS)[number];

export type LayoutKind = "desktop" | "ipad_landscape" | "phone_landscape";

export interface EraPalette {
  id: ThemeEraId;
  label: string;
  material: string;
  bg: string;
  bgDeep: string;
  panel: string;
  panelAlt: string;
  panelEdge: string;
  trim: string;
  trimBright: string;
  ink: string;
  inkMuted: string;
  accent: string;
  accentHot: string;
  danger: string;
  success: string;
  shadow: string;
  glow: string;
  skyTop: string;
  skyBottom: string;
  silhouette: string;
  silhouetteFar: string;
}

export interface ResourceIconDef {
  id: string;
  name: string;
  colorHex: string;
}
