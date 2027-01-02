import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../sim/data/registry";
import {createDawnRuntime,serializeSnapshot} from "../sim/simWorker";
import {spawnCatalogUnit} from "../sim/pathing/session";
import {despawnEntity} from "../sim/worldState";
import {SCALE} from "../sim/math/fixed";
import {decodeRenderSnapshot} from "./snapshot";
import {interpolateSnapshots} from "./visibleSnapshot";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);

describe("native decoded snapshot continuity",()=>{
  it("does not slide a reused civilian slot across the map between adjacent packets",()=>{
    const rt=createDawnRuntime(registry,17,2,{lobby:{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:1,endAge:2}});
    const w=rt.world,e=w.entities;
    const slot=Array.from({length:e.count},(_,i)=>i).find(i=>e.alive[i]&&e.owner[i]===0&&registry.units[e.typeIndex[i]!]!.id==="civilian")!;
    const start=decodeRenderSnapshot(serializeSnapshot(rt).snapshot);
    const old=start.entities.find(row=>row.slot===slot)!;
    // Native allocator/recruit fixture: a former worker slot is reused
    // elsewhere before the next presentation packet. The renderer must
    // never paint a travel animation between distinct incarnations.
    despawnEntity(w,slot);
    const delta=old.posX<48*SCALE?20*SCALE:-20*SCALE;
    const replacement=spawnCatalogUnit(rt.session,{contentId:"civilian",owner:0,x:old.posX+delta,y:old.posY});
    expect(replacement).toBe(slot);
    w.tick++;
    const next=decodeRenderSnapshot(serializeSnapshot(rt).snapshot);
    const current=next.entities.find(row=>row.slot===slot)!;
    expect(current.owner).toBe(old.owner);
    expect(current.typeIndex).toBe(old.typeIndex);
    expect(current.posX-old.posX).toBe(delta);
    expect(interpolateSnapshots(start,next,.5).entities.find(row=>row.slot===slot)).toEqual(current);
    // Regular per-packet translation and a short coalesced packet retain
    // the existing smooth formula.
    const short={...next,entities:next.entities.map(row=>row.slot===slot?{...row,posX:old.posX+SCALE/2}:row)};
    expect(interpolateSnapshots(start,short,.5).entities.find(row=>row.slot===slot)!.posX).toBe(old.posX+SCALE/4);
    const combined={...next,tick:start.tick+4,entities:next.entities.map(row=>row.slot===slot?{...row,posX:old.posX+2*SCALE}:row)};
    expect(interpolateSnapshots(start,combined,.5).entities.find(row=>row.slot===slot)!.posX).toBe(old.posX+SCALE);
  });
});
