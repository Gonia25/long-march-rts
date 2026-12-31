import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { MARCH_LIFT } from "./eraUnits/motion";
import { instanceData } from "./age1/units/instanceBuffers";
import { writeMarchTransform } from "./march";

describe("March placement streams", () => {
  it.each([true,false])("matches Three's full matrix at every heading (planar %s)", planar => {
    const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 3);
    const stream = instanceData(4, 3);
    if (planar) mesh.geometry.setAttribute("instancePlanar", stream);
    const dummy = new THREE.Object3D();
    for (let i=-128; i<=128; ++i) {
      const x = i*.123456, z = 173-i*.921, facing = i*Math.PI/32;
      dummy.position.set(x, MARCH_LIFT, z);
      dummy.rotation.set(0,Math.PI/2-facing,0);
      dummy.updateMatrix();
      writeMarchTransform(mesh,1,x,z,facing);
      const actual = mesh.instanceMatrix.array.slice(16,32);
      const expected = new Float32Array(dummy.matrix.elements);
      // The full quaternion path can produce signed zeros on the fixed axes.
      expect(actual.every((v,j) => v === expected[j])).toBe(true);
      if (planar) {
        const [a,b,c,d] = stream.array.slice(4,8) as Float32Array;
        expect(a === expected[0] && b === expected[8] && c === expected[12] && d === expected[14]).toBe(true);
      }
    }
    mesh.dispose(); mesh.geometry.dispose(); mesh.material.dispose();
  });
});
