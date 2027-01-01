import { refineBearing } from "./bearing";
import { dressBearing } from "./hearthTrim";
import { makeRamCart } from "./ramCart";
import { HEARTH_ASSETS, compileHearth, makeDistanceMeshes } from "./hearth";
/**
 * Load CC0 Quaternius GLBs, restyle to Age 1 fur/hide + team cloth, attach
 * tools, normalize scale, and bake VAT kits for the instanced unit layer.
 */

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Age1MeshKit } from "./meshes";
import { bakeSkinnedVat, buildVatGeometry, ANIMAL_CLIP_MAP, HUMAN_CLIP_MAP } from "./bakeSkinned";
import type { BakedVat } from "./bake";

export interface LoadedAge1Kit {
  kit: Age1MeshKit;
  vat: BakedVat;
}

interface KitSpec {
  visualId: string;
  url: string;
  height: number;
  animal?: boolean;
  tool?: "axe" | "spear" | "staff" | "basket" | "club";
  fur: number;
  hide: number;
  scaleBoost?: number;
}

const BASE = `${import.meta.env.BASE_URL}assets/age1/units/`;

const SPECS: readonly KitSpec[] = [
  { visualId: "civilian", url: "civilian_m.glb", height: 1.32, tool: "axe", fur: 0x6a4630, hide: 0xb08958 },
  { visualId: "civilian_f", url: "civilian_f.glb", height: 1.26, tool: "basket", fur: 0x7a5438, hide: 0xb89260 },
  { visualId: "clubman", url: "warrior_m.glb", height: 1.28, tool: "club", fur: 0x5a3a28, hide: 0x6a4030, scaleBoost: 1.04 },
  { visualId: "rock_slinger", url: "civilian_m.glb", height: 1.2, tool: "basket", fur: 0x6d7c68, hide: 0x8a7050 },
  { visualId: "trail_scout", url: "warrior_m.glb", height: 1.24, tool: "spear", fur: 0x3f5a3a, hide: 0x5a4a32 },
  { visualId: "hearth_shaman", url: "civilian_f.glb", height: 1.26, tool: "staff", fur: 0xa34b32, hide: 0xc4a574 },
  { visualId: "hero_a1", url: "warrior_m.glb", height: 1.42, tool: "club", fur: 0x6a4030, hide: 0x8a3030, scaleBoost: 1.08 },
  { visualId: "deer", url: "deer.glb", height: 1.55, animal: true, fur: 0xa07848, hide: 0xd8c4a0 },
  { visualId: "boar", url: "boar.glb", height: 0.82, animal: true, fur: 0x5a4030, hide: 0x6a5040 },
  { visualId: "wolf", url: "wolf.glb", height: 0.88, animal: true, fur: 0x6a6a62, hide: 0x8a8a80 },
];

const loader = new GLTFLoader();
const cache = new Map<string, Promise<THREE.Group>>();

function loadScene(file: string): Promise<THREE.Group> {
  const hit = cache.get(file);
  if (hit !== undefined) return hit;
  const pending = loader.loadAsync(BASE + file).then((gltf) => {
    const root = gltf.scene;
    root.userData.animations = gltf.animations;
    return root;
  });
  cache.set(file, pending);
  return pending;
}

function hexRgb(hex: number): THREE.Color {
  return new THREE.Color(hex);
}

function materialName(mesh: THREE.Mesh): string {
  const mat = mesh.material;
  if (Array.isArray(mat)) return (mat[0]?.name ?? "").toLowerCase();
  return (mat?.name ?? "").toLowerCase();
}

function restyleMesh(mesh: THREE.Mesh, spec: KitSpec): void {
  mesh.geometry = mesh.geometry.clone();
  const geo = mesh.geometry;
  const count = geo.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  const masks = new Float32Array(count);
  const name = materialName(mesh);
  const fur = hexRgb(spec.fur);
  const hide = hexRgb(spec.hide);
  const skin = hexRgb(0xc49a72);
  const hair = hexRgb(0x2e2218);
  let color = fur;
  let team = 0;
  if (spec.animal === true) {
    if (name.includes("hoof") || name.includes("nose") || name.includes("eye_black") || name.includes("dark")) color = hair;
    else if (name.includes("eye_white")) color = hexRgb(0xf2efe6);
    else if (name.includes("light") || name.includes("belly")) color = hide;
    else color = fur;
  } else if (name.includes("skin") || name.includes("face") || name.includes("eye")) {
    color = skin;
  } else if (name.includes("hair")) {
    color = hair;
  } else if (name.includes("pant") || name.includes("sock") || name.includes("belt")) {
    color = hide;
  } else if (name.includes("shirt") || name.includes("texture") || name.length === 0) {
    color = fur;
    team = 0;
  }
  const pos = geo.getAttribute("position");
  geo.computeBoundingBox();
  const minY = geo.boundingBox?.min.y ?? 0;
  const maxY = geo.boundingBox?.max.y ?? 1;
  const span = Math.max(0.001, maxY - minY);
  for (let i = 0; i < count; i++) {
    const yn = (pos.getY(i) - minY) / span;
    let c = color;
    let mask = team;
    if (spec.animal !== true && (name.includes("texture") || name.length === 0)) {
      if (yn > 0.86) c = hair;
      else if (yn > 0.74) c = skin;
      else if (yn < 0.42) c = hide;
      else {
        c = fur;
        mask = yn > 0.48 && yn < 0.58 ? 1 : 0;
      }
    }
    if (spec.animal !== true && name.includes("shirt") && yn > 0.5 && yn < 0.62) mask = 1;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    masks[i] = mask;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("teamMask", new THREE.BufferAttribute(masks, 1));
  mesh.material = new THREE.MeshLambertMaterial({ vertexColors: true });
}

function findBone(root: THREE.Object3D, names: readonly string[]): THREE.Object3D | undefined {
  let found: THREE.Object3D | undefined;
  root.traverse((obj) => {
    if (found !== undefined) return;
    if (names.some((n) => obj.name === n || obj.name.endsWith(n))) found = obj;
  });
  return found;
}

function paintSolid(geo: THREE.BufferGeometry, hex: number, team: boolean): void {
  const count = geo.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  const masks = new Float32Array(count);
  const c = hexRgb(hex);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    masks[i] = team ? 1 : 0;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("teamMask", new THREE.BufferAttribute(masks, 1));
}

async function attachTool(root: THREE.Object3D, spec: KitSpec): Promise<void> {
  if (spec.tool === undefined) return;
  const hand =
    findBone(root, ["RightHand", "Palm.R", "Fist.R", "MiddleHand.R", "Hand.R"]) ??
    findBone(root, ["LeftHand", "Palm.L"]);
  if (hand === undefined) return;
  let tool: THREE.Object3D;
  if (spec.tool === "axe") {
    const src = await loadScene("axe.glb");
    tool = src.clone(true);
    tool.scale.setScalar(0.55);
    tool.rotation.set(0.2, 0, 1.2);
  } else if (spec.tool === "spear") {
    const src = await loadScene("spear.glb");
    tool = src.clone(true);
    tool.scale.setScalar(0.012);
    tool.rotation.set(1.4, 0, 0);
  } else if (spec.tool === "staff") {
    const src = await loadScene("staff.glb");
    tool = src.clone(true);
    tool.scale.setScalar(0.55);
  } else if (spec.tool === "club") {
    const geo = new THREE.CylinderGeometry(0.035, 0.055, 0.62, 6);
    paintSolid(geo, 0x5a3a22, false);
    tool = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  } else {
    const geo = new THREE.CylinderGeometry(0.11, 0.09, 0.12, 8);
    paintSolid(geo, 0xb08958, false);
    tool = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  }
  tool.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh === true) restyleMesh(mesh, { ...spec, animal: true, fur: 0x6b4423, hide: 0x9aa0a8 });
  });
  hand.add(tool);
}

function addTeamCloth(root: THREE.Object3D, spec: KitSpec): void {
  if (spec.animal === true) return;
  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.08), new THREE.MeshLambertMaterial({ vertexColors: true }));
  paintSolid(sash.geometry, spec.fur, true);
  sash.position.set(0, spec.height * 0.52, 0.12);
  root.add(sash);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.38, 16), new THREE.MeshLambertMaterial({ vertexColors: true }));
  ring.geometry.rotateX(-Math.PI / 2);
  paintSolid(ring.geometry, spec.fur, true);
  ring.position.y = 0.02;
  root.add(ring);
}

function normalizeRoot(root: THREE.Object3D, targetHeight: number): void {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  const height = Math.max(0.001, size.y);
  const scale = targetHeight / height;
  root.scale.multiplyScalar(scale);
  root.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(root);
  root.position.y -= box2.min.y;
  const cx = (box2.min.x + box2.max.x) * 0.5;
  const cz = (box2.min.z + box2.max.z) * 0.5;
  root.position.x -= cx;
  root.position.z -= cz;
  root.updateMatrixWorld(true);
}

function impostor(width: number, height: number, color: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, height);
  g.translate(0, height * 0.5, 0);
  paintSolid(g, color, true);
  const ids = new Float32Array(g.getAttribute("position").count);
  for (let i = 0; i < ids.length; i++) ids[i] = i;
  g.setAttribute("vertexIndex", new THREE.BufferAttribute(ids, 1));
  return g;
}

export async function loadAge1GltfKit(visualId: string): Promise<LoadedAge1Kit | undefined> {
  if (visualId === "spiked_ram_cart") return makeRamCart();
  const spec = SPECS.find((s) => s.visualId === visualId);
  if (spec === undefined) return undefined;
  const authored = HEARTH_ASSETS[visualId];
  if (authored) {
    // Character GLBs are self-contained, GPU-ready derivatives of the masters.
    // Avoid loading a Draco decoder or attaching a second weapon at runtime.
    const { scene, animations } = await loader.loadAsync(`${BASE}${authored}?v=${visualId==="hero_a1"?9:7}`);
    const height = spec.height * (spec.scaleBoost ?? 1);
    refineBearing(animations, visualId);
    dressBearing(animations,visualId);
    const { geo, vat, formation, cuts } = compileHearth(scene, animations, height, visualId);
    const distance = await makeDistanceMeshes(geo, vat, formation, cuts).catch(() => ({combat:geo,strategic:geo.clone()}));
    return {
      kit: {
        id: visualId, rig: "humanoid", close: geo, ...distance,
        impostorW: .70, impostorH: height,
      }, vat,
    };
  }
  const src = await loadScene(spec.url);
  const root = cloneSkinned(src) as THREE.Object3D;
  const animations = (src.userData.animations as THREE.AnimationClip[] | undefined) ?? [];
  const split: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh === true) split.push(mesh);
  });
  const fauna = spec.animal ? await import("./fauna") : undefined;
  if (fauna) await fauna.dressFauna(root, split, spec.visualId);
  else for (const mesh of split) restyleMesh(mesh, spec);
  await attachTool(root, spec);
  normalizeRoot(root, spec.height * (spec.scaleBoost ?? 1));
  addTeamCloth(root, spec);
  const close = buildVatGeometry(root);
  const clips = fauna && spec.visualId === "boar" ? fauna.boarClips(animations) : animations;
  const vat = bakeSkinnedVat(root, clips, spec.animal === true ? ANIMAL_CLIP_MAP : HUMAN_CLIP_MAP);
  const kit: Age1MeshKit = {
    id: visualId,
    rig: spec.animal === true ? "quadruped" : "humanoid",
    close,
    combat: close,
    animatedDistance: !!fauna,
    strategic: fauna ? fauna.faunaSilhouette(close) : impostor(.62, spec.height, spec.fur),
    impostorW: spec.animal === true ? 1.05 : 0.78,
    impostorH: spec.height,
  };
  return { kit, vat };
}

export function age1GltfVisualIds(): string[] {
  return [...SPECS.map((s) => s.visualId), "spiked_ram_cart"];
}
