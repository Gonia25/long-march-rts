/**
 * Original Era II unit / mercenary / hero meshes.
 * Close kits keep readable antiquity silhouettes; combat drops small fittings;
 * strategic uses team-colored billboard impostors.
 */

import type * as THREE from "three";
import type { MeshKit } from "../meshes";
import {
  box,
  cone,
  cyl,
  kitFromBuilders,
  mergeParts,
  segs,
  sphere,
  torus,
  type MeshDetail,
  type MeshPart,
} from "./geometry";

const SKIN = 0xc4a07a;
const WOOD = 0x6b4423;
const IRON = 0x8e949e;
const BRONZE = 0xc4843a;
const LEATHER = 0x5a3a22;
const LINEN = 0xd8c8a4;
const DARK = 0x2a2420;
const HORSE = 0x6a4a32;
const HOOF = 0x3a2a1c;

function infantryBody(detail: MeshDetail, opts: {
  tunic: number;
  armor: number;
  bulk?: number;
  height?: number;
  helm?: "crest" | "kettle" | "hood" | "none";
  cape?: boolean;
}): MeshPart[] {
  const h = opts.height ?? 1.18;
  const bulk = opts.bulk ?? 0.28;
  const s = segs(detail, 7, 5);
  const parts: MeshPart[] = [
    { geometry: cyl(bulk * 0.42, bulk * 0.5, h * 0.28, -bulk * 0.28, h * 0.16, 0, s), color: LEATHER },
    { geometry: cyl(bulk * 0.42, bulk * 0.5, h * 0.28, bulk * 0.28, h * 0.16, 0, s), color: LEATHER },
    { geometry: cyl(bulk * 0.62, bulk * 0.78, h * 0.34, 0, h * 0.42, 0, s), color: opts.tunic, team: true },
    { geometry: cyl(bulk * 0.58, bulk * 0.64, h * 0.26, 0, h * 0.68, 0, s), color: opts.armor },
    { geometry: sphere(bulk * 0.4, 0, h * 0.92, 0, s), color: SKIN },
    { geometry: box(bulk * 0.2, h * 0.3, bulk * 0.2, -bulk * 0.62, h * 0.58, 0.02), color: SKIN },
    { geometry: box(bulk * 0.2, h * 0.3, bulk * 0.2, bulk * 0.62, h * 0.58, 0.02), color: SKIN },
  ];
  if (opts.helm === "crest") {
    parts.push({ geometry: sphere(bulk * 0.44, 0, h * 0.98, 0, s), color: BRONZE });
    parts.push({ geometry: box(0.05, 0.22, 0.28, 0, h * 1.12, 0), color: opts.tunic, team: true });
  } else if (opts.helm === "kettle") {
    parts.push({ geometry: cyl(bulk * 0.5, bulk * 0.42, 0.12, 0, h * 1.02, 0, s), color: IRON });
    parts.push({ geometry: cyl(bulk * 0.58, bulk * 0.58, 0.04, 0, h * 0.96, 0, s), color: IRON });
  } else if (opts.helm === "hood") {
    parts.push({ geometry: cone(bulk * 0.5, 0.28, 0, h * 1.02, -0.02, s), color: opts.tunic, team: true });
  }
  if (opts.cape === true) {
    parts.push({
      geometry: box(bulk * 1.15, h * 0.55, 0.05, 0, h * 0.52, -bulk * 0.55),
      color: opts.tunic,
      team: true,
    });
  }
  if (detail === "close") {
    parts.push({ geometry: box(bulk * 0.7, 0.06, bulk * 0.7, 0, h * 0.54, 0), color: BRONZE });
  }
  return parts;
}

function horse(detail: MeshDetail, barded: boolean): MeshPart[] {
  const s = segs(detail, 7, 5);
  const parts: MeshPart[] = [
    { geometry: box(1.05, 0.4, 0.4, 0, 0.58, 0), color: HORSE },
    { geometry: box(0.32, 0.34, 0.24, 0.52, 0.78, 0), color: HORSE },
    { geometry: box(0.18, 0.16, 0.16, 0.7, 0.74, 0), color: HORSE },
    { geometry: cyl(0.07, 0.08, 0.42, -0.32, 0.22, 0.13, 5), color: HOOF },
    { geometry: cyl(0.07, 0.08, 0.42, 0.32, 0.22, 0.13, 5), color: HOOF },
    { geometry: cyl(0.07, 0.08, 0.42, -0.32, 0.22, -0.13, 5), color: HOOF },
    { geometry: cyl(0.07, 0.08, 0.42, 0.32, 0.22, -0.13, 5), color: HOOF },
    { geometry: box(0.08, 0.28, 0.06, -0.52, 0.7, 0), color: HOOF },
  ];
  if (barded) {
    parts.push({ geometry: box(0.95, 0.22, 0.46, 0.02, 0.62, 0), color: IRON });
    parts.push({ geometry: box(0.28, 0.22, 0.28, 0.52, 0.82, 0), color: BRONZE });
  }
  parts.push({ geometry: box(0.72, 0.16, 0.46, -0.02, 0.78, 0), color: 0x8a3030, team: true });
  parts.push({ geometry: box(0.7, 0.28, 0.05, 0, 0.58, 0.22), color: 0x8a3030, team: true });
  parts.push({ geometry: box(0.7, 0.28, 0.05, 0, 0.58, -0.22), color: 0x8a3030, team: true });
  if (detail === "close") {
    parts.push({ geometry: sphere(0.05, 0.62, 0.86, 0.08, s), color: DARK });
  }
  return parts;
}

function rider(detail: MeshDetail, tunic: number, armor: number, helm: "crest" | "kettle"): MeshPart[] {
  const s = segs(detail, 6, 5);
  const parts: MeshPart[] = [
    { geometry: cyl(0.16, 0.18, 0.36, 0, 1.02, 0, s), color: tunic, team: true },
    { geometry: cyl(0.15, 0.16, 0.22, 0, 1.28, 0, s), color: armor },
    { geometry: sphere(0.13, 0, 1.48, 0, s), color: SKIN },
  ];
  if (helm === "crest") {
    parts.push({ geometry: sphere(0.145, 0, 1.52, 0, s), color: BRONZE });
    parts.push({ geometry: box(0.04, 0.16, 0.2, 0, 1.64, 0), color: tunic, team: true });
  } else {
    parts.push({ geometry: cyl(0.16, 0.14, 0.1, 0, 1.56, 0, s), color: IRON });
  }
  return parts;
}

function buildPhalanx(detail: MeshDetail): THREE.BufferGeometry {
  const parts = infantryBody(detail, { tunic: 0x6e7f9a, armor: BRONZE, helm: "crest", bulk: 0.3 });
  parts.push({ geometry: cyl(0.28, 0.28, 0.06, -0.34, 0.72, 0.12, segs(detail, 10, 6)), color: 0x8a3030, team: true });
  parts.push({ geometry: cyl(0.22, 0.22, 0.04, -0.34, 0.72, 0.16, segs(detail, 8, 6)), color: BRONZE });
  parts.push({ geometry: cyl(0.025, 0.025, 1.7, 0.28, 0.95, 0.08, 5), color: WOOD });
  parts.push({ geometry: cone(0.05, 0.2, 0.28, 1.85, 0.08, 5), color: IRON });
  if (detail === "close") {
    parts.push({ geometry: box(0.18, 0.22, 0.08, 0.18, 0.7, -0.12), color: LEATHER });
  }
  return mergeParts(parts);
}

function buildCompositeBow(detail: MeshDetail): THREE.BufferGeometry {
  const parts = infantryBody(detail, { tunic: 0x3f6b3a, armor: 0x7a8a4a, helm: "none" });
  parts.push({ geometry: cyl(0.025, 0.025, 0.95, 0.34, 0.82, 0.1, 5), color: WOOD });
  parts.push({ geometry: box(0.04, 0.7, 0.04, 0.34, 0.82, 0.1), color: 0xc4a574 });
  parts.push({ geometry: box(0.18, 0.22, 0.08, 0.0, 0.7, 0.16), color: 0x3f6b3a, team: true });
  parts.push({ geometry: box(0.12, 0.38, 0.1, -0.22, 0.7, -0.16), color: LEATHER });
  if (detail === "close") {
    parts.push({ geometry: cyl(0.015, 0.015, 0.42, -0.18, 0.95, -0.16, 4), color: 0xd8c8a4 });
    parts.push({ geometry: box(0.16, 0.08, 0.2, 0, 0.48, 0.12), color: 0x3f6b3a, team: true });
  }
  return mergeParts(parts);
}

function buildHorseArcher(detail: MeshDetail): THREE.BufferGeometry {
  const parts = [...horse(detail, false), ...rider(detail, 0x8a3030, 0xb08958, "kettle")];
  parts.push({ geometry: cyl(0.02, 0.02, 0.7, 0.22, 1.2, 0.12, 5), color: WOOD });
  parts.push({ geometry: box(0.1, 0.28, 0.08, -0.12, 1.15, -0.12), color: LEATHER });
  return mergeParts(parts);
}

function buildCatapult(detail: MeshDetail): THREE.BufferGeometry {
  const parts: MeshPart[] = [
    { geometry: box(1.55, 0.16, 0.85, 0, 0.22, 0), color: WOOD },
    { geometry: box(0.12, 0.7, 0.12, -0.45, 0.62, 0.28), color: WOOD },
    { geometry: box(0.12, 0.7, 0.12, -0.45, 0.62, -0.28), color: WOOD },
    { geometry: box(1.15, 0.08, 0.08, 0.15, 0.95, 0), color: 0x8a5a32 },
    { geometry: box(0.22, 0.12, 0.22, 0.7, 1.02, 0), color: LEATHER },
    { geometry: cyl(0.2, 0.2, 0.1, -0.5, 0.16, 0.42, 8), color: HOOF },
    { geometry: cyl(0.2, 0.2, 0.1, 0.5, 0.16, 0.42, 8), color: HOOF },
    { geometry: cyl(0.2, 0.2, 0.1, -0.5, 0.16, -0.42, 8), color: HOOF },
    { geometry: cyl(0.2, 0.2, 0.1, 0.5, 0.16, -0.42, 8), color: HOOF },
    { geometry: box(1.35, 0.32, 0.86, 0, 0.46, 0), color: 0x8a3030, team: true },
    { geometry: box(0.12, 0.85, 0.7, -0.72, 0.85, 0), color: 0x8a3030, team: true },
    { geometry: box(0.12, 0.85, 0.7, 0.62, 0.85, 0), color: 0x8a3030, team: true },
    { geometry: box(1.2, 0.7, 0.08, 0, 0.7, 0.44), color: 0x8a3030, team: true },
    { geometry: box(1.2, 0.7, 0.08, 0, 0.7, -0.44), color: 0x8a3030, team: true },
  ];
  if (detail === "close") {
    parts.push({ geometry: sphere(0.1, -0.55, 0.38, 0.1, 6), color: 0x8e949e });
    parts.push({ geometry: sphere(0.09, -0.4, 0.36, -0.12, 6), color: 0x7a8088 });
    parts.push({ geometry: cyl(0.08, 0.08, 0.7, -0.45, 0.7, 0, 6), color: BRONZE });
  }
  return mergeParts(parts);
}

function buildScoutHound(detail: MeshDetail): THREE.BufferGeometry {
  const parts = infantryBody(detail, { tunic: 0x3f6b3a, armor: 0x5a6b4a, helm: "hood", height: 1.16 });
  parts.push({ geometry: cyl(0.025, 0.03, 1.15, 0.3, 0.75, 0.04, 5), color: WOOD });
  parts.push({ geometry: box(0.42, 0.18, 0.16, 0.55, 0.22, 0.28), color: 0x8a6a3a });
  parts.push({ geometry: box(0.16, 0.14, 0.12, 0.78, 0.28, 0.28), color: 0x8a6a3a });
  parts.push({ geometry: cyl(0.035, 0.04, 0.16, 0.42, 0.1, 0.22, 4), color: HOOF });
  parts.push({ geometry: cyl(0.035, 0.04, 0.16, 0.68, 0.1, 0.22, 4), color: HOOF });
  if (detail === "close") {
    parts.push({ geometry: cone(0.05, 0.1, 0.86, 0.36, 0.28, 4), color: 0x8a6a3a });
    parts.push({ geometry: box(0.18, 0.06, 0.22, 0, 0.5, 0.14), color: 0x3f6b3a, team: true });
  }
  return mergeParts(parts);
}

function buildOracle(detail: MeshDetail): THREE.BufferGeometry {
  const parts = infantryBody(detail, { tunic: 0xa34b32, armor: LINEN, helm: "hood", height: 1.28, cape: true });
  parts.push({ geometry: cyl(0.025, 0.03, 1.3, 0.3, 0.82, 0.04, 5), color: WOOD });
  parts.push({ geometry: sphere(0.09, 0.3, 1.5, 0.04, segs(detail, 7, 5)), color: 0xe5b432 });
  parts.push({ geometry: box(0.22, 0.28, 0.08, 0.0, 0.72, 0.16), color: 0xa34b32, team: true });
  if (detail === "close") {
    parts.push({ geometry: torus(0.12, 0.02, 0.3, 1.5, 0.04, 6, 10), color: BRONZE });
  }
  return mergeParts(parts);
}

function boat(detail: MeshDetail, length: number, ram: boolean, tower: boolean): THREE.BufferGeometry {
  const parts: MeshPart[] = [
    { geometry: box(length, 0.24, length * 0.34, 0, 0.16, 0), color: WOOD },
    { geometry: box(length * (ram ? 0.72 : 0.62), 0.12, length * 0.24, 0, 0.33, 0), color: 0x8a5a32, team: true },
    { geometry: box(length * 0.4, 0.06, 0.05, 0, 0.27, length * 0.16), color: 0x8a3030, team: true },
    { geometry: box(length * 0.2, 0.22, length * 0.18, -length * 0.28, 0.48, 0), color: LINEN },
  ];
  if (ram) {
    parts.push({ geometry: cone(0.1, 0.38, length * 0.52, 0.16, 0, 6), color: BRONZE });
  }
  if (tower) {
    parts.push({ geometry: box(0.32, 0.45, 0.28, length * 0.12, 0.62, 0), color: 0x6b4423 });
    parts.push({ geometry: box(0.36, 0.08, 0.32, length * 0.12, 0.88, 0), color: 0x8a3030, team: true });
  }
  if (detail === "close") {
    const oars = ram ? 4 : 2;
    for (let i = 0; i < oars; i++) {
      const x = -length * 0.25 + i * 0.28;
      parts.push({ geometry: box(0.04, 0.04, 0.55, x, 0.22, 0.38), color: WOOD });
      parts.push({ geometry: box(0.04, 0.04, 0.55, x, 0.22, -0.38), color: WOOD });
    }
  }
  return mergeParts(parts);
}

function buildLegionary(detail: MeshDetail): THREE.BufferGeometry {
  const parts = infantryBody(detail, { tunic: 0x8a3030, armor: IRON, helm: "crest", bulk: 0.32, cape: true });
  parts.push({ geometry: box(0.08, 0.62, 0.42, -0.38, 0.7, 0.08), color: 0x8a3030, team: true });
  parts.push({ geometry: box(0.04, 0.5, 0.32, -0.34, 0.7, 0.08), color: BRONZE });
  parts.push({ geometry: box(0.05, 0.42, 0.08, 0.38, 0.62, 0.06), color: IRON });
  if (detail === "close") {
    parts.push({ geometry: box(0.28, 0.08, 0.08, 0.38, 0.82, 0.06), color: BRONZE });
    parts.push({ geometry: box(0.22, 0.18, 0.1, 0.12, 0.42, -0.16), color: LEATHER });
  }
  return mergeParts(parts);
}

function buildCataphract(detail: MeshDetail): THREE.BufferGeometry {
  const parts = [...horse(detail, true), ...rider(detail, 0x6e7f9a, IRON, "crest")];
  parts.push({ geometry: cyl(0.03, 0.03, 1.85, 0.28, 1.15, 0.1, 5), color: WOOD });
  parts.push({ geometry: cone(0.05, 0.22, 0.28, 2.12, 0.1, 5), color: IRON });
  parts.push({ geometry: box(0.06, 0.4, 0.28, -0.22, 1.15, 0.12), color: 0x6e7f9a, team: true });
  return mergeParts(parts);
}

function buildRam(detail: MeshDetail): THREE.BufferGeometry {
  const parts: MeshPart[] = [
    { geometry: box(1.9, 0.22, 0.95, 0, 0.28, 0), color: WOOD },
    { geometry: box(1.7, 0.7, 0.85, 0, 0.72, 0), color: 0x5a3a22 },
    { geometry: box(1.8, 0.28, 0.95, 0, 1.12, 0), color: 0x8a3030, team: true },
    { geometry: box(1.55, 0.5, 0.1, 0, 0.72, 0.44), color: 0x8a3030, team: true },
    { geometry: box(1.55, 0.5, 0.1, 0, 0.72, -0.44), color: 0x8a3030, team: true },
    { geometry: box(0.35, 0.4, 0.08, 0.7, 0.85, 0), color: 0x8a3030, team: true },
    { geometry: cyl(0.12, 0.14, 1.5, 0.15, 0.55, 0, 7), color: WOOD },
    { geometry: cone(0.16, 0.32, 0.95, 0.55, 0, 6), color: IRON },
    { geometry: cyl(0.2, 0.2, 0.1, -0.6, 0.16, 0.46, 8), color: HOOF },
    { geometry: cyl(0.2, 0.2, 0.1, 0.55, 0.16, 0.46, 8), color: HOOF },
    { geometry: cyl(0.2, 0.2, 0.1, -0.6, 0.16, -0.46, 8), color: HOOF },
    { geometry: cyl(0.2, 0.2, 0.1, 0.55, 0.16, -0.46, 8), color: HOOF },
  ];
  if (detail === "close") {
    parts.push({ geometry: box(0.08, 0.5, 0.7, -0.7, 0.7, 0), color: IRON });
    parts.push({ geometry: box(1.5, 0.06, 0.06, 0, 0.95, 0.4), color: BRONZE });
  }
  return mergeParts(parts);
}

function buildGreatsword(detail: MeshDetail): THREE.BufferGeometry {
  const parts = infantryBody(detail, { tunic: 0x3a4a6a, armor: IRON, helm: "kettle", bulk: 0.34, height: 1.24 });
  parts.push({ geometry: box(0.07, 1.15, 0.16, 0.22, 0.95, 0.08), color: IRON });
  parts.push({ geometry: box(0.22, 0.28, 0.08, -0.22, 0.7, 0.14), color: 0x3a4a6a, team: true });
  parts.push({ geometry: box(0.28, 0.06, 0.08, 0.22, 0.42, 0.08), color: BRONZE });
  if (detail === "close") {
    parts.push({ geometry: box(0.22, 0.28, 0.08, -0.28, 0.72, 0.1), color: 0x3a4a6a, team: true });
    parts.push({ geometry: box(0.18, 0.08, 0.22, 0, 0.5, 0), color: BRONZE });
  }
  return mergeParts(parts);
}

function buildCrossbow(detail: MeshDetail): THREE.BufferGeometry {
  const parts = infantryBody(detail, { tunic: 0x5a4030, armor: 0x6d7c78, helm: "kettle" });
  parts.push({ geometry: box(0.08, 0.08, 0.7, 0.28, 0.78, 0.22), color: WOOD });
  parts.push({ geometry: box(0.55, 0.05, 0.05, 0.28, 0.8, 0.48), color: IRON });
  parts.push({ geometry: box(0.1, 0.78, 0.48, -0.36, 0.62, 0.1), color: 0x8a5a32, team: true });
  parts.push({ geometry: box(0.2, 0.22, 0.08, 0.05, 0.7, 0.16), color: 0x5a4030, team: true });
  if (detail === "close") {
    parts.push({ geometry: box(0.12, 0.22, 0.1, -0.18, 0.55, -0.14), color: LEATHER });
  }
  return mergeParts(parts);
}

function buildLancer(detail: MeshDetail): THREE.BufferGeometry {
  const parts = [...horse(detail, true), ...rider(detail, 0x3a4a6a, IRON, "kettle")];
  parts.push({ geometry: cyl(0.028, 0.028, 2.05, 0.3, 1.2, 0.08, 5), color: WOOD });
  parts.push({ geometry: cone(0.045, 0.24, 0.3, 2.28, 0.08, 5), color: IRON });
  parts.push({ geometry: box(0.08, 0.55, 0.38, -0.24, 1.18, 0.1), color: 0x3a4a6a, team: true });
  parts.push({ geometry: box(0.28, 0.22, 0.08, 0.08, 1.22, 0.16), color: 0x3a4a6a, team: true });
  if (detail === "close") {
    parts.push({ geometry: cone(0.12, 0.18, 0, 1.7, 0, 5), color: IRON });
  }
  return mergeParts(parts);
}

function buildTrebuchet(detail: MeshDetail): THREE.BufferGeometry {
  const parts: MeshPart[] = [
    { geometry: box(1.7, 0.16, 0.9, 0, 0.18, 0), color: WOOD },
    { geometry: box(0.12, 1.55, 0.12, -0.35, 0.95, 0.28), color: WOOD },
    { geometry: box(0.12, 1.55, 0.12, -0.35, 0.95, -0.28), color: WOOD },
    { geometry: box(0.12, 1.55, 0.12, 0.15, 0.95, 0.28), color: WOOD },
    { geometry: box(0.12, 1.55, 0.12, 0.15, 0.95, -0.28), color: WOOD },
    { geometry: box(1.7, 0.08, 0.08, 0.15, 1.7, 0), color: 0x8a5a32 },
    { geometry: box(0.38, 0.42, 0.32, -0.55, 1.35, 0), color: 0x5a4a3a },
    { geometry: box(0.18, 0.18, 0.18, 0.95, 1.55, 0), color: LEATHER },
    { geometry: box(1.4, 0.32, 0.88, 0, 0.4, 0), color: 0x8a3030, team: true },
    { geometry: box(0.12, 1.05, 0.72, -0.78, 1.05, 0), color: 0x8a3030, team: true },
    { geometry: box(0.12, 1.05, 0.72, 0.78, 1.05, 0), color: 0x8a3030, team: true },
    { geometry: box(1.35, 0.85, 0.08, 0, 0.9, 0.46), color: 0x8a3030, team: true },
    { geometry: cyl(0.18, 0.18, 0.1, -0.55, 0.14, 0.42, 8), color: HOOF },
    { geometry: cyl(0.18, 0.18, 0.1, 0.55, 0.14, 0.42, 8), color: HOOF },
    { geometry: cyl(0.18, 0.18, 0.1, -0.55, 0.14, -0.42, 8), color: HOOF },
    { geometry: cyl(0.18, 0.18, 0.1, 0.55, 0.14, -0.42, 8), color: HOOF },
  ];
  if (detail === "close") {
    parts.push({ geometry: sphere(0.1, 0.95, 1.35, 0, 6), color: 0x8e949e });
    parts.push({ geometry: box(0.08, 0.7, 0.08, -0.1, 1.2, 0), color: WOOD });
  }
  return mergeParts(parts);
}

function buildProphet(detail: MeshDetail): THREE.BufferGeometry {
  const parts = infantryBody(detail, { tunic: 0x6a5a4a, armor: 0x8a7a62, helm: "hood", height: 1.32, cape: true, bulk: 0.3 });
  parts.push({ geometry: cyl(0.028, 0.032, 1.4, 0.32, 0.88, 0.04, 5), color: WOOD });
  parts.push({ geometry: cone(0.1, 0.22, 0.32, 1.62, 0.04, 6), color: 0xc45a22 });
  return mergeParts(parts);
}

function buildHeroA4(detail: MeshDetail): THREE.BufferGeometry {
  const parts = infantryBody(detail, {
    tunic: 0x8a3030,
    armor: BRONZE,
    helm: "crest",
    bulk: 0.34,
    height: 1.38,
    cape: true,
  });
  parts.push({ geometry: box(0.08, 0.85, 0.2, 0.4, 0.9, 0.06), color: IRON });
  parts.push({ geometry: box(0.38, 0.08, 0.08, 0.4, 1.22, 0.06), color: 0xd4a054, team: true });
  parts.push({ geometry: box(0.24, 0.28, 0.08, 0.0, 0.78, 0.16), color: 0x8a3030, team: true });
  parts.push({ geometry: box(0.07, 0.7, 0.16, -0.38, 0.85, 0.04), color: IRON });
  if (detail === "close") {
    parts.push({ geometry: torus(0.16, 0.025, 0, 1.52, 0, 6, 10), color: 0xd4a054 });
  }
  return mergeParts(parts);
}

function buildHeroA5(detail: MeshDetail): THREE.BufferGeometry {
  const parts = [...horse(detail, true), ...rider(detail, 0x8a3030, BRONZE, "crest")];
  parts.push({ geometry: cyl(0.03, 0.03, 1.7, -0.18, 1.45, -0.12, 5), color: WOOD });
  parts.push({ geometry: box(0.42, 0.28, 0.04, 0.02, 2.15, -0.12), color: 0x8a3030, team: true });
  parts.push({ geometry: box(0.08, 0.7, 0.18, 0.38, 1.15, 0.06), color: IRON });
  return mergeParts(parts);
}

function buildHeroA6(detail: MeshDetail): THREE.BufferGeometry {
  const parts = [...horse(detail, true), ...rider(detail, 0x3a4a6a, IRON, "kettle")];
  parts.push({ geometry: cyl(0.03, 0.03, 2.15, 0.32, 1.22, 0.08, 5), color: WOOD });
  parts.push({ geometry: cone(0.05, 0.28, 0.32, 2.35, 0.08, 5), color: IRON });
  parts.push({ geometry: box(0.08, 0.62, 0.4, -0.26, 1.2, 0.1), color: 0xd4a054, team: true });
  parts.push({ geometry: box(0.28, 0.22, 0.08, 0.08, 1.24, 0.16), color: 0x3a4a6a, team: true });
  if (detail === "close") {
    parts.push({ geometry: box(0.5, 0.08, 0.5, 0, 0.86, 0), color: BRONZE });
  }
  return mergeParts(parts);
}

function buildVeiledBlade(detail: MeshDetail): THREE.BufferGeometry {
  const parts = infantryBody(detail, {
    tunic: 0x2a2430,
    armor: 0x3a3040,
    helm: "hood",
    height: 1.14,
    bulk: 0.24,
    cape: true,
  });
  parts.push({ geometry: box(0.18, 0.08, 0.04, 0, 1.02, 0.12), color: 0x1a1418 });
  parts.push({ geometry: box(0.08, 0.22, 0.04, 0.0, 0.72, 0.16), color: 0x3a3040 });
  parts.push({ geometry: box(0.04, 0.38, 0.06, 0.28, 0.62, 0.08), color: IRON });
  parts.push({ geometry: box(0.04, 0.32, 0.06, -0.26, 0.58, 0.06), color: IRON });
  if (detail === "close") {
    parts.push({ geometry: box(0.16, 0.04, 0.12, 0, 0.5, 0.12), color: 0x2a2430, team: true });
    parts.push({ geometry: box(0.1, 0.18, 0.04, 0.22, 0.7, 0.12), color: 0x3a3040 });
  }
  return mergeParts(parts);
}

function buildSellswordPike(detail: MeshDetail): THREE.BufferGeometry {
  const parts = infantryBody(detail, { tunic: 0x7a6848, armor: LEATHER, helm: "kettle", bulk: 0.3 });
  parts.push({ geometry: cyl(0.025, 0.025, 1.85, 0.26, 1.05, 0.06, 5), color: WOOD });
  parts.push({ geometry: cone(0.05, 0.2, 0.26, 2.02, 0.06, 5), color: IRON });
  parts.push({ geometry: box(0.2, 0.28, 0.1, -0.28, 0.7, 0.1), color: 0x7a6848, team: true });
  parts.push({ geometry: box(0.22, 0.2, 0.08, 0.02, 0.68, 0.16), color: 0x7a6848, team: true });
  return mergeParts(parts);
}

function buildDesertRaider(detail: MeshDetail): THREE.BufferGeometry {
  const parts = [...horse(detail, false), ...rider(detail, 0xb08958, 0x8a5a32, "kettle")];
  parts.push({ geometry: box(0.05, 0.55, 0.08, 0.28, 1.15, 0.08), color: IRON });
  parts.push({ geometry: box(0.22, 0.08, 0.04, 0.28, 1.4, 0.08), color: BRONZE });
  parts.push({ geometry: box(0.28, 0.22, 0.08, -0.1, 1.2, 0.14), color: 0xb08958, team: true });
  return mergeParts(parts);
}

function fallbackInfantry(detail: MeshDetail): THREE.BufferGeometry {
  return mergeParts(infantryBody(detail, { tunic: 0x6b3a22, armor: 0x8a7a62, helm: "kettle" }));
}

export function buildEra2UnitGeometry(unitId: string, detail: MeshDetail): THREE.BufferGeometry {
  switch (unitId) {
    case "alloy_phalanx":
      return buildPhalanx(detail);
    case "composite_bow":
      return buildCompositeBow(detail);
    case "horse_archer":
      return buildHorseArcher(detail);
    case "torsion_catapult":
      return buildCatapult(detail);
    case "scout_hound":
      return buildScoutHound(detail);
    case "temple_oracle":
      return buildOracle(detail);
    case "fishing_boat":
      return boat(detail, 1.7, false, false);
    case "troop_galley":
      return boat(detail, 2.15, true, false);
    case "legionary":
      return buildLegionary(detail);
    case "cataphract":
      return buildCataphract(detail);
    case "battering_ram":
      return buildRam(detail);
    case "war_trireme":
      return boat(detail, 2.35, true, false);
    case "heavy_quadrireme":
      return boat(detail, 2.7, true, true);
    case "bastion_swordsman":
      return buildGreatsword(detail);
    case "heavy_crossbow":
      return buildCrossbow(detail);
    case "bastion_knight":
      return buildLancer(detail);
    case "trebuchet":
      return buildTrebuchet(detail);
    case "elder_prophet":
      return buildProphet(detail);
    case "hero_a4":
      return buildHeroA4(detail);
    case "hero_a5":
      return buildHeroA5(detail);
    case "hero_a6":
      return buildHeroA6(detail);
    case "merc_veiled_blade":
      return buildVeiledBlade(detail);
    case "merc_sellsword_pike":
      return buildSellswordPike(detail);
    case "merc_desert_raider":
      return buildDesertRaider(detail);
    default:
      return fallbackInfantry(detail);
  }
}

function impostorSize(unitId: string): { w: number; h: number; color: number } {
  if (
    unitId === "horse_archer" ||
    unitId === "cataphract" ||
    unitId === "bastion_knight" ||
    unitId === "hero_a5" ||
    unitId === "hero_a6" ||
    unitId === "merc_desert_raider"
  ) {
    return { w: 1.25, h: 1.45, color: 0x6a4a32 };
  }
  if (
    unitId === "torsion_catapult" ||
    unitId === "trebuchet" ||
    unitId === "battering_ram"
  ) {
    return { w: 1.8, h: 1.5, color: WOOD };
  }
  if (
    unitId === "fishing_boat" ||
    unitId === "troop_galley" ||
    unitId === "war_trireme" ||
    unitId === "heavy_quadrireme"
  ) {
    return { w: 2.2, h: 0.85, color: WOOD };
  }
  if (unitId.startsWith("hero_")) return { w: 1.0, h: 1.55, color: 0x8a3030 };
  if (unitId === "merc_veiled_blade") return { w: 0.7, h: 1.2, color: 0x2a2430 };
  return { w: 0.8, h: 1.3, color: 0x6b3a22 };
}

export function buildEra2UnitMesh(unitId: string): MeshKit {
  const size = impostorSize(unitId);
  return kitFromBuilders(
    buildEra2UnitGeometry(unitId, "close"),
    buildEra2UnitGeometry(unitId, "combat"),
    size.w,
    size.h,
    size.color,
  );
}

export const ERA2_UNIT_MESH_IDS: readonly string[] = [
  "alloy_phalanx",
  "composite_bow",
  "horse_archer",
  "torsion_catapult",
  "scout_hound",
  "temple_oracle",
  "fishing_boat",
  "troop_galley",
  "legionary",
  "cataphract",
  "battering_ram",
  "war_trireme",
  "heavy_quadrireme",
  "bastion_swordsman",
  "heavy_crossbow",
  "bastion_knight",
  "trebuchet",
  "elder_prophet",
  "hero_a4",
  "hero_a5",
  "hero_a6",
  "merc_veiled_blade",
  "merc_sellsword_pike",
  "merc_desert_raider",
];
