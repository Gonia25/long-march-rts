/**
 * Original procedural Age 1 settlement props: palisade stakes, log/stone piles,
 * berry bushes, hide racks, rocks, ferns, and grass tufts.
 */

import * as THREE from "three";
import { billboard, box, cone, crossedPlanes, cyl, merge, paint, sphere } from "./geom";

export interface PropKit {
  close: THREE.BufferGeometry;
  combat: THREE.BufferGeometry;
  strategic: THREE.BufferGeometry;
}

const WOOD = 0x6b4423;
const WOOD_DARK = 0x4a3018;
const BARK = 0x7a5230;
const STONE = 0x8a8680;
const STONE_DARK = 0x6a6660;
const LEAF = 0x39491c;
const LEAF_LIT = 0x66752d;
const BERRY = 0xe02027;
const HIDE = 0xc4a070;
const HIDE_DARK = 0x8a5a32;

function palisadeClose(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const x = -0.72 + i * 0.36;
    const h = 1.18 + (i % 2) * 0.1;
    parts.push(paint(cyl(0.055, 0.07, h, x, h * 0.5, 0, 5), i % 2 === 0 ? WOOD : BARK));
    parts.push(paint(cone(0.07, 0.18, x, h + 0.06, 0, 5), WOOD_DARK));
  }
  parts.push(paint(box(1.7, 0.07, 0.07, 0, 0.42, 0.06), WOOD_DARK));
  parts.push(paint(box(1.7, 0.07, 0.07, 0, 0.86, 0.06), WOOD_DARK));
  return merge(parts);
}

function palisadeCombat(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const x = -0.6 + i * 0.4;
    parts.push(paint(cyl(0.06, 0.075, 1.15, x, 0.58, 0, 4), WOOD));
    parts.push(paint(cone(0.075, 0.16, x, 1.22, 0, 4), WOOD_DARK));
  }
  parts.push(paint(box(1.55, 0.08, 0.06, 0, 0.7, 0.05), WOOD_DARK));
  return merge(parts);
}

function log(radius: number, length: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(radius, radius * 1.05, length, 6);
  g.rotateZ(Math.PI / 2);
  g.translate(x, y, z);
  return paint(g, color);
}

function logPileClose(): THREE.BufferGeometry {
  return merge([
    log(0.11, 1.15, 0, 0.12, -0.16, WOOD),
    log(0.1, 1.05, 0.04, 0.12, 0.12, BARK),
    log(0.1, 1.1, -0.02, 0.32, -0.02, WOOD_DARK),
    log(0.09, 0.95, 0.02, 0.5, 0.04, BARK),
    log(0.08, 0.82, 0, 0.66, -0.02, WOOD),
  ]);
}

function stonePileClose(): THREE.BufferGeometry {
  const rock = (r: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry => {
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.scale(1.15, 0.78, 0.95);
    g.translate(x, y, z);
    return paint(g, color);
  };
  return merge([
    rock(0.22, -0.16, 0.14, 0.04, STONE),
    rock(0.2, 0.18, 0.13, -0.06, STONE_DARK),
    rock(0.18, 0.02, 0.14, 0.16, STONE),
    rock(0.16, -0.04, 0.32, -0.02, STONE_DARK),
    rock(0.14, 0.12, 0.3, 0.1, STONE),
    rock(0.12, -0.1, 0.42, 0.04, 0x9a968e),
  ]);
}

function berryBushClose(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    paint(sphere(0.32, 0, 0.28, 0, 6), LEAF),
    paint(sphere(0.24, 0.2, 0.26, 0.08, 5), LEAF_LIT),
    paint(sphere(0.22, -0.18, 0.24, -0.06, 5), 0x303d15),
    paint(sphere(0.18, 0.04, 0.42, -0.04, 5), LEAF_LIT),
  ];
  const berries: Array<[number, number, number]> = [
    [0.12, 0.34, 0.18],
    [-0.14, 0.3, 0.16],
    [0.02, 0.4, -0.14],
    [0.2, 0.28, -0.08],
    [-0.08, 0.38, 0.08],
    [0.08, 0.22, 0.22],
    [-0.2, 0.26, -0.1],
    [0.16, 0.44, 0.04],
  ];
  for (const [x, y, z] of berries) parts.push(paint(sphere(0.038, x*1.27, y+.143, z*1.29, 5), BERRY));
  return merge(parts);
}

function hideRackClose(): THREE.BufferGeometry {
  return merge([
    paint(cyl(0.04, 0.05, 1.35, -0.42, 0.68, 0, 5), WOOD),
    paint(cyl(0.04, 0.05, 1.35, 0.42, 0.68, 0, 5), WOOD),
    paint(box(0.96, 0.06, 0.06, 0, 1.28, 0), WOOD_DARK),
    paint(box(0.38, 0.62, 0.04, -0.16, 0.92, 0.02), HIDE),
    paint(box(0.34, 0.54, 0.04, 0.2, 0.96, 0.02), HIDE_DARK),
    paint(box(0.08, 0.08, 0.08, -0.16, 1.24, 0.02), WOOD_DARK),
    paint(box(0.08, 0.08, 0.08, 0.2, 1.24, 0.02), WOOD_DARK),
  ]);
}

function rockClose(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.34, 1);
  g.scale(1.2, 0.7, 1.0);
  g.translate(0, 0.18, 0);
  return paint(g, STONE);
}

function rockCombat(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.32, 0);
  g.scale(1.15, 0.68, 0.95);
  g.translate(0, 0.16, 0);
  return paint(g, STONE);
}

export function buildPalisadeKit(): PropKit {
  return { close: palisadeClose(), combat: palisadeCombat(), strategic: billboard(1.7, 1.3, WOOD) };
}

export function buildLogPileKit(): PropKit {
  const close = logPileClose();
  return { close, combat: close.clone(), strategic: billboard(1.2, 0.7, WOOD) };
}

export function buildStonePileKit(): PropKit {
  const close = stonePileClose();
  return { close, combat: close.clone(), strategic: billboard(0.8, 0.55, STONE) };
}

export function buildBerryBushKit(): PropKit {
  const close = berryBushClose();
  return { close, combat: close.clone(), strategic: billboard(0.8, 0.7, LEAF) };
}

export function buildHideRackKit(): PropKit {
  const close = hideRackClose();
  return { close, combat: close.clone(), strategic: billboard(1.0, 1.3, HIDE) };
}

export function buildPropRockKit(): PropKit {
  return { close: rockClose(), combat: rockCombat(), strategic: rockCombat().clone() };
}

function whorl(count:number, grass:boolean):THREE.BufferGeometry{
  const parts:THREE.BufferGeometry[]=[];
  for(let i=0;i<count;i++){
    const a=2.4*i,r=(.56+.51*(i*17%11)/11)*(grass?.27:.49);
    const w=grass?.022:.061;
    const h=r*(grass?1.06:.84)*(.7+.6*Math.sin(a)*Math.sin(a));
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute([
       0,0,0,-w,h*.87,r*.49,0,h*.95,r*.45,0,h*.95,r*.45,w,h*.87,r*.49,0,0,0,
       0,h*.95,r*.45,-w,h*.87,r*.49,0,h*.59,r, 0,h*.59,r,w,h*.87,r*.49,0,h*.95,r*.45
    ],3));g.rotateY(a); g.computeVertexNormals();
    parts.push(paint(g,[0x506421,0x829142,0x556233,0x383e14][i%4]!));
  }
  return merge(parts);
}
export function buildPropFernKit():PropKit{
  return {close:whorl(15,false),combat:whorl(9,false),strategic:crossedPlanes(.09,.06,0x556233)};
}
export function buildPropGrassKit():PropKit{
  return {close:whorl(10,true),combat:whorl(6,true),strategic:crossedPlanes(.06,.04,0x556233)};
}
export function disposePropKit(kit: PropKit): void {
  kit.close.dispose();
  kit.combat.dispose();
  kit.strategic.dispose();
}

export function propGeometryForLod(kit: PropKit, lod: "close" | "combat" | "strategic"): THREE.BufferGeometry {
  if (lod === "close") return kit.close;
  if (lod === "combat") return kit.combat;
  return kit.strategic;
}
