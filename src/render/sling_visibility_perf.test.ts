import {describe,expect,it} from "vitest";
import {SCALE} from "../sim/math/fixed";
import type { SnapshotEntity, SnapshotBuilding } from "./types";
import {applyFogToSnapshot} from "./visibleSnapshot";
import type {DecodedSnapshot} from "./snapshot";

describe("exact sling visibility membership",()=>{
  it("matches the existing full-set oracle for small and mass volleys, concealed sources and unordered frames",()=>{
    const width=128,fog=new Uint8Array(width*width);
    for(let i=0;i<fog.length;i++)fog[i]=i%3;
    const es:SnapshotEntity[]=Array.from({length:9600},(_,slot)=>({slot,owner:slot%8,typeIndex:slot%5,
      posX:(slot*13%width)*SCALE,posY:(slot*17%width)*SCALE,hp:100,hpMax:100,facing:0,flags:0}));
    const bs:SnapshotBuilding[]=Array.from({length:1000},(_,slot)=>({slot,owner:slot%8,typeIndex:slot%5,
      tileX:slot*3%width,tileY:slot*5%width,hp:100,hpMax:100,buildProgress:SCALE,flags:0}));
    const concealedSlots=new Set(es.filter(e=>e.slot%11===0).map(e=>e.slot));
    const visibleEntities=es.filter(e=>!concealedSlots.has(e.slot));
    for(const unordered of [false,true])for(const count of [1,32,64,65,256]){
      const slingReleases=Array.from({length:count},(_,i)=>({from:i*17%es.length,target:i*31%(i%2?es.length:bs.length),building:i%2===0,tick:33,due:37}));
      const curr:DecodedSnapshot={tick:33,entities:unordered?[...visibleEntities].reverse():visibleEntities,buildings:unordered?[...bs].reverse():bs,
        resources:[],playerCivIndex:[],concealedSlots,slingReleases};
      const view=applyFogToSnapshot(curr,fog,width,0);
      const units=new Set(view.entities.map(e=>e.slot)),buildings=new Set(view.buildings.map(b=>b.slot));
      expect(view.slingReleases).toEqual(slingReleases.filter(r=>units.has(r.from)&&(r.building?buildings:units).has(r.target)));
      expect(view).not.toHaveProperty("concealedSlots");
    }
  });
});
