import {describe,it,expect} from "vitest";
import {buildEraUnitKit} from ".";
import {MACHINE_ORNAMENTS} from "./machineOrnaments";
describe("fitted bespoke walker ornament identity",()=>{it("binds every exclusive geometric signature to its own model and native pose channels",()=>{
 const names=new Set<string>(),tags=new Set<number>();for(const [id,rec] of Object.entries(MACHINE_ORNAMENTS)){
 expect(names.has(rec.name)).toBe(false);names.add(rec.name);expect(tags.has(rec.tag)).toBe(false);tags.add(rec.tag);
 const kit=buildEraUnitKit(id),report:any[]=[];for(const g of [kit.close,kit.combat,kit.strategic]){
  const m=g.getAttribute("marchMotion"),count=Array.from({length:m.count},(_,i)=>m.getZ(i)===rec.tag?1:0).reduce<number>((a,b)=>a+b,0);
  const ownTris=Array.from({length:g.index!.count/3},(_,i)=>[g.index!.getX(i*3),g.index!.getX(i*3+1),g.index!.getX(i*3+2)].every(v=>m.getZ(v)===rec.tag)?1:0).reduce<number>((a,b)=>a+b,0);report.push({tris:g.index!.count/3,count,ownTris});g.dispose();
 }expect(report[0].count,id).toBeGreaterThan(0);expect(report[1].count,id).toBeGreaterThan(0);expect(report[2].count,id).toBe(0);console.log(id,JSON.stringify(report));}expect(tags.size).toBe(8);});});
