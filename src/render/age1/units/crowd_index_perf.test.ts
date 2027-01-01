import {describe,expect,it} from "vitest";
import { SCALE } from "../../../sim/math/fixed";
import type { RenderCatalog,SnapshotEntity } from "../../types";
import { CrowdSpacing } from "./crowd";

const types=["clubman","civilian","rock_slinger","hero_a1","trail_scout","hearth_shaman","spiked_ram_cart"];
const catalog={unitIdByTypeIndex:types,units:types.map(id=>({id}))} as unknown as RenderCatalog;

describe("exact dense crowd index",()=>{
  it("matches the sparse reference encounter order and every offset across dense stacks, rams, deaths, slot reuse and time rewind",()=>{
    const dense=new CrowdSpacing(),reference=new CrowdSpacing();
    const actors:SnapshotEntity[]=Array.from({length:2400},(_,slot)=>({slot,owner:slot%8,typeIndex:slot%7,
      posX:Math.round(((slot*17)%90-45+(slot%3)*.1)*SCALE),posY:Math.round(((slot*31)%90-45+(slot%7)*.1)*SCALE),
      facing:(slot%6)*SCALE,hp:100,hpMax:100,flags:0}));
    // This single distant actor forces the original sparse Map lookup path
    // and cannot enter any real actor's nine neighboring cells.
    const remote:SnapshotEntity={...actors[0]!,slot:9601,posX:30000*SCALE,posY:30000*SCALE};
    for(let frame=0;frame<32;frame++){
      if(frame%3===0)for(let i=frame%7;i<actors.length;i+=7){actors[i]!.posX+=1000;actors[i]!.posY-=500;}
      if(frame===7)for(let i=2;i<actors.length;i+=11)actors[i]!.hp=0;
      if(frame===13)for(let i=2;i<actors.length;i+=11){actors[i]!.hp=100;actors[i]!.owner=(actors[i]!.owner+1)%8;actors[i]!.typeIndex=(actors[i]!.typeIndex+1)%7;}
      if(frame===21){dense.clear();reference.clear();}
      const rows=frame%4===0?[...actors].reverse():actors;
      const now=(frame===26?3:frame)*.016;
      dense.update(rows,catalog,now);reference.update([...rows,remote],catalog,now);
      for(const actor of rows){
        const a=dense.offset(types[actor.typeIndex]!,actor.slot);
        const b=reference.offset(types[actor.typeIndex]!,actor.slot);
        expect(a?.dx).toBe(b?.dx);expect(a?.dz).toBe(b?.dz);
      }
    }
  });
});
