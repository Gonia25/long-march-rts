import {describe,expect,it} from "vitest";
import {Exploration,firstInjuredVisible} from "../input/exploration";
import type {RenderSnapshot,SnapshotEntity,SnapshotBuilding,SnapshotResource} from "../render/types";
import {SCALE} from "../sim/math/fixed";
import {SiteKind} from "../sim/world/session";
const row=(slot:number,owner:number,hp:number)=>({slot,owner,hp});
const unit=(slot:number,owner:number,hp:number,x=3,y=4):SnapshotEntity=>({...row(slot,owner,hp),posX:x*SCALE,posY:y*SCALE,typeIndex:0,hpMax:100,facing:0,flags:1});
const building=(slot:number,owner:number,hp:number):SnapshotBuilding=>({...row(slot,owner,hp),typeIndex:0,tileX:2,tileY:3,hpMax:100,flags:0,buildProgress:SCALE});
const resource=(slot:number,kind:number):SnapshotResource=>({slot,siteKind:kind,tileX:3,tileY:4,resourceIndex:0,remaining:100});
const frame=(tick:number,entities:SnapshotEntity[]=[],buildings:SnapshotBuilding[]=[],resources:SnapshotResource[]=[]):RenderSnapshot=>({tick,entities,buildings,resources,playerCivIndex:[0,1]});
const old=<T extends {slot:number;owner:number;hp:number}>(a:readonly T[],b:readonly T[],p:number)=>{const index=new Map(a.map(r=>[r.slot,r]));return b.find(r=>r.owner===p&&r.hp<(index.get(r.slot)?.hp??0));};
describe("exact local exploration injury lookup",()=>{
 it("retains first current-row identity and prior duplicate last-wins behavior",()=>{
  const a=[row(1,0,9),row(7,0,12),row(80,1,16),row(90,0,20)];const b=[row(2,0,5),row(7,0,8),row(80,1,1),row(90,0,1)];
  for(const [x,y] of [[a,b],[[...a].reverse(),b],[a,[...b].reverse()],[[...a,row(7,1,3)],b],[a,[...b,row(7,0,2)]],[[row(NaN,0,12)],[row(NaN,0,5)]],[[row(-Infinity,0,5)],[row(-Infinity,0,4)]],[[],[row(20,0,-1)]] ] as const){
   for(const p of [0,1,2])expect(firstInjuredVisible(x,y,p)).toBe(old(x,y,p));
  }
 });
 it("preserves building priority, cooldown, loss visibility, reset, deposits and rewind",()=>{
  const m=new Exploration(16,16,new Uint8Array(256));const fog=new Uint8Array(256).fill(2);
  const a=frame(1,[unit(1,0,100),unit(2,1,100)],[building(3,0,100)],[resource(4,SiteKind.Deer),resource(5,SiteKind.Forage)]);
  const b=frame(2,[unit(1,0,80),unit(2,1,100)],[building(3,0,90)],a.resources);m.update(a,undefined,fog);m.update(b,a,fog);expect(m.alert).toEqual({x:3,y:4,target:"building",tick:2});
  const c=frame(31,[unit(1,0,60),unit(2,1,100)],b.buildings);fog[4*16+3]=1;m.update(c,b,fog);expect(m.alert?.tick).toBe(2);expect([...m.deposits.keys()]).toEqual([5]);
  const d=frame(32,[unit(1,0,40),unit(2,1,100)],c.buildings);m.update(d,c,fog);expect(m.alert).toEqual({x:3,y:4,target:"unit",tick:32});
  const e=frame(63,[unit(1,0,40),unit(2,1,100)]),lost={...frame(64,[unit(2,1,100)]),confirmedDeaths:new Set([1])};m.update(e,d,fog);m.update(lost,e,fog);expect(m.alert).toEqual({x:3,y:4,target:"unit",tick:64});
  const before=m.revision;m.update(a,lost,fog);expect(m.alert).toBeNull();expect(m.revision).toBeGreaterThan(before);expect([...m.deposits.keys()]).toEqual([4,5]);expect(m.fog).toBe(fog);
 });
});
