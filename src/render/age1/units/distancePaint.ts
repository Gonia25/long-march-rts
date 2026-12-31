import type * as THREE from "three";

export type Cuts = [number[],number[],number[]];

/** Each GLB part carries its field, combat and strategic triangle lists.
 * Join them in exactly the same order as the close mesh. Local unsigned
 * shorts address vertices, never animation columns or skeleton joints.
 * The civilization pin is attached at load time and stays at every tier.
 */
export function readCuts(parts: THREE.Mesh[]): Cuts | undefined {
  const cuts: Cuts = [[],[],[]];
  let start = 0;
  for (const part of parts) {
    const count = part.geometry.getAttribute("position").count;
    const local: unknown = part.userData.distanceIndices;
    if (part.name === "Clasp") {
      for (const tier of cuts) for (const i of part.geometry.index!.array) tier.push(start+i);
    } else {
      if (!Array.isArray(local) || local.length!==cuts.length) return;
      for (const [level,tier] of cuts.entries()) {
        const bytes = atob(local[level]);
        if (!bytes.length || bytes.length % 6) return;
        for (let k=0;k<bytes.length;k+=2) {
          const index = bytes.charCodeAt(k) | (bytes.charCodeAt(k+1)<<8);
          if (index>=count) return;
          tier.push(start+index);
        }
      }
    }
    start += count;
  }
  return cuts;
}
