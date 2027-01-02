import {describe,it,expect} from "vitest";
import {Group,OrthographicCamera,type InstancedMesh} from "three";
import {MACHINE_CONTACT_ART,emitMachineContact,machineReceiptFinish} from "./machineContactArt";
import {MACHINE_RECEIPT_CHOREOGRAPHY,MACHINE_RECEIPT_MATERIALS} from "./machineReceiptChoreography";
import {sampleReceiptLocalMotion} from "../signatures/receiptLocalMotion";
import {MotifEffects} from "../signatures/motifEffects";

describe("87 individually authored exact machine local material choreographies",()=>{
 it("covers all44 exact actor pairs and preserves individual finite bounded appearance and settling",()=>{
   const motion=Object.values(MACHINE_CONTACT_ART).flatMap(r=>[r.first,r.second].filter(Boolean).map(v=>v!.receiptChoreography!));
   expect(Object.keys(MACHINE_RECEIPT_CHOREOGRAPHY).sort()).toEqual(Object.keys(MACHINE_CONTACT_ART).sort());
   expect(Object.keys(MACHINE_RECEIPT_MATERIALS).sort()).toEqual(Object.keys(MACHINE_CONTACT_ART).sort());
   for(const [id,p] of Object.entries(MACHINE_CONTACT_ART)){if(p.first)expect(p.first.receiptMaterial).toBe(MACHINE_RECEIPT_MATERIALS[id]![0]);expect(p.second.receiptMaterial).toBe(MACHINE_RECEIPT_MATERIALS[id]![1]);}
   expect(new Set(Object.values(MACHINE_RECEIPT_MATERIALS).map(v=>v.join("/"))).size).toBeGreaterThan(7);
   expect(motion).toHaveLength(87);expect(motion.every(Boolean)).toBe(true);
   expect(new Set(motion.map(x=>JSON.stringify(x))).size).toBe(87);
   expect(new Set(motion.map(x=>x.mode)).size).toBe(12);
   const fingerprints=new Set<string>(),out=new Float32Array(6);
   for(const r of motion){
     expect(r.life).toBeGreaterThanOrEqual(.28);expect(r.life).toBeLessThanOrEqual(.66);expect(r.stagger).toBeLessThanOrEqual(.14);
     const series:number[]=[];
     for(const i of [0,1,2])for(const t of [0,.08,.2,.4,.6,.8,1]){
       sampleReceiptLocalMotion(r,t,i,3,out);expect(Array.from(out).every(Number.isFinite)).toBe(true);
       expect(out[0]).toBeGreaterThanOrEqual(.089);expect(out[0]).toBeLessThanOrEqual(1.401);
       expect(out[2]).toBeGreaterThanOrEqual(.49);expect(out[2]).toBeLessThanOrEqual(1.51);
       expect(Math.abs(out[3]!)).toBeLessThanOrEqual(.121);expect(Math.abs(out[4]!)).toBeLessThanOrEqual(.721);
       expect(out[5]).toBeGreaterThanOrEqual(0);expect(out[5]).toBeLessThanOrEqual(1);
       if(t===1)expect(out[5]).toBe(0);series.push(...Array.from(out).map(v=>Math.round(v*100000)));
     }
     fingerprints.add(JSON.stringify([Math.round(r.life*100),series]));
   }expect(fingerprints.size).toBe(87);
 });
 it("only existing visual classes change local finish and surface size, never alter old shared motifs or source state",()=>{
   for(const [surface,finish] of [["cloth","soft"],["wood","soft"],["mounted","soft"],["metalHull","wet"],["sub","wet"],["armor","hard"],["stone","hard"]] as const)expect(machineReceiptFinish(surface)).toBe(finish);
   expect(machineReceiptFinish(undefined)).toBeUndefined();
   const group=new Group(),fx=new MotifEffects(group,false),cam=new OrthographicCamera(-12,12,12,-12,.1,80);cam.updateMatrixWorld();
   const r=MACHINE_CONTACT_ART.combat_walker!;
   try{
     emitMachineContact(r,1,1,1,1,fx,undefined,"armor");fx.step(.10,cam);const mesh=group.children[0] as InstancedMesh,params=mesh.geometry.getAttribute("motifParams"),hard=params.getW(0);
     fx.reset();emitMachineContact(r,1,1,1,1,fx,undefined,"cloth");fx.step(.10,cam);expect(params.getW(0)).toBeLessThan(hard);
     for(let i=0;i<100;i++)emitMachineContact(r,1,1,1,1,fx,undefined,"armor");expect(fx.activeCount).toBeLessThanOrEqual(fx.capacity);fx.step(1,cam);expect(fx.activeCount).toBe(0);
   }finally{fx.dispose();}
 });
});
