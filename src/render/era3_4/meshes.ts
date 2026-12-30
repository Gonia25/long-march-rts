/**
 * Original procedural Era III–IV meshes: Empire Earth / AoE readability with
 * sharper mechanical definition. Close kits keep extra plates, barrels, and
 * team panels; combat kits drop small fittings; strategic kits are impostors.
 */

import type * as THREE from "three";
import type { UnitDef, BuildingDef, MercenaryDef } from "../../sim/data/schema";
import { architecturePalette, type MeshKit } from "../meshes";
import type { ArchitectureSetId } from "../types";
import {
  PALETTE,
  box,
  cone,
  cyl,
  kitFromLod,
  mergeParts,
  sphere,
  torus,
  type MeshPart,
} from "./geometry";

function soldier(opts: {
  coat: number;
  pants: number;
  hat: number;
  bulk?: number;
  height?: number;
  weapon: "musket" | "rifle" | "smg" | "pike" | "grenade" | "mg" | "rocket" | "medic" | "staff" | "sniper" | "saber" | "trench";
  detail: boolean;
}): THREE.BufferGeometry {
  const h = opts.height ?? 1.18;
  const bulk = opts.bulk ?? 0.28;
  const parts: MeshPart[] = [
    { geometry: cyl(bulk * 0.52, bulk * 0.68, h * 0.4, 0, h * 0.26, 0, opts.detail ? 8 : 6), color: opts.pants, team: true },
    { geometry: cyl(bulk * 0.48, bulk * 0.54, h * 0.3, 0, h * 0.6, 0, opts.detail ? 8 : 6), color: opts.coat, team: true },
    { geometry: sphere(bulk * 0.4, 0, h * 0.86, 0, opts.detail ? 8 : 6), color: PALETTE.skin },
    { geometry: cyl(bulk * 0.46, bulk * 0.5, h * 0.1, 0, h * 0.98, 0, opts.detail ? 8 : 5), color: opts.hat },
    { geometry: box(bulk * 0.2, h * 0.3, bulk * 0.2, -bulk * 0.55, h * 0.54, 0), color: opts.coat },
    { geometry: box(bulk * 0.2, h * 0.3, bulk * 0.2, bulk * 0.55, h * 0.54, 0), color: opts.coat },
  ];
  if (opts.detail) {
    parts.push({ geometry: box(bulk * 0.7, 0.06, bulk * 0.5, 0, h * 0.46, 0.02), color: PALETTE.leather });
    parts.push({ geometry: box(0.12, 0.16, 0.08, -bulk * 0.35, h * 0.5, 0.12), color: PALETTE.leather });
  }
  if (opts.weapon === "musket" || opts.weapon === "rifle" || opts.weapon === "sniper") {
    const len = opts.weapon === "sniper" ? 1.15 : opts.weapon === "rifle" ? 0.95 : 1.05;
    parts.push({ geometry: cyl(0.025, 0.03, len, 0.28, 0.72, 0.22, 6), color: PALETTE.wood });
    parts.push({ geometry: cyl(0.018, 0.018, len * 0.72, 0.28, 0.78, 0.22, 5), color: PALETTE.steel });
    if (opts.detail) parts.push({ geometry: box(0.06, 0.08, 0.12, 0.28, 0.62, 0.08), color: PALETTE.iron });
    if (opts.weapon === "musket") parts.push({ geometry: cone(0.04, 0.16, 0.28, 1.28, 0.22, 5), color: PALETTE.steel });
    if (opts.weapon === "sniper") parts.push({ geometry: cyl(0.03, 0.03, 0.18, 0.28, 0.92, 0.22, 6), color: PALETTE.glass });
  } else if (opts.weapon === "smg") {
    parts.push({ geometry: box(0.08, 0.1, 0.55, 0.3, 0.7, 0.18), color: PALETTE.iron });
    parts.push({ geometry: box(0.05, 0.16, 0.08, 0.3, 0.58, 0.12), color: PALETTE.soot });
  } else if (opts.weapon === "pike") {
    parts.push({ geometry: cyl(0.025, 0.025, 1.55, 0.32, 0.9, 0.04, 5), color: PALETTE.wood });
    parts.push({ geometry: cone(0.05, 0.22, 0.32, 1.72, 0.04, 5), color: PALETTE.steel });
    if (opts.detail) parts.push({ geometry: box(0.18, 0.04, 0.04, 0.32, 1.48, 0.04), color: PALETTE.steel });
  } else if (opts.weapon === "grenade") {
    parts.push({ geometry: sphere(0.08, 0.34, 0.7, 0.16, 6), color: PALETTE.iron });
    parts.push({ geometry: cyl(0.03, 0.03, 0.45, 0.3, 0.62, 0.1, 5), color: PALETTE.wood });
  } else if (opts.weapon === "mg") {
    parts.push({ geometry: box(0.12, 0.1, 0.7, 0.22, 0.62, 0.28), color: PALETTE.iron });
    parts.push({ geometry: cyl(0.04, 0.04, 0.22, -0.12, 0.28, 0.18, 6), color: PALETTE.soot });
    parts.push({ geometry: cyl(0.04, 0.04, 0.22, 0.18, 0.28, 0.18, 6), color: PALETTE.soot });
  } else if (opts.weapon === "rocket") {
    parts.push({ geometry: cyl(0.07, 0.08, 0.85, 0.3, 0.78, 0.12, 7), color: PALETTE.olive });
    parts.push({ geometry: cone(0.08, 0.16, 0.3, 1.22, 0.12, 6), color: PALETTE.rust });
  } else if (opts.weapon === "medic") {
    parts.push({ geometry: box(0.22, 0.16, 0.12, 0.28, 0.62, 0.1), color: 0xd8d0c4 });
    parts.push({ geometry: box(0.14, 0.04, 0.04, 0.28, 0.62, 0.17), color: 0xb03030 });
    parts.push({ geometry: box(0.04, 0.14, 0.04, 0.28, 0.62, 0.17), color: 0xb03030 });
  } else if (opts.weapon === "staff") {
    parts.push({ geometry: cyl(0.03, 0.035, 1.3, 0.3, 0.82, 0.04, 5), color: PALETTE.wood });
    parts.push({ geometry: sphere(0.08, 0.3, 1.5, 0.04, 6), color: PALETTE.brass });
  } else if (opts.weapon === "saber") {
    parts.push({ geometry: box(0.04, 0.08, 0.72, 0.36, 0.78, 0.18), color: PALETTE.steel });
    parts.push({ geometry: box(0.16, 0.04, 0.04, 0.36, 0.78, 0.02), color: PALETTE.brass, team: true });
  } else if (opts.weapon === "trench") {
    parts.push({ geometry: box(0.1, 0.12, 0.62, 0.3, 0.68, 0.2), color: PALETTE.iron });
    parts.push({ geometry: sphere(0.09, -0.22, 0.58, 0.16, 6), color: PALETTE.olive });
    if (opts.detail) parts.push({ geometry: box(0.34, 0.08, 0.28, 0, 1.02, 0), color: PALETTE.olive });
  }
  return mergeParts(parts);
}

function cavalry(opts: { coat: number; horse: number; firearm: boolean; detail: boolean }): THREE.BufferGeometry {
  const parts: MeshPart[] = [
    { geometry: box(1.05, 0.4, 0.4, 0, 0.58, 0), color: opts.horse },
    { geometry: box(0.3, 0.34, 0.24, 0.52, 0.76, 0), color: opts.horse },
    { geometry: cyl(0.07, 0.08, 0.42, -0.3, 0.22, 0.13, 5), color: PALETTE.soot },
    { geometry: cyl(0.07, 0.08, 0.42, 0.3, 0.22, 0.13, 5), color: PALETTE.soot },
    { geometry: cyl(0.07, 0.08, 0.42, -0.3, 0.22, -0.13, 5), color: PALETTE.soot },
    { geometry: cyl(0.07, 0.08, 0.42, 0.3, 0.22, -0.13, 5), color: PALETTE.soot },
    { geometry: cyl(0.16, 0.18, 0.42, 0, 0.98, 0, opts.detail ? 7 : 5), color: opts.coat, team: true },
    { geometry: sphere(0.14, 0, 1.26, 0, 6), color: PALETTE.skin },
    { geometry: cyl(0.16, 0.18, 0.1, 0, 1.38, 0, 6), color: PALETTE.iron },
  ];
  if (opts.firearm) {
    parts.push({ geometry: cyl(0.025, 0.03, 0.85, 0.28, 1.05, 0.16, 5), color: PALETTE.wood });
  } else {
    parts.push({ geometry: box(0.05, 0.08, 0.7, 0.32, 1.05, 0.12), color: PALETTE.steel });
  }
  if (opts.detail) {
    parts.push({ geometry: box(0.5, 0.08, 0.42, 0, 0.82, 0), color: opts.coat, team: true });
    parts.push({ geometry: box(0.18, 0.22, 0.08, 0.52, 0.7, 0.14), color: PALETTE.leather });
  }
  return mergeParts(parts);
}

function cannon(opts: { carriage: number; barrel: number; wheels: number; rocket?: boolean; detail: boolean }): THREE.BufferGeometry {
  const parts: MeshPart[] = [
    { geometry: box(1.15, 0.16, 0.55, 0, 0.38, 0), color: opts.carriage },
    { geometry: cyl(opts.wheels, opts.wheels, 0.1, -0.28, 0.28, 0.32, opts.detail ? 10 : 7), color: PALETTE.soot },
    { geometry: cyl(opts.wheels, opts.wheels, 0.1, -0.28, 0.28, -0.32, opts.detail ? 10 : 7), color: PALETTE.soot },
    { geometry: cyl(0.1, 0.12, 1.15, 0.22, 0.58, 0, 8), color: opts.barrel },
    { geometry: box(0.28, 0.22, 0.28, -0.42, 0.52, 0), color: opts.carriage, team: true },
  ];
  if (opts.rocket === true) {
    parts.push({ geometry: box(0.7, 0.28, 0.5, 0.1, 0.72, 0), color: PALETTE.olive, team: true });
    parts.push({ geometry: cyl(0.05, 0.05, 0.7, 0.35, 0.78, 0.12, 6), color: PALETTE.steel });
    parts.push({ geometry: cyl(0.05, 0.05, 0.7, 0.35, 0.78, -0.12, 6), color: PALETTE.steel });
    parts.push({ geometry: cyl(0.05, 0.05, 0.7, 0.35, 0.92, 0.12, 6), color: PALETTE.steel });
    parts.push({ geometry: cyl(0.05, 0.05, 0.7, 0.35, 0.92, -0.12, 6), color: PALETTE.steel });
  }
  if (opts.detail) {
    parts.push({ geometry: torus(opts.wheels * 0.72, 0.025, -0.28, 0.28, 0.32, 10), color: PALETTE.iron });
    parts.push({ geometry: torus(opts.wheels * 0.72, 0.025, -0.28, 0.28, -0.32, 10), color: PALETTE.iron });
    parts.push({ geometry: box(0.18, 0.12, 0.4, 0.55, 0.42, 0), color: PALETTE.wood });
  }
  const barrel = parts[3];
  if (barrel !== undefined) {
    barrel.geometry.rotateZ(Math.PI / 2);
  }
  return mergeParts(parts);
}

function wagon(detail: boolean): THREE.BufferGeometry {
  const parts: MeshPart[] = [
    { geometry: box(1.55, 0.28, 0.95, 0, 0.42, 0), color: PALETTE.wood },
    { geometry: box(1.2, 0.42, 0.8, 0.05, 0.74, 0), color: PALETTE.iron, team: true },
    { geometry: cyl(0.24, 0.24, 0.12, -0.48, 0.24, 0.5, 8), color: PALETTE.soot },
    { geometry: cyl(0.24, 0.24, 0.12, 0.48, 0.24, 0.5, 8), color: PALETTE.soot },
    { geometry: cyl(0.24, 0.24, 0.12, -0.48, 0.24, -0.5, 8), color: PALETTE.soot },
    { geometry: cyl(0.24, 0.24, 0.12, 0.48, 0.24, -0.5, 8), color: PALETTE.soot },
    { geometry: cyl(0.08, 0.1, 0.7, 0.7, 0.7, 0, 7), color: PALETTE.steel },
  ];
  if (detail) {
    parts.push({ geometry: box(0.4, 0.18, 0.7, -0.4, 0.95, 0), color: PALETTE.powder });
    parts.push({ geometry: sphere(0.1, 0.2, 0.95, 0.2, 6), color: PALETTE.flame });
  }
  return mergeParts(parts);
}

function wheeledArmor(opts: { body: number; length: number; gun: boolean; tracks?: boolean; detail: boolean }): THREE.BufferGeometry {
  const L = opts.length;
  const parts: MeshPart[] = [
    { geometry: box(L, 0.32, 0.72, 0, 0.42, 0), color: opts.body, team: true },
    { geometry: box(L * 0.4, 0.22, 0.55, -L * 0.12, 0.68, 0), color: PALETTE.iron },
    { geometry: box(L * 0.28, 0.16, 0.5, L * 0.28, 0.58, 0), color: opts.body },
  ];
  if (opts.tracks === true) {
    parts.push({ geometry: box(L * 0.9, 0.16, 0.14, 0, 0.2, 0.4), color: PALETTE.soot });
    parts.push({ geometry: box(L * 0.9, 0.16, 0.14, 0, 0.2, -0.4), color: PALETTE.soot });
  } else {
    for (const x of [-L * 0.28, L * 0.28]) {
      parts.push({ geometry: cyl(0.16, 0.16, 0.1, x, 0.18, 0.38, 8), color: PALETTE.soot });
      parts.push({ geometry: cyl(0.16, 0.16, 0.1, x, 0.18, -0.38, 8), color: PALETTE.soot });
    }
  }
  if (opts.gun) {
    parts.push({ geometry: cyl(0.035, 0.04, 0.55, L * 0.28, 0.72, 0, 6), color: PALETTE.steel });
    const gun = parts[parts.length - 1];
    if (gun !== undefined) gun.geometry.rotateZ(Math.PI / 2);
  }
  if (opts.detail) {
    parts.push({ geometry: box(0.18, 0.08, 0.3, 0, 0.82, 0), color: PALETTE.glass });
  }
  return mergeParts(parts);
}

function ship(opts: {
  length: number;
  beam: number;
  hull: number;
  deck: number;
  sails?: boolean;
  steam?: boolean;
  turrets?: number;
  sub?: boolean;
  carrier?: boolean;
  detail: boolean;
}): THREE.BufferGeometry {
  const L = opts.length;
  const B = opts.beam;
  const parts: MeshPart[] = [
    { geometry: box(L, opts.sub === true ? 0.28 : 0.32, B, 0, 0.18, 0), color: opts.hull },
    { geometry: box(L * 0.86, 0.1, B * 0.82, 0, 0.38, 0), color: opts.deck, team: true },
    { geometry: cone(B * 0.42, L * 0.18, L * 0.48, 0.2, 0, 5), color: opts.hull },
  ];
  const bow = parts[2];
  if (bow !== undefined) bow.geometry.rotateZ(-Math.PI / 2);
  if (opts.sails === true) {
    parts.push({ geometry: cyl(0.04, 0.05, 1.5, -L * 0.1, 1.05, 0, 6), color: PALETTE.wood });
    parts.push({ geometry: box(0.04, 0.9, 0.7, -L * 0.1, 1.15, 0), color: PALETTE.canvas, team: true });
    if (opts.detail) {
      parts.push({ geometry: cyl(0.035, 0.04, 1.2, L * 0.18, 0.9, 0, 5), color: PALETTE.wood });
      parts.push({ geometry: box(0.04, 0.7, 0.5, L * 0.18, 1.0, 0), color: PALETTE.canvas });
    }
  }
  if (opts.steam === true) {
    parts.push({ geometry: cyl(0.1, 0.12, 0.7, -L * 0.12, 0.78, 0, 8), color: PALETTE.iron });
    parts.push({ geometry: box(L * 0.28, 0.32, B * 0.5, -L * 0.05, 0.58, 0), color: PALETTE.navy, team: true });
    if (opts.detail) parts.push({ geometry: sphere(0.12, -L * 0.12, 1.18, 0, 6), color: 0xc8c0b4 });
  }
  const turrets = opts.turrets ?? 0;
  for (let i = 0; i < turrets; i++) {
    const x = (i - (turrets - 1) / 2) * (L * 0.28);
    parts.push({ geometry: cyl(0.16, 0.18, 0.16, x, 0.5, 0, 8), color: PALETTE.iron, team: true });
    parts.push({ geometry: cyl(0.035, 0.04, 0.55, x + 0.22, 0.52, 0, 6), color: PALETTE.steel });
    const gun = parts[parts.length - 1];
    if (gun !== undefined) gun.geometry.rotateZ(Math.PI / 2);
  }
  if (opts.sub === true) {
    parts.push({ geometry: cyl(B * 0.28, B * 0.28, L * 0.7, 0, 0.22, 0, 8), color: opts.hull });
    const tube = parts[parts.length - 1];
    if (tube !== undefined) tube.geometry.rotateZ(Math.PI / 2);
    parts.push({ geometry: box(0.18, 0.35, 0.16, -L * 0.05, 0.48, 0), color: PALETTE.iron, team: true });
  }
  if (opts.carrier === true) {
    parts.push({ geometry: box(L * 0.95, 0.06, B * 1.15, 0, 0.46, 0), color: PALETTE.khaki });
    parts.push({ geometry: box(0.28, 0.4, 0.22, -L * 0.28, 0.68, B * 0.42), color: PALETTE.navy, team: true });
  }
  if (opts.detail && opts.sub !== true) {
    parts.push({ geometry: box(0.08, 0.18, B * 0.7, L * 0.3, 0.42, 0), color: PALETTE.iron });
  }
  return mergeParts(parts);
}

function aircraft(opts: {
  kind: "balloon" | "biplane" | "prop" | "jet" | "bomber" | "dive" | "heli";
  detail: boolean;
}): THREE.BufferGeometry {
  if (opts.kind === "balloon") {
    return mergeParts([
      { geometry: sphere(0.55, 0, 1.35, 0, opts.detail ? 10 : 7), color: PALETTE.canvas, team: true },
      { geometry: cyl(0.16, 0.2, 0.22, 0, 0.55, 0, 6), color: PALETTE.wood },
      { geometry: box(0.04, 0.7, 0.04, 0.12, 0.9, 0.12), color: PALETTE.leather },
      { geometry: box(0.04, 0.7, 0.04, -0.12, 0.9, -0.12), color: PALETTE.leather },
    ]);
  }
  if (opts.kind === "heli") {
    const parts: MeshPart[] = [
      { geometry: box(1.15, 0.28, 0.38, 0, 0.55, 0), color: PALETTE.olive, team: true },
      { geometry: sphere(0.2, 0.42, 0.58, 0, 7), color: PALETTE.glass },
      { geometry: box(0.7, 0.08, 0.12, -0.7, 0.62, 0), color: PALETTE.iron },
      { geometry: box(0.08, 0.22, 0.28, -1.05, 0.7, 0), color: PALETTE.iron },
      { geometry: box(1.6, 0.03, 0.12, 0, 0.82, 0), color: PALETTE.soot },
      { geometry: box(0.12, 0.03, 1.6, 0, 0.82, 0), color: PALETTE.soot },
    ];
    if (opts.detail) {
      parts.push({ geometry: cyl(0.04, 0.04, 0.45, 0.2, 0.42, 0.22, 5), color: PALETTE.steel });
      parts.push({ geometry: cyl(0.04, 0.04, 0.45, 0.2, 0.42, -0.22, 5), color: PALETTE.steel });
      parts.push({ geometry: box(0.35, 0.08, 0.08, 0.15, 0.4, 0.28), color: PALETTE.rust });
    }
    return mergeParts(parts);
  }
  const jet = opts.kind === "jet";
  const bomber = opts.kind === "bomber" || opts.kind === "dive";
  const span = bomber ? 1.9 : jet ? 1.35 : 1.55;
  const length = bomber ? 1.45 : jet ? 1.55 : 1.15;
  const parts: MeshPart[] = [
    { geometry: box(length, 0.18, 0.28, 0, 0.2, 0), color: jet ? PALETTE.steel : PALETTE.olive, team: true },
    { geometry: box(0.12, 0.04, span, 0.05, 0.22, 0), color: jet ? PALETTE.iron : PALETTE.khaki, team: true },
    { geometry: box(0.28, 0.22, 0.04, -length * 0.42, 0.34, 0), color: PALETTE.iron },
    { geometry: cone(0.1, 0.28, length * 0.52, 0.2, 0, 6), color: PALETTE.steel },
  ];
  const nose = parts[3];
  if (nose !== undefined) nose.geometry.rotateZ(-Math.PI / 2);
  if (opts.kind === "biplane") {
    parts.push({ geometry: box(0.12, 0.04, span * 0.92, 0.05, 0.48, 0), color: PALETTE.khaki, team: true });
    parts.push({ geometry: box(0.04, 0.26, 0.04, 0.2, 0.35, 0.35), color: PALETTE.wood });
    parts.push({ geometry: box(0.04, 0.26, 0.04, 0.2, 0.35, -0.35), color: PALETTE.wood });
    parts.push({ geometry: cyl(0.08, 0.08, 0.06, length * 0.48, 0.2, 0, 6), color: PALETTE.soot });
  }
  if (opts.kind === "prop") {
    parts.push({ geometry: cyl(0.07, 0.07, 0.08, length * 0.5, 0.2, 0, 6), color: PALETTE.soot });
    parts.push({ geometry: box(0.04, 0.42, 0.06, length * 0.54, 0.2, 0), color: PALETTE.iron });
  }
  if (jet) {
    parts.push({ geometry: cyl(0.08, 0.1, 0.35, -length * 0.42, 0.2, 0.16, 7), color: PALETTE.iron });
    parts.push({ geometry: cyl(0.08, 0.1, 0.35, -length * 0.42, 0.2, -0.16, 7), color: PALETTE.iron });
    parts.push({ geometry: box(0.55, 0.03, 0.7, -0.05, 0.28, 0), color: PALETTE.steel, team: true });
  }
  if (bomber && opts.detail) {
    parts.push({ geometry: box(0.4, 0.12, 0.16, 0, 0.08, 0), color: PALETTE.soot });
    parts.push({ geometry: cyl(0.06, 0.06, 0.1, 0.2, 0.2, span * 0.28, 6), color: PALETTE.iron });
    parts.push({ geometry: cyl(0.06, 0.06, 0.1, 0.2, 0.2, -span * 0.28, 6), color: PALETTE.iron });
  }
  return mergeParts(parts);
}

function heroMesh(id: string, detail: boolean): THREE.BufferGeometry {
  if (id === "hero_a8") {
    return soldier({
      coat: 0x3a2a48,
      pants: 0x2a2030,
      hat: 0x1a1420,
      height: 1.32,
      bulk: 0.3,
      weapon: "saber",
      detail,
    });
  }
  if (id === "hero_a10") {
    return soldier({
      coat: 0x3a4030,
      pants: 0x2a2c24,
      hat: 0x3a4030,
      height: 1.34,
      bulk: 0.34,
      weapon: "trench",
      detail,
    });
  }
  if (id === "hero_a7") {
    return soldier({
      coat: 0x2a3a58,
      pants: 0x1a2438,
      hat: 0x1a2438,
      height: 1.3,
      bulk: 0.32,
      weapon: "musket",
      detail,
    });
  }
  if (id === "hero_a9") {
    return tank({ hull: 0x4a4038, turret: 0x6a5840, length: 1.7, width: 0.95, steamSafe: true, detail });
  }
  if (id === "hero_a11" || id === "hero_a12") {
    return tank({
      hull: id === "hero_a12" ? 0x3a4438 : 0x4a4a40,
      turret: 0x5a5a48,
      length: id === "hero_a12" ? 1.95 : 1.8,
      width: 1.05,
      detail,
    });
  }
  return soldier({
    coat: 0x8a3030,
    pants: 0x3a2a22,
    hat: 0xd4a054,
    height: 1.3,
    bulk: 0.34,
    weapon: "rifle",
    detail,
  });
}

function tank(opts: {
  hull: number;
  turret: number;
  length: number;
  width: number;
  landship?: boolean;
  flame?: boolean;
  steamSafe?: boolean;
  detail: boolean;
}): THREE.BufferGeometry {
  const L = opts.length;
  const W = opts.width;
  const parts: MeshPart[] = [
    { geometry: box(L, 0.38, W, 0, 0.42, 0), color: opts.hull },
    { geometry: box(L * 0.92, 0.16, W * 1.08, 0, 0.22, 0), color: PALETTE.soot },
    { geometry: box(L * 0.42, 0.28, W * 0.62, 0.05, 0.74, 0), color: opts.turret, team: true },
    { geometry: cyl(0.06, 0.07, L * 0.55, L * 0.38, 0.74, 0, 7), color: PALETTE.steel },
  ];
  const barrel = parts[3];
  if (barrel !== undefined) barrel.geometry.rotateZ(Math.PI / 2);
  if (opts.landship === true) {
    parts.push({ geometry: box(L * 0.18, 0.55, W * 0.2, -L * 0.28, 0.7, W * 0.42), color: opts.turret, team: true });
    parts.push({ geometry: box(L * 0.18, 0.55, W * 0.2, -L * 0.28, 0.7, -W * 0.42), color: opts.turret, team: true });
    parts.push({ geometry: cyl(0.05, 0.05, 0.45, -L * 0.28, 0.78, W * 0.55, 6), color: PALETTE.steel });
    parts.push({ geometry: cyl(0.05, 0.05, 0.45, -L * 0.28, 0.78, -W * 0.55, 6), color: PALETTE.steel });
  }
  if (opts.flame === true) {
    parts.push({ geometry: cyl(0.08, 0.1, 0.55, L * 0.42, 0.55, 0.18, 6), color: PALETTE.rust });
  }
  if (opts.steamSafe === true) {
    parts.push({ geometry: cyl(0.1, 0.12, 0.45, -L * 0.2, 0.9, 0, 7), color: PALETTE.iron });
  }
  if (opts.detail) {
    parts.push({ geometry: box(L * 0.2, 0.08, W * 0.7, -L * 0.28, 0.64, 0), color: PALETTE.iron });
    parts.push({ geometry: cyl(0.08, 0.08, 0.12, -L * 0.1, 0.92, 0, 6), color: PALETTE.iron });
    for (const z of [-W * 0.52, W * 0.52]) {
      parts.push({ geometry: cyl(0.16, 0.16, 0.1, -L * 0.32, 0.22, z, 8), color: PALETTE.iron });
      parts.push({ geometry: cyl(0.16, 0.16, 0.1, L * 0.32, 0.22, z, 8), color: PALETTE.iron });
    }
  }
  return mergeParts(parts);
}

function weaponForUnit(unit: UnitDef): Parameters<typeof soldier>[0]["weapon"] {
  if (unit.upgrade_line === "stealth_sniper") return "sniper";
  if (unit.upgrade_line === "field_medic") return "medic";
  if (unit.upgrade_line === "anti_infantry_suppression") return "mg";
  if (unit.upgrade_line === "anti_air_infantry" || unit.id === "bazooka_squad" || unit.id === "at_rifleman") {
    return unit.id === "at_rifleman" ? "rifle" : "rocket";
  }
  if (unit.upgrade_line === "pierce_anti_armor_inf") return "pike";
  if (unit.upgrade_line === "mystic_priest" || unit.upgrade_line === "calamity_seer") return "staff";
  if (unit.id === "assault_grenadier") return "grenade";
  if (unit.id === "trench_stormtrooper") return "trench";
  if (unit.id === "smg_trooper") return "smg";
  if (unit.id === "matchlock_gunner" || unit.id === "line_musketeer") return "musket";
  return "rifle";
}

function coatForEra(era: number): { coat: number; pants: number; hat: number } {
  if (era <= 3) return { coat: 0x3a4a6a, pants: 0xc4b8a0, hat: 0x2a2430 };
  return { coat: 0x4a5238, pants: 0x3a4030, hat: 0x3a4030 };
}

export function buildEra34UnitGeometry(unit: UnitDef, detail: boolean): THREE.BufferGeometry {
  if (unit.upgrade_line === "hero_warrior") return heroMesh(unit.id, detail);
  if (unit.armor_class === "air_unit") {
    if (unit.id === "obs_balloon") return aircraft({ kind: "balloon", detail });
    if (unit.id === "attack_heli") return aircraft({ kind: "heli", detail });
    if (unit.id === "supersonic_jet") return aircraft({ kind: "jet", detail });
    if (unit.id === "biplane_bomber") return aircraft({ kind: "bomber", detail });
    if (unit.id === "dive_bomber") return aircraft({ kind: "dive", detail });
    if (unit.id === "biplane_fighter") return aircraft({ kind: "biplane", detail });
    return aircraft({ kind: "prop", detail });
  }
  if (unit.armor_class === "naval_hull") {
    if (unit.id === "steam_trawler") {
      return ship({ length: 1.6, beam: 0.55, hull: PALETTE.wood, deck: PALETTE.khaki, steam: true, detail });
    }
    if (unit.id === "steam_transport") {
      return ship({ length: 2.2, beam: 0.7, hull: PALETTE.iron, deck: PALETTE.navy, steam: true, detail });
    }
    if (unit.id === "frigate") {
      return ship({ length: 2.3, beam: 0.62, hull: PALETTE.wood, deck: PALETTE.canvas, sails: true, turrets: 1, detail });
    }
    if (unit.id === "war_galleon") {
      return ship({ length: 2.6, beam: 0.78, hull: PALETTE.wood, deck: PALETTE.leather, sails: true, turrets: 2, detail });
    }
    if (unit.id === "ironclad") {
      return ship({ length: 2.7, beam: 0.8, hull: PALETTE.iron, deck: PALETTE.navy, steam: true, turrets: 2, detail });
    }
    if (unit.id === "dreadnought_bb") {
      return ship({ length: 3.2, beam: 0.9, hull: PALETTE.navy, deck: PALETTE.steel, steam: true, turrets: 3, detail });
    }
    if (unit.id === "fleet_carrier") {
      return ship({ length: 3.3, beam: 0.95, hull: PALETTE.navy, deck: PALETTE.khaki, carrier: true, detail });
    }
    if (unit.id === "attack_sub" || unit.id === "nuclear_sub") {
      return ship({
        length: unit.id === "nuclear_sub" ? 2.6 : 2.2,
        beam: 0.5,
        hull: 0x2a3430,
        deck: PALETTE.iron,
        sub: true,
        detail,
      });
    }
    if (unit.id === "gunboat_destroyer" || unit.id === "missile_destroyer") {
      return ship({
        length: unit.id === "missile_destroyer" ? 2.8 : 2.4,
        beam: 0.58,
        hull: PALETTE.navy,
        deck: PALETTE.steel,
        steam: true,
        turrets: unit.id === "missile_destroyer" ? 2 : 1,
        detail,
      });
    }
    return ship({ length: 2.0, beam: 0.6, hull: PALETTE.wood, deck: PALETTE.canvas, detail });
  }
  if (unit.id === "field_cannon") {
    return cannon({ carriage: PALETTE.wood, barrel: PALETTE.iron, wheels: 0.28, detail });
  }
  if (unit.id === "heavy_howitzer") {
    return cannon({ carriage: PALETTE.olive, barrel: PALETTE.steel, wheels: 0.26, detail });
  }
  if (unit.id === "rocket_artillery") {
    return cannon({ carriage: PALETTE.olive, barrel: PALETTE.steel, wheels: 0.22, rocket: true, detail });
  }
  if (unit.id === "siege_breacher_wagon") return wagon(detail);
  if (unit.id === "landship_tank") {
    return tank({ hull: 0x5a5340, turret: 0x6a6248, length: 2.1, width: 1.05, landship: true, detail });
  }
  if (unit.id === "heavy_he_tank") {
    return tank({ hull: 0x4a4a38, turret: 0x5a5a40, length: 1.9, width: 1.05, flame: true, detail });
  }
  if (unit.id === "medium_ap_tank") {
    return tank({ hull: 0x4a5238, turret: 0x5a6240, length: 1.75, width: 0.95, detail });
  }
  if (unit.id === "main_battle_tank") {
    return tank({ hull: 0x3a4438, turret: 0x4a5440, length: 1.95, width: 1.05, detail });
  }
  if (unit.id === "cuirassier") return cavalry({ coat: 0x3a4a6a, horse: 0x5a3a22, firearm: false, detail });
  if (unit.id === "dragoon") return cavalry({ coat: 0x3a4a3a, horse: 0x4a3220, firearm: true, detail });
  if (unit.armor_class === "light_machine" || unit.armor_class === "heavy_armor") {
    return wheeledArmor({
      body: PALETTE.olive,
      length: unit.id === "armored_car" ? 1.35 : 1.5,
      gun: true,
      tracks: unit.id === "mobile_flak" || unit.id === "mobile_sam" || unit.id === "recon_gun_truck",
      detail,
    });
  }
  const colors = coatForEra(unit.era);
  return soldier({
    ...colors,
    bulk: unit.armor_class === "heavy_bio" ? 0.34 : 0.28,
    height: unit.upgrade_line === "hero_warrior" ? 1.32 : 1.18,
    weapon: weaponForUnit(unit),
    detail,
  });
}

export function buildEra34MercGeometry(merc: MercenaryDef, detail: boolean): THREE.BufferGeometry {
  if (merc.line === "assassin_marksman") {
    return soldier({
      coat: 0x2a2428,
      pants: 0x1a181c,
      hat: 0x1a181c,
      weapon: "sniper",
      detail,
    });
  }
  if (merc.line === "assassin_poisoner") {
    return soldier({
      coat: 0x2a3028,
      pants: 0x1c2018,
      hat: 0x1c2018,
      weapon: "saber",
      detail,
    });
  }
  if (merc.id === "merc_shock_flamer") {
    return soldier({
      coat: 0x4a3020,
      pants: 0x3a2818,
      hat: 0x3a4030,
      bulk: 0.34,
      weapon: "rocket",
      detail,
    });
  }
  return soldier({
    coat: 0x3a3040,
    pants: 0x2a2430,
    hat: 0x2a2030,
    weapon: "grenade",
    detail,
  });
}

function roofIndustrial(w: number, d: number, y: number, palette: ReturnType<typeof architecturePalette>): MeshPart[] {
  return [
    { geometry: box(w * 1.04, 0.16, d * 1.04, 0, y + 0.08, 0), color: palette.roof },
    { geometry: box(0.16, 0.7, 0.16, w * 0.28, y + 0.45, d * 0.22), color: palette.accent },
  ];
}

export function buildEra34BuildingGeometry(
  building: BuildingDef,
  architecture: ArchitectureSetId,
  detail: boolean,
): THREE.BufferGeometry {
  const palette = architecturePalette(architecture);
  const footprint = building.footprint.split("x");
  const fw = Number(footprint[0] ?? 2);
  const fh = Number(footprint[1] ?? 2);
  const w = fw * 0.92;
  const d = fh * 0.92;
  const parts: MeshPart[] = [{ geometry: box(w, 0.12, d, 0, 0.06, 0), color: palette.ground }];

  if (building.id === "power_plant") {
    parts.push({ geometry: box(w * 0.7, 1.15, d * 0.7, -w * 0.08, 0.68, 0), color: palette.wall });
    parts.push({ geometry: cyl(0.28, 0.34, 1.7, w * 0.28, 0.95, d * 0.18, detail ? 10 : 7), color: PALETTE.concrete });
    parts.push({ geometry: cyl(0.22, 0.26, 1.45, w * 0.28, 0.85, -d * 0.2, detail ? 10 : 7), color: PALETTE.concrete });
    parts.push({ geometry: box(w * 0.22, 0.4, 0.08, 0, 0.5, d * 0.36), color: palette.trim, team: true });
    if (detail) {
      parts.push({ geometry: torus(0.3, 0.04, w * 0.28, 1.7, d * 0.18, 10), color: PALETTE.iron });
      parts.push({ geometry: box(w * 0.5, 0.08, 0.08, 0, 1.2, 0), color: PALETTE.copper });
    }
    return mergeParts(parts);
  }
  if (building.id === "airfield") {
    parts.push({ geometry: box(w, 0.06, d, 0, 0.1, 0), color: 0x4a4a46 });
    parts.push({ geometry: box(w * 0.18, 0.04, d * 0.82, 0, 0.14, 0), color: 0xd8d0b0 });
    parts.push({ geometry: box(w * 0.42, 0.7, d * 0.38, -w * 0.22, 0.48, -d * 0.22), color: palette.wall, team: true });
    parts.push({ geometry: box(w * 0.38, 0.55, d * 0.32, w * 0.22, 0.4, d * 0.22), color: palette.roof });
    if (detail) {
      parts.push({ geometry: cyl(0.06, 0.06, 1.1, w * 0.38, 0.7, -d * 0.35, 6), color: PALETTE.steel });
      parts.push({ geometry: box(0.4, 0.04, 0.08, w * 0.38, 1.2, -d * 0.35), color: palette.trim, team: true });
    }
    return mergeParts(parts);
  }
  if (building.id === "radar_array") {
    parts.push({ geometry: box(w * 0.7, 0.45, d * 0.7, 0, 0.34, 0), color: palette.wall });
    parts.push({ geometry: cyl(0.08, 0.1, 1.3, 0, 1.05, 0, 7), color: PALETTE.steel });
    parts.push({ geometry: sphere(0.42, 0, 1.7, 0, detail ? 10 : 7), color: PALETTE.iron, team: true });
    parts.push({ geometry: box(0.7, 0.04, 0.08, 0, 1.7, 0), color: PALETTE.steel });
    if (detail) parts.push({ geometry: torus(0.44, 0.03, 0, 1.7, 0, 12), color: PALETTE.brass });
    return mergeParts(parts);
  }
  if (building.id === "strategic_silo") {
    parts.push({ geometry: cyl(w * 0.32, w * 0.36, 0.35, 0, 0.28, 0, detail ? 12 : 8), color: PALETTE.concrete });
    parts.push({ geometry: cyl(w * 0.22, w * 0.24, 1.5, 0, 1.05, 0, detail ? 12 : 8), color: PALETTE.iron, team: true });
    parts.push({ geometry: cone(w * 0.24, 0.35, 0, 1.95, 0, 8), color: PALETTE.rust });
    parts.push({ geometry: box(w * 0.7, 0.18, d * 0.18, 0, 0.22, d * 0.32), color: palette.wall });
    if (detail) {
      parts.push({ geometry: box(0.12, 0.8, 0.12, w * 0.28, 0.6, 0), color: PALETTE.steel });
      parts.push({ geometry: box(0.12, 0.8, 0.12, -w * 0.28, 0.6, 0), color: PALETTE.steel });
    }
    return mergeParts(parts);
  }
  if (building.id === "armor_foundry") {
    parts.push({ geometry: box(w * 0.92, 1.2, d * 0.92, 0, 0.7, 0), color: palette.wall });
    parts.push(...roofIndustrial(w, d, 1.3, palette));
    parts.push({ geometry: box(w * 0.3, 0.5, 0.08, 0, 0.45, d * 0.46), color: palette.trim, team: true });
    if (detail) parts.push({ geometry: box(w * 0.4, 0.2, d * 0.3, 0.2, 0.22, 0.2), color: PALETTE.iron });
    return mergeParts(parts);
  }
  if (building.id === "flak_battery") {
    parts.push({ geometry: cyl(w * 0.38, w * 0.42, 0.35, 0, 0.28, 0, 8), color: PALETTE.concrete });
    parts.push({ geometry: cyl(0.08, 0.1, 0.7, 0, 0.7, 0, 7), color: PALETTE.steel });
    parts.push({ geometry: cyl(0.04, 0.045, 0.9, 0.15, 1.05, 0, 6), color: PALETTE.iron });
    const barrel = parts[parts.length - 1];
    if (barrel !== undefined) barrel.geometry.rotateZ(-0.7);
    parts.push({ geometry: box(0.3, 0.12, 0.3, 0, 0.55, 0), color: palette.trim, team: true });
    return mergeParts(parts);
  }
  if (building.id === "wonder_iron_spire") {
    parts.push({ geometry: box(w * 0.7, 1.4, d * 0.7, 0, 0.8, 0), color: palette.wall });
    parts.push({ geometry: box(w * 0.4, 1.6, d * 0.4, 0, 2.2, 0), color: palette.trim, team: true });
    parts.push({ geometry: cone(0.35, 0.8, 0, 3.3, 0, 6), color: palette.accent });
    return mergeParts(parts);
  }
  if (building.id === "wonder_world_observatory") {
    parts.push({ geometry: cyl(w * 0.38, w * 0.42, 1.1, 0, 0.65, 0, 10), color: palette.wall });
    parts.push({ geometry: sphere(w * 0.32, 0, 1.45, 0, detail ? 12 : 8), color: PALETTE.steel, team: true });
    parts.push({ geometry: cyl(0.08, 0.08, 0.9, 0.2, 1.7, 0, 6), color: PALETTE.iron });
    return mergeParts(parts);
  }

  parts.push({ geometry: box(w * 0.92, 1.2, d * 0.92, 0, 0.7, 0), color: palette.wall });
  parts.push(...roofIndustrial(w, d, 1.3, palette));
  parts.push({ geometry: box(w * 0.28, 0.45, 0.08, 0, 0.4, d * 0.46), color: palette.trim, team: true });
  return mergeParts(parts);
}

export function buildEra34UnitKit(unit: UnitDef): MeshKit {
  const close = buildEra34UnitGeometry(unit, true);
  const combat = buildEra34UnitGeometry(unit, false);
  const air = unit.armor_class === "air_unit";
  const naval = unit.armor_class === "naval_hull";
  const w = naval ? 2.4 : air ? 1.6 : unit.armor_class === "heavy_armor" ? 1.8 : 0.85;
  const h = air ? 1.1 : naval ? 1.2 : 1.35;
  return kitFromLod(close, combat, w, h, coatForEra(unit.era).coat);
}

export function buildEra34MercKit(merc: MercenaryDef): MeshKit {
  return kitFromLod(buildEra34MercGeometry(merc, true), buildEra34MercGeometry(merc, false), 0.8, 1.25, 0x2a2428);
}

export function buildEra34BuildingKit(building: BuildingDef, architecture: ArchitectureSetId): MeshKit {
  const close = buildEra34BuildingGeometry(building, architecture, true);
  const combat = buildEra34BuildingGeometry(building, architecture, false);
  const footprint = building.footprint.split("x");
  const fw = Number(footprint[0] ?? 2);
  return kitFromLod(close, combat, Math.max(fw, 1.4), building.id === "strategic_silo" ? 2.4 : 1.8, 0x6a6258);
}
