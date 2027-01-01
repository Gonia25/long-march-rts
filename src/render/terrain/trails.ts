/**
 * Stamp paths once in terrain coordinates, before material blending. Village
 * lanes start at rotated thresholds. The main lane curves past the houses
 * towards open ground and fades out if it approaches a river.
 */
import type { BuildingStamp, TerrainMapView } from "./types";
import { TerrainId } from "./types";
import { clamp01, fade, fbm, lerp } from "./noise";

interface Point {
  x: number;
  z: number;
}

function localOffset(b: BuildingStamp, right: number, forward: number): Point {
  const yaw = b.yaw ?? 0;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return {
    x: b.tileX + b.footprintW * .5 + c * right + s * forward,
    z: b.tileY + b.footprintH * .5 - s * right + c * forward,
  };
}

function between(a: Point, b: Point, ratio: number): Point {
  return {x: lerp(a.x, b.x, ratio), z: lerp(a.z, b.z, ratio)};
}

export function stampWear(
  path: Float32Array, dirt: Float32Array, map: TerrainMapView,
  scale: number, stamps: readonly BuildingStamp[], touched?: number[],
): void {
  const w = map.width * scale, h = map.height * scale;

  function dab(x: number, z: number, radius: number, strength: number, scuff = 0): void {
    const cx = x * scale, cy = z * scale, r = radius * scale;
    const minX = Math.max(0, Math.floor(cx - r)), maxX = Math.min(w - 1, Math.ceil(cx + r));
    const minY = Math.max(0, Math.floor(cy - r)), maxY = Math.min(h - 1, Math.ceil(cy + r));
    for (let j = minY; j <= maxY; j++) {
      for (let i = minX; i <= maxX; i++) {
        const d2 = ((i + .5 - cx)**2 + (j + .5 - cy)**2) / (r * r);
        if (d2 >= 1) continue;
        const ix = j * w + i;
        if (touched && !dirt[ix]) touched.push(ix);
        if (strength > 0) {
          const wear = strength * fade(clamp01((1 - d2) * 1.17));
          path[ix] = Math.max(path[ix] ?? 0, wear);
        }
        dirt[ix] = Math.max(dirt[ix] ?? 0, (1 - d2) * (.34 + scuff));
      }
    }
  }

  function lane(a: Point, b: Point, c: Point, d: Point, radius: number, exit = false): void {
    const steps = Math.ceil((Math.hypot(d.x - a.x, d.z - a.z) + 1) * scale);
    for (let n = 0; n <= steps; n++) {
      const t = n / steps;
      const ab = between(a, b, t), bc = between(b, c, t), cd = between(c, d, t);
      const left = between(ab, bc, t), right = between(bc, cd, t);
      const p = between(left, right, t);
      if (p.x < 0 || p.z < 0 || p.x >= map.width || p.z >= map.height) continue;
      const tile = map.tiles[Math.floor(p.z) * map.width + Math.floor(p.x)];
      if (tile === TerrainId.Water) break;
      const warp = fbm(p.x * .8, p.z * .8, 41, 2) - .5;
      const wear = exit ? 1 - fade(clamp01((t - .49) * 1.97)) : 1;
      const x = p.x + warp * .59, z = p.z - warp * .53;
      const width = radius * (1 + warp * .75);
      dab(x, z, width, wear * .92);
      // Ribbons of compressed soil follow the tangent of the lane. Break
      // them up on bends and stagger the two sides of a busy approach.
      const dx = right.x - left.x, dz = right.z - left.z;
      const length = Math.hypot(dx, dz);
      if (length < .001 || wear < .15) continue;
      const cut = fbm(x*1.21, z*1.21, 623, 2);
      const reach = width*(.11 + .38*cut)/length;
      dab(x + dz*reach, z - dx*reach, .21 + width*.155, 0, wear*(.27 + .54*cut));
      if (radius > .9) {
        dab(x - dz*reach, z + dx*reach, .27 + width*.083, 0, wear*(.68 - .57*cut));
      }
    }
  }

  const centers = stamps.map(b => localOffset(b, 0, 0));
  // Nearby targets must be within 14 tiles. A 14-tile cell index leaves
  // the exact original weighted distance rule and stamp-order tie intact
  // while avoiding a complete all-building scan in a large settlement.
  const key=(x:number,z:number)=>Math.floor(x/14)*65536+Math.floor(z/14);
  const local=stamps.length>=64&&centers.every(p=>Math.abs(p.x)<32768&&Math.abs(p.z)<32768)?
    new Map<number,number[]>():undefined;
  if(local)for(let i=0;i<centers.length;i++){
    const p=centers[i]!,k=key(p.x,p.z),list=local.get(k);
    if(list)list.push(i);else local.set(k,[i]);
  }
  for (const [i, stamp] of stamps.entries()) {
    const center = centers[i]!;
    const size = Math.max(stamp.footprintW, stamp.footprintH) * .5;
    const threshold = localOffset(stamp, 0, stamp.footprintH * .5);
    dab(center.x, center.z, size * 1.24 + .43, .69);
    dab(threshold.x, threshold.z, stamp.centralHearth ? 1.65 : .97, .85);
    // Scuff the yard without painting an actual road. Offset towards
    // the doorway and let nearby thresholds run together. This only
    // affects earth colour, never the lane mask used to place foliage.
    const yard = between(center, threshold, .62);
    dab(yard.x, yard.z, stamp.centralHearth ? size + 7.1 : size + 2.35, 0, .063);
    if (stamp.centralHearth) {
      // The central fork leads between the berry patch and the front hut.
      const offset = (side: number, front: number) => localOffset(stamp, side, size + front);
      const bend = offset(-2.66, 3.64);
      lane(threshold, offset(-.12, 1.68), offset(-2.24, 1.92), bend, 1.13);
      lane(bend, offset(-4.27, 8.86), offset(-10.2, 9.9), offset(-15.9, 12.35), 1.24, true);
      continue;
    }
    // Connect small dwellings to the nearest central hearth ahead of
    // adjacent houses. Other isolated buildings form local paths.
    let nearest: BuildingStamp | undefined;
    let score = Infinity;
    if(local){
      let nearestIndex=Infinity;
      const k=key(center.x,center.z);
      for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
        const list=local.get(k+dx*65536+dz);
        if(!list)continue;
        for(const j of list){
          if(j===i)continue;
          const other=stamps[j]!,pos=centers[j]!;
          const dist=Math.hypot(center.x-pos.x,center.z-pos.z);
          const cost=other.centralHearth&&size<=1.5?dist*.24:dist;
          if(dist<14&&(cost<score||(cost===score&&j<nearestIndex))){
            nearest=other;score=cost;nearestIndex=j;
          }
        }
      }
    }else{
      // Keep the compact linear path for small villages and custom
      // coordinates outside the indexed range.
      for (const [j, other] of stamps.entries()) {
        if (j === i) continue;
        const pos = centers[j]!;
        const dist = Math.hypot(center.x - pos.x, center.z - pos.z);
        const cost = other.centralHearth && size <= 1.5 ? dist * .24 : dist;
        if (dist < 14 && cost < score) {
          nearest = other;
          score = cost;
        }
      }
    }
    if (!nearest) continue;
    const apron = localOffset(stamp, 0, stamp.footprintH * .5 + 1.45);
    const target = localOffset(nearest, 0, nearest.footprintH * .5);
    if (nearest.centralHearth) {
      const origin = localOffset(nearest, 0, 0);
      const yaw = nearest.yaw ?? 0;
      const side = Math.cos(yaw) * (threshold.x - origin.x) - Math.sin(yaw) * (threshold.z - origin.z);
      const verge = localOffset(nearest, Math.sign(side) * (nearest.footprintW * .5 + .83), 1.03);
      lane(threshold, apron, verge, target, .755);
    } else {
      lane(threshold, apron, between(apron, target, .58), target, .68);
    }
  }
}
