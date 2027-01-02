import {describe,it,expect} from "vitest";
import {MACHINE_DEATH_SURFACE_RECIPES,machineDeathSurfaceRecipe} from "./deathMachineSurfaceRecipes";
import {MACHINE_DEATH_LIGHT_RECIPES} from "./deathMachineLightRecipes";
import {MACHINE_DEATH_PROFILES} from "./deathMachineProfiles";
import {buildEraUnitKit} from "./eraUnits";
describe("actual fitted nonluminous material reflection settle",()=>{
 it("covers the other exact 22 machine-adjacent costumes, together all51 with no duplicates or nonexistent geometry",()=>{
 const rows=Object.entries(MACHINE_DEATH_SURFACE_RECIPES);expect(rows).toHaveLength(22);expect(new Set(rows.map(([,r])=>JSON.stringify(r))).size).toBe(22);
 const cover=[...Object.keys(MACHINE_DEATH_LIGHT_RECIPES),...rows.map(([id])=>id)];expect(cover).toHaveLength(51);expect(new Set(cover)).toEqual(new Set(Object.keys(MACHINE_DEATH_PROFILES)));
 for(const [id,r] of rows){expect(machineDeathSurfaceRecipe(id)).toBe(r);expect(r.tags.length).toBeGreaterThan(0);expect(r.tags.length).toBeLessThanOrEqual(2);
   expect(r.window[0]).toBeGreaterThanOrEqual(0);expect(r.window[1]).toBeGreaterThan(r.window[0]);expect(r.settle).toBeGreaterThan(r.window[1]);expect(r.settle).toBeLessThanOrEqual(1);expect(r.floor).toBeGreaterThanOrEqual(.2);expect(r.floor).toBeLessThanOrEqual(.6);expect(r.pulse).toBeGreaterThanOrEqual(0);expect(r.pulse).toBeLessThanOrEqual(.1);expect(Math.abs(r.stagger)).toBeLessThanOrEqual(.25);
   const k=buildEraUnitKit(id);try{const m=k.close.getAttribute("marchMotion"),actual=new Set(Array.from({length:m.count},(_,i)=>m.getZ(i)));for(const tag of r.tags){expect([-78,-79,-76].includes(tag)).toBe(true);expect(actual.has(tag),id+":"+tag).toBe(true);}}finally{k.close.dispose();k.combat.dispose();k.strategic.dispose();}
 }
 for(const id of ["singularity_colossus","nano_medic","sensor_drone","combat_walker"])expect(machineDeathSurfaceRecipe(id)).toBeUndefined();
 });
});
