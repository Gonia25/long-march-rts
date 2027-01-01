import {describe,expect,it} from "vitest";
import {SCALE} from "../../../sim/math/fixed";
import type {RenderCatalog,RenderSnapshot,SnapshotEntity} from "../../types";
import {HearthTriage,healingDirection,shamanRange} from "./poseBlend";
const types=["hearth_shaman","clubman","civilian","trench_stormtrooper"];
const catalog={unitIdByTypeIndex:types} as unknown as RenderCatalog;
const civs=["civ_valen","civ_solari","civ_kemet","civ_valen","civ_valen"];
function actor(slot:number,owner:number,typeIndex:number,x:number,y:number,hp=50):SnapshotEntity{
 return {slot,owner,typeIndex,posX:Math.round(x*SCALE),posY:Math.round(y*SCALE),hp,hpMax:100,facing:0,flags:0};
}
function frame(entities:SnapshotEntity[],masks?:number[]):RenderSnapshot{
 return {tick:1,entities,buildings:[],resources:[],playerCivIndex:[],...(masks?{friendlySupportMasks:masks}:{})};
}
describe("worker-authoritative allied treatment presentation",()=>{
 it("takes the closest permitted ally, ignores neutral, hostile and eliminated owners and falls back for legacy snapshots",()=>{
  const healer=actor(0,0,0,10,10,100);
  const own=actor(1,0,1,14,10),ally=actor(2,1,1,10,13);
  const neutral=actor(3,2,1,11,10),hostile=actor(4,3,1,10,9),eliminated=actor(5,4,1,9,10);
  const actors=[healer,own,ally,neutral,hostile,eliminated];
  const permitted=frame(actors,[3,3,4,8,16]);
  expect(healingDirection(permitted,catalog,healer)).toBe(Math.PI/2);
  expect(healingDirection(frame(actors),catalog,healer)).toBe(0);
  expect(healingDirection(frame(actors,[1,2,4,8,16]),catalog,healer)).toBe(0);
  const triage=new HearthTriage();triage.prepare(permitted,catalog,civs);
  expect(triage.direction(0)).toBe(Math.PI/2);
  triage.prepare(frame(actors,[1,2,4,8,16]),catalog,civs);
  expect(triage.direction(0)).toBe(0);
 });
 it("reserves shared allied casualties in healer slot order and resolves exact slot ties",()=>{
  const a=actor(0,0,0,10,10,100),b=actor(1,1,0,10,10,100);
  const low=actor(2,1,1,10,12),high=actor(3,0,1,12,10);
  const triage=new HearthTriage();triage.prepare(frame([high,b,low,a],[3,3]),catalog,civs);
  expect(triage.direction(a.slot)).toBe(Math.PI/2);expect(triage.direction(b.slot)).toBe(0);
 });
 it("dense owner-indexed pruning exactly matches complete effective-mask scans",()=>{
  const entities=Array.from({length:3600},(_,i)=>actor(i,i%5,i%9===0?0:i%3===0?3:1,((i*113)%120)+((i*3)%10)/10,((i*157)%120)+((i*7)%10)/10,i%11===0?0:i%5===0?100:60));
  entities[0]=actor(0,0,0,8,8,100);entities[1]=actor(1,1,1,8,14,50);entities[2]=actor(2,2,1,8,10,50);
  const triage=new HearthTriage();
  for(const rows of [entities,[...entities].reverse(),[...entities,actor(1,1,1,14,8,50)]]){
   const f=frame(rows,[3,3,4,8,16]);
   const wounded=rows.filter(e=>e.hp>0&&e.hp<e.hpMax);
   const healers=rows.filter(e=>e.hp>0&&e.typeIndex===0).sort((a,b)=>a.slot-b.slot);
   const claimed=new Set<number>(),oracle=new Map<number,number>();
   for(const h of healers){
    const heading=healingDirection(f,catalog,h,shamanRange(civs[h.owner]),claimed,wounded);
    if(heading!==undefined)oracle.set(h.slot,heading);
   }
   triage.prepare(f,catalog,civs);
   for(const h of healers)expect(triage.direction(h.slot)).toBe(oracle.get(h.slot));
  }
 });
});
