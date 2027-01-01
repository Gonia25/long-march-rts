import { readFileSync } from "node:fs";
import { Box3, Frustum, Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { SCALE } from "../../sim/math/fixed";
import { hearthSun } from "../lighting/lightingRig";
import type { SnapshotBuilding } from "../types";
import { Age1AtlasTile } from "./atlas";
import { AGE1_BUILDING_IDS, buildAge1BuildingKit } from "./buildings";
import { BuildingInstances } from "./buildingInstances";
import { PalisadeLayout } from "./palisade";
import { structuralTier, structureInView } from "./shelter";
import { buildingFinish, buildingLight } from "./structuralDamage";
import { TIE_HEIGHT } from "./stockade";

function post(slot:number,tileX:number,tileY:number,owner=0):SnapshotBuilding {
  return {slot,tileX,tileY,owner,typeIndex:10,flags:0,hp:100,hpMax:100,buildProgress:SCALE};
}

describe("Palisade joinery",()=>{
  it("meets along straights, corners, diagonals and junctions without moving the tiles",()=>{
    const layout=new PalisadeLayout();
    const neighbours=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]] as const;
    const ends=(slot:number)=>layout.get(slot)!.panels.flatMap(matrix=>
      [-.5,.5].map(x=>new Vector3(x,TIE_HEIGHT,0).applyMatrix4(matrix)));
    for (let mask=0;mask<256;mask++) {
      const cells=[post(0,5,5)];
      neighbours.forEach(([x,z],i)=>{
        if(mask & (1<<i))cells.push(post(i+1,x+5,z+5));
      });
      cells.forEach(cell=>Object.freeze(cell));
      layout.prepare(cells,10);
      const centre=ends(0);
      for (const {slot,tileX,tileY} of cells.slice(1)) {
        // A diagonal across an existing corner is deliberately redundant.
        if(tileX!==5 && tileY!==5 && cells.some(b=>
          b.tileX===5 && b.tileY===tileY || b.tileX===tileX && b.tileY===5)) continue;
        const outer=ends(slot);
        expect(centre.some(a=>outer.some(b=>a.distanceToSquared(b)<1e-10))).toBe(true);
      }
    }
  });

  it("only joins visible panels of the same owner, even after reuse of a slot",()=>{
    const layout=new PalisadeLayout();
    const a=post(1,3,4), b=post(2,3,5);
    layout.prepare([a],10);
    const solo=layout.get(1);
    layout.prepare([a,{...b,owner:1}],10);
    expect(layout.get(1)).toEqual(solo);
    layout.prepare([a,b],10);
    const joined=layout.get(1);
    expect(joined).not.toEqual(solo);
    layout.prepare([a,{...b,hp:10}],10);
    expect(layout.get(1)).toBe(joined);
    layout.prepare([a],10);
    expect(layout.get(2)).toBeUndefined();
    expect(layout.get(1)).toEqual(solo);
    layout.prepare([a,{...b,typeIndex:5}],10);
    expect(layout.get(1)).toEqual(solo);
  });
});

describe("Hearth building rendering",()=>{
  it("reuses static placements and notices in-place repairs, civ changes and fog loss",()=>{
    const cache=new BuildingInstances();
    const wall=post(0,3,4);
    const frame={entities:[],resources:[],buildings:[wall],playerCivIndex:[1],tick:21};
    const plan=[] as const;
    expect(cache.changed(frame,plan)).toBe(true);
    frame.tick++;
    expect(cache.changed(frame,plan)).toBe(false);
    wall.hp=10;
    expect(cache.changed(frame,plan)).toBe(true);
    wall.hp=99;
    expect(cache.changed(frame,plan)).toBe(true);
    frame.playerCivIndex[0]=8;
    expect(cache.changed(frame,plan)).toBe(true);
    frame.buildings.length=0;
    expect(cache.changed(frame,plan)).toBe(true);
    expect(cache.changed(frame,plan)).toBe(false);
    cache.reset();
    expect(cache.changed(frame,plan)).toBe(true);
  });

  it("lights only finished hearths, retaining every seal and damage fraction",()=>{
    const site=post(0,0,0);
    expect(buildingLight(site,"war_camp")).toBe(0);
    expect(buildingLight({...site,buildProgress:SCALE-1},"home_base")).toBe(0);
    expect(buildingLight({...site,hp:64},"sanctuary")).toBe(0);
    expect(buildingLight(site,"sanctuary")).toBe(32);
    expect(buildingLight({...site,ownerAge:3},"sanctuary")).toBe(32);
    expect(buildingLight({...site,ownerAge:4},"sanctuary")).toBe(0);
    expect(buildingLight(site,"home_base")).toBe(16);
    for(let seal=1;seal<=15;seal++){
      site.hp=80;
      const packed=buildingFinish(site,seal)+buildingLight(site,"sanctuary");
      expect(Math.floor(packed-1)%16).toBe(seal-1);
      expect(packed%1).toBeCloseTo(.1);
    }
  });

  it("keeps off-screen casters whose shadow reaches the view",()=>{
    const view=new Frustum().setFromProjectionMatrix(new Matrix4().makeOrthographic(-5,5,5,-5,.1,20));
    const west=new Box3(new Vector3(-8,0,-8),new Vector3(-6,2,-6));
    expect(structureInView(view,west,null)).toBe(false);
    expect(structureInView(view,west,hearthSun())).toBe(true);
    west.translate(new Vector3(14,0,0));
    expect(structureInView(view,west,hearthSun())).toBe(false);
  });

  it("does not chatter near one-pixel joinery or override wider camera tiers",()=>{
    expect(structuralTier("close",22,"close")).toBe("combat");
    expect(structuralTier("close",31,"combat")).toBe("combat");
    expect(structuralTier("close",31,"close")).toBe("close");
    expect(structuralTier("close",45,"combat")).toBe("close");
    expect(structuralTier("combat",48,"close")).toBe("combat");
    expect(structuralTier("strategic",48,"combat")).toBe("strategic");
  });

  it("fits the eleven completed kits inside the earlier vertex, face and buffer budgets",()=>{
    const defs=JSON.parse(readFileSync("data/buildings.json","utf8")) as {id:string;footprint:string}[];
    let count=0, vertices=0, shadow=0, bytes=0;
    for(const id of AGE1_BUILDING_IDS) {
      const [w,d]=defs.find(b=>b.id===id)!.footprint.split("x").map(Number);
      const kit=buildAge1BuildingKit(id,w!,d!);
      for(const g of [kit.close,kit.combat]){
        const n=g.getAttribute("position").count;
        const finish=g.getAttribute("finish");
        expect(finish.count).toBe(n);
        for(let i=0;i<n;i++){
          if(finish.getX(i)>Age1AtlasTile.Target || finish.getY(i)<189)throw new Error(id+" invalid surface");
        }
        const index=g.index!;
        expect(index.array.every(v=>v<n)).toBe(true);
        expect(g.userData.shadowCount%3).toBe(0);
        expect(g.userData.shadowCount).toBeGreaterThan(0);
        expect(g.userData.shadowCount).toBeLessThanOrEqual(index.count);
        vertices+=n;
        count+=index.count/3;
        shadow+=g.userData.shadowCount/3;
        bytes+=index.array.byteLength;
        for (const a of Object.values(g.attributes))bytes+=a.array.byteLength;
        g.dispose();
      }
      kit.strategic.dispose();
    }
    // Sum of both meshes on 817f65e, before any per-instance data.
    expect(vertices).toBeLessThan(30400);
    expect(count).toBeLessThan(17904);
    expect(shadow).toBeLessThan(count);
    expect(bytes).toBeLessThan(1019424);
  });
});
