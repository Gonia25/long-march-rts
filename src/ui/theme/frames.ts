/**
 * Procedural ornate panel frames. SVG is inlined so iPad does not fetch extra images.
 */

import type { ThemeEraId } from "./types";

export function ornateCornersSvg(era: ThemeEraId): string {
  if (era === "future" || era === "modern") {
    return sciFiCorners(era);
  }
  if (era === "industrial") {
    return industrialCorners();
  }
  return historicalCorners(era);
}

function historicalCorners(era: ThemeEraId): string {
  const gold = era === "ancient" ? "#c4a46a" : era === "gunpowder" ? "#c9a227" : "#d4af37";
  const dark = era === "ancient" ? "#5a3a18" : era === "gunpowder" ? "#4a3010" : "#6a5420";
  const gem = era === "medieval" ? "#8b3a2a" : era === "gunpowder" ? "#9c2f2f" : "#b85a32";
  return `data:image/svg+xml,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fff4cc"/>
      <stop offset="0.45" stop-color="${gold}"/>
      <stop offset="1" stop-color="${dark}"/>
    </linearGradient>
  </defs>
  <path d="M8 48 V14 H48" fill="none" stroke="url(#g)" stroke-width="5"/>
  <path d="M14 42 V20 H42" fill="none" stroke="${gold}" stroke-width="1.6" opacity="0.85"/>
  <path d="M22 28 Q30 10 50 18" fill="none" stroke="${gold}" stroke-width="1.4" opacity="0.7"/>
  <path d="M18 18 h16 v16 h-16 z" fill="url(#g)" stroke="${dark}" stroke-width="1"/>
  <circle cx="26" cy="26" r="4.2" fill="${gem}" stroke="${gold}" stroke-width="1.2"/>
  <path d="M26 8 l5 8 -10 0 z" fill="${gold}"/>
  <path d="M120 48 V14 H80" fill="none" stroke="url(#g)" stroke-width="5"/>
  <path d="M94 18 h16 v16 h-16 z" fill="url(#g)" stroke="${dark}" stroke-width="1"/>
  <circle cx="102" cy="26" r="4.2" fill="${gem}" stroke="${gold}" stroke-width="1.2"/>
  <path d="M8 80 V114 H48" fill="none" stroke="url(#g)" stroke-width="5"/>
  <path d="M18 94 h16 v16 h-16 z" fill="url(#g)" stroke="${dark}" stroke-width="1"/>
  <circle cx="26" cy="102" r="4.2" fill="${gem}" stroke="${gold}" stroke-width="1.2"/>
  <path d="M120 80 V114 H80" fill="none" stroke="url(#g)" stroke-width="5"/>
  <path d="M94 94 h16 v16 h-16 z" fill="url(#g)" stroke="${dark}" stroke-width="1"/>
  <circle cx="102" cy="102" r="4.2" fill="${gem}" stroke="${gold}" stroke-width="1.2"/>
</svg>`)}`;
}

function industrialCorners(): string {
  return `data:image/svg+xml,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <path d="M10 50 V16 H50" fill="none" stroke="#c47a3a" stroke-width="6"/>
  <path d="M16 44 V22 H44" fill="none" stroke="#e8b070" stroke-width="1.5"/>
  <rect x="14" y="14" width="18" height="18" fill="#6a7078" stroke="#c47a3a" stroke-width="1.4"/>
  <circle cx="23" cy="23" r="4" fill="#d8dce0"/>
  <circle cx="23" cy="23" r="1.6" fill="#3a4048"/>
  <path d="M118 50 V16 H78" fill="none" stroke="#c47a3a" stroke-width="6"/>
  <rect x="96" y="14" width="18" height="18" fill="#6a7078" stroke="#c47a3a" stroke-width="1.4"/>
  <circle cx="105" cy="23" r="4" fill="#d8dce0"/>
  <path d="M10 78 V112 H50" fill="none" stroke="#c47a3a" stroke-width="6"/>
  <rect x="14" y="96" width="18" height="18" fill="#6a7078" stroke="#c47a3a" stroke-width="1.4"/>
  <circle cx="23" cy="105" r="4" fill="#d8dce0"/>
  <path d="M118 78 V112 H78" fill="none" stroke="#c47a3a" stroke-width="6"/>
  <rect x="96" y="96" width="18" height="18" fill="#6a7078" stroke="#c47a3a" stroke-width="1.4"/>
  <circle cx="105" cy="105" r="4" fill="#d8dce0"/>
</svg>`)}`;
}

function sciFiCorners(era: ThemeEraId): string {
  const trim = era === "future" ? "#7a5cff" : "#4ad0c8";
  const glow = era === "future" ? "#6ef0ff" : "#9af0e8";
  return `data:image/svg+xml,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <path d="M10 52 V16 H52" fill="none" stroke="${trim}" stroke-width="3"/>
  <path d="M16 40 V22 H40" fill="none" stroke="${glow}" stroke-width="1.2"/>
  <rect x="14" y="14" width="10" height="10" fill="${glow}"/>
  <path d="M28 14 h18" stroke="${glow}" stroke-width="1" opacity="0.7"/>
  <path d="M118 52 V16 H76" fill="none" stroke="${trim}" stroke-width="3"/>
  <rect x="104" y="14" width="10" height="10" fill="${glow}"/>
  <path d="M10 76 V112 H52" fill="none" stroke="${trim}" stroke-width="3"/>
  <rect x="14" y="104" width="10" height="10" fill="${glow}"/>
  <path d="M118 76 V112 H76" fill="none" stroke="${trim}" stroke-width="3"/>
  <rect x="104" y="104" width="10" height="10" fill="${glow}"/>
</svg>`)}`;
}

export function applyFrameDecoration(panel: HTMLElement, era: ThemeEraId): void {
  panel.classList.add("lm-panel");
  panel.dataset.era = era;
  panel.style.setProperty("--lm-frame-corners", `url("${ornateCornersSvg(era)}")`);
}
