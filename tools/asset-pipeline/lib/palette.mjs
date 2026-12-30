/**
 * Warm palette grading and material classification for era-styled props.
 */

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) * 0.5;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  switch (max) {
    case r:
      h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      break;
    case g:
      h = ((b - r) / d + 2) / 6;
      break;
    default:
      h = ((r - g) / d + 4) / 6;
  }
  return { h, s, l };
}

export function classifyMaterial(r, g, b, materials) {
  const { h, s, l } = rgbToHsl(r, g, b);
  if (s < 0.12) {
    return l > 0.55 ? "stone" : "stone";
  }
  if (h > 0.2 && h < 0.48 && s > 0.18) {
    return "foliage";
  }
  if (h > 0.08 && h < 0.16 && l > 0.45 && s > 0.2) {
    return "thatch";
  }
  if (h > 0.55 && h < 0.75 && s > 0.25) {
    return "banner";
  }
  if (l < 0.42 && s < 0.35) {
    return "fur";
  }
  if (h < 0.14 || (h > 0.92 && s > 0.15)) {
    return "wood";
  }
  return materials.fur ? "fur" : "wood";
}

export function warmGradeRgb(r, g, b, warmGrade) {
  const lift = warmGrade.lift ?? [1, 1, 1];
  let nr = r * lift[0];
  let ng = g * lift[1];
  let nb = b * lift[2];
  const temp = warmGrade.temperature ?? 0;
  nr += temp * 0.08;
  nb -= temp * 0.06;
  const sat = warmGrade.saturation ?? 1;
  const { h, s, l } = rgbToHsl(nr, ng, nb);
  const ns = clamp01(s * sat);
  const c = (1 - Math.abs(2 * l - 1)) * ns;
  const x = c * (1 - Math.abs(((h * 6) % 2) - 1));
  const m = l - c * 0.5;
  let r2 = 0;
  let g2 = 0;
  let b2 = 0;
  const segment = Math.floor(h * 6);
  switch (segment) {
    case 0:
      r2 = c;
      g2 = x;
      break;
    case 1:
      r2 = x;
      g2 = c;
      break;
    case 2:
      g2 = c;
      b2 = x;
      break;
    case 3:
      g2 = x;
      b2 = c;
      break;
    case 4:
      r2 = x;
      b2 = c;
      break;
    default:
      r2 = c;
      b2 = x;
  }
  return [clamp01(r2 + m), clamp01(g2 + m), clamp01(b2 + m)];
}

export function stylizeColor(r, g, b, style, forceClass) {
  const matKey = forceClass ?? classifyMaterial(r, g, b, style.materials);
  const mat = style.materials[matKey] ?? style.materials.wood;
  const base = mat.base;
  const warm = warmGradeRgb(r, g, b, style.warmGrade);
  const mix = 0.62;
  const out = [
    warm[0] * (1 - mix) + base[0] * mix,
    warm[1] * (1 - mix) + base[1] * mix,
    warm[2] * (1 - mix) + base[2] * mix,
  ];
  return { rgb: out, materialClass: matKey, teamMask: mat.teamMask ?? 0 };
}