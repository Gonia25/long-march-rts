import {describe,it,expect} from "vitest";
import {buildEraUnitKit} from ".";
import {ORNAMENT_MOTION,ORNAMENT_LIGHT} from "./ornamentMotion";

describe("individually fitted original local recovering artwork",()=>{
 it("Sapphire Quay has three separately stepped fitted bow surfaces in close and combat LOD",()=>{
   const kit=buildEraUnitKit("railgun_cruiser");try{
     for(const g of [kit.close,kit.combat]){
       const m=g.getAttribute("marchMotion"),p=g.getAttribute("position"),ids=Array.from({length:m.count},(_,i)=>i).filter(i=>m.getZ(i)===-111);
       expect(ids.length).toBeGreaterThanOrEqual(9);
       expect(new Set(ids.map(i=>Math.max(0,Math.min(2,Math.floor((.06-m.getY(i)/64)/.15))))).size).toBe(3);
       for(const i of ids){expect(Math.abs(p.getX(i))).toBeLessThan(.2);expect(p.getZ(i)).toBeGreaterThan(.9);}
     }
     expect(Array.from({length:kit.strategic.getAttribute("marchMotion").count},(_,i)=>kit.strategic.getAttribute("marchMotion").getZ(i)).includes(-111)).toBe(false);
   }finally{for(const g of Object.values(kit))g.dispose();}
 });
 it("existing ankle horseshoe and separate bow reflection use bounded local native action and no world movement",()=>{
   expect(ORNAMENT_MOTION).toContain("mat2 ankle=marchTurn(-.19*local-.075*prep)");
   expect(ORNAMENT_MOTION).toContain("clamp(floor((.06-travel.y)/.15),0.,2.)");
   expect(ORNAMENT_LIGHT).toContain("smoothstep(.07+stripe*.16,.41+stripe*.16,max(0.,instanceMarch.z))");
   expect(ORNAMENT_LIGHT).toContain("instanceMarch.w<0.?0.");
   const kit=buildEraUnitKit("combat_walker");try{for(const g of [kit.close,kit.combat]){const m=g.getAttribute("marchMotion");expect(Array.from({length:m.count},(_,i)=>m.getZ(i)).filter(t=>t===-102).length).toBeGreaterThan(0);}}finally{for(const g of Object.values(kit))g.dispose();}
 });
});
