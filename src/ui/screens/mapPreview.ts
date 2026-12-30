/**
 * Procedural lobby map thumbnails drawn from map type ids and data percentages.
 */

export function paintMapPreview(
  canvas: HTMLCanvasElement,
  mapTypeId: string,
  waterPct: number,
  forestPct: number,
): void {
  const ctx = canvas.getContext("2d");
  if (ctx === null) return;
  const w = canvas.width;
  const h = canvas.height;
  const water = Math.max(0, waterPct) / 100;
  const forest = Math.max(0, forestPct) / 100;

  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x * 0.03, y * 0.03);
      const ridge = fbm(x * 0.012 + 4, y * 0.012);
      const i = (y * w + x) * 4;
      if (ridge > 0.62) {
        img.data[i] = 96 + n * 28;
        img.data[i + 1] = 90 + n * 18;
        img.data[i + 2] = 70 + n * 12;
      } else {
        img.data[i] = 52 + n * 40;
        img.data[i + 1] = 84 + n * 46;
        img.data[i + 2] = 34 + n * 18;
      }
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  if (mapTypeId === "river_valley") {
    ctx.fillStyle = "#6a7a40";
    ctx.beginPath();
    ctx.moveTo(w * 0.38, 0);
    for (let y = 0; y <= h; y += 4) ctx.lineTo(w * 0.38 + Math.sin(y * 0.04) * 14, y);
    for (let y = h; y >= 0; y -= 4) ctx.lineTo(w * 0.66 + Math.sin(y * 0.04) * 14, y);
    ctx.fill();
    const river = ctx.createLinearGradient(w * 0.45, 0, w * 0.6, 0);
    river.addColorStop(0, "#1e5468");
    river.addColorStop(0.5, "#3a88a0");
    river.addColorStop(1, "#1e5468");
    ctx.fillStyle = river;
    ctx.beginPath();
    ctx.moveTo(w * 0.45, 0);
    for (let y = 0; y <= h; y += 4) ctx.lineTo(w * 0.45 + Math.sin(y * 0.04) * 11, y);
    for (let y = h; y >= 0; y -= 4) ctx.lineTo(w * 0.59 + Math.sin(y * 0.04) * 11, y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(220,240,255,0.35)";
    ctx.beginPath();
    for (let y = 0; y <= h; y += 7) {
      const x = w * 0.52 + Math.sin(y * 0.05) * 6;
      if (y === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (mapTypeId === "twin_continents" || mapTypeId === "large_islands") {
    ctx.fillStyle = "#1e5468";
    ctx.fillRect(0, 0, w, h);
    island(ctx, w * 0.24, h * 0.5, w * 0.3, h * 0.64, "#3f5a2c");
    island(ctx, w * 0.76, h * 0.5, w * 0.3, h * 0.64, "#3f5a2c");
  } else if (mapTypeId === "archipelago") {
    ctx.fillStyle = "#1e5468";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) island(ctx, 30 + ((i * 73) % (w - 50)), 22 + ((i * 47) % (h - 36)), 38, 24, "#3f5a2c");
  } else if (mapTypeId === "inland_sea") {
    island(ctx, w * 0.5, h * 0.5, w * 0.46, h * 0.46, "#3f5a2c");
    ctx.fillStyle = "#24586e";
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.5, w * 0.26, h * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (mapTypeId === "highlands") {
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#6a6458" : "#7a7468";
      ctx.beginPath();
      ctx.moveTo(10 + i * 66, h * 0.72);
      ctx.lineTo(42 + i * 66, 28 + (i % 2) * 22);
      ctx.lineTo(78 + i * 66, h * 0.72);
      ctx.fill();
    }
  } else if (mapTypeId === "desert_oases") {
    ctx.fillStyle = "#c4a46a";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#2a6a78";
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.5, 30, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#3a6a28";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.5, 44, 28, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (mapTypeId === "great_plains") {
    ctx.fillStyle = "rgba(120,140,60,0.35)";
    ctx.fillRect(0, 0, w, h);
  } else if (mapTypeId === "deep_timberlands") {
    ctx.fillStyle = "rgba(20,40,16,0.45)";
    ctx.fillRect(0, 0, w, h);
  } else if (water > 0) {
    ctx.fillStyle = "#24586e";
    ctx.fillRect(0, h * (1 - water * 0.7), w, h * water * 0.7);
  }

  const trees = Math.round(28 + forest * 70);
  for (let i = 0; i < trees; i++) {
    const x = 10 + ((i * 47) % (w - 20));
    const y = 10 + ((i * 31) % (h - 20));
    ctx.fillStyle = "rgba(10, 20, 8, 0.28)";
    ctx.beginPath();
    ctx.ellipse(x + 5, y + 12, 6, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = i % 2 === 0 ? "#1a3014" : "#244820";
    ctx.beginPath();
    ctx.moveTo(x + 5, y);
    ctx.lineTo(x + 11, y + 11);
    ctx.lineTo(x - 1, y + 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#2f5a28";
    ctx.beginPath();
    ctx.moveTo(x + 5, y + 3);
    ctx.lineTo(x + 9, y + 10);
    ctx.lineTo(x + 1, y + 10);
    ctx.fill();
    ctx.fillStyle = "#3a2814";
    ctx.fillRect(x + 4, y + 11, 2, 3);
  }

  ctx.fillStyle = "rgba(90, 70, 40, 0.35)";
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(40 + i * 86, h * 0.78, 34, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  camp(ctx, 36, h - 36, "#d4af37");
  camp(ctx, w - 42, 40, "#c45a3a");

  const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, h * 0.2, w * 0.5, h * 0.5, h * 0.78);
  vig.addColorStop(0, "transparent");
  vig.addColorStop(1, "rgba(8, 10, 6, 0.38)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(240,215,140,0.9)";
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  ctx.strokeStyle = "rgba(40, 28, 12, 0.7)";
  ctx.lineWidth = 1;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = "#f0d78c";
  ctx.font = "bold 11px serif";
  ctx.fillText("N", w - 22, 22);
}

function camp(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - 10);
  ctx.lineTo(x + 8, y);
  ctx.lineTo(x, y + 6);
  ctx.lineTo(x - 8, y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#1a120c";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function island(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function fbm(x: number, y: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    sum += noise(x * freq, y * freq) * amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum;
}

function noise(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
