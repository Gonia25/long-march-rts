/**
 * Static / 2D fallback when WebGL2 is unavailable or motion is reduced
 * and a GL context cannot be created. Still painted, not flat silhouettes.
 */

import { paletteFor } from "../../theme/tokens";
import type { ThemeEraId } from "../../theme/types";
import { nextThemeEra } from "../../theme/eras";

export interface FallbackHandle {
  canvas: HTMLCanvasElement;
  setEra(era: ThemeEraId): void;
  start(): void;
  stop(): void;
}

export function createFallbackBackdrop(canvas: HTMLCanvasElement, initial: ThemeEraId): FallbackHandle {
  let era = initial;
  let raf = 0;
  let running = false;
  let t0 = 0;
  let cycleAt = 0;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

  const resize = (): void => {
    const parent = canvas.parentElement;
    const w = Math.max(parent?.clientWidth || canvas.clientWidth || 2, 2);
    const h = Math.max(parent?.clientHeight || canvas.clientHeight || 2, 2);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  };

  const paintNow = (now: number): void => {
    if (t0 === 0) {
      t0 = now;
      cycleAt = now;
    }
    if (!reduced && now - cycleAt > 60000) {
      era = nextThemeEra(era);
      cycleAt = now;
      canvas.dispatchEvent(new CustomEvent("lm-era", { detail: era }));
    }
    const ctx = canvas.getContext("2d");
    if (ctx !== null) paintFallback(ctx, canvas.width, canvas.height, era, (now - t0) / 1000);
    canvas.dataset.painted = "true";
    canvas.dataset.renderer = "fallback";
    canvas.dataset.era = era;
  };

  const draw = (now: number): void => {
    if (!running) return;
    if (document.visibilityState !== "hidden") {
      resize();
      paintNow(now);
    }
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
      if (!reduced) raf = requestAnimationFrame(draw);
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

function paintFallback(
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

  const sunX = w * 0.74;
  const sunY = h * 0.24;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, h * 0.38);
  glow.addColorStop(0, p.trimBright);
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "rgba(255,255,255,0.18)";
  for (let i = 0; i < 4; i++) {
    const cx = w * (0.2 + i * 0.18) + Math.sin(time * 0.15 + i) * 12;
    ctx.beginPath();
    ctx.ellipse(cx, h * (0.18 + (i % 2) * 0.05), 70, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const hill = (base: number, amp: number, color: string, phase: number): void => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 6) {
      const y = base + Math.sin(x * 0.012 + phase) * amp + Math.sin(x * 0.031 + phase * 1.7) * amp * 0.35;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  };
  hill(h * 0.4, h * 0.08, shade(p.silhouetteFar, 0.62), time * 0.05);
  hill(h * 0.48, h * 0.06, p.silhouetteFar, 1.4);
  hill(h * 0.55, h * 0.045, shade(p.silhouetteFar, 1.15), 2.2);
  ctx.fillStyle = shade(p.silhouetteFar, 0.8);
  for (let i = 0; i < 6; i++) {
    const px = w * (0.12 + i * 0.14);
    const peak = h * (0.34 + (i % 3) * 0.03);
    ctx.beginPath();
    ctx.moveTo(px - 50, h * 0.52);
    ctx.lineTo(px - 12, peak + 18);
    ctx.lineTo(px, peak);
    ctx.lineTo(px + 18, peak + 22);
    ctx.lineTo(px + 58, h * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(236,232,220,0.35)";
    ctx.beginPath();
    ctx.moveTo(px - 8, peak + 16);
    ctx.lineTo(px, peak);
    ctx.lineTo(px + 10, peak + 18);
    ctx.fill();
    ctx.fillStyle = shade(p.silhouetteFar, 0.8);
  }

  const ground = ctx.createLinearGradient(0, h * 0.6, 0, h);
  ground.addColorStop(0, era === "future" ? "#243050" : "#3d6238");
  ground.addColorStop(1, era === "future" ? "#12101c" : "#243818");
  ctx.fillStyle = ground;
  ctx.fillRect(0, h * 0.6, w, h * 0.4);
  ctx.fillStyle = era === "future" ? "rgba(80,120,220,0.55)" : "rgba(40,100,120,0.85)";
  ctx.beginPath();
  ctx.moveTo(0, h * 0.7);
  for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h * 0.7 + Math.sin(x * 0.02 + time) * 4);
  ctx.lineTo(w, h * 0.78);
  ctx.lineTo(0, h * 0.78);
  ctx.fill();

  drawEraMass(ctx, w, h, era, p.trim, time);

  const shaft = ctx.createLinearGradient(w * 0.7, 0, w * 0.55, h);
  shaft.addColorStop(0, "rgba(255,220,140,0.18)");
  shaft.addColorStop(1, "transparent");
  ctx.fillStyle = shaft;
  ctx.beginPath();
  ctx.moveTo(w * 0.68, 0);
  ctx.lineTo(w * 0.82, 0);
  ctx.lineTo(w * 0.62, h);
  ctx.lineTo(w * 0.42, h);
  ctx.fill();

  const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, h * 0.2, w * 0.5, h * 0.5, h * 0.8);
  vig.addColorStop(0, "transparent");
  vig.addColorStop(1, "rgba(0,0,0,0.5)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

function drawEraMass(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  era: ThemeEraId,
  trim: string,
  time: number,
): void {
  const base = h * 0.78;
  ctx.fillStyle = "#2a2018";
  if (era === "ancient") {
    hut2d(ctx, w * 0.18, base, 90, 70);
    hut2d(ctx, w * 0.32, base, 70, 56);
    hut2d(ctx, w * 0.46, base, 100, 78);
    ctx.fillStyle = `rgba(255,160,40,${0.55 + Math.sin(time * 8) * 0.15})`;
    ctx.beginPath();
    ctx.ellipse(w * 0.4, base - 8, 10, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (era === "medieval" || era === "gunpowder") {
    castle2d(ctx, w * 0.22, base, 180, 150, trim);
    castle2d(ctx, w * 0.52, base, 120, 110, trim);
  } else if (era === "industrial") {
    factory2d(ctx, w * 0.16, base, 110, 150, time);
    factory2d(ctx, w * 0.34, base, 90, 120, time);
    factory2d(ctx, w * 0.5, base, 130, 170, time);
  } else if (era === "modern") {
    ctx.fillStyle = "#1a2830";
    ctx.fillRect(w * 0.18, base - 180, 48, 180);
    ctx.fillRect(w * 0.28, base - 140, 36, 140);
    ctx.fillRect(w * 0.38, base - 220, 56, 220);
    ctx.fillRect(w * 0.52, base - 160, 40, 160);
  } else {
    ctx.fillStyle = "#181430";
    ctx.beginPath();
    ctx.moveTo(w * 0.28, base);
    ctx.lineTo(w * 0.34, base - 240);
    ctx.lineTo(w * 0.4, base);
    ctx.fill();
    ctx.strokeStyle = trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(w * 0.62, h * 0.32, 90, 28, 0.2, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function shade(hex: string, mul: number): string {
  const n = hex.startsWith("#") ? hex.slice(1) : hex;
  if (n.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(n.slice(0, 2), 16) * mul)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(n.slice(2, 4), 16) * mul)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(n.slice(4, 6), 16) * mul)));
  return `rgb(${r}, ${g}, ${b})`;
}

function hut2d(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number): void {
  const cx = x + w / 2;
  ctx.fillStyle = "#8a8074";
  ctx.beginPath();
  ctx.ellipse(cx, base - 4, w * 0.52, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#6a4a28";
  ctx.beginPath();
  ctx.ellipse(cx, base - h * 0.32, w * 0.46, h * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2a4a78";
  ctx.fillRect(x + 6, base - h * 0.42, w - 12, 6);
  ctx.fillStyle = "#4a2c14";
  ctx.beginPath();
  ctx.moveTo(x - 8, base - h * 0.48);
  ctx.quadraticCurveTo(cx, base - h * 1.05, x + w + 8, base - h * 0.48);
  ctx.closePath();
  ctx.fill();
}

function castle2d(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number, trim: string): void {
  ctx.fillStyle = "#6a6458";
  ctx.fillRect(x, base - h, w, h);
  ctx.fillRect(x - 16, base - h - 28, 34, h + 28);
  ctx.fillRect(x + w - 18, base - h - 28, 34, h + 28);
  ctx.fillStyle = trim;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      ctx.fillRect(x + 20 + col * (w / 4), base - h + 24 + row * 28, 10, 14);
    }
  }
}

function factory2d(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number, time: number): void {
  ctx.fillStyle = "#4a4440";
  ctx.fillRect(x, base - h * 0.7, w, h * 0.7);
  ctx.fillRect(x + w * 0.7, base - h, 16, h);
  ctx.fillStyle = `rgba(180,180,180,${0.16 + Math.sin(time) * 0.04})`;
  ctx.beginPath();
  ctx.ellipse(x + w * 0.74, base - h - 12, 18, 12, 0, 0, Math.PI * 2);
  ctx.fill();
}
