import {describe,expect,it,vi} from "vitest";
import {EntityFlag} from "../../sim/worldState";
import {NavalOrder} from "../../sim/world/navalOrders";
import type {SnapshotEntity} from "../types";
import {ParticlePool} from "./particles";
import {observeFishTransfer,paintPeacefulContact,PEACEFUL_CONTACT_SIGNATURES,type PeacefulContactId} from "./peacefulContactArt";
const actor:SnapshotEntity={slot:1,owner:0,typeIndex:1,posX:7*65536,posY:8*65536,hp:100,hpMax:100,facing:0,
  flags:EntityFlag.Alive,carryAmount:0,carryResource:-1,orderType:NavalOrder.Fishing};
describe("peaceful confirmed contacts",()=>{
  it("only exact raw visible native cargo gain or completed deposit, never movement, unchanged amount, hidden, gap, reused identity",()=>{
    const full={...actor,carryAmount:4,carryResource:0};
    expect(observeFishTransfer(actor,full,1,2)).toEqual({resource:0,phase:"gather"});
    expect(observeFishTransfer(actor,{...full,orderType:NavalOrder.FishDropoff},1,2)).toEqual({resource:0,phase:"gather"});
    expect(observeFishTransfer({...full,orderType:NavalOrder.FishDropoff},actor,2,3)).toEqual({resource:0,phase:"deposit"});
    expect(observeFishTransfer(full,actor,2,3)).toBeUndefined();
    expect(observeFishTransfer(full,full,2,3)).toBeUndefined();
    expect(observeFishTransfer(actor,{...full,flags:EntityFlag.Alive|EntityFlag.Stealthed},1,2)).toBeUndefined();
    expect(observeFishTransfer(actor,full,1,3)).toBeUndefined();
    expect(observeFishTransfer(actor,{...full,owner:1},1,2)).toBeUndefined();
    expect(observeFishTransfer({...full,carryResource:1},{...full,carryAmount:6},1,2)).toBeUndefined();
  });
  it.each([false,true])("distinct exact four actor × two phases, small bounded pool low=%s",low=>{
    const pool=new ParticlePool(128),ribbon=vi.spyOn(pool,"ribbon"),scatter=vi.spyOn(pool,"scatter"),traces=[];
    try{
      for(const id of Object.keys(PEACEFUL_CONTACT_SIGNATURES) as PeacefulContactId[])for(const phase of ["gather","deposit"] as const){
        paintPeacefulContact(pool,low,id,{resource:0,phase},4,.72,7,0,1,31);
        expect(ribbon.mock.calls.length).toBeGreaterThan(0);expect(scatter.mock.calls.length).toBe(2);
        expect(pool.liveCount()).toBeLessThanOrEqual(low?4:8);
        expect(scatter.mock.calls.map(c=>c[0])).not.toContain("blood");
        traces.push(JSON.stringify({r:ribbon.mock.calls,s:scatter.mock.calls}));ribbon.mockClear();scatter.mockClear();pool.step(2);
      }
      expect(new Set(traces).size).toBe(8);expect(new Set(Object.values(PEACEFUL_CONTACT_SIGNATURES).flat()).size).toBe(8);
    }finally{ribbon.mockRestore();scatter.mockRestore();pool.dispose();}
  });
});
