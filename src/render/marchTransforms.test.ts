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
    // Include a repeated heading and a different heading in the same cache
    // bin. A cache hit must not reuse the previous actor's coordinates.
    const headings=Array.from({length:257},(_,i)=>(i-128)*Math.PI/32);
    headings.push(.031,.031,.032,.031,0,0);
    for (const [i,facing] of headings.entries()) {
      const x = i*.123456, z = 173-i*.921;
      dummy.position.set(x, MARCH_LIFT, z);
      dummy.rotation.set(0,Math.PI/2-facing,0);
      dummy.updateMatrix();
      expect(writeMarchTransform(mesh,1,x,z,facing)).toBe(true);
      expect(writeMarchTransform(mesh,1,x,z,facing)).toBe(false);
      const actual = mesh.instanceMatrix.array.slice(16,32);
      const expected = new Float32Array(dummy.matrix.elements);
      // The full quaternion path can produce signed zeros on the fixed axes.
      expect(actual.every((v,j) => v === expected[j])).toBe(true);
      if (planar) {
        const [a,b,c,d] = stream.array.slice(4,8) as Float32Array;
        expect(a === expected[0] && b === expected[8] && c === expected[12] && d === expected[14]).toBe(true);
      }
    }
    expect(writeMarchTransform(mesh,2,0,0,Math.PI/2)).toBe(true); // identity still needs the lift
    expect(writeMarchTransform(mesh,2,0,0,Math.PI/2)).toBe(false);
    expect(writeMarchTransform(mesh,2,0,0,.13)).toBe(true);
    expect(writeMarchTransform(mesh,2,0,.01,.13)).toBe(true);
    mesh.dispose(); mesh.geometry.dispose(); mesh.material.dispose();
  });
});
