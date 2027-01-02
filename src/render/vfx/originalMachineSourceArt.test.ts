import {describe,it,expect} from "vitest";
import {motionSignature} from "../motionSignatures";
import {ORIGINAL_MACHINE_SOURCE_ART,originalMachineSourceArt} from "./originalMachineSourceArt";
import {sampleReceiptLocalMotion} from "../signatures/receiptLocalMotion";

describe("27 exact existing source-only cosmetic identities",()=>{
 it("compiles every exact original native source profile, preserves the receiver recipe and element/particle identity",()=>{
   const ids=Object.keys(ORIGINAL_MACHINE_SOURCE_ART);expect(ids).toHaveLength(27);
   const fingerprints=new Set<string>(),out=new Float32Array(6);
   for(const id of ids){const profile=motionSignature(id)!,base=profile.visual.recipe!,before=JSON.stringify(base),direction=ORIGINAL_MACHINE_SOURCE_ART[id]!;
     const art=originalMachineSourceArt(id,base)!;expect(art,id).toBeDefined();expect(art.shapeId).toBe(base.shapeId);expect(art.shapeId).toBe(direction.expectedShape);expect(art.anchor).toBe("source");expect(art.particle).toBe(base.particle);expect(art.elements.length).toBe(base.elements.length);
     expect(art).not.toBe(base);expect(JSON.stringify(base)).toBe(before);expect(art.receiptMicrograin).toBe(true);expect(art.receiptChoreography).toBe(direction.motion);
     for(const [i,e] of art.elements.entries()){expect(e.kind).toBe(base.elements[i]!.kind);expect(e.scale.every(n=>n>0&&n<=1.5)).toBe(true);expect(e.opacity).toBeGreaterThan(0);expect(e.opacity).toBeLessThanOrEqual(.9);}
     const samples:number[]=[];for(const t of [0,.15,.4,.7,1])for(const i of [0,1,2]){sampleReceiptLocalMotion(direction.motion,t,i,3,out);samples.push(...Array.from(out));expect(Array.from(out).every(Number.isFinite)).toBe(true);}
     fingerprints.add(JSON.stringify([art.elements,art.receiptMaterial,direction.motion.life,samples]));
     expect(originalMachineSourceArt(id,{...base,shapeId:"wrong"})).toBeUndefined();expect(originalMachineSourceArt(id,{...base,anchor:"receiver"})).toBeUndefined();
   }expect(fingerprints.size).toBe(27);
 });
 it("preserves users' approved bespoke and existing spectacle sources without any fallback",()=>{
   for(const id of ["singularity_avatar","singularity_colossus","singularity_harbinger","orbital_bomber","nano_medic","sensor_drone","weather_controller","combat_walker"]){expect(originalMachineSourceArt(id,motionSignature(id)?.visual.recipe)).toBeUndefined();}
   expect(originalMachineSourceArt("missing",undefined)).toBeUndefined();
 });
});
