import * as THREE from "three";

export type Sample = { part: Pick<THREE.Mesh, "geometry" | "matrixWorld">; index: number };

/**
 * A palette maps bind-space points directly to world space. Compute each
 * joint matrix once per frame, then use its linear part for the normal too.
 * The Hearth assets have fixed bind vertices and no morph targets.
 */
export function poseSampler(samples: Sample[]) {
  const rigs = new Map<THREE.SkinnedMesh, THREE.Matrix4[]>();
  const entries = samples.map(({ part, index }) => {
    const g = part.geometry;
    const position = new THREE.Vector3().fromBufferAttribute(g.getAttribute("position"), index);
    const normal = new THREE.Vector3(0, 1, 0);
    if (g.hasAttribute("normal")) normal.fromBufferAttribute(g.getAttribute("normal"), index);
    const links: { transform: THREE.Matrix4; weight: number }[] = [];
    if (part instanceof THREE.SkinnedMesh) {
      let rig = rigs.get(part);
      if (!rig) {
        rig = part.skeleton.bones.map(() => new THREE.Matrix4());
        rigs.set(part, rig);
      }
      const weights = g.getAttribute("skinWeight"), joints = g.getAttribute("skinIndex");
      for (let k = 0; k < weights.itemSize; k++) {
        const weight = weights.getComponent(index, k);
        if (weight) links.push({ transform: rig[joints.getComponent(index, k)]!, weight });
      }
    }
    return { position, normal, links, world: part.matrixWorld };
  });
  const matrix = new THREE.Matrix4(), p = new THREE.Vector3(), n = new THREE.Vector3();
  const linear = new THREE.Matrix3();
  return {
    update() {
      for (const [part, rig] of rigs) {
        matrix.multiplyMatrices(part.matrixWorld, part.bindMatrixInverse);
        const { bones, boneInverses } = part.skeleton;
        for (let i = 0; i < rig.length; i++) {
          rig[i]!.multiplyMatrices(matrix, bones[i]!.matrixWorld).multiply(boneInverses[i]!).multiply(part.bindMatrix);
        }
      }
    },
    read(v: number, position: THREE.Vector3, normal: THREE.Vector3) {
      const entry = entries[v]!;
      if (!entry.links.length) {
        position.copy(entry.position).applyMatrix4(entry.world);
        normal.copy(entry.normal).transformDirection(entry.world);
        return false;
      }
      if (entry.links.length === 1 && entry.links[0]!.weight === 1) {
        // Rigid binding on fingers, ankles, headwear and most torso
        // points. Use the prepared joint matrix directly, retaining
        // weighted blending around moving joints.
        const transform = entry.links[0]!.transform;
        position.copy(entry.position).applyMatrix4(transform);
        normal.copy(entry.normal).transformDirection(transform);
        return true;
      }
      position.set(0, 0, 0);
      normal.set(0, 0, 0);
      for (const { transform, weight } of entry.links) {
        position.addScaledVector(p.copy(entry.position).applyMatrix4(transform), weight);
        normal.addScaledVector(n.copy(entry.normal).applyMatrix3(linear.setFromMatrix4(transform)), weight);
      }
      normal.normalize();
      return true;
    },
  };
}
