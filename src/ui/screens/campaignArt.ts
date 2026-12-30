/**
 * Painted-style procedural campaign key art and a fictional world map.
 */

export function paintKeyArt(canvas: HTMLCanvasElement, seed: string, eraHint: number): void {
  const ctx = canvas.getContext("2d");
  if (ctx === null) return;
  const w = canvas.width;
  const h = canvas.height;
  const n = hash(seed);
  const skies: Array<[string, string, string]> = [
    ["#2a4a78", "#e09048", "#ffe0a0"],
    ["#142038", "#6a7488", "#e8e4d8"],
    ["#3a5878", "#d4a060", "#ffe0b0"],
    ["#3a3028", "#c08048", "#ffd090"],
    ["#081018", "#1a4050", "#9ad8e8"],
    ["#060410", "#241848", "#c4a0ff"],
  ];
  const pair = skies[Math.max(0, Math.min(5, eraHint - 1))] ?? skies[1]!;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, pair[0]);
  sky.addColorStop(0.48, pair[1]);
  sky.addColorStop(1, pair[0]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const sunX = w * (0.7 + (n % 11) / 80);
  const sunY = h * 0.24;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, h * 0.7);
  glow.addColorStop(0, pair[2]);
  glow.addColorStop(0.16, pair[2]);
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 7; i++) {
    const cx = ((n >> (i * 2)) % 90) / 100 * w;
    const cy = h * (0.12 + (i % 3) * 0.05);
    const cloud = ctx.createRadialGradient(cx, cy, 2, cx, cy, 36 + i * 4);
    cloud.addColorStop(0, "rgba(255,255,255,0.28)");
    cloud.addColorStop(1, "transparent");
    ctx.fillStyle = cloud;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 42 + i * 5, 12 + (i % 2) * 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  paintedRange(ctx, w, h, h * 0.4, 34, eraHint >= 5 ? "#1a2430" : "#3a342c", n);
  paintedRange(ctx, w, h, h * 0.48, 26, eraHint >= 5 ? "#243040" : "#4a4034", n + 3);
  paintedRange(ctx, w, h, h * 0.56, 18, eraHint >= 5 ? "#1c2834" : "#3d4a30", n + 7);
  ctx.fillStyle = eraHint >= 5 ? "rgba(180, 210, 230, 0.12)" : "rgba(255, 230, 180, 0.14)";
  ctx.fillRect(0, h * 0.5, w, h * 0.12);

  const ground = ctx.createLinearGradient(0, h * 0.62, 0, h);
  ground.addColorStop(0, eraHint >= 5 ? "#1a2438" : "#4a6234");
  ground.addColorStop(1, eraHint >= 5 ? "#0c0a16" : "#243018");
  ctx.fillStyle = ground;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  ctx.fillStyle = eraHint >= 5 ? "rgba(40, 80, 120, 0.9)" : "rgba(28, 78, 96, 0.92)";
  ctx.beginPath();
  ctx.moveTo(0, h * 0.7);
  for (let x = 0; x <= w; x += 5) ctx.lineTo(x, h * 0.7 + Math.sin(x * 0.03 + n) * 6);
  ctx.lineTo(w, h * 0.82);
  for (let x = w; x >= 0; x -= 5) ctx.lineTo(x, h * 0.8 + Math.sin(x * 0.025 + n) * 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(230, 245, 255, 0.35)";
  ctx.lineWidth = 1.2;
  for (let row = 0; row < 3; row++) {
    ctx.beginPath();
    for (let x = 0; x <= w; x += 7) {
      const y = h * (0.73 + row * 0.025) + Math.sin(x * 0.06 + n + row) * 2;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  if (eraHint <= 1) {
    oak(ctx, w * 0.8, h * 0.8, 42);
    pine(ctx, w * 0.9, h * 0.82, 36);
    hut(ctx, w * 0.06, h * 0.88, 96, 78, "#8a6238", "#c4a060");
    hut(ctx, w * 0.3, h * 0.9, 78, 64, "#7a5430", "#b89050");
    hut(ctx, w * 0.52, h * 0.87, 90, 72, "#946838", "#d0a868");
    fire(ctx, w * 0.26, h * 0.84);
    smoke(ctx, w * 0.16, h * 0.56);
    figure(ctx, w * 0.44, h * 0.88, "#c4a070");
    figure(ctx, w * 0.49, h * 0.89, "#b89060");
    figure(ctx, w * 0.62, h * 0.88, "#a87848");
  } else if (eraHint === 2) {
    oak(ctx, w * 0.86, h * 0.82, 48);
    pine(ctx, w * 0.78, h * 0.8, 40);
    castle(ctx, w * 0.08, h * 0.88, 176, 136, "#c4beb4", "#8a3848");
    hut(ctx, w * 0.58, h * 0.88, 52, 42, "#7a5430", "#6a3a18");
    boat(ctx, w * 0.7, h * 0.76);
    banner(ctx, w * 0.16, h * 0.4, "#8b3a2a");
    banner(ctx, w * 0.32, h * 0.38, "#d4af37");
    figure(ctx, w * 0.48, h * 0.88, "#c4a070");
    figure(ctx, w * 0.54, h * 0.89, "#b89060");
  } else if (eraHint === 3) {
    castle(ctx, w * 0.08, h * 0.84, 132, 96, "#c4b898", "#5a3020");
    cannon(ctx, w * 0.52, h * 0.8);
    cannon(ctx, w * 0.64, h * 0.82);
    boat(ctx, w * 0.76, h * 0.74);
    smoke(ctx, w * 0.56, h * 0.62);
  } else if (eraHint === 4) {
    factory(ctx, w * 0.08, h * 0.84, 86, 96);
    factory(ctx, w * 0.34, h * 0.84, 70, 80);
    factory(ctx, w * 0.56, h * 0.84, 62, 70);
    ctx.fillStyle = "#2a2a28";
    ctx.fillRect(w * 0.7, h * 0.76, 88, 16);
    ctx.fillRect(w * 0.86, h * 0.68, 12, 26);
    smoke(ctx, w * 0.2, h * 0.48);
    smoke(ctx, w * 0.44, h * 0.52);
  } else if (eraHint === 5) {
    tower(ctx, w * 0.1, h * 0.84, 38, h * 0.5, "#3a4c58");
    tower(ctx, w * 0.26, h * 0.84, 48, h * 0.62, "#2a3c48");
    tower(ctx, w * 0.46, h * 0.84, 34, h * 0.42, "#3a4c58");
    ctx.fillStyle = "#4a5a38";
    ctx.fillRect(w * 0.66, h * 0.76, 62, 16);
    ctx.fillStyle = "#2a3428";
    ctx.fillRect(w * 0.7, h * 0.73, 28, 10);
  } else {
    ctx.fillStyle = "#16122c";
    ctx.beginPath();
    ctx.moveTo(w * 0.18, h * 0.84);
    ctx.lineTo(w * 0.3, h * 0.16);
    ctx.lineTo(w * 0.42, h * 0.84);
    ctx.fill();
    ctx.fillStyle = "#121028";
    ctx.fillRect(w * 0.5, h * 0.38, 36, h * 0.46);
    ctx.fillStyle = "#1a1838";
    ctx.fillRect(w * 0.64, h * 0.46, 28, h * 0.38);
    ctx.fillStyle = "#6ef0ff";
    for (let i = 0; i < 8; i++) ctx.fillRect(w * 0.54, h * 0.42 + i * 12, 8, 4);
    ctx.strokeStyle = "#7a5cff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(w * 0.58, h * 0.3, 70, 20, 0.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#6ef0ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(w * 0.58, h * 0.3, 48, 14, 0.18, 0, Math.PI * 2);
    ctx.stroke();
  }

  const shaft = ctx.createLinearGradient(sunX, 0, sunX - 60, h);
  shaft.addColorStop(0, "rgba(255,230,160,0.28)");
  shaft.addColorStop(1, "transparent");
  ctx.fillStyle = shaft;
  ctx.beginPath();
  ctx.moveTo(sunX - 10, 0);
  ctx.lineTo(sunX + 22, 0);
  ctx.lineTo(sunX - 36, h);
  ctx.lineTo(sunX - 84, h);
  ctx.fill();

  grain(ctx, w, h, n);
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, 12, w * 0.5, h * 0.5, h * 0.86);
  vig.addColorStop(0, "transparent");
  vig.addColorStop(1, "rgba(0,0,0,0.38)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(212,175,55,0.9)";
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  ctx.strokeStyle = "rgba(80,50,16,0.75)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(8, 8, w - 16, h - 16);
}

export function paintWorldMap(
  canvas: HTMLCanvasElement,
  markers: ReadonlyArray<{ id: string; x: number; y: number; active: boolean }>,
): void {
  const ctx = canvas.getContext("2d");
  if (ctx === null) return;
  const w = canvas.width;
  const h = canvas.height;

  const img = ctx.createImageData(w, h);
  const landAt = (nx: number, ny: number): number => {
    const land =
      blob(nx, ny, 0.34, 0.48, 0.26, 0.3) +
      blob(nx, ny, 0.62, 0.38, 0.2, 0.22) +
      blob(nx, ny, 0.52, 0.68, 0.16, 0.13) +
      blob(nx, ny, 0.22, 0.34, 0.11, 0.1) +
      blob(nx, ny, 0.78, 0.62, 0.12, 0.16) +
      blob(nx, ny, 0.46, 0.22, 0.1, 0.08);
    return land + (fbm(nx * 7.5, ny * 7.5) - 0.5) * 0.62 + (fbm(nx * 19, ny * 19) - 0.5) * 0.22 + (fbm(nx * 41, ny * 41) - 0.5) * 0.08;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const ny = y / h;
      const coast = landAt(nx, ny);
      const i = (y * w + x) * 4;
      if (coast > 0.5) {
        const elev = fbm(nx * 6, ny * 6);
        const forest = fbm(nx * 16 + 3, ny * 16);
        const dry = fbm(nx * 5 + 8, ny * 5);
        const shore = coast < 0.56;
        if (shore) {
          img.data[i] = 168;
          img.data[i + 1] = 146;
          img.data[i + 2] = 92;
        } else if (elev > 0.62) {
          img.data[i] = 118 + elev * 30;
          img.data[i + 1] = 112 + elev * 18;
          img.data[i + 2] = 96;
        } else if (forest > 0.56) {
          img.data[i] = 46 + dry * 16;
          img.data[i + 1] = 78 + forest * 24;
          img.data[i + 2] = 38;
        } else {
          img.data[i] = 92 + elev * 36 + dry * 18;
          img.data[i + 1] = 108 + elev * 22;
          img.data[i + 2] = 52 + dry * 10;
        }
        img.data[i + 3] = 255;
      } else {
        const depth = Math.max(0, 0.5 - coast);
        const wave = Math.sin(x * 0.07 + y * 0.03) * 5;
        img.data[i] = 18 + depth * 20 + wave * 0.2;
        img.data[i + 1] = 52 + depth * 10 + wave;
        img.data[i + 2] = 78 + depth * 8 + wave;
        img.data[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  ctx.strokeStyle = "rgba(70, 140, 160, 0.35)";
  ctx.lineWidth = 1;
  for (let y = 18; y < h - 12; y += 16) {
    ctx.beginPath();
    for (let x = 12; x < w - 12; x += 8) {
      const yy = y + Math.sin(x * 0.04 + y) * 2;
      if (x === 12) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  const river = (width: number, color: string): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(w * 0.16, h * 0.22);
    ctx.bezierCurveTo(w * 0.28, h * 0.34, w * 0.36, h * 0.4, w * 0.42, h * 0.5);
    ctx.bezierCurveTo(w * 0.5, h * 0.62, w * 0.62, h * 0.58, w * 0.74, h * 0.7);
    ctx.stroke();
  };
  river(9, "rgba(36, 92, 112, 0.95)");
  river(3.5, "rgba(120, 186, 204, 0.55)");

  ctx.strokeStyle = "rgba(92, 64, 32, 0.55)";
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  markers.forEach((marker, i) => {
    const x = marker.x * w;
    const y = marker.y * h;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.setLineDash([]);

  range(ctx, w * 0.28, h * 0.34, 7, 28);
  range(ctx, w * 0.64, h * 0.3, 6, 24);
  range(ctx, w * 0.56, h * 0.66, 5, 16);

  for (let i = 0; i < 70; i++) {
    const x = 24 + ((i * 47) % (w - 48));
    const y = 28 + ((i * 31) % (h - 56));
    if (landAt(x / w, y / h) < 0.58) continue;
    ctx.fillStyle = i % 3 === 0 ? "#1e3a1c" : "#2a4a24";
    ctx.beginPath();
    ctx.moveTo(x, y + 7);
    ctx.lineTo(x + 3.5, y);
    ctx.lineTo(x + 7, y + 7);
    ctx.fill();
  }

  ctx.fillStyle = "rgba(48, 28, 12, 0.82)";
  ctx.font = "italic 18px serif";
  ctx.fillText("Iron River", w * 0.43, h * 0.56);
  ctx.font = "13px serif";
  ctx.fillText("Valen Reach", w * 0.2, h * 0.46);
  ctx.fillText("High Marches", w * 0.6, h * 0.28);
  ctx.fillText("Saltmere", w * 0.74, h * 0.58);

  compass(ctx, w * 0.9, h * 0.14);

  markers.forEach((marker, i) => {
    const x = marker.x * w;
    const y = marker.y * h;
    ctx.fillStyle = "rgba(20, 12, 6, 0.35)";
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 9, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = marker.active ? "#f3dc96" : "#c4a46a";
    ctx.beginPath();
    ctx.moveTo(x, y - 16);
    ctx.lineTo(x + 9, y - 4);
    ctx.lineTo(x, y + 9);
    ctx.lineTo(x - 9, y - 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#3a2410";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = "#1a120c";
    ctx.font = "bold 11px sans-serif";
    ctx.fillText(String(i + 1), x - 3.5, y - 1);
  });

  const parch = ctx.createLinearGradient(0, 0, w, h);
  parch.addColorStop(0, "rgba(80, 48, 16, 0.18)");
  parch.addColorStop(0.5, "rgba(255, 230, 180, 0.04)");
  parch.addColorStop(1, "rgba(40, 20, 8, 0.22)");
  ctx.fillStyle = parch;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(212,175,55,0.9)";
  ctx.lineWidth = 5;
  ctx.strokeRect(5, 5, w - 10, h - 10);
  ctx.strokeStyle = "rgba(40,24,8,0.75)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.fillStyle = "rgba(40, 24, 8, 0.8)";
  ctx.font = "bold 12px serif";
  ctx.fillText("THEATRE OF THE LONG MARCH", 22, 28);
}

function blob(x: number, y: number, cx: number, cy: number, rx: number, ry: number): number {
  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  return Math.max(0, 1 - dx * dx - dy * dy);
}

function fbm(x: number, y: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    sum += valueNoise(x * freq, y * freq) * amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum;
}

function valueNoise(x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(x0, y0);
  const n10 = hash2(x0 + 1, y0);
  const n01 = hash2(x0, y0 + 1);
  const n11 = hash2(x0 + 1, y0 + 1);
  return n00 + (n10 - n00) * sx + (n01 - n00) * sy + (n00 - n10 - n01 + n11) * sx * sy;
}

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function range(ctx: CanvasRenderingContext2D, x: number, y: number, peaks: number, s: number): void {
  for (let i = 0; i < peaks; i++) {
    const px = x + i * s * 0.72;
    const py = y + Math.sin(i * 1.3) * 4;
    const h = s * (0.75 + (i % 3) * 0.12);
    ctx.fillStyle = "#6a6458";
    ctx.beginPath();
    ctx.moveTo(px - h * 0.7, py + h * 0.28);
    ctx.lineTo(px - h * 0.15, py - h * 0.15);
    ctx.lineTo(px, py - h * 0.72);
    ctx.lineTo(px + h * 0.22, py - h * 0.2);
    ctx.lineTo(px + h * 0.75, py + h * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(236, 232, 220, 0.7)";
    ctx.beginPath();
    ctx.moveTo(px - h * 0.12, py - h * 0.38);
    ctx.lineTo(px, py - h * 0.72);
    ctx.lineTo(px + h * 0.14, py - h * 0.34);
    ctx.fill();
    ctx.fillStyle = "rgba(40, 36, 28, 0.28)";
    ctx.beginPath();
    ctx.moveTo(px, py - h * 0.72);
    ctx.lineTo(px + h * 0.22, py - h * 0.2);
    ctx.lineTo(px + h * 0.75, py + h * 0.28);
    ctx.lineTo(px + h * 0.1, py + h * 0.1);
    ctx.fill();
  }
}

function compass(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.strokeStyle = "#f0d78c";
  ctx.fillStyle = "#f0d78c";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - 14);
  ctx.lineTo(x + 4, y);
  ctx.lineTo(x, y + 14);
  ctx.lineTo(x - 4, y);
  ctx.closePath();
  ctx.fill();
  ctx.font = "bold 11px serif";
  ctx.fillText("N", x - 4, y - 18);
}

function paintedRange(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  base: number,
  amp: number,
  color: string,
  seed: number,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 4) {
    const y =
      base +
      Math.sin(x * 0.018 + seed) * amp +
      Math.sin(x * 0.047 + seed * 1.7) * amp * 0.45 +
      Math.sin(x * 0.11 + seed) * amp * 0.18;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 6) {
    const y = base + Math.sin(x * 0.018 + seed) * amp - 4;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, base + amp);
  ctx.lineTo(0, base + amp);
  ctx.fill();
}

function pine(ctx: CanvasRenderingContext2D, x: number, base: number, h: number): void {
  ctx.fillStyle = "#3a2814";
  ctx.fillRect(x - 2, base - h * 0.28, 4, h * 0.28);
  for (let i = 0; i < 4; i++) {
    const top = base - h + i * h * 0.18;
    const wide = h * (0.16 + i * 0.07);
    ctx.fillStyle = i === 0 ? "#3d7c42" : i === 1 ? "#2f6a34" : i === 2 ? "#245428" : "#1c4420";
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.quadraticCurveTo(x + wide * 0.7, top + h * 0.16, x + wide, top + h * 0.32);
    ctx.quadraticCurveTo(x, top + h * 0.26, x - wide, top + h * 0.32);
    ctx.quadraticCurveTo(x - wide * 0.7, top + h * 0.16, x, top);
    ctx.fill();
  }
}

function oak(ctx: CanvasRenderingContext2D, x: number, base: number, h: number): void {
  ctx.fillStyle = "#3a2814";
  ctx.fillRect(x - 3, base - h * 0.42, 6, h * 0.42);
  const lobes: Array<[number, number, number, string]> = [
    [0, -h * 0.62, h * 0.28, "#2f6230"],
    [-h * 0.18, -h * 0.5, h * 0.22, "#3d7040"],
    [h * 0.2, -h * 0.52, h * 0.24, "#356830"],
    [0, -h * 0.78, h * 0.2, "#4a8448"],
  ];
  for (const [dx, dy, r, color] of lobes) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x + dx, base + dy, r, r * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function smoke(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = `rgba(220, 214, 204, ${0.16 - i * 0.02})`;
    ctx.beginPath();
    ctx.ellipse(x + i * 4, y - i * 12, 10 + i * 3, 7 + i * 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function hut(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number, wall: string, roof: string): void {
  const cx = x + w * 0.5;
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(cx, base + 3, w * 0.55, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#8a8074";
  ctx.beginPath();
  ctx.ellipse(cx, base - h * 0.08, w * 0.52, h * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  const wallGrad = ctx.createLinearGradient(x, 0, x + w, 0);
  wallGrad.addColorStop(0, wall);
  wallGrad.addColorStop(0.55, wall);
  wallGrad.addColorStop(1, "#3a2414");
  ctx.fillStyle = wallGrad;
  ctx.beginPath();
  ctx.ellipse(cx, base - h * 0.32, w * 0.46, h * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2a4a78";
  ctx.fillRect(x + w * 0.08, base - h * 0.42, w * 0.84, h * 0.07);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - 6, base - h * 0.48);
  ctx.quadraticCurveTo(cx, base - h * 1.08, x + w + 6, base - h * 0.48);
  ctx.quadraticCurveTo(cx, base - h * 0.38, x - 6, base - h * 0.48);
  ctx.fill();
  ctx.fillStyle = "rgba(255,220,150,0.18)";
  ctx.beginPath();
  ctx.moveTo(x - 6, base - h * 0.48);
  ctx.quadraticCurveTo(cx, base - h * 1.08, cx, base - h * 0.48);
  ctx.fill();
  ctx.fillStyle = "#2a180c";
  ctx.fillRect(cx - w * 0.08, base - h * 0.34, w * 0.16, h * 0.28);
  ctx.fillStyle = "#f0c060";
  ctx.fillRect(x + w * 0.68, base - h * 0.4, w * 0.12, h * 0.1);
  ctx.fillStyle = "#6a6058";
  ctx.fillRect(x + w * 0.22, base - h * 0.78, w * 0.1, h * 0.22);
}

function castle(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number, stone: string, roof: string): void {
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath();
  ctx.ellipse(x + w * 0.5, base + 4, w * 0.62, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  const wall = ctx.createLinearGradient(x, base - h, x + w, base);
  wall.addColorStop(0, stone);
  wall.addColorStop(1, "#5a564e");
  ctx.fillStyle = wall;
  ctx.fillRect(x, base - h, w, h);
  ctx.fillStyle = stone;
  ctx.fillRect(x - 18, base - h - 26, 30, h + 26);
  ctx.fillRect(x + w - 12, base - h - 26, 30, h + 26);
  ctx.fillStyle = "#6a665c";
  for (let i = 0; i < 7; i++) ctx.fillRect(x + 4 + i * (w / 7), base - h - 8, 8, 10);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - 22, base - h - 26);
  ctx.lineTo(x - 3, base - h - 52);
  ctx.lineTo(x + 16, base - h - 26);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + w - 16, base - h - 26);
  ctx.lineTo(x + w + 3, base - h - 52);
  ctx.lineTo(x + w + 22, base - h - 26);
  ctx.fill();
  ctx.fillStyle = "#f0d78c";
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      ctx.fillRect(x + 18 + col * 24, base - h + 18 + row * 22, 9, 13);
      ctx.fillStyle = "rgba(255, 210, 120, 0.35)";
      ctx.fillRect(x + 18 + col * 24, base - h + 18 + row * 22, 9, 4);
      ctx.fillStyle = "#f0d78c";
    }
  }
  ctx.fillStyle = "#1a120c";
  ctx.fillRect(x + w * 0.42, base - 32, 18, 32);
  ctx.fillStyle = "#c4a46a";
  ctx.fillRect(x + w * 0.42, base - 36, 18, 5);
}

function boat(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = "rgba(20, 40, 50, 0.35)";
  ctx.beginPath();
  ctx.ellipse(x + 28, y + 16, 30, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3a2414";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 58, y);
  ctx.lineTo(x + 48, y + 16);
  ctx.lineTo(x + 8, y + 16);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#8a6238";
  ctx.beginPath();
  ctx.moveTo(x + 28, y);
  ctx.lineTo(x + 28, y - 40);
  ctx.stroke();
  ctx.fillStyle = "#efe4cc";
  ctx.beginPath();
  ctx.moveTo(x + 28, y - 38);
  ctx.lineTo(x + 50, y - 6);
  ctx.lineTo(x + 28, y - 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(180, 140, 80, 0.25)";
  ctx.fillRect(x + 30, y - 28, 12, 2);
}

function fire(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = "rgba(255,150,40,0.9)";
  ctx.beginPath();
  ctx.ellipse(x, y, 8, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,220,120,0.8)";
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 4, 8, 0, 0, Math.PI * 2);
  ctx.fill();
}

function figure(ctx: CanvasRenderingContext2D, x: number, y: number, skin: string): void {
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 7, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(x, y - 24, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#5a3018";
  ctx.fillRect(x - 5, y - 19, 10, 16);
  ctx.fillStyle = "#3a2414";
  ctx.fillRect(x - 4, y - 4, 3, 5);
  ctx.fillRect(x + 1, y - 4, 3, 5);
}

function banner(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.strokeStyle = "#c4a46a";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + 36);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 18, 12);
}

function cannon(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = "#3a2a18";
  ctx.fillRect(x, y, 28, 8);
  ctx.fillStyle = "#4a4a48";
  ctx.fillRect(x + 8, y - 6, 26, 6);
  ctx.fillStyle = "#2a2018";
  ctx.beginPath();
  ctx.arc(x + 6, y + 10, 5, 0, Math.PI * 2);
  ctx.arc(x + 22, y + 10, 5, 0, Math.PI * 2);
  ctx.fill();
}

function factory(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number): void {
  const brick = ctx.createLinearGradient(x, base - h, x + w, base);
  brick.addColorStop(0, "#8a5040");
  brick.addColorStop(1, "#4a281c");
  ctx.fillStyle = brick;
  ctx.fillRect(x, base - h * 0.72, w, h * 0.72);
  ctx.fillStyle = "#3a342c";
  ctx.fillRect(x - 2, base - h * 0.76, w + 4, 8);
  ctx.fillStyle = "#4a4038";
  ctx.fillRect(x + w * 0.7, base - h, 14, h);
  ctx.fillRect(x + w * 0.48, base - h * 0.9, 10, h * 0.9);
  ctx.fillStyle = "#ffc060";
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 8 + i * 16, base - h * 0.52 + row * 16, 9, 11);
  }
}

function tower(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number, color: string): void {
  const glass = ctx.createLinearGradient(x, base - h, x + w, base);
  glass.addColorStop(0, color);
  glass.addColorStop(1, "#101820");
  ctx.fillStyle = glass;
  ctx.fillRect(x, base - h, w, h);
  ctx.fillStyle = "#9ad8e8";
  for (let i = 0; i < Math.floor(h / 11); i++) {
    ctx.fillRect(x + 4, base - h + 7 + i * 11, w - 8, 3);
  }
  ctx.fillStyle = "rgba(180, 230, 240, 0.35)";
  ctx.fillRect(x + 2, base - h, 4, h);
}

function grain(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  for (let i = 0; i < 80; i++) {
    ctx.fillRect((i * 47 + seed) % w, (i * 29 + seed) % h, 2, 2);
  }
}

function hash(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) n = (n * 33 + s.charCodeAt(i)) >>> 0;
  return n;
}
