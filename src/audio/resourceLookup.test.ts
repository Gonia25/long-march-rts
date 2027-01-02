import {describe,expect,it,vi} from "vitest";
import {cuesFromSnapshots} from "./observer";
import {SCALE} from "../sim/math/fixed";
import {SiteKind} from "../sim/world/session";
import type {RenderSnapshot,SnapshotResource} from "../render/types";
const catalog={unitIdByTypeIndex:["civilian"],resourceIdByIndex:["food","water","wood","stone"]};
const site=(slot:number,siteKind:number,x:number,remaining=100,resourceIndex=0):SnapshotResource=>({slot,siteKind,tileX:x,tileY:5,remaining,resourceIndex,workers:0});
function frame(tick:number,resources:SnapshotResource[]):RenderSnapshot{return {tick,resources,buildings:[],playerCivIndex:[0],entities:[{slot:11,owner:0,typeIndex:0,flags:1,hp:100,hpMax:100,posX:5*SCALE,posY:5*SCALE,facing:0}]};}
describe("ordered resource audio lookup",()=>{
 it("retains current row order and last matching previous row for malformed legacy duplicates",()=>{
   const prev=[site(101,SiteKind.Deer,4),site(3,SiteKind.Wood,5,100,2),site(101,SiteKind.Deer,6),site(19,SiteKind.Deer,7),site(8,SiteKind.Wood,5,100,2)];
   const curr=[site(101,SiteKind.FlushedDeer,8),site(3,SiteKind.Wood,6,50,2),site(101,SiteKind.FlushedDeer,9),site(19,SiteKind.FlushedDeer,8),site(8,SiteKind.Wood,5,100,1),site(110,SiteKind.FlushedDeer,2)];
   const spy=vi.spyOn(Math,"random").mockReturnValue(0);
   try{
     const cues=cuesFromSnapshots(frame(1,prev),frame(2,curr),catalog,0).filter(c=>c.group==="tree"||c.group==="wildlife");
     expect(cues.map(c=>[c.group,c.at?.x,c.flightTo?.x])).toEqual([["wildlife",6.5,8.5],["tree",5.5,undefined],["wildlife",6.5,9.5],["wildlife",7.5,8.5]]);
   }finally{spy.mockRestore();}
 });
 it("preserves sparse sorted membership, fog removals, type reuse and visible movement",()=>{
   const prev=[site(3,SiteKind.Deer,4),site(19,SiteKind.Deer,5),site(8190,SiteKind.Wood,6,100,2)];
   const curr=[site(2,SiteKind.FlushedDeer,3),site(3,SiteKind.FlushedDeer,8),site(8190,SiteKind.Wood,7,30,1)];
   expect(cuesFromSnapshots(frame(1,prev),frame(2,curr),catalog,0).filter(c=>c.group==="tree"||c.group==="wildlife")).toEqual([{at:{x:4.5,y:5.5},group:"wildlife",sfx:"deer_flight",flightTo:{x:8.5,y:5.5}}]);
 });
});
