/**
 * Original procedural Age 1 unit, cart, and wildlife meshes.
 * Fur/hide vertex colors, team-color cloth bands, and a ground team ring.
 */

import * as THREE from "three";
import { Age1Bone, type RigKind } from "./rig";
import { sheepGeometry, sheepSilhouette } from "./sheep";

export interface Age1MeshKit {
  id: string;
  rig: RigKind;
  close: THREE.BufferGeometry;
  combat: THREE.BufferGeometry;
  strategic: THREE.BufferGeometry;
  /** Camera-distance triangle list, sharing the combat attributes. */
  field?: THREE.BufferAttribute;
  formations?: readonly THREE.BufferGeometry[];
  animatedDistance?: boolean;
  impostorW: number;
  impostorH: number;
}

interface Part {
  geometry: THREE.BufferGeometry;
  color: number;
  bone: number;
  team?: boolean;
}

function hexToRgb(hex: number): [number, number, number] {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

function paint(
  geometry: THREE.BufferGeometry,
  color: number,
  bone: number,
  team: boolean,
): THREE.BufferGeometry {
  const geo = geometry.index !== null ? geometry.toNonIndexed() : geometry;
  const count = geo.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  const masks = new Float32Array(count);
  const bones = new Float32Array(count);
  const ids = new Float32Array(count);
  const [r, g, b] = hexToRgb(color);
  for (let i = 0; i < count; i++) {
    const n = 0.92 + ((i * 17) % 13) * 0.006;
    colors[i * 3] = r * n;
    colors[i * 3 + 1] = g * n;
    colors[i * 3 + 2] = b * n;
    masks[i] = team ? 1 : 0;
    bones[i] = bone;
    ids[i] = i;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("teamMask", new THREE.BufferAttribute(masks, 1));
  geo.setAttribute("boneIndex", new THREE.BufferAttribute(bones, 1));
  geo.setAttribute("vertexIndex", new THREE.BufferAttribute(ids, 1));
  if (geo.getAttribute("normal") === undefined) geo.computeVertexNormals();
  return geo;
}

function merge(parts: Part[]): THREE.BufferGeometry {
  const painted = parts.map((part) => paint(part.geometry, part.color, part.bone, part.team === true));
  let vertexCount = 0;
  for (const geo of painted) vertexCount += geo.getAttribute("position").count;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const masks = new Float32Array(vertexCount);
  const bones = new Float32Array(vertexCount);
  const ids = new Float32Array(vertexCount);
  let offset = 0;
  for (const geo of painted) {
    const pos = geo.getAttribute("position");
    const nrm = geo.getAttribute("normal");
    const col = geo.getAttribute("color");
    const mask = geo.getAttribute("teamMask");
    const bone = geo.getAttribute("boneIndex");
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
      masks[v] = mask.getX(i);
      bones[v] = bone.getX(i);
      ids[v] = v;
    }
    offset += pos.count;
    geo.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  merged.setAttribute("teamMask", new THREE.BufferAttribute(masks, 1));
  merged.setAttribute("boneIndex", new THREE.BufferAttribute(bones, 1));
  merged.setAttribute("vertexIndex", new THREE.BufferAttribute(ids, 1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

function cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, seg = 7): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  return g;
}

function cone(r: number, h: number, x: number, y: number, z: number, seg = 6): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(x, y, z);
  return g;
}

function sphere(r: number, x: number, y: number, z: number, seg = 7): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2));
  g.translate(x, y, z);
  return g;
}

function ring(radius: number): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(radius * 0.72, radius, 16);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0.02, 0);
  return g;
}

function impostor(width: number, height: number, color: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, height);
  g.translate(0, height * 0.5, 0);
  return paint(g, color, Age1Bone.Root, true);
}

const SKIN = 0xc49a72;
const FUR = 0x6a4630;
const HIDE = 0x8a5e38;
const HAIR = 0x2e2218;
const WOOD = 0x6b4423;
const FLINT = 0x9aa0a8;
const WRAP = 0x5a4634;

type Weapon = "none" | "club" | "axe" | "sling" | "spear" | "staff" | "hero" | "hammer";

interface HumanoidOpts {
  female?: boolean;
  bulk?: number;
  height?: number;
  fur?: number;
  hide?: number;
  hair?: number;
  weapon?: Weapon;
  cloak?: boolean;
}

function humanoid(opts: HumanoidOpts): THREE.BufferGeometry {
  const female = opts.female === true;
  const h = (opts.height ?? 1.18) * (female ? 0.96 : 1);
  const bulk = (opts.bulk ?? 0.27) * (female ? 0.92 : 1);
  const fur = opts.fur ?? 0x7a5234;
  const hide = opts.hide ?? 0x9a6a40;
  const hair = opts.hair ?? HAIR;
  const parts: Part[] = [
    { geometry: ring(0.38), color: 0xffffff, bone: Age1Bone.Root, team: true },
    { geometry: cyl(bulk * 0.42, bulk * 0.5, h * 0.28, -bulk * 0.32, h * 0.16, 0, 6), color: hide, bone: Age1Bone.LegL },
    { geometry: cyl(bulk * 0.42, bulk * 0.5, h * 0.28, bulk * 0.32, h * 0.16, 0, 6), color: hide, bone: Age1Bone.LegR },
    { geometry: box(bulk * 0.38, 0.07, bulk * 0.55, -bulk * 0.32, 0.04, 0.04), color: WRAP, bone: Age1Bone.LegL },
    { geometry: box(bulk * 0.38, 0.07, bulk * 0.55, bulk * 0.32, 0.04, 0.04), color: WRAP, bone: Age1Bone.LegR },
    { geometry: cyl(bulk * 0.72, bulk * 0.85, h * 0.22, 0, h * 0.4, 0, 8), color: hide, bone: Age1Bone.Pelvis, team: true },
    { geometry: cyl(bulk * 0.62, bulk * 0.7, h * 0.28, 0, h * 0.62, 0, 8), color: fur, bone: Age1Bone.Spine },
    { geometry: box(bulk * 1.15, h * 0.08, bulk * 0.7, 0, h * 0.52, 0), color: 0xffffff, bone: Age1Bone.Spine, team: true },
    { geometry: sphere(bulk * 0.4, 0, h * 0.9, 0, 8), color: SKIN, bone: Age1Bone.Head },
    { geometry: sphere(bulk * 0.42, 0, h * 0.96, -0.02, 7), color: hair, bone: Age1Bone.Head },
    { geometry: cyl(bulk * 0.2, bulk * 0.22, h * 0.26, -bulk * 0.62, h * 0.58, 0, 6), color: SKIN, bone: Age1Bone.ArmL },
    { geometry: cyl(bulk * 0.2, bulk * 0.22, h * 0.26, bulk * 0.62, h * 0.58, 0, 6), color: SKIN, bone: Age1Bone.ArmR },
    { geometry: sphere(bulk * 0.16, -bulk * 0.62, h * 0.42, 0, 6), color: SKIN, bone: Age1Bone.ArmL },
    { geometry: sphere(bulk * 0.16, bulk * 0.62, h * 0.42, 0, 6), color: SKIN, bone: Age1Bone.ArmR },
  ];
  if (female) {
    parts.push({ geometry: cyl(bulk * 0.18, bulk * 0.12, h * 0.28, 0, h * 0.78, -bulk * 0.28, 6), color: hair, bone: Age1Bone.Head });
    parts.push({ geometry: cyl(bulk * 0.78, bulk * 0.7, h * 0.16, 0, h * 0.34, 0, 8), color: hide, bone: Age1Bone.Pelvis });
  } else {
    parts.push({ geometry: cone(bulk * 0.28, h * 0.12, 0, h * 1.04, 0, 6), color: hair, bone: Age1Bone.Head });
  }
  if (opts.cloak === true) {
    parts.push({ geometry: box(bulk * 1.3, h * 0.42, 0.06, 0, h * 0.55, -bulk * 0.55), color: fur, bone: Age1Bone.Spine, team: true });
  }
  const weapon = opts.weapon ?? "none";
  if (weapon === "club") {
    parts.push({ geometry: cyl(0.035, 0.05, 0.62, bulk * 0.7, h * 0.42, 0.08, 6), color: WOOD, bone: Age1Bone.Weapon });
    parts.push({ geometry: sphere(0.11, bulk * 0.7, h * 0.74, 0.08, 6), color: 0x4a3220, bone: Age1Bone.Weapon });
  } else if (weapon === "axe" || weapon === "hammer") {
    parts.push({ geometry: cyl(0.03, 0.03, 0.7, bulk * 0.68, h * 0.46, 0.06, 5), color: WOOD, bone: Age1Bone.Weapon });
    parts.push({
      geometry: box(weapon === "axe" ? 0.2 : 0.16, 0.12, 0.06, bulk * 0.78, h * 0.78, 0.06),
      color: FLINT,
      bone: Age1Bone.Weapon,
    });
  } else if (weapon === "sling") {
    parts.push({ geometry: box(0.03, 0.03, 0.38, bulk * 0.62, h * 0.5, 0.16), color: 0x8a6a3a, bone: Age1Bone.Weapon });
    parts.push({ geometry: sphere(0.06, bulk * 0.62, h * 0.48, 0.36, 6), color: FLINT, bone: Age1Bone.Weapon });
  } else if (weapon === "spear") {
    parts.push({ geometry: cyl(0.025, 0.025, 1.25, bulk * 0.66, h * 0.62, 0.04, 5), color: WOOD, bone: Age1Bone.Weapon });
    parts.push({ geometry: cone(0.05, 0.16, bulk * 0.66, h * 1.28, 0.04, 5), color: FLINT, bone: Age1Bone.Weapon });
  } else if (weapon === "staff") {
    parts.push({ geometry: cyl(0.025, 0.03, 1.2, bulk * 0.6, h * 0.62, 0.02, 5), color: WOOD, bone: Age1Bone.Weapon });
    parts.push({ geometry: sphere(0.07, bulk * 0.6, h * 1.24, 0.02, 6), color: 0xd4a054, bone: Age1Bone.Weapon });
  } else if (weapon === "hero") {
    parts.push({ geometry: cyl(0.04, 0.055, 0.78, bulk * 0.74, h * 0.48, 0.08, 6), color: WOOD, bone: Age1Bone.Weapon });
    parts.push({ geometry: sphere(0.14, bulk * 0.74, h * 0.9, 0.08, 7), color: FLINT, bone: Age1Bone.Weapon });
    parts.push({ geometry: box(0.18, 0.08, 0.18, 0, h * 1.08, 0), color: 0xd4a054, bone: Age1Bone.Head, team: true });
  } else {
    parts.push({ geometry: sphere(0.1, bulk * 0.55, h * 0.4, 0.12, 6), color: HIDE, bone: Age1Bone.Weapon });
  }
  parts.push({ geometry: box(0.16, 0.12, 0.1, 0, h * 0.58, 0.2), color: HIDE, bone: Age1Bone.Carry });
  return merge(parts);
}

function cartMesh(): THREE.BufferGeometry {
  return merge([
    { geometry: ring(0.72), color: 0xffffff, bone: Age1Bone.Root, team: true },
    { geometry: box(1.45, 0.16, 0.85, 0, 0.4, 0), color: WOOD, bone: Age1Bone.Pelvis },
    { geometry: box(1.3, 0.28, 0.72, 0.04, 0.62, 0), color: HIDE, bone: Age1Bone.Spine, team: true },
    { geometry: cyl(0.2, 0.2, 0.1, -0.42, 0.22, 0.42, 8), color: 0x3a2a1c, bone: Age1Bone.ArmL },
    { geometry: cyl(0.2, 0.2, 0.1, 0.42, 0.22, 0.42, 8), color: 0x3a2a1c, bone: Age1Bone.ArmR },
    { geometry: cyl(0.2, 0.2, 0.1, -0.42, 0.22, -0.42, 8), color: 0x3a2a1c, bone: Age1Bone.LegL },
    { geometry: cyl(0.2, 0.2, 0.1, 0.42, 0.22, -0.42, 8), color: 0x3a2a1c, bone: Age1Bone.LegR },
    { geometry: cone(0.07, 0.32, 0.72, 0.78, 0.18, 5), color: FLINT, bone: Age1Bone.Weapon },
    { geometry: cone(0.07, 0.32, 0.72, 0.78, -0.18, 5), color: FLINT, bone: Age1Bone.Weapon },
    { geometry: cone(0.07, 0.32, 0.72, 0.78, 0, 5), color: FLINT, bone: Age1Bone.Weapon },
    { geometry: box(0.08, 0.5, 0.08, -0.55, 0.7, 0), color: WOOD, bone: Age1Bone.Carry },
  ]);
}

function quadruped(kind: "deer" | "boar" | "wolf"): THREE.BufferGeometry {
  const hide = kind === "deer" ? 0xa07848 : kind === "boar" ? 0x5a4030 : 0x6a6a62;
  const belly = kind === "wolf" ? 0x8a8a80 : 0xc4b090;
  const dark = 0x2a2218;
  const scale = kind === "boar" ? 0.92 : kind === "wolf" ? 0.88 : 1;
  const parts: Part[] = [
    { geometry: sphere(0.28 * scale, 0, 0.5 * scale, 0, 7), color: hide, bone: Age1Bone.Pelvis },
    { geometry: sphere(0.2 * scale, 0.28 * scale, 0.54 * scale, 0, 6), color: hide, bone: Age1Bone.Spine },
    { geometry: sphere(0.16 * scale, 0.02, 0.38 * scale, 0, 6), color: belly, bone: Age1Bone.Pelvis },
    { geometry: sphere(0.11 * scale, 0.48 * scale, 0.62 * scale, 0, 6), color: hide, bone: Age1Bone.Head },
    { geometry: cyl(0.05 * scale, 0.07 * scale, 0.22 * scale, 0.4 * scale, 0.58 * scale, 0, 5), color: hide, bone: Age1Bone.Head },
    { geometry: cyl(0.045 * scale, 0.05 * scale, 0.28 * scale, 0.16 * scale, 0.22 * scale, 0.1 * scale, 5), color: dark, bone: Age1Bone.ArmL },
    { geometry: cyl(0.045 * scale, 0.05 * scale, 0.28 * scale, 0.16 * scale, 0.22 * scale, -0.1 * scale, 5), color: dark, bone: Age1Bone.ArmR },
    { geometry: cyl(0.045 * scale, 0.05 * scale, 0.28 * scale, -0.18 * scale, 0.22 * scale, 0.1 * scale, 5), color: dark, bone: Age1Bone.LegL },
    { geometry: cyl(0.045 * scale, 0.05 * scale, 0.28 * scale, -0.18 * scale, 0.22 * scale, -0.1 * scale, 5), color: dark, bone: Age1Bone.LegR },
    { geometry: box(0.18 * scale, 0.05 * scale, 0.05 * scale, -0.4 * scale, 0.5 * scale, 0), color: hide, bone: Age1Bone.Carry },
  ];
  if (kind === "deer") {
    parts.push({ geometry: cone(0.03, 0.28, 0.52, 0.78, 0.06, 5), color: 0xd8c8a0, bone: Age1Bone.Weapon });
    parts.push({ geometry: cone(0.03, 0.28, 0.52, 0.78, -0.06, 5), color: 0xd8c8a0, bone: Age1Bone.Weapon });
    parts.push({ geometry: cone(0.04, 0.1, 0.5, 0.68, 0.08, 5), color: hide, bone: Age1Bone.Head });
    parts.push({ geometry: cone(0.04, 0.1, 0.5, 0.68, -0.08, 5), color: hide, bone: Age1Bone.Head });
  } else if (kind === "boar") {
    parts.push({ geometry: cone(0.05, 0.16, 0.62, 0.5, 0, 5), color: 0xc4b090, bone: Age1Bone.Head });
    parts.push({ geometry: cone(0.025, 0.1, 0.58, 0.46, 0.07, 4), color: 0xe8dcc0, bone: Age1Bone.Weapon });
    parts.push({ geometry: cone(0.025, 0.1, 0.58, 0.46, -0.07, 4), color: 0xe8dcc0, bone: Age1Bone.Weapon });
  } else {
    parts.push({ geometry: cone(0.06, 0.18, 0.62, 0.52, 0, 5), color: hide, bone: Age1Bone.Head });
    parts.push({ geometry: cone(0.04, 0.12, 0.48, 0.68, 0.07, 5), color: dark, bone: Age1Bone.Head });
    parts.push({ geometry: cone(0.04, 0.12, 0.48, 0.68, -0.07, 5), color: dark, bone: Age1Bone.Head });
  }
  return merge(parts);
}

function simplifyCombat(close: THREE.BufferGeometry): THREE.BufferGeometry {
  return close.clone();
}

function kit(
  id: string,
  rig: RigKind,
  close: THREE.BufferGeometry,
  impostorW: number,
  impostorH: number,
  color: number,
): Age1MeshKit {
  return {
    id,
    rig,
    close,
    combat: simplifyCombat(close),
    strategic: impostor(impostorW, impostorH, color),
    impostorW,
    impostorH,
  };
}

export const AGE1_UNIT_IDS = [
  "civilian",
  "civilian_f",
  "clubman",
  "rock_slinger",
  "trail_scout",
  "hearth_shaman",
  "hero_a1",
  "spiked_ram_cart",
  "hunter",
  "spear_thrower",
  "deer",
  "sheep",
  "boar",
  "wolf",
] as const;

export function isAge1RenderedUnit(unitId: string): boolean {
  return (
    unitId === "civilian" ||
    unitId === "clubman" ||
    unitId === "rock_slinger" ||
    unitId === "trail_scout" ||
    unitId === "hearth_shaman" ||
    unitId === "hero_a1" ||
    unitId === "spiked_ram_cart"
  );
}

export function buildAge1UnitKit(unitId: string): Age1MeshKit {
  switch (unitId) {
    case "civilian":
      return kit("civilian", "humanoid", humanoid({ weapon: "axe", fur: 0x6d7a48, hide: 0x7a5a38 }), 0.72, 1.22, 0x6d7a48);
    case "civilian_f":
      return kit(
        "civilian_f",
        "humanoid",
        humanoid({ female: true, weapon: "none", fur: 0x7a6a48, hide: 0x8a6240, hair: 0x3a2818 }),
        0.7,
        1.16,
        0x7a6a48,
      );
    case "clubman":
      return kit("clubman", "humanoid", humanoid({ bulk: 0.32, weapon: "club", fur: 0x5a3a28, cloak: true }), 0.82, 1.28, 0x5a3a28);
    case "rock_slinger":
      return kit("rock_slinger", "humanoid", humanoid({ weapon: "sling", fur: 0x6d7c68, hide: 0x8a7050 }), 0.72, 1.22, 0x6d7c68);
    case "trail_scout":
      return kit(
        "trail_scout",
        "humanoid",
        humanoid({ height: 1.22, weapon: "spear", fur: 0x3f5a3a, hide: 0x5a4a32, cloak: true }),
        0.72,
        1.28,
        0x3f5a3a,
      );
    case "hearth_shaman":
      return kit(
        "hearth_shaman",
        "humanoid",
        humanoid({ height: 1.26, weapon: "staff", fur: 0xa34b32, hide: 0xc4a574, cloak: true }),
        0.76,
        1.32,
        0xa34b32,
      );
    case "hero_a1":
      return kit(
        "hero_a1",
        "humanoid",
        humanoid({ height: 1.38, bulk: 0.36, weapon: "hero", fur: 0x6a4030, hide: 0x8a3030, cloak: true }),
        0.95,
        1.5,
        0x8a3030,
      );
    case "spiked_ram_cart":
      return kit("spiked_ram_cart", "cart", cartMesh(), 1.6, 1.05, 0x7a5230);
    case "hunter":
      return kit("hunter", "humanoid", humanoid({ weapon: "spear", fur: 0x5a4a30, hide: 0x6a5038 }), 0.74, 1.24, 0x5a4a30);
    case "spear_thrower":
      return kit("spear_thrower", "humanoid", humanoid({ weapon: "spear", fur: 0x6e7f9a, hide: 0x7a6848 }), 0.74, 1.4, 0x6e7f9a);
    case "sheep": {
      const close = sheepGeometry();
      return { id: unitId, rig: "quadruped", close, combat: close,
        strategic: sheepSilhouette(close), animatedDistance: true, impostorW: 1.18, impostorH: .82 };
    }
    case "deer":
      return kit("deer", "quadruped", quadruped("deer"), 1.05, 0.95, 0xa07848);
    case "boar":
      return kit("boar", "quadruped", quadruped("boar"), 0.95, 0.7, 0x5a4030);
    case "wolf":
      return kit("wolf", "quadruped", quadruped("wolf"), 0.95, 0.72, 0x6a6a62);
    default:
      return kit(unitId, "humanoid", humanoid({}), 0.7, 1.2, FUR);
  }
}

export function teamMaskCoverageAge1(geometry: THREE.BufferGeometry): number {
  const mask = geometry.getAttribute("teamMask");
  if (mask === undefined) return 0;
  let painted = 0;
  for (let i = 0; i < mask.count; i++) {
    if (mask.getX(i) >= 0.5) painted += 1;
  }
  return mask.count === 0 ? 0 : painted / mask.count;
}
