/**
 * Procedural ornate panel frames. SVG is inlined so iPad does not fetch extra images.
 */

import type { ThemeEraId } from "./types";

export function ornateCornersSvg(era: ThemeEraId): string {
  if (era === "future" || era === "modern") {
    return sciFiCorners(era);
  }
  return historicalCorners(era);
}

function historicalCorners(era: ThemeEraId): string {
  const gold = era === "ancient" ? "#c4a46a" : era === "gunpowder" ? "#c9a227" : era === "industrial" ? "#c47a3a" : "#d4af37";
  const rivet = era === "industrial" ? "#8a9098" : gold;
  return `data:image/svg+xml,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
  <path d="M6 34 V10 H34" fill="none" stroke="${gold}" stroke-width="3"/>
  <path d="M10 30 V14 H30" fill="none" stroke="${gold}" stroke-width="1.2" opacity="0.7"/>
  <path d="M18 22 Q22 10 34 14" fill="none" stroke="${gold}" stroke-width="1" opacity="0.55"/>
  <circle cx="16" cy="16" r="3.2" fill="${rivet}"/>
  <path d="M20 8 l4 6 -8 0 z" fill="${gold}"/>
  <path d="M90 34 V10 H62" fill="none" stroke="${gold}" stroke-width="3"/>
  <circle cx="80" cy="16" r="3.2" fill="${rivet}"/>
  <path d="M6 62 V86 H34" fill="none" stroke="${gold}" stroke-width="3"/>
  <circle cx="16" cy="80" r="3.2" fill="${rivet}"/>
  <path d="M90 62 V86 H62" fill="none" stroke="${gold}" stroke-width="3"/>
  <circle cx="80" cy="80" r="3.2" fill="${rivet}"/>
</svg>`)}`;
}

function sciFiCorners(era: ThemeEraId): string {
  const trim = era === "future" ? "#7a5cff" : "#4ad0c8";
  const glow = era === "future" ? "#6ef0ff" : "#9af0e8";
  return `data:image/svg+xml,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
  <path d="M8 36 V12 H36" fill="none" stroke="${trim}" stroke-width="2.4"/>
  <path d="M12 28 V16 H28" fill="none" stroke="${glow}" stroke-width="1"/>
  <rect x="12" y="12" width="6" height="6" fill="${glow}"/>
  <path d="M88 36 V12 H60" fill="none" stroke="${trim}" stroke-width="2.4"/>
  <rect x="78" y="12" width="6" height="6" fill="${glow}"/>
  <path d="M8 60 V84 H36" fill="none" stroke="${trim}" stroke-width="2.4"/>
  <rect x="12" y="78" width="6" height="6" fill="${glow}"/>
  <path d="M88 60 V84 H60" fill="none" stroke="${trim}" stroke-width="2.4"/>
  <rect x="78" y="78" width="6" height="6" fill="${glow}"/>
</svg>`)}`;
}

export function applyFrameDecoration(panel: HTMLElement, era: ThemeEraId): void {
  panel.classList.add("lm-panel");
  panel.dataset.era = era;
  panel.style.setProperty("--lm-frame-corners", `url("${ornateCornersSvg(era)}")`);
}
