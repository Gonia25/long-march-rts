import {describe,it,expect} from "vitest";
import {MACHINE_DEATH_LIGHT_RECIPES,machineDeathLightRecipe} from "./deathMachineLightRecipes";
import {machineDeathProfile} from "./deathMachineProfiles";
import {buildEraUnitKit} from "./eraUnits";
describe("verified individual existing machine ornament color settle",()=>{
 it("only uses already present luminous geometry, distinct bounded 29 programs",()=>{
 const rows=Object.entries(MACHINE_DEATH_LIGHT_RECIPES);expect(rows).toHaveLength(29);expect(new Set(rows.map(([,r])=>JSON.stringify(r))).size).toBe(29);
 for(const [id,r] of rows){expect(machineDeathProfile(id)).toBeDefined();expect(machineDeathLightRecipe(id)).toBe(r);expect(r.tags.length).toBeGreaterThan(0);expect(r.tags.length).toBeLessThanOrEqual(2);
   expect(r.window[0]).toBeGreaterThanOrEqual(0);expect(r.window[1]).toBeGreaterThan(r.window[0]);expect(r.settle).toBeGreaterThan(r.window[1]);expect(r.settle).toBeLessThanOrEqual(1);expect(r.floor).toBeGreaterThanOrEqual(0);expect(r.floor).toBeLessThanOrEqual(.2);expect(r.pulse).toBeGreaterThanOrEqual(0);expect(r.pulse).toBeLessThanOrEqual(.2);expect(Math.abs(r.stagger)).toBeLessThanOrEqual(.25);
   const k=buildEraUnitKit(id);try{const m=k.close.getAttribute("marchMotion"),actual=new Set(Array.from({length:m.count},(_,i)=>m.getZ(i)));for(const tag of r.tags){expect((tag>=-108&&tag<=-101)||[-118,-119,-115,-124].includes(tag)).toBe(true);expect(actual.has(tag),id+":"+tag).toBe(true);}}finally{k.close.dispose();k.combat.dispose();k.strategic.dispose();}
 }
 for(const id of ["hero_a18","singularity_avatar","exo_trooper","merc_void_saboteur"])expect(machineDeathLightRecipe(id)).toBeUndefined();
 });
});
