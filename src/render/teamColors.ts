/**
 * Eight high-contrast team colors for GraphicRimOutline coverage.
 * Visual palette only — not a gameplay table.
 */

export const TEAM_COLOR_COUNT = 8;

/** sRGB owner pigments: strong cool/warm contrast, distinct luminance. */
export const TEAM_COLORS_HEX: readonly string[] = [
  "#3297FF",
  "#F4513C",
  "#2FBF71",
  "#F0C419",
  "#F07A1A",
  "#C44DFF",
  "#1AD1D1",
  "#F2F2F2",
];

export function teamColorRgb(playerId: number): { r: number; g: number; b: number } {
  const hex = TEAM_COLORS_HEX[playerId % TEAM_COLOR_COUNT] ?? TEAM_COLORS_HEX[0] ?? "#3297FF";
  const n = Number.parseInt(hex.slice(1), 16);
  return {
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255,
  };
}

/** Documented silhouette coverage band for team-color panels. */
export const TEAM_COLOR_COVERAGE_MIN = 0.15;
export const TEAM_COLOR_COVERAGE_MAX = 0.22;
export const TEAM_COLOR_COVERAGE_TARGET = 0.18;

/** Assassin / stealth owner view opacity from the design docs. */
export const STEALTH_ALPHA = 0.45;
