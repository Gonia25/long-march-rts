import {describe,expect,it} from "vitest";
import { SCALE } from "../sim/math/fixed";
import type { SnapshotEntity, SnapshotBuilding } from "./types";
import { applyFogToSnapshot } from "./visibleSnapshot";
import type { DecodedSnapshot } from "./snapshot";

describe("ordered visibility difference",()=>{
  it("matches the original full-set subtraction across max-size rosters, fog, conceals, deaths and unsorted rows",()=>{
    const width=128,fog=new Uint8Array(width*width);
    for(let i=0;i<fog.length;i++)fog[i]=i%3;
    const entities:SnapshotEntity[]=Array.from({length:9600},(_,slot)=>({slot,owner:slot%8,typeIndex:slot%5,
      posX:(slot*13%width)*SCALE,posY:(slot*17%width)*SCALE,hp:100,hpMax:100,facing:0,flags:0}));
    const buildings:SnapshotBuilding[]=Array.from({length:1000},(_,slot)=>({slot,owner:slot%8,typeIndex:slot%5,
      tileX:slot*3%width,tileY:slot*5%width,hp:100,hpMax:100,buildProgress:SCALE,flags:0}));
    const prev:DecodedSnapshot={tick:1,entities,buildings,resources:[],playerCivIndex:[]};
    const concealedSlots=new Set(entities.filter(e=>e.slot%11===0).map(e=>e.slot));
    const curr:DecodedSnapshot={...prev,tick:2,entities:entities.filter(e=>e.slot%11!==0&&e.slot%13!==0).map(e=>({...e,posX:(e.posX+SCALE)%(width*SCALE)})),
      buildings:buildings.filter(e=>e.slot%7!==0),concealedSlots};
    for(const ordered of [true,false]){
      const old=ordered?prev:{...prev,entities:prev.entities.slice().reverse(),buildings:prev.buildings.slice().reverse()};
      const current=ordered?curr:{...curr,entities:[...curr.entities, curr.entities[0]!],buildings:curr.buildings.slice().reverse()};
      const before=applyFogToSnapshot(old,fog,width,0);
      const dead=new Set(before.entities.map(e=>e.slot));for(const e of current.entities)dead.delete(e.slot);for(const slot of concealedSlots)dead.delete(slot);
      const destroyed=new Set(before.buildings.map(b=>b.slot));for(const b of current.buildings)destroyed.delete(b.slot);
      for(const b of before.buildings)if(b.owner!==0&&fog[b.tileY*width+b.tileX]!==2)destroyed.delete(b.slot);
      const view=applyFogToSnapshot(current,fog,width,0,before);
      expect([...view.confirmedDeaths??[]]).toEqual([...dead]);
      expect([...view.destroyedBuildings??[]]).toEqual([...destroyed]);
      expect(view).not.toHaveProperty("concealedSlots");
      expect(view.entities.every(e=>e.owner===0 || fog[(e.posY>>16)*width+(e.posX>>16)]===2)).toBe(true);
    }
  });
});
