import {readFileSync} from "node:fs";
import {deathSignature} from "./deathSignatures";
import {describe,it,expect} from "vitest";
import {MACHINE_DEATH_PROFILES,machineDeathProfile} from "./deathMachineProfiles";
import {buildEraUnitKit} from "./eraUnits";
import {marchRig} from "./marchRig";
const rigs=new Set([0,2,3,4,5,6]);
describe("independent machine cosmetic confirmed-removal pose data",()=>{
 it("covers 51 exact identities with independent bounded programs and actual fitted local channels",()=>{
  const rows=Object.entries(MACHINE_DEATH_PROFILES);expect(rows).toHaveLength(51);
  expect(rows.map(([,p])=>p.code)).toEqual(Array.from({length:51},(_,i)=>111+i));
  expect(new Set(rows.map(([,p])=>JSON.stringify(p.body))).size).toBe(51);
  for(const [id,p] of rows){expect(machineDeathProfile(id)).toBe(p);expect(rigs.has(p.kind)).toBe(true);expect(p.kind,id).toBe(marchRig(id).kind);expect(p.duration).toBeGreaterThan(1);expect(p.duration).toBeLessThan(2.5);expect(p.local.length).toBeLessThanOrEqual(3);
    for(const w of [p.release,p.fold,p.settle,...p.local.map(q=>q.window)]){expect(w[0]).toBeGreaterThanOrEqual(0);expect(w[1]).toBeLessThanOrEqual(1);expect(w[0]).toBeLessThan(w[1]);}
    expect(p.release[0]).toBeLessThan(p.fold[0]);expect(p.fold[0]).toBeLessThan(p.settle[0]);
    const kit=buildEraUnitKit(id);try{
      const m=kit.close.getAttribute("marchMotion"),tags=new Set(Array.from({length:m.count},(_,i)=>m.getZ(i)));
      for(const q of p.local){expect(q.tags.length).toBeLessThanOrEqual(2);for(const tag of q.tags){expect(tags.has(tag),id+":"+tag).toBe(true);if("mode" in q&&q.mode==="front")expect(tag).toBeGreaterThanOrEqual(-108),expect(tag).toBeLessThanOrEqual(-101);}}
    }finally{kit.close.dispose();kit.combat.dispose();kit.strategic.dispose();}
  }
  expect(machineDeathProfile("civilian")).toBeUndefined();
 const catalogue=[...JSON.parse(readFileSync("data/units.json","utf8")),...JSON.parse(readFileSync("data/mercenaries.json","utf8"))] as {id:string}[];
 expect(new Set(catalogue.map(x=>x.id)).size).toBe(168);expect(catalogue.filter(x=>deathSignature(x.id)!==undefined)).toHaveLength(168);
 expect(deathSignature("constructor")).toBeUndefined();
 });
});
