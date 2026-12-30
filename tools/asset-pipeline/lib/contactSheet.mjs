/**
 * Software orthographic raster for pipeline contact-sheet thumbnails.
 */

import sharp from "sharp";

function projectVertex(x, y, z, yaw) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const rx = x * cy - z * sy;
  const rz = x * sy + z * cy;
  return { x: rx, y, z: rz };
}

function edge(a, b, c) {
  return (c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x);
}

export function rasterThumb(positions, colors, width, height) {
  const px = positions;
  const count = px.length / 3;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const projected = [];
  const yaw = Math.PI * 0.28;
  for (let i = 0; i < count; i++) {
    const x = px[i * 3];
    const y = px[i * 3 + 1];
    const z = px[i * 3 + 2];
    const p = projectVertex(x, y, z, yaw);
    projected.push(p);
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const pad = 0.08;
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;
  const scale = Math.min((width * (1 - pad * 2)) / spanX, (height * (1 - pad * 2)) / spanY);
  const buf = Buffer.alloc(width * height * 4, 0);
  const depth = new Float32Array(width * height);
  depth.fill(Infinity);

  const toScreen = (p) => ({
    x: (p.x - minX) * scale + width * pad,
    y: height - ((p.y - minY) * scale + height * pad),
    z: p.z,
  });

  const setPixel = (x, y, z, r, g, b) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= width || iy >= height) return;
    const idx = iy * width + ix;
    if (z >= depth[idx]) return;
    depth[idx] = z;
    const o = idx * 4;
    buf[o] = Math.floor(r * 255);
    buf[o + 1] = Math.floor(g * 255);
    buf[o + 2] = Math.floor(b * 255);
    buf[o + 3] = 255;
  };

  for (let t = 0; t + 2 < count; t += 3) {
    const i0 = t;
    const i1 = t + 1;
    const i2 = t + 2;
    const s0 = toScreen(projected[i0]);
    const s1 = toScreen(projected[i1]);
    const s2 = toScreen(projected[i2]);
    const r = (colors[i0 * 3] + colors[i1 * 3] + colors[i2 * 3]) / 3;
    const g = (colors[i0 * 3 + 1] + colors[i1 * 3 + 1] + colors[i2 * 3 + 1]) / 3;
    const b = (colors[i0 * 3 + 2] + colors[i1 * 3 + 2] + colors[i2 * 3 + 2]) / 3;
    const minXi = Math.max(0, Math.floor(Math.min(s0.x, s1.x, s2.x)));
    const maxXi = Math.min(width - 1, Math.ceil(Math.max(s0.x, s1.x, s2.x)));
    const minYi = Math.max(0, Math.floor(Math.min(s0.y, s1.y, s2.y)));
    const maxYi = Math.min(height - 1, Math.ceil(Math.max(s0.y, s1.y, s2.y)));
    const area = edge(s0, s1, s2);
    if (Math.abs(area) < 1e-6) continue;
    for (let y = minYi; y <= maxYi; y++) {
      for (let x = minXi; x <= maxXi; x++) {
        const p = { x: x + 0.5, y: y + 0.5 };
        const w0 = edge(s1, s2, p) / area;
        const w1 = edge(s2, s0, p) / area;
        const w2 = edge(s0, s1, p) / area;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * s0.z + w1 * s1.z + w2 * s2.z;
        setPixel(p.x, p.y, z, r, g, b);
      }
    }
  }

  return sharp(buf, { raw: { width, height, channels: 4 } }).png();
}

export async function buildContactSheet(cells, outPath, cols = 4) {
  const thumbW = 192;
  const thumbH = 192;
  const labelH = 28;
  const rows = Math.ceil(cells.length / cols);
  const sheetW = cols * thumbW;
  const sheetH = rows * (thumbH + labelH);
  const composites = [];
  for (let i = 0; i < cells.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const left = col * thumbW;
    const top = row * (thumbH + labelH);
    const png = await rasterThumb(cells[i].positions, cells[i].colors, thumbW, thumbH).toBuffer();
    composites.push({ input: png, left, top });
    const labelSvg = Buffer.from(
      `<svg width="${thumbW}" height="${labelH}"><rect width="100%" height="100%" fill="#2a2218"/><text x="8" y="18" font-family="sans-serif" font-size="12" fill="#e8d4b0">${cells[i].id}</text></svg>`,
    );
    composites.push({ input: labelSvg, left, top: top + thumbH });
  }
  await sharp({
    create: {
      width: sheetW,
      height: sheetH,
      channels: 4,
      background: { r: 42, g: 34, b: 24, alpha: 255 },
    },
  })
    .composite(composites)
    .jpeg({ quality: 88 })
    .toFile(outPath);
}