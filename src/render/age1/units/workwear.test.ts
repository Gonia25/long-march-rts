import { NodeIO } from "@gltf-transform/core";
import { Bone, BufferGeometry, ShaderMaterial, Skeleton, SkinnedMesh, Uint16BufferAttribute } from "three";
import { describe, expect, it } from "vitest";
import ages from "../../../../data/ages.json";
import { applyFogToSnapshot } from "../../visibleSnapshot";
import type { SnapshotBuilding } from "../../types";
import { HEARTH_ASSETS } from "./hearth";
import { Workwear, enableWorkwear, workPanel } from "./workwear";

const hut:SnapshotBuilding={
  slot:42,owner:0,typeIndex:0,flags:0,tileX:3,tileY:1,hp:80,hpMax:80,buildProgress:65536,
};

describe("worker clothing on the Hearth animation rig",()=>{
  it("packs all six periods alongside the existing regional dye and badge",()=>{
    const wear=new Workwear();
    for(const age of ages) {
      wear.read([{...hut,ownerAge:age.id}]);
      const value=wear.forOwner(0);
      expect(value/8+1).toBe(age.era_index);
      for(const dye of [0,1,2,3,4,5]) {
        const packed=Math.fround(value+dye+15/32);
        expect(Math.floor(packed)%8).toBe(dye);
        expect((packed%1)*32).toBe(15);
      }
    }
  });

  it("isolates owners and drops the later style on fog loss and legacy snapshots",()=>{
    const wear=new Workwear();
    const snapshot={tick:100,buildings:[{...hut,ownerAge:12},{...hut,owner:7,slot:43,ownerAge:18}],
      resources:[],entities:[],playerCivIndex:[0,0,0,0,0,0,0,0]};
    const fog=new Uint8Array(64).fill(2);
    wear.read(applyFogToSnapshot(snapshot,fog,8,0).buildings);
    expect(wear.forOwner(0)).toBe(24);
    expect(wear.forOwner(7)).toBe(40);
    fog.fill(1);
    wear.read(applyFogToSnapshot(snapshot,fog,8,0).buildings);
    expect(wear.forOwner(0)).toBe(24);
    expect(wear.forOwner(7)).toBe(0);
    wear.read([hut,{...hut,owner:3,ownerAge:255}]);
    expect(wear.forOwner(0)).toBe(0);
    expect(wear.forOwner(3)).toBe(0);
  });

  it.each(["civilian","civilian_f"])("maps %s sleeves and cap without dressing the hands, jaw or eyes",async id=>{
    const root=(await new NodeIO().read("public/assets/age1/units/"+HEARTH_ASSETS[id])).getRoot();
    const skeleton=new Skeleton(root.listSkins()[0]!.listJoints().map(j=>{
      const bone=new Bone();
      bone.name=j.getName();
      return bone;
    }));
    const counts=new Uint16Array(11);
    for(const source of root.listMeshes()) {
      const prim=source.listPrimitives()[0]!;
      const geometry=new BufferGeometry();
      const indices=prim.getAttribute("JOINTS_0");
      if(indices) geometry.setAttribute("skinIndex",new Uint16BufferAttribute(indices.getArray()!,4));
      const mesh=new SkinnedMesh(geometry);
      mesh.name=source.getName();
      mesh.bind(skeleton);
      const pos=prim.getAttribute("POSITION")!, flags=prim.getAttribute("_SURFACE")!;
      for(let i=0;i<pos.getCount();i++) {
        const y=pos.getElement(i,[])[1]!;
        const [,skin,hair]=flags.getElement(i,[] as number[]);
        const cut=workPanel(mesh,i,y,skin!,hair!,.24,0)>>4;
        counts[cut]=counts[cut]!+1;
        if(mesh.name==="Portrait"&&(skin!>0||y<.1)) expect(cut).toBe(0);
        if(indices&&skeleton.bones[indices.getElement(i,[])[0]!]!.name.startsWith("Hand")) expect(cut).toBe(0);
      }
      geometry.dispose();
      for(const material of [mesh.material].flat()) material.dispose();
    }
    for(const zone of [1,2,3,4,5,6,7,8,10]) expect(counts[zone]).toBeGreaterThan(5);
    skeleton.dispose();
  });

  it("shares one palette across opaque and concealed workers without recompiling on each frame",()=>{
    const a=new ShaderMaterial(), b=new ShaderMaterial();
    enableWorkwear(a);
    const version=a.version;
    enableWorkwear(a);
    enableWorkwear(b);
    expect(a.version).toBe(version);
    expect(a.uniforms.uWorkPalette!.value).toBe(b.uniforms.uWorkPalette!.value);
    expect(a.uniforms.uWorkPalette!.value).toHaveLength(5*10*3);
    a.dispose();
    b.dispose();
  });
});
