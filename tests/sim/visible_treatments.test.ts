import {readFileSync} from "node:fs";
import {describe,it,expect} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,serializeSnapshot,stepDawnRuntime} from "../../src/sim/simWorker";
import {spawnCatalogUnit} from "../../src/sim/pathing";
import {computeSimStateHash64,serializeSimWorld,EntityFlag} from "../../src/sim/worldState";
import {SCALE,fxFromJsonNumber as fx} from "../../src/sim/math/fixed";
import {recordTreatment,visibleTreatments,clearTreatments} from "../../src/sim/world/visibleTreatments";
import {applyFogToSnapshot} from "../../src/render/visibleSnapshot";
import {decodeRenderSnapshot} from "../../src/render/snapshot";
import type {RenderSnapshot,SnapshotEntity} from "../../src/render/types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
function runtime(age=18){const lobby=defaultSkirmishLobbyConfig(registry,19);Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:age,endAge:age});for(let i=0;i<2;i++)Object.assign(lobby.slots[i]!,{occupied:true,kind:"human",team:i+1});return createDawnRuntime(registry,19,2,{lobby});}
function actor(rt:ReturnType<typeof runtime>,id:string,owner:number,x:number,z:number){const s=spawnCatalogUnit(rt.session,{owner,contentId:id,x:fx(x),y:fx(z),facing:0});expect(s).toBeGreaterThanOrEqual(0);return s;}

describe("exact native treatment presentation sideband",()=>{
 it.each(["nano_medic","bio_restorer","singularity_harmonizer"])("records actual successful %s HP recovery, not full-health proximity",id=>{
  const def=registry.unitsById.get(id)!,rt=runtime(def.age),w=rt.world,e=w.entities;
  const x=rt.homeTileX+3,z=rt.homeTileY+3;
  const source=actor(rt,id,0,x,z),patient=actor(rt,"civilian",0,x+1,z);
  expect(serializeSnapshot(rt).treatmentPairs?.length).toBe(0);
  stepDawnRuntime(rt,"none");expect(serializeSnapshot(rt).treatmentPairs?.length).toBe(0);
  e.hp[patient]=Math.max(1,e.hpMax[patient]!-12);let witnessed=false;
  for(let i=0;i<80;i++){
   const before=e.hp[patient]!;stepDawnRuntime(rt,"none");const after=e.hp[patient]!,pack=serializeSnapshot(rt),pairs=Array.from(pack.treatmentPairs??[]);
   const has=pairs.some((v,i)=>i%2===0&&v===source&&pairs[i+1]===patient);
   if(after>before){expect(has,id).toBe(true);witnessed=true;}else expect(has,id).toBe(false);
   expect(decodeRenderSnapshot(pack.snapshot).treatmentPairs).toBeUndefined(); // binary save/wire format unchanged
   if(witnessed&&after===e.hpMax[patient])break;
  }
  expect(witnessed,id).toBe(true);
 });
 it("is presentation scratch only, observer-filtered, trimmed, and expires on the next step",()=>{
  const rt=runtime(),w=rt.world,source=actor(rt,"nano_medic",1,20,20),recipient=actor(rt,"civilian",1,21,20),own=actor(rt,"nano_medic",0,24,24),ownRecipient=actor(rt,"civilian",0,25,24);
  const h=computeSimStateHash64(w),bytes=new Uint8Array(serializeSimWorld(w));recordTreatment(w,source,recipient);recordTreatment(w,own,ownRecipient);
  expect(computeSimStateHash64(w)).toBe(h);expect(new Uint8Array(serializeSimWorld(w))).toEqual(bytes);
  w.tick++;const fog=new Uint8Array(rt.mapWidth*rt.mapHeight);fog[20*rt.mapWidth+20]=2;
  expect(Array.from(visibleTreatments(w,0,fog))).toEqual([own,ownRecipient]);
  fog[20*rt.mapWidth+21]=2;expect(Array.from(visibleTreatments(w,0,fog))).toEqual([source,recipient,own,ownRecipient]);
  w.entities.stateFlags[source]!|=EntityFlag.Stealthed;const filtered=visibleTreatments(w,0,fog);expect(Array.from(filtered)).toEqual([own,ownRecipient]);expect(filtered.buffer.byteLength).toBe(2*4);
  w.entities.stateFlags[ownRecipient]!|=EntityFlag.Garrisoned;expect(visibleTreatments(w,0,fog)).toHaveLength(0);
  w.tick++;expect(visibleTreatments(w,0,fog)).toHaveLength(0);clearTreatments(w);expect(visibleTreatments(w,0,fog)).toHaveLength(0);
 });
 it("preserves old snapshots and refuses new/hidden/reused participants at the renderer boundary",()=>{
  const e:SnapshotEntity={slot:1,owner:1,typeIndex:3,hp:30,hpMax:70,flags:EntityFlag.Alive,posX:5*SCALE,posY:5*SCALE,facing:0};const source={...e,slot:0,typeIndex:4,posX:4*SCALE};
  const mk=(tick:number,entities:SnapshotEntity[],pairs?:Int32Array):RenderSnapshot=>({tick,entities,buildings:[],resources:[],playerCivIndex:[0,1],...(pairs?{treatmentPairs:pairs}:{})});const W=16,fog=new Uint8Array(W*W).fill(2),previous=mk(1,[source,e]);
  const raw=mk(2,[source,{...e,hp:31}],new Int32Array([0,1]));
  expect(Array.from(applyFogToSnapshot(raw,fog,W,0,previous).treatmentPairs??[])).toEqual([0,1]);
  expect(applyFogToSnapshot(mk(2,[source,e]),fog,W,0,previous).treatmentPairs).toBeUndefined();
  const hidden=fog.slice();hidden[5*W+4]=0;expect(applyFogToSnapshot(raw,hidden,W,0,previous).treatmentPairs).toHaveLength(0);
  expect(applyFogToSnapshot(raw,fog,W,0).treatmentPairs).toHaveLength(0);
  expect(applyFogToSnapshot(raw,fog,W,0,mk(0,[source,e])).treatmentPairs).toHaveLength(0);
  expect(applyFogToSnapshot(mk(2,[{...source,flags:EntityFlag.Alive|EntityFlag.Stealthed},e],new Int32Array([0,1])),undefined,W,0,previous).treatmentPairs).toHaveLength(0);
  expect(applyFogToSnapshot(mk(2,[{...source,typeIndex:5},e],new Int32Array([0,1])),fog,W,0,previous).treatmentPairs).toHaveLength(0);
 });
});
