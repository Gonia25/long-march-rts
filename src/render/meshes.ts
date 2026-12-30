/**
 * Procedural glTF-ready Age 1–3 meshes: readable silhouettes, vertex colors,
 * and a teamMask attribute covering ~18% of the silhouette.
 * Footprints and resource colors come from the render catalog (data JSON).
 */

import * as THREE from "three";
import { buildAge1BuildingKit, usesAge1BuildingVisual } from "./age1/index";
import { TEAM_COLOR_COVERAGE_TARGET } from "./teamColors";
import type { ArchitectureSetId, LodTier, RenderCatalog } from "./types";

export interface MeshKit {
  close: THREE.BufferGeometry;
  combat: THREE.BufferGeometry;
  strategic: THREE.BufferGeometry;
}

export interface ArchitecturePalette {
  wall: number;
  roof: number;
  trim: number;
  accent: number;
  ground: number;
}

const PALETTES: Record<ArchitectureSetId, ArchitecturePalette> = {
  "Hearth-Timber": { wall: 0x8a5a32, roof: 0x6b3a22, trim: 0xc4a574, accent: 0x3f6b3a, ground: 0x5a4632 },
  "Ashlar-Imperial": { wall: 0xcbb892, roof: 0xa34b32, trim: 0xd4b15a, accent: 0x6e7f9a, ground: 0x8a7a62 },
  "Steppe-Nomad": { wall: 0xb08958, roof: 0x7a4a2a, trim: 0xe0c48a, accent: 0x8a3030, ground: 0x7a6848 },
  "Maritime-Brass": { wall: 0x6d7c78, roof: 0x2f5f6e, trim: 0xc4a05a, accent: 0x3d8a8a, ground: 0x4a5a58 },
  "Obsidian-Industrial": { wall: 0x3a3a40, roof: 0x2a2428, trim: 0x8a8f99, accent: 0xb85a32, ground: 0x2e2c30 },
  "Luminous-Cyber": { wall: 0xd8e4ea, roof: 0x3a6d88, trim: 0x7ad0e0, accent: 0x4ad0c8, ground: 0x6a7c84 },
};

export function architecturePalette(set: ArchitectureSetId): ArchitecturePalette {
  return PALETTES[set];
}

function hexToRgb(hex: number): [number, number, number] {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

function parseHexColor(hex: string): number {
  const raw = hex.startsWith("#") ? hex.slice(1) : hex;
  return Number.parseInt(raw, 16);
}

interface Part {
  geometry: THREE.BufferGeometry;
  color: number;
  team?: boolean;
}

function paintGeometry(geometry: THREE.BufferGeometry, color: number, team: boolean): THREE.BufferGeometry {
  const geo = geometry.index !== null ? geometry.toNonIndexed() : geometry;
  const count = geo.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  const masks = new Float32Array(count);
  const [r, g, b] = hexToRgb(color);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
    masks[i] = team ? 1 : 0;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("teamMask", new THREE.BufferAttribute(masks, 1));
  if (geo.getAttribute("normal") === undefined) geo.computeVertexNormals();
  if (geo.getAttribute("uv") === undefined) {
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  return geo;
}

function mergeParts(parts: Part[]): THREE.BufferGeometry {
  const painted = parts.map((part) => paintGeometry(part.geometry, part.color, part.team === true));
  let vertexCount = 0;
  for (const geo of painted) vertexCount += geo.getAttribute("position").count;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const masks = new Float32Array(vertexCount);
  let offset = 0;
  for (const geo of painted) {
    const pos = geo.getAttribute("position");
    const nrm = geo.getAttribute("normal");
    const col = geo.getAttribute("color");
    const uv = geo.getAttribute("uv");
    const mask = geo.getAttribute("teamMask");
    for (let i = 0; i < pos.count; i++) {
      const v = offset + i;
      positions[v * 3] = pos.getX(i);
      positions[v * 3 + 1] = pos.getY(i);
      positions[v * 3 + 2] = pos.getZ(i);
      normals[v * 3] = nrm.getX(i);
      normals[v * 3 + 1] = nrm.getY(i);
      normals[v * 3 + 2] = nrm.getZ(i);
      colors[v * 3] = col.getX(i);
      colors[v * 3 + 1] = col.getY(i);
      colors[v * 3 + 2] = col.getZ(i);
      uvs[v * 2] = uv.getX(i);
      uvs[v * 2 + 1] = uv.getY(i);
      masks[v] = mask.getX(i);
    }
    offset += pos.count;
    geo.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  merged.setAttribute("teamMask", new THREE.BufferAttribute(masks, 1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

function cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, seg = 8): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  return g;
}

function cone(r: number, h: number, x: number, y: number, z: number, seg = 7): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(x, y, z);
  return g;
}

function sphere(r: number, x: number, y: number, z: number, seg = 8): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2));
  g.translate(x, y, z);
  return g;
}

function simplify(geometry: THREE.BufferGeometry, tier: LodTier): THREE.BufferGeometry {
  if (tier === "close") return geometry;
  const cloned = geometry.clone();
  cloned.computeVertexNormals();
  return cloned;
}

function impostorQuad(width: number, height: number, color: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, height);
  g.translate(0, height * 0.5, 0);
  return paintGeometry(g, color, true);
}

function kitFromClose(close: THREE.BufferGeometry, impostorW: number, impostorH: number, color: number): MeshKit {
  return {
    close,
    combat: simplify(close, "combat"),
    strategic: impostorQuad(impostorW, impostorH, color),
  };
}

function humanoid(opts: {
  body: number;
  cloth: number;
  skin?: number;
  height?: number;
  bulk?: number;
  weapon?: "club" | "sling" | "spear" | "bow" | "axe" | "staff" | "hero";
}): THREE.BufferGeometry {
  const h = opts.height ?? 1.15;
  const bulk = opts.bulk ?? 0.28;
  const skin = opts.skin ?? 0xc4a07a;
  const parts: Part[] = [
    { geometry: cyl(bulk * 0.55, bulk * 0.7, h * 0.42, 0, h * 0.28, 0, 7), color: opts.cloth, team: true },
    { geometry: cyl(bulk * 0.5, bulk * 0.55, h * 0.28, 0, h * 0.62, 0, 7), color: opts.body },
    { geometry: sphere(bulk * 0.42, 0, h * 0.88, 0, 7), color: skin },
    { geometry: box(bulk * 0.22, h * 0.32, bulk * 0.22, -bulk * 0.55, h * 0.55, 0), color: skin },
    { geometry: box(bulk * 0.22, h * 0.32, bulk * 0.22, bulk * 0.55, h * 0.55, 0), color: skin },
  ];
  if (opts.weapon === "club") {
    parts.push({ geometry: cyl(0.05, 0.07, 0.7, 0.38, 0.7, 0.1, 6), color: 0x6b4423 });
    parts.push({ geometry: sphere(0.12, 0.38, 1.05, 0.1, 6), color: 0x5a3a22 });
  } else if (opts.weapon === "sling") {
    parts.push({ geometry: box(0.04, 0.04, 0.45, 0.32, 0.72, 0.18), color: 0x8a6a3a });
    parts.push({ geometry: sphere(0.07, 0.32, 0.7, 0.4, 6), color: 0x8e949e });
  } else if (opts.weapon === "spear") {
    parts.push({ geometry: cyl(0.03, 0.03, 1.35, 0.34, 0.85, 0.05, 5), color: 0x7a5230 });
    parts.push({ geometry: cone(0.06, 0.18, 0.34, 1.55, 0.05, 5), color: 0x8e949e });
  } else if (opts.weapon === "bow") {
    parts.push({ geometry: cyl(0.03, 0.03, 0.85, 0.34, 0.8, 0.08, 5), color: 0x6b4423 });
  } else if (opts.weapon === "axe") {
    parts.push({ geometry: cyl(0.035, 0.035, 0.8, 0.36, 0.75, 0.06, 5), color: 0x6b4423 });
    parts.push({ geometry: box(0.22, 0.16, 0.05, 0.46, 1.1, 0.06), color: 0xd46a34 });
  } else if (opts.weapon === "staff") {
    parts.push({ geometry: cyl(0.03, 0.035, 1.25, 0.32, 0.8, 0.04, 5), color: 0x7a5230 });
    parts.push({ geometry: sphere(0.08, 0.32, 1.45, 0.04, 6), color: 0xe5b432 });
  } else if (opts.weapon === "hero") {
    parts.push({ geometry: box(0.08, 0.9, 0.22, 0.42, 0.85, 0.05), color: 0x8e949e });
    parts.push({ geometry: box(0.42, 0.08, 0.08, 0.42, 1.15, 0.05), color: 0xd4a054, team: true });
  }
  return mergeParts(parts);
}

function cartMesh(copper: boolean): THREE.BufferGeometry {
  const wood = 0x7a5230;
  const metal = copper ? 0xd46a34 : 0x8e949e;
  return mergeParts([
    { geometry: box(1.5, 0.28, 0.9, 0, 0.42, 0), color: wood },
    { geometry: box(1.35, 0.35, 0.75, 0.05, 0.72, 0), color: wood, team: true },
    { geometry: cyl(0.22, 0.22, 0.12, -0.45, 0.22, 0.48, 8), color: 0x3a2a1c },
    { geometry: cyl(0.22, 0.22, 0.12, 0.45, 0.22, 0.48, 8), color: 0x3a2a1c },
    { geometry: cyl(0.22, 0.22, 0.12, -0.45, 0.22, -0.48, 8), color: 0x3a2a1c },
    { geometry: cyl(0.22, 0.22, 0.12, 0.45, 0.22, -0.48, 8), color: 0x3a2a1c },
    { geometry: cone(0.08, 0.35, 0.7, 0.85, 0.2, 5), color: metal },
    { geometry: cone(0.08, 0.35, 0.7, 0.85, -0.2, 5), color: metal },
    { geometry: cone(0.08, 0.35, 0.7, 0.85, 0, 5), color: metal },
  ]);
}

function boatMesh(length: number, cabin: boolean): THREE.BufferGeometry {
  const parts: Part[] = [
    { geometry: box(length, 0.22, length * 0.38, 0, 0.16, 0), color: 0x6b4423 },
    { geometry: box(length * 0.7, 0.12, length * 0.28, 0, 0.32, 0), color: 0x8a5a32, team: true },
  ];
  if (cabin) parts.push({ geometry: box(length * 0.28, 0.28, length * 0.22, -length * 0.15, 0.5, 0), color: 0xc4a574 });
  return mergeParts(parts);
}

function horseRider(): THREE.BufferGeometry {
  return mergeParts([
    { geometry: box(0.95, 0.38, 0.38, 0, 0.55, 0), color: 0x6b4423 },
    { geometry: box(0.28, 0.32, 0.22, 0.48, 0.72, 0), color: 0x6b4423 },
    { geometry: cyl(0.07, 0.08, 0.4, -0.28, 0.22, 0.12, 5), color: 0x3a2a1c },
    { geometry: cyl(0.07, 0.08, 0.4, 0.28, 0.22, 0.12, 5), color: 0x3a2a1c },
    { geometry: cyl(0.07, 0.08, 0.4, -0.28, 0.22, -0.12, 5), color: 0x3a2a1c },
    { geometry: cyl(0.07, 0.08, 0.4, 0.28, 0.22, -0.12, 5), color: 0x3a2a1c },
    { geometry: cyl(0.16, 0.18, 0.4, 0, 0.95, 0, 6), color: 0x3f6b3a, team: true },
    { geometry: sphere(0.14, 0, 1.22, 0, 6), color: 0xc4a07a },
  ]);
}

export function buildUnitMesh(unitId: string): MeshKit {
  switch (unitId) {
    case "civilian":
      return kitFromClose(humanoid({ body: 0xc4b19a, cloth: 0x7a8a4a }), 0.7, 1.2, 0x7a8a4a);
    case "clubman":
      return kitFromClose(humanoid({ body: 0x8a5a32, cloth: 0x6b3a22, bulk: 0.32, weapon: "club" }), 0.8, 1.25, 0x6b3a22);
    case "copper_axeman":
      return kitFromClose(humanoid({ body: 0x8a5a32, cloth: 0x5a4030, bulk: 0.34, weapon: "axe" }), 0.85, 1.3, 0x5a4030);
    case "rock_slinger":
      return kitFromClose(humanoid({ body: 0xb08958, cloth: 0x6d7c78, weapon: "sling" }), 0.7, 1.2, 0x6d7c78);
    case "shortbowman":
      return kitFromClose(humanoid({ body: 0x7a8a4a, cloth: 0x3f6b3a, weapon: "bow" }), 0.7, 1.2, 0x3f6b3a);
    case "flint_spearman":
      return kitFromClose(humanoid({ body: 0x8a7a62, cloth: 0x6e7f9a, weapon: "spear" }), 0.75, 1.45, 0x6e7f9a);
    case "trail_scout":
      return kitFromClose(humanoid({ body: 0x5a6b4a, cloth: 0x3f6b3a, height: 1.2, weapon: "staff" }), 0.7, 1.25, 0x3f6b3a);
    case "hearth_shaman":
      return kitFromClose(humanoid({ body: 0xc4a574, cloth: 0xa34b32, height: 1.25, weapon: "staff" }), 0.75, 1.3, 0xa34b32);
    case "storm_caller":
      return kitFromClose(humanoid({ body: 0x6e7f9a, cloth: 0x3a4a6a, height: 1.35, bulk: 0.32, weapon: "staff" }), 0.85, 1.45, 0x3a4a6a);
    case "spiked_ram_cart":
      return kitFromClose(cartMesh(false), 1.6, 1.1, 0x7a5230);
    case "copper_war_cart":
      return kitFromClose(cartMesh(true), 1.7, 1.15, 0xd46a34);
    case "fishing_raft":
      return kitFromClose(boatMesh(1.4, false), 1.5, 0.6, 0x6b4423);
    case "log_ferry":
      return kitFromClose(boatMesh(1.8, true), 1.9, 0.8, 0x6b4423);
    case "river_galley":
      return kitFromClose(boatMesh(2.2, true), 2.3, 0.9, 0xd46a34);
    case "scout_rider":
      return kitFromClose(horseRider(), 1.2, 1.3, 0x3f6b3a);
    case "hero_a1":
    case "hero_a2":
    case "hero_a3":
      return kitFromClose(
        humanoid({ body: 0xd4a054, cloth: 0x8a3030, height: 1.4, bulk: 0.36, weapon: "hero" }),
        0.95,
        1.5,
        0x8a3030,
      );
    default:
      return kitFromClose(humanoid({ body: 0x8a7a62, cloth: 0x6b3a22 }), 0.7, 1.2, 0x6b3a22);
  }
}

function roofFor(set: ArchitectureSetId, w: number, d: number, y: number, palette: ArchitecturePalette): Part[] {
  if (set === "Steppe-Nomad") {
    return [{ geometry: cone(Math.max(w, d) * 0.62, 0.7, 0, y + 0.35, 0, 6), color: palette.roof }];
  }
  if (set === "Ashlar-Imperial") {
    return [
      { geometry: box(w * 1.08, 0.18, d * 1.08, 0, y + 0.1, 0), color: palette.roof },
      { geometry: box(w * 0.35, 0.35, d * 0.35, 0, y + 0.35, 0), color: palette.trim },
    ];
  }
  if (set === "Maritime-Brass") {
    return [
      { geometry: box(w * 1.05, 0.12, d * 1.05, 0, y + 0.08, 0), color: palette.roof },
      { geometry: cyl(0.08, 0.08, 0.7, w * 0.3, y + 0.45, d * 0.3, 6), color: palette.trim },
    ];
  }
  if (set === "Obsidian-Industrial") {
    return [
      { geometry: box(w * 1.02, 0.22, d * 1.02, 0, y + 0.12, 0), color: palette.roof },
      { geometry: box(0.18, 0.55, 0.18, w * 0.28, y + 0.45, 0), color: palette.accent },
    ];
  }
  if (set === "Luminous-Cyber") {
    return [
      { geometry: box(w * 1.04, 0.1, d * 1.04, 0, y + 0.08, 0), color: palette.roof },
      { geometry: box(w * 0.5, 0.08, 0.08, 0, y + 0.2, d * 0.4), color: palette.accent },
    ];
  }
  return [
    { geometry: cone(Math.max(w, d) * 0.72, 0.85, 0, y + 0.42, 0, 4), color: palette.roof },
    { geometry: box(w * 0.2, 0.35, 0.08, 0, y * 0.45, d * 0.5), color: palette.trim, team: true },
  ];
}

export function buildBuildingMesh(
  buildingId: string,
  footprintW: number,
  footprintH: number,
  architecture: ArchitectureSetId,
): MeshKit {
  if (usesAge1BuildingVisual(buildingId, architecture)) {
    return buildAge1BuildingKit(buildingId, footprintW, footprintH, "complete");
  }
  const palette = architecturePalette(architecture);
  const w = footprintW * 0.92;
  const d = footprintH * 0.92;
  const wallH = buildingId === "home_base" ? 1.8 : buildingId === "watchtower" ? 2.4 : buildingId === "stone_wall" ? 0.9 : 1.25;
  const parts: Part[] = [
    { geometry: box(w, 0.12, d, 0, 0.06, 0), color: palette.ground },
    { geometry: box(w * 0.92, wallH, d * 0.92, 0, wallH * 0.5 + 0.1, 0), color: palette.wall },
    { geometry: box(w * 0.28, wallH * 0.45, 0.08, 0, wallH * 0.35, d * 0.46), color: palette.trim, team: true },
  ];
  parts.push(...roofFor(architecture, w, d, wallH + 0.1, palette));

  if (buildingId === "home_base") {
    parts.push({ geometry: cyl(0.28, 0.32, 0.18, 0, 0.22, 0, 8), color: 0xc45a22 });
    parts.push({ geometry: cone(0.22, 0.45, 0, 0.55, 0, 6), color: 0xe07030 });
  } else if (buildingId === "war_camp") {
    parts.push({ geometry: cone(0.55, 0.9, -w * 0.2, 0.7, 0, 6), color: palette.accent });
    parts.push({ geometry: cone(0.45, 0.75, w * 0.22, 0.62, 0.1, 6), color: palette.roof });
  } else if (buildingId === "sling_grounds") {
    parts.push({ geometry: cyl(0.06, 0.06, 1.1, -w * 0.3, 0.7, d * 0.3, 5), color: palette.trim });
    parts.push({ geometry: cyl(0.06, 0.06, 1.1, w * 0.3, 0.7, d * 0.3, 5), color: palette.trim });
    parts.push({ geometry: box(w * 0.7, 0.06, 0.06, 0, 1.2, d * 0.3), color: palette.accent });
  } else if (buildingId === "cartwright_pit") {
    parts.push({ geometry: box(w * 0.5, 0.2, d * 0.5, 0, 0.2, 0), color: 0x3a2a1c });
    parts.push({ geometry: cyl(0.18, 0.18, 0.1, 0.3, 0.4, 0.2, 8), color: 0x8e949e });
  } else if (buildingId === "timber_yard") {
    parts.push({ geometry: cyl(0.12, 0.12, 0.9, -0.3, 0.35, 0.2, 6), color: 0x7a5230 });
    parts.push({ geometry: cyl(0.12, 0.12, 0.9, 0.1, 0.35, 0.25, 6), color: 0x6b4423 });
    parts.push({ geometry: box(0.8, 0.12, 0.35, 0, 0.7, -0.2), color: 0x8a5a32 });
  } else if (buildingId === "granary_silo" || buildingId === "farm_plot") {
    parts.push({ geometry: cyl(w * 0.28, w * 0.32, 1.1, 0, 0.7, 0, 8), color: palette.accent });
  } else if (buildingId === "water_well") {
    parts.push({ geometry: cyl(0.35, 0.38, 0.45, 0, 0.35, 0, 8), color: 0x8e949e });
    parts.push({ geometry: cyl(0.28, 0.28, 0.08, 0, 0.55, 0, 8), color: 0x2b7de9 });
  } else if (buildingId === "watchtower") {
    parts.push({ geometry: box(w * 0.7, 0.2, d * 0.7, 0, wallH + 0.2, 0), color: palette.trim, team: true });
  } else if (buildingId === "dockyard") {
    parts.push({ geometry: box(w * 1.1, 0.08, 0.4, 0, 0.12, d * 0.6), color: 0x6b4423 });
  } else if (buildingId === "sanctuary") {
    parts.push({ geometry: cone(0.2, 0.8, 0, wallH + 0.7, 0, 6), color: palette.accent });
  } else if (buildingId === "wall_gate") {
    parts.push({ geometry: box(w * 0.35, wallH * 0.7, d * 0.4, 0, wallH * 0.4, 0), color: 0x3a2a1c });
  }

  const close = mergeParts(parts);
  return kitFromClose(close, Math.max(w, 1.2), wallH + 1.1, palette.wall);
}

export function buildResourceMesh(resourceId: string, colorHex: string): MeshKit {
  const color = parseHexColor(colorHex);
  if (resourceId === "food") {
    return kitFromClose(
      mergeParts([
        { geometry: sphere(0.35, -0.25, 0.3, 0.1, 6), color: 0x3f6b3a },
        { geometry: sphere(0.28, 0.22, 0.26, -0.12, 6), color: 0x4a7a3a },
        { geometry: sphere(0.12, -0.2, 0.42, 0.18, 5), color },
        { geometry: sphere(0.1, 0.18, 0.38, -0.05, 5), color },
        { geometry: cone(0.18, 0.35, 0.3, 0.2, 0.25, 5), color: 0x8a5a32 },
      ]),
      1.1,
      0.8,
      color,
    );
  }
  if (resourceId === "water") {
    return kitFromClose(
      mergeParts([
        { geometry: cyl(0.42, 0.48, 0.06, 0, 0.03, 0, 10), color: 0x2a6a9a },
        { geometry: cyl(0.5, 0.54, 0.05, 0, 0.025, 0, 10), color: 0x6a7068 },
        { geometry: cone(0.04, 0.28, 0.22, 0.16, 0.1, 4), color: 0x3f7a38 },
        { geometry: cone(0.035, 0.22, -0.18, 0.14, -0.08, 4), color: 0x4a8a40 },
      ]),
      1.1,
      0.35,
      0x2a6a9a,
    );
  }
  if (resourceId === "wood") {
    return kitFromClose(
      mergeParts([
        { geometry: cyl(0.1, 0.14, 0.7, 0, 0.35, 0, 6), color: 0x6b4423 },
        { geometry: cone(0.55, 1.1, 0, 1.15, 0, 7), color: 0x2f6b3a },
        { geometry: cone(0.4, 0.8, 0.15, 1.45, -0.1, 6), color: 0x3f7a42 },
      ]),
      1.2,
      2.0,
      0x2f6b3a,
    );
  }
  if (resourceId === "stone") {
    return kitFromClose(
      mergeParts([
        { geometry: sphere(0.32, -0.16, 0.22, 0.06, 6), color: 0x8a8680 },
        { geometry: sphere(0.24, 0.26, 0.18, -0.1, 6), color: 0x7a8088 },
        { geometry: sphere(0.18, 0.04, 0.38, 0.12, 5), color: 0xa0a6ae },
      ]),
      1.2,
      0.7,
      0x8a8680,
    );
  }
  if (resourceId === "gold") {
    return kitFromClose(
      mergeParts([
        { geometry: sphere(0.3, 0, 0.18, 0, 6), color: 0x6a5a3a },
        { geometry: sphere(0.16, -0.12, 0.3, 0.06, 5), color },
        { geometry: sphere(0.12, 0.2, 0.26, -0.08, 5), color },
      ]),
      1.1,
      0.6,
      color,
    );
  }
  return kitFromClose(
    mergeParts([
      { geometry: sphere(0.28, 0, 0.16, 0, 6), color: 0x6a5a48 },
      { geometry: sphere(0.14, 0.12, 0.28, 0.04, 5), color },
      { geometry: sphere(0.11, -0.18, 0.26, -0.06, 5), color: 0x3f8a6a },
    ]),
    1.1,
    0.6,
    color,
  );
}

export function geometryTriangleCount(geometry: THREE.BufferGeometry): number {
  const index = geometry.getIndex();
  if (index !== null) return index.count / 3;
  return geometry.getAttribute("position").count / 3;
}

export function teamMaskCoverage(geometry: THREE.BufferGeometry): number {
  const mask = geometry.getAttribute("teamMask");
  if (mask === undefined) return 0;
  let painted = 0;
  for (let i = 0; i < mask.count; i++) {
    if (mask.getX(i) >= 0.5) painted += 1;
  }
  return mask.count === 0 ? 0 : painted / mask.count;
}

export function buildCatalogMeshes(catalog: RenderCatalog): {
  units: Map<string, MeshKit>;
  buildings: Map<string, MeshKit>;
  resources: Map<string, MeshKit>;
} {
  const units = new Map<string, MeshKit>();
  for (const unit of catalog.units) {
    if (unit.age <= 3) units.set(unit.id, buildUnitMesh(unit.id));
  }
  const buildings = new Map<string, MeshKit>();
  const architecture = catalog.architectureSets[0] ?? "Hearth-Timber";
  for (const building of catalog.buildings) {
    if (building.age <= 3) {
      buildings.set(
        `${building.id}::${architecture}`,
        buildBuildingMesh(building.id, building.footprintW, building.footprintH, architecture),
      );
    }
  }
  const resources = new Map<string, MeshKit>();
  for (const resource of catalog.resources) {
    resources.set(resource.id, buildResourceMesh(resource.id, resource.colorHex));
  }
  return { units, buildings, resources };
}

export function assertTeamCoverageNearTarget(geometry: THREE.BufferGeometry): boolean {
  const coverage = teamMaskCoverage(geometry);
  return coverage >= TEAM_COLOR_COVERAGE_TARGET - 0.08 && coverage <= TEAM_COLOR_COVERAGE_TARGET + 0.12;
}

export { PALETTES };
