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
  let observer: ResizeObserver | null = null;

  const resize = (): void => {
    const parent = canvas.parentElement;
    const w = Math.max(parent?.clientWidth || canvas.clientWidth || 0, 2);
    const h = Math.max(parent?.clientHeight || canvas.clientHeight || 0, 2);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const nextW = Math.max(1, Math.floor(w * dpr));
    const nextH = Math.max(1, Math.floor(h * dpr));
    if (canvas.width !== nextW || canvas.height !== nextH) {
      canvas.width = nextW;
      canvas.height = nextH;
    }
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  };

  const paintNow = (now: number): void => {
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
    canvas.dataset.painted = "true";
  };

  const draw = (now: number): void => {
    if (!running) return;
    resize();
    paintNow(now);
    raf = requestAnimationFrame(draw);
  };

  return {
    canvas,
    setEra(next) {
      era = next;
      if (running) paintNow(performance.now());
    },
    start() {
      if (running) return;
      running = true;
      resize();
      paintNow(performance.now());
      raf = requestAnimationFrame(draw);
      window.addEventListener("resize", resize);
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(() => {
          resize();
          if (running) paintNow(performance.now());
        });
        if (canvas.parentElement !== null) observer.observe(canvas.parentElement);
      }
    },
    stop() {
      running = false;
      if (raf !== 0) cancelAnimationFrame(raf);
      raf = 0;
      window.removeEventListener("resize", resize);
      observer?.disconnect();
      observer = null;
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
  sky.addColorStop(0.55, mixHex(p.skyTop, p.skyBottom, 0.45));
  sky.addColorStop(1, p.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  drawStars(ctx, w, h, era, time);
  drawCelestial(ctx, w, h, era, p.trimBright, p.trim, time);
  drawHills(ctx, w, h, p.silhouetteFar, 0.52, time * 6, 0.08, 0.012);
  drawClouds(ctx, w, h, era, time);
  drawRiver(ctx, w, h, era, time);
  drawArchitecture(ctx, w, h, era, p.silhouette, p.trim, time);
  drawTrees(ctx, w, h, era, p.silhouette, time);
  drawHills(ctx, w, h, p.silhouette, 0.82, time * 14, 0.09, 0.02);
  drawForeground(ctx, w, h, p.bgDeep, era);
  drawParticles(ctx, w, h, era, time);
  vignette(ctx, w, h);
}

function mixHex(a: string, b: string, t: number): string {
  const pa = parseHex(a);
  const pb = parseHex(b);
  const m = (x: number, y: number): number => Math.round(x + (y - x) * t);
  return `rgb(${m(pa[0], pb[0])}, ${m(pa[1], pb[1])}, ${m(pa[2], pb[2])})`;
}

function parseHex(hex: string): [number, number, number] {
  const raw = hex.replace("#", "");
  const n = Number.parseInt(raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function drawCelestial(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  era: ThemeEraId,
  bright: string,
  trim: string,
  time: number,
): void {
  const night = era === "medieval" || era === "modern" || era === "future";
  const sunX = w * (0.74 + Math.sin(time * 0.07) * 0.03);
  const sunY = h * (night ? 0.22 : 0.28);
  const radius = h * (night ? 0.09 : 0.16);
  const glow = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, h * 0.34);
  glow.addColorStop(0, bright);
  glow.addColorStop(0.18, trim);
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.beginPath();
  ctx.fillStyle = night ? "rgba(236, 232, 214, 0.92)" : bright;
  ctx.arc(sunX, sunY, radius, 0, Math.PI * 2);
  ctx.fill();
  if (night) {
    ctx.beginPath();
    ctx.fillStyle = "rgba(20, 18, 28, 0.28)";
    ctx.arc(sunX + radius * 0.28, sunY - radius * 0.08, radius * 0.82, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStars(ctx: CanvasRenderingContext2D, w: number, h: number, era: ThemeEraId, time: number): void {
  if (era === "ancient" || era === "gunpowder" || era === "industrial") return;
  ctx.fillStyle = era === "future" ? "rgba(200,210,255,0.75)" : "rgba(255,240,210,0.42)";
  for (let i = 0; i < 56; i++) {
    const x = ((i * 97) % w) + Math.sin(time * 0.4 + i) * 1.4;
    const y = (i * 53) % (h * 0.48);
    const s = i % 7 === 0 ? 2.1 : 1.2;
    ctx.fillRect(x, y, s, s);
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
  freq: number,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 6) {
    const y = h * baseline + Math.sin((x + pan) * freq) * h * amp + Math.sin((x + pan) * freq * 2.3) * h * amp * 0.35;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

function drawRiver(ctx: CanvasRenderingContext2D, w: number, h: number, era: ThemeEraId, time: number): void {
  const y = h * 0.74;
  ctx.fillStyle = era === "future" ? "rgba(90, 140, 255, 0.28)" : "rgba(48, 92, 120, 0.45)";
  ctx.beginPath();
  ctx.moveTo(0, y);
  for (let x = 0; x <= w; x += 10) {
    ctx.lineTo(x, y + Math.sin(x * 0.02 + time) * 6);
  }
  ctx.lineTo(w, y + h * 0.08);
  ctx.lineTo(0, y + h * 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = era === "future" ? "rgba(160, 220, 255, 0.35)" : "rgba(220, 230, 210, 0.18)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 12) {
    const yy = y + 8 + Math.sin(x * 0.03 + time * 1.4) * 3;
    if (x === 0) ctx.moveTo(x, yy);
    else ctx.lineTo(x, yy);
  }
  ctx.stroke();
}

function drawArchitecture(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  era: ThemeEraId,
  color: string,
  trim: string,
  time: number,
): void {
  const base = h * 0.8;
  const pan = (time * 10) % 90;
  const scale = Math.max(0.85, Math.min(w, h) / 520);
  ctx.fillStyle = color;
  if (era === "ancient") {
    hut(ctx, w * 0.14 - pan, base, 96 * scale, 74 * scale, trim);
    hut(ctx, w * 0.3 - pan, base, 72 * scale, 58 * scale, trim);
    palisade(ctx, w * 0.46 - pan, base, 210 * scale);
    fire(ctx, w * 0.38 - pan, base - 8, time);
  } else if (era === "medieval") {
    castle(ctx, w * 0.18 - pan, base, 200 * scale, 158 * scale, trim, time);
    castle(ctx, w * 0.56 - pan, base, 128 * scale, 112 * scale, trim, time);
    banner(ctx, w * 0.18 - pan + 10, base - 168 * scale, time, trim);
  } else if (era === "gunpowder") {
    castle(ctx, w * 0.14 - pan, base, 158 * scale, 118 * scale, trim, time);
    ship(ctx, w * 0.5 - pan, base - 10, 190 * scale, trim);
  } else if (era === "industrial") {
    factory(ctx, w * 0.12 - pan, base, 128 * scale, 156 * scale, trim, time);
    factory(ctx, w * 0.34 - pan, base, 96 * scale, 126 * scale, trim, time);
    factory(ctx, w * 0.52 - pan, base, 148 * scale, 176 * scale, trim, time);
  } else if (era === "modern") {
    tower(ctx, w * 0.16 - pan, base, 52 * scale, 198 * scale, trim);
    tower(ctx, w * 0.28 - pan, base, 38 * scale, 148 * scale, trim);
    tower(ctx, w * 0.4 - pan, base, 60 * scale, 238 * scale, trim);
    tower(ctx, w * 0.56 - pan, base, 44 * scale, 168 * scale, trim);
  } else {
    spire(ctx, w * 0.24 - pan, base, 68 * scale, 258 * scale, trim);
    spire(ctx, w * 0.48 - pan, base, 48 * scale, 208 * scale, trim);
    ring(ctx, w * 0.66, h * 0.3, 90 + Math.sin(time) * 4, trim);
  }
}

function drawClouds(ctx: CanvasRenderingContext2D, w: number, h: number, era: ThemeEraId, time: number): void {
  if (era === "future") return;
  ctx.fillStyle = era === "modern" ? "rgba(180,210,220,0.1)" : "rgba(255,230,190,0.12)";
  for (let i = 0; i < 5; i++) {
    const x = ((time * 12 + i * 180) % (w + 160)) - 80;
    const y = h * (0.14 + i * 0.045);
    ctx.beginPath();
    ctx.ellipse(x, y, 78, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 42, y + 4, 54, 14, 0, 0, Math.PI * 2);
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
  for (let i = 0; i < 11; i++) {
    const x = ((i * 89 - pan) % (w + 40)) - 20;
    const base = h * 0.86;
    ctx.fillRect(x + 6, base - 18, 4, 18);
    ctx.beginPath();
    ctx.moveTo(x, base - 16);
    ctx.lineTo(x + 8, base - 48 - (i % 3) * 6);
    ctx.lineTo(x + 16, base - 16);
    ctx.fill();
  }
}

function drawForeground(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, era: ThemeEraId): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, h * 0.9, w, h * 0.1);
  ctx.fillStyle = era === "future" ? "rgba(122,92,255,0.18)" : "rgba(255,220,140,0.08)";
  ctx.fillRect(0, h * 0.9, w, 3);
}

function vignette(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const g = ctx.createRadialGradient(w * 0.5, h * 0.45, h * 0.2, w * 0.5, h * 0.5, h * 0.78);
  g.addColorStop(0, "transparent");
  g.addColorStop(1, "rgba(0,0,0,0.48)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function banner(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, trim: string): void {
  ctx.fillStyle = "#8b3a2a";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 26 + Math.sin(time * 3) * 3, y + 7);
  ctx.lineTo(x, y + 16);
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.fillRect(x - 2, y - 4, 3, 22);
}

function hut(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number, trim: string): void {
  ctx.fillRect(x, base - h * 0.55, w, h * 0.55);
  ctx.beginPath();
  ctx.moveTo(x - 8, base - h * 0.55);
  ctx.lineTo(x + w / 2, base - h);
  ctx.lineTo(x + w + 8, base - h * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.fillRect(x + w * 0.42, base - h * 0.32, w * 0.16, h * 0.32);
  ctx.fillStyle = "#1a100a";
}

function palisade(ctx: CanvasRenderingContext2D, x: number, base: number, w: number): void {
  for (let i = 0; i < 14; i++) {
    const px = x + i * (w / 14);
    ctx.fillRect(px, base - 40, 7, 40);
    ctx.beginPath();
    ctx.moveTo(px, base - 40);
    ctx.lineTo(px + 3.5, base - 50);
    ctx.lineTo(px + 7, base - 40);
    ctx.fill();
  }
}

function fire(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  ctx.fillStyle = `rgba(232, 140, 50, ${0.5 + Math.sin(time * 8) * 0.18})`;
  ctx.beginPath();
  ctx.ellipse(x, y, 9, 14 + Math.sin(time * 10) * 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(255, 220, 120, ${0.45 + Math.sin(time * 11) * 0.12})`;
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 4, 7, 0, 0, Math.PI * 2);
  ctx.fill();
}

function castle(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  w: number,
  h: number,
  trim: string,
  time: number,
): void {
  ctx.fillRect(x, base - h, w, h);
  ctx.fillRect(x - 14, base - h - 28, 32, h + 28);
  ctx.fillRect(x + w - 18, base - h - 28, 32, h + 28);
  for (let i = 0; i < 6; i++) ctx.fillRect(x + i * (w / 6), base - h - 12, 12, 12);
  ctx.fillStyle = trim;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const flicker = 0.35 + ((Math.sin(time * 2 + row + col) + 1) * 0.2);
      ctx.globalAlpha = flicker;
      ctx.fillRect(x + 18 + col * (w / 4), base - h + 22 + row * 28, 10, 14);
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#121018";
  ctx.fillRect(x + w * 0.42, base - 36, 22, 36);
}

function ship(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, trim: string): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w - 18, y + 24);
  ctx.lineTo(x + 18, y + 24);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x + w * 0.3, y - 54, 4, 54);
  ctx.fillRect(x + w * 0.55, y - 70, 4, 70);
  ctx.beginPath();
  ctx.moveTo(x + w * 0.3, y - 52);
  ctx.lineTo(x + w * 0.5, y - 18);
  ctx.lineTo(x + w * 0.3, y - 18);
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.fillRect(x + w * 0.55, y - 70, 18, 10);
  ctx.fillStyle = "#100e0c";
}

function factory(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  w: number,
  h: number,
  trim: string,
  time: number,
): void {
  ctx.fillRect(x, base - h * 0.7, w, h * 0.7);
  ctx.fillRect(x + w * 0.7, base - h, 16, h);
  ctx.fillRect(x + w * 0.2, base - h * 0.95, 12, h * 0.3);
  ctx.fillStyle = `rgba(180,180,180,${0.12 + Math.sin(time + x) * 0.04})`;
  ctx.beginPath();
  ctx.ellipse(x + w * 0.74, base - h - 10, 16, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(x + 12, base - h * 0.48, 10, 12);
  ctx.fillRect(x + 32, base - h * 0.48, 10, 12);
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#0c0e10";
}

function tower(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number, trim: string): void {
  ctx.fillRect(x, base - h, w, h);
  ctx.fillRect(x + 4, base - h - 12, w - 8, 12);
  ctx.fillStyle = trim;
  ctx.globalAlpha = 0.45;
  for (let y = base - h + 10; y < base - 12; y += 16) {
    ctx.fillRect(x + 6, y, w - 12, 6);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#060c12";
}

function spire(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number, trim: string): void {
  ctx.beginPath();
  ctx.moveTo(x, base);
  ctx.lineTo(x + w / 2, base - h);
  ctx.lineTo(x + w, base);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = trim;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, base - h);
  ctx.lineTo(x + w / 2, base);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, trim: string): void {
  ctx.strokeStyle = trim;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.35, 0.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.7, r * 0.24, 0.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawParticles(ctx: CanvasRenderingContext2D, w: number, h: number, era: ThemeEraId, time: number): void {
  const count = era === "future" ? 40 : 24;
  for (let i = 0; i < count; i++) {
    const x = (i * 73 + time * (12 + (i % 5))) % w;
    const y = h * 0.2 + ((i * 41 + time * 18) % (h * 0.7));
    ctx.fillStyle = era === "future" || era === "modern" ? "rgba(110,240,255,0.45)" : "rgba(240,210,140,0.35)";
    ctx.fillRect(x, y, 2, 2);
  }
}

export function eraCycleOrder(): readonly ThemeEraId[] {
  return THEME_ERA_IDS;
}
