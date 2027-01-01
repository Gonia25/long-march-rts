import {describe,expect,it} from "vitest";
import type {DataRegistry} from "../sim/data/registry";
import type {RenderSnapshot} from "../render/types";
import {interpolateSnapshots} from "../render/visibleSnapshot";
import {StaticWorldRows} from "../input/worldRows";
const registry={buildings:[{id:"home_base"},{id:"dwelling"}],resources:{types:[{id:"food"},{id:"water"}]}} as unknown as DataRegistry;
function frame(tick:number):RenderSnapshot{return {tick,playerCivIndex:[0,1],entities:[{slot:11,owner:0,typeIndex:0,posX:tick*65536,posY:65536,hp:10,hpMax:10,flags:0,facing:0}],buildings:[{slot:2,owner:0,typeIndex:1,tileX:5,tileY:6,hp:10,hpMax:100,flags:0,buildProgress:32768}],resources:[{slot:3,resourceIndex:1,tileX:4,tileY:8,remaining:23,workers:2,siteKind:7}]};}
describe("static input world rows",()=>{
 it("reuses only immutable completed-tick scenery across actor interpolation, updates each distinct worker packet without mutating retained rows",()=>{
   const rows=new StaticWorldRows(registry),old=frame(1),next=frame(2);
   expect(rows.buildings(undefined)).toEqual([]);expect(rows.resources(undefined)).toEqual([]);
   const b=rows.buildings(next.buildings),r=rows.resources(next.resources);
   expect(b).toEqual([{slot:2,owner:0,typeId:"dwelling",tileX:5,tileY:6,hp:10,hpMax:100,progress:.5,alive:true}]);
   expect(r).toEqual([{slot:3,resourceId:"water",tileX:4,tileY:8,remaining:23,workers:2,siteKind:7,alive:true}]);
   for(const a of [.01,.25,.5,.75,1]){const rendered=interpolateSnapshots(old,next,a);expect(rows.buildings(rendered.buildings)).toBe(b);expect(rows.resources(rendered.resources)).toBe(r);}
   const updated=frame(3);updated.buildings[0]!.hp=7;updated.resources[0]!.remaining=21;
   expect(rows.buildings(updated.buildings)[0]!.hp).toBe(7);expect(rows.resources(updated.resources)[0]!.remaining).toBe(21);
   expect(b[0]!.hp).toBe(10);expect(r[0]!.remaining).toBe(23);
   expect(rows.buildings([])).toEqual([]);expect(rows.resources([])).toEqual([]);
 });
});
