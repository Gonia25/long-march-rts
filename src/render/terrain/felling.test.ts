import { describe,expect,it } from "vitest";
import * as THREE from "three";
import { FellingLayer,treeTilt } from "./felling";

describe("harvesting a visible tree",()=>{
  it("accelerates to a single impact and keeps the root stable through the rebound",()=>{
    expect(treeTilt(0)).toBe(0);
    expect(treeTilt(.5)).toBeLessThan(treeTilt(1)*.25);
    expect(treeTilt(1.1)).toBeLessThan(treeTilt(1));
    const root=new THREE.Group();
    const felling=new FellingLayer(root);
    const forest=new THREE.InstancedMesh(new THREE.PlaneGeometry(3,4),new THREE.MeshBasicMaterial(),1);
    const original=new THREE.Matrix4().makeRotationY(.5).setPosition(7.25,0,9.5);
    forest.setMatrixAt(0,original);
    expect(felling.start(forest,8,9)).toBe(false);
    expect(felling.start(forest,7,9)).toBe(true);
    const impacts:number[]=[];
    for(let i=0;i<32;i++){
      felling.step(.05,(x,z)=>impacts.push(Math.hypot(x-7.25,z-9.5)));
      const current=new THREE.Matrix4();
      const tree=root.children[0] as THREE.InstancedMesh;
      tree.getMatrixAt(0,current);
      expect(current.elements.slice(12,15)).toEqual([7.25,0,9.5]);
      expect(current.determinant()).toBeCloseTo(1);
      expect(tree.material).toBe(forest.material);
    }
    expect(impacts).toHaveLength(1);
    expect(impacts[0]).toBeCloseTo(2.35);
    felling.step(1);
    expect(root.children).toHaveLength(0);
    expect(forest.geometry.hasAttribute("cover")).toBe(false);
    forest.visible=false;
    expect(felling.start(forest,7,9)).toBe(false);
    forest.dispose();
    forest.geometry.dispose();
    forest.material.dispose();
  });
});
