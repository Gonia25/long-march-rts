/**
 * Layered canvas backdrop that sweeps through the six visual eras.
 * Procedural silhouettes only — no bitmap art.
 */

import { paletteFor } from "../theme/tokens";
import { THEME_ERA_IDS, type ThemeEraId } from "../theme/types";
import { nextThemeEra } from "../theme/eras";

export interface MenuBackdrop {
  canvas: HTMLCanvasElement;
  setEra(era: ThemeEraId): void;
  start(): void;
  stop(): void;
}

export function createMenuBackdrop(doc: Document, initial: ThemeEraId = "ancient"): MenuBackdrop {
  const canvas = doc.createElement("canvas");
  canvas.className = "lm-menu-canvas";
  canvas.dataset.testid = "menu-backdrop";
  let era = initial;
  let raf = 0;
  let running = false;
  let t0 = 0;
  let cycleAt = 0;

  const resize = (): void => {
    const parent = canvas.parentElement;
    const w = parent?.clientWidth || canvas.clientWidth || 640;
    const h = parent?.clientHeight || canvas.clientHeight || 360;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  };

  const draw = (now: number): void => {
    if (!running) return;
    if (t0 === 0) {
      t0 = now;
      cycleAt = now;
    }
    if (now - cycleAt > 7000) {
      era = nextThemeEra(era);
      cycleAt = now;
      canvas.dispatchEvent(new CustomEvent("lm-era", { detail: era }));
    }
    const ctx = canvas.getContext("2d");
    if (ctx !== null) paint(ctx, canvas.width, canvas.height, era, (now - t0) / 1000);
    raf = requestAnimationFrame(draw);
  };

  return {
    canvas,
    setEra(next) {
      era = next;
    },
    start() {
      if (running) return;
      running = true;
      resize();
      raf = requestAnimationFrame(draw);
      window.addEventListener("resize", resize);
    },
    stop() {
      running = false;
      if (raf !== 0) cancelAnimationFrame(raf);
      raf = 0;
      window.removeEventListener("resize", resize);
    },
  };
}

function paint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  era: ThemeEraId,
  time: number,
): void {
  const p = paletteFor(era);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, p.skyTop);
  sky.addColorStop(1, p.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const sunX = w * (0.72 + Math.sin(time * 0.07) * 0.04);
  const sunY = h * 0.28;
  const sun = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, h * 0.28);
  sun.addColorStop(0, p.trimBright);
  sun.addColorStop(0.25, p.trim);
  sun.addColorStop(1, "transparent");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  drawStars(ctx, w, h, era, time);
  drawHills(ctx, w, h, p.silhouetteFar, 0.58, time * 8, 0.07);
  drawClouds(ctx, w, h, era, time);
  drawArchitecture(ctx, w, h, era, p.silhouette, time);
  drawTrees(ctx, w, h, era, p.silhouette, time);
  drawHills(ctx, w, h, p.silhouette, 0.84, time * 18, 0.1);
  drawForeground(ctx, w, h, p.bgDeep);
  drawParticles(ctx, w, h, era, time);
  vignette(ctx, w, h);
}

function drawStars(ctx: CanvasRenderingContext2D, w: number, h: number, era: ThemeEraId, time: number): void {
  if (era !== "future" && era !== "modern" && era !== "medieval") return;
  ctx.fillStyle = era === "future" ? "rgba(200,210,255,0.7)" : "rgba(255,240,210,0.35)";
  for (let i = 0; i < 40; i++) {
    const x = ((i * 97) % w) + Math.sin(time + i) * 2;
    const y = ((i * 53) % (h * 0.45));
    ctx.fillRect(x, y, 1.4, 1.4);
  }
}

function drawHills(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  color: string,
  baseline: number,
  pan: number,
  amp: number,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 8) {
    const y = h * baseline + Math.sin((x + pan) * 0.01) * h * amp + Math.sin((x + pan) * 0.023) * h * amp * 0.4;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

function drawArchitecture(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  era: ThemeEraId,
  color: string,
  time: number,
): void {
  ctx.fillStyle = color;
  const base = h * 0.8;
  const pan = (time * 10) % 90;
  const scale = Math.max(0.85, Math.min(w, h) / 520);
  if (era === "ancient") {
    hut(ctx, w * 0.16 - pan, base, 92 * scale, 70 * scale);
    hut(ctx, w * 0.32 - pan, base, 70 * scale, 56 * scale);
    palisade(ctx, w * 0.48 - pan, base, 200 * scale);
    fire(ctx, w * 0.4 - pan, base - 8, time);
  } else if (era === "medieval") {
    castle(ctx, w * 0.22 - pan, base, 190 * scale, 150 * scale);
    castle(ctx, w * 0.58 - pan, base, 120 * scale, 108 * scale);
    banner(ctx, w * 0.22 - pan + 8, base - 150 * scale, time);
  } else if (era === "gunpowder") {
    castle(ctx, w * 0.18 - pan, base, 150 * scale, 110 * scale);
    ship(ctx, w * 0.52 - pan, base - 8, 180 * scale);
  } else if (era === "industrial") {
    factory(ctx, w * 0.16 - pan, base, 120 * scale, 150 * scale);
    factory(ctx, w * 0.36 - pan, base, 90 * scale, 120 * scale);
    factory(ctx, w * 0.54 - pan, base, 140 * scale, 170 * scale);
  } else if (era === "modern") {
    tower(ctx, w * 0.2 - pan, base, 48 * scale, 190 * scale);
    tower(ctx, w * 0.32 - pan, base, 36 * scale, 140 * scale);
    tower(ctx, w * 0.42 - pan, base, 56 * scale, 230 * scale);
    tower(ctx, w * 0.58 - pan, base, 40 * scale, 160 * scale);
  } else {
    spire(ctx, w * 0.28 - pan, base, 64 * scale, 250 * scale);
    spire(ctx, w * 0.5 - pan, base, 46 * scale, 200 * scale);
    ring(ctx, w * 0.64, h * 0.32, 86 + Math.sin(time) * 4);
  }
}

function drawClouds(ctx: CanvasRenderingContext2D, w: number, h: number, era: ThemeEraId, time: number): void {
  if (era === "future") return;
  ctx.fillStyle = era === "modern" ? "rgba(180,210,220,0.08)" : "rgba(255,230,190,0.1)";
  for (let i = 0; i < 4; i++) {
    const x = ((time * 12 + i * 180) % (w + 160)) - 80;
    const y = h * (0.16 + i * 0.05);
    ctx.beginPath();
    ctx.ellipse(x, y, 70, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 40, y + 4, 50, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrees(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  era: ThemeEraId,
  color: string,
  time: number,
): void {
  if (era === "future" || era === "modern") return;
  ctx.fillStyle = color;
  const pan = (time * 16) % 60;
  for (let i = 0; i < 9; i++) {
    const x = ((i * 97 - pan) % (w + 40)) - 20;
    const base = h * 0.86;
    ctx.fillRect(x + 6, base - 18, 4, 18);
    ctx.beginPath();
    ctx.moveTo(x, base - 16);
    ctx.lineTo(x + 8, base - 46 - (i % 3) * 6);
    ctx.lineTo(x + 16, base - 16);
    ctx.fill();
  }
}

function drawForeground(ctx: CanvasRenderingContext2D, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, h * 0.9, w, h * 0.1);
}

function vignette(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const g = ctx.createRadialGradient(w * 0.5, h * 0.45, h * 0.2, w * 0.5, h * 0.5, h * 0.75);
  g.addColorStop(0, "transparent");
  g.addColorStop(1, "rgba(0,0,0,0.45)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function banner(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  ctx.fillStyle = "#8b3a2a";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 22 + Math.sin(time * 3) * 3, y + 6);
  ctx.lineTo(x, y + 14);
  ctx.fill();
}

function hut(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number): void {
  ctx.fillRect(x, base - h * 0.55, w, h * 0.55);
  ctx.beginPath();
  ctx.moveTo(x - 6, base - h * 0.55);
  ctx.lineTo(x + w / 2, base - h);
  ctx.lineTo(x + w + 6, base - h * 0.55);
  ctx.closePath();
  ctx.fill();
}

function palisade(ctx: CanvasRenderingContext2D, x: number, base: number, w: number): void {
  for (let i = 0; i < 12; i++) {
    ctx.fillRect(x + i * (w / 12), base - 36, 6, 36);
  }
}

function fire(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  ctx.fillStyle = `rgba(232, 140, 50, ${0.45 + Math.sin(time * 8) * 0.15})`;
  ctx.beginPath();
  ctx.ellipse(x, y, 8, 12 + Math.sin(time * 10) * 3, 0, 0, Math.PI * 2);
  ctx.fill();
}

function castle(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number): void {
  ctx.fillRect(x, base - h, w, h);
  ctx.fillRect(x - 12, base - h - 24, 28, h + 24);
  ctx.fillRect(x + w - 16, base - h - 24, 28, h + 24);
  for (let i = 0; i < 5; i++) ctx.fillRect(x + i * (w / 5), base - h - 10, 10, 10);
}

function ship(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w - 16, y + 22);
  ctx.lineTo(x + 16, y + 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x + w * 0.3, y - 50, 4, 50);
  ctx.fillRect(x + w * 0.55, y - 64, 4, 64);
  ctx.beginPath();
  ctx.moveTo(x + w * 0.3, y - 48);
  ctx.lineTo(x + w * 0.48, y - 20);
  ctx.lineTo(x + w * 0.3, y - 20);
  ctx.fill();
}

function factory(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number): void {
  ctx.fillRect(x, base - h * 0.7, w, h * 0.7);
  ctx.fillRect(x + w * 0.7, base - h, 14, h);
  ctx.fillRect(x + w * 0.2, base - h * 0.95, 12, h * 0.3);
}

function tower(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number): void {
  ctx.fillRect(x, base - h, w, h);
  ctx.fillRect(x + 4, base - h - 10, w - 8, 10);
}

function spire(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number): void {
  ctx.beginPath();
  ctx.moveTo(x, base);
  ctx.lineTo(x + w / 2, base - h);
  ctx.lineTo(x + w, base);
  ctx.closePath();
  ctx.fill();
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.strokeStyle = "rgba(122, 92, 255, 0.7)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.35, 0.2, 0, Math.PI * 2);
  ctx.stroke();
}

function drawParticles(ctx: CanvasRenderingContext2D, w: number, h: number, era: ThemeEraId, time: number): void {
  const count = era === "future" ? 36 : 22;
  for (let i = 0; i < count; i++) {
    const x = (i * 73 + time * (12 + (i % 5))) % w;
    const y = (h * 0.2 + ((i * 41 + time * 18) % (h * 0.7)));
    ctx.fillStyle = era === "future" || era === "modern" ? "rgba(110,240,255,0.45)" : "rgba(240,210,140,0.35)";
    ctx.fillRect(x, y, 2, 2);
  }
}

export function eraCycleOrder(): readonly ThemeEraId[] {
  return THEME_ERA_IDS;
}
