import {describe,expect,it} from "vitest";
import { SCALE } from "../../../sim/math/fixed";
import type { RenderCatalog, RenderSnapshot, SnapshotEntity } from "../../types";
import { HearthTriage, healingDirection, shamanRange } from "./poseBlend";

const types=["clubman","civilian","rock_slinger","hero_a1","trail_scout","hearth_shaman","trench_stormtrooper"];
const catalog={unitIdByTypeIndex:types} as unknown as RenderCatalog;
const civs=["civ_solari","civ_kemet","civ_valen"];
function actor(slot:number,owner:number,typeIndex:number,x:number,y:number,hp=50):SnapshotEntity {
  return {slot,owner,typeIndex,posX:Math.round(x*SCALE),posY:Math.round(y*SCALE),hp,hpMax:100,facing:0,flags:0};
}

describe("dense presentation triage",()=>{
  it("matches the complete legacy candidate scan on a full actor pool, with distinct owners and exact boundary ties",()=>{
    const triage=new HearthTriage();
    const entities:SnapshotEntity[]=Array.from({length:9600},(_,i)=>actor(i,i%8,i%9===0?5:i%6===5?6:i%5,
      ((i*113)%384)+((i*3)%10)/10,((i*157)%384)+((i*7)%10)/10,i%11===0?0:i%5===0?100:60));
    entities[0]=actor(0,0,5,8,8,100);
    entities[1]=actor(1,0,0,15.5,8,50);
    entities[2]=actor(2,0,0,8,15.5,50);
    function verify(rows:SnapshotEntity[]) {
      const frame:RenderSnapshot={tick:1,entities:rows,buildings:[],resources:[],playerCivIndex:[]};
      const wounded=rows.filter(e=>e.hp>0&&e.hp<e.hpMax);
      const healers=rows.filter(e=>e.hp>0&&types[e.typeIndex]==="hearth_shaman").sort((a,b)=>a.slot-b.slot);
      const claimed=new Set<number>(), oracle=new Map<number,number>();
      for(const h of healers) {
        const heading=healingDirection(frame,catalog,h,shamanRange(civs[h.owner]),claimed,wounded);
        if(heading!==undefined)oracle.set(h.slot,heading);
      }
      triage.prepare(frame,catalog,civs);
      for(const h of healers)expect(triage.direction(h.slot)).toBe(oracle.get(h.slot));
      // The mixed-age renderer retains Hearth candidates in source order.
      triage.prepare(frame,catalog,civs,rows.filter(e=>e.typeIndex!==6));
      for(const h of healers)expect(triage.direction(h.slot)).toBe(oracle.get(h.slot));
    }
    verify(entities);
    verify([...entities].reverse());
    // A hand-built replay with duplicate patient IDs preserves original
    // stable row order when the same slot is equidistant across two cells.
    verify([...entities,actor(1,0,0,8,.5,50)]);
    entities[1]!.hp=100;
    verify(entities);
    triage.prepare({tick:2,entities:[],buildings:[],resources:[],playerCivIndex:[]},catalog,civs);
    expect(triage.direction(0)).toBeUndefined();
  });
});
