import { NodeIO } from "@gltf-transform/core";
import { AnimationClip, Float32BufferAttribute, Mesh, QuaternionKeyframeTrack, VectorKeyframeTrack } from "three";
import { describe, expect, it } from "vitest";
import type { SnapshotEntity } from "../../types";
import { HEARTH_ASSETS } from "./hearth";
import { bakeTrim, dressBearing, trimWeights } from "./hearthTrim";
import { LOADS, LoadMesh } from "./loads";
import { ORDER_GATHER, ORDER_MOVE } from "./selectAnim";
import { Workwear } from "./workwear";

describe("fitted clothing, cargo and secondary movement",()=>{
  it("uses only the current visible assignment and load without overwriting the uniform or pin",()=>{
    const wear=new Workwear();
    wear.read([{slot:12,owner:3,typeIndex:0,flags:0,tileX:3,tileY:1,hp:80,hpMax:80,buildProgress:65536,ownerAge:18}]);
    const person:SnapshotEntity={slot:4,owner:3,typeIndex:0,flags:0,posX:0,posY:0,facing:0,hp:80,hpMax:80};
    for(let i=0;i<LOADS.length;i++) {
      const job={...person,orderType:ORDER_GATHER,carryResource:i};
      const badge=wear.forOwner(3,job);
      const haul=wear.forOwner(3,{...job,carryAmount:17,orderType:ORDER_MOVE});
      expect(haul-badge).toBe(512);
      const packed=Math.fround(haul+5+15/32);
      expect(Math.floor(packed/64)%8).toBe(i+1);
      expect(Math.floor(packed/8)%8).toBe(5);
      expect(packed%8).toBe(5+15/32);
      expect(wear.forOwner(3,{...job,orderType:ORDER_MOVE})).toBe(wear.forOwner(3));
    }
    for(const carryResource of [undefined,-1,6,NaN]) {
      const entity={...person,carryAmount:10,...(carryResource===undefined?{}:{carryResource})};
      expect(wear.forOwner(3,entity)).toBe(wear.forOwner(3));
    }
    wear.read([]);
    expect(wear.forOwner(3,person)).toBe(0);
  });

  it.each(["civilian","civilian_f"])("keeps the %s load on the basket joint and within its own atlas row",async role=>{
    const file="public/assets/age1/units/"+HEARTH_ASSETS[role];
    const root=(await new NodeIO().read(file)).getRoot();
    const contents=root.listNodes().find(n=>n.getName()==="CreelContents")!;
    expect(contents.getParentNode()?.getName()).toBe("Creel");
    const uv=contents.getMesh()!.listPrimitives()[0]!.getAttribute("TEXCOORD_0")!;
    const [left,top]=uv.getMin([]), [right,bottom]=uv.getMax([]);
    expect(left!*1024).toBeGreaterThan(786);
    expect(right!*1024+144).toBeLessThan(1024);
    expect(top!*1024).toBeGreaterThan(8);
    expect(bottom!*1024+144).toBeLessThan(246);
  });

  it("keeps all eight full-detail bundles indexed, coloured and below the original triangle limit",()=>{
    for(const kind of [...LOADS,"emptyPail","meat"] as const) {
      const mesh=new LoadMesh(kind);
      try {
        const g=mesh.geometry, p=g.getAttribute("position"), ix=g.index!;
        expect(ix.count/3,kind).toBeLessThan(160);
        expect(ix.array.every(i=>i<p.count),kind).toBe(true);
        expect(p.count,kind).toBeLessThan(ix.count);
        expect(g.getAttribute("color").count).toBe(p.count);
        expect(g.getAttribute("normal").count).toBe(p.count);
        expect(g.boundingSphere!.radius,kind).toBeGreaterThan(.1);
      } finally {mesh.release();}
    }
  });

  it("keeps root, time, loop seam and authored hit keys unchanged",()=>{
    const times=[0,.25,.5,.75,1];
    const root=new VectorKeyframeTrack("Hips.position",times,times.flatMap(t=>[0,.01,t]));
    const head=new QuaternionKeyframeTrack("Head.quaternion",times,times.flatMap(()=>[0,0,0,1]));
    const original=head.values;
    const idle=new AnimationClip("idle",1,[root,head]);
    const hit=idle.clone(); hit.name="hit";
    dressBearing([idle,hit],"trail_scout");
    expect(head.values).not.toEqual(original);
    expect(head.values.slice(0,4)).toEqual(original.slice(0,4));
    expect(head.values.slice(-4)).toEqual(original.slice(-4));
    expect(idle.duration).toBe(1);
    expect(hit.tracks[0]!.values).toEqual(root.values);
    expect(hit.tracks[1]!.values).toEqual(original);
  });

  it("lifts only the slinger's decorative stone and only during the idle beat",()=>{
    const stone=new Mesh();
    stone.geometry.setAttribute("position",new Float32BufferAttribute([0,0,0],3));
    stone.name="CastStone";
    const weights=trimWeights([{part:stone,index:0}],new Map(),"rock_slinger");
    const heights=new Float32Array(1),pos=new Uint16Array(4);
    for(const clip of ["walk","throw","death"])bakeTrim(weights,clip,.5,1,pos,heights,0);
    expect(heights[0]).toBe(0);
    bakeTrim(weights,"idle",.5,1,pos,heights,0);
    expect(heights[0]).toBeGreaterThan(.08);
    stone.geometry.dispose();
    for(const material of [stone.material].flat())material.dispose();
  });
});
