import {describe,it,expect,vi} from "vitest";
import {OrthographicCamera,Group,Matrix4,Vector3,type InstancedMesh} from "three";
import {MACHINE_CONTACT_ART,machineContactRecipe,emitMachineContact} from "./machineContactArt";
import {MotifEffects} from "../signatures/motifEffects";

describe("identity-specific receiving presentation",()=>{
 it("has 44 independently authored identity entries with bounded distinct recipes",()=>{
   const pairs=Object.entries(MACHINE_CONTACT_ART);expect(pairs).toHaveLength(44);
   expect(pairs.filter(([,p])=>p.support)).toHaveLength(4);
   const all=pairs.flatMap(([,p])=>[p.first,p.second].filter(r=>!!r));
   expect(all).toHaveLength(87);
   expect(new Set(all.map(r=>r!.shapeId)).size).toBe(87);
   expect(new Set(all.map(r=>JSON.stringify(r!.elements))).size).toBe(87);
   for(const r of all){expect(r!.anchor).toBe("receiver");expect(r!.description.length).toBeGreaterThan(20);expect(r!.elements.length).toBeGreaterThan(0);expect(r!.elements.length).toBeLessThanOrEqual(3);
     for(const e of r!.elements){expect(e.scale.every(n=>n>0&&n<=1.5)).toBe(true);expect([...e.offset,...e.scale,e.opacity,e.rotation,e.start,e.span].every(Number.isFinite)).toBe(true);expect(e.opacity).toBeLessThanOrEqual(.9);}
   }
   for(const id of ["sensor_drone","hover_carrier","auto_harvester","recon_satellite","singularity_colossus"]){expect(machineContactRecipe(id,false)).toBeUndefined();expect(machineContactRecipe(id,true)).toBeUndefined();}
   expect(machineContactRecipe("nano_medic",false)).toBeUndefined();expect(machineContactRecipe("exo_trooper",true)).toBeUndefined();
 });
 it("selects richer broken material only for the twelve individually reviewed motifs",()=>{
   const exact=new Set(["exo_trooper","combat_walker","railgun_cruiser","stellar_siege_titan","plasma_sea_fortress","singularity_vanguard"]);
   for(const [id,p] of Object.entries(MACHINE_CONTACT_ART))for(const r of [p.first,p.second])if(r)expect(!!r.receiptRichMaterial,id).toBe(exact.has(id));
   const group=new Group(),fx=new MotifEffects(group,false),cam=new OrthographicCamera(-12,12,12,-12,.1,80);cam.updateMatrixWorld();
   const a=machineContactRecipe("railgun_cruiser",false)!.first!;
   try{expect(fx.emit(a,1,1,1,1)).toBe(true);fx.step(.05,cam);for(const child of group.children){const m=child as InstancedMesh;if(m.count)expect(Math.floor(m.geometry.getAttribute("motifParams").getZ(0))).toBeGreaterThanOrEqual(9);}expect(fx.activeCount).toBe(1);fx.step(1,cam);expect(fx.activeCount).toBe(0);}finally{fx.dispose();}
 });
 it("uses Swarm-only distinct lattice material programs without changing the existing slot count",()=>{
   const exact=new Set(["machine_contact_swarm_titan_1","machine_contact_swarm_titan_2"]);
   for(const pair of Object.values(MACHINE_CONTACT_ART))for(const r of [pair.first,pair.second])if(r)expect(!!r.receiptLattice,r.shapeId).toBe(exact.has(r.shapeId));
   const group=new Group(),fx=new MotifEffects(group,false),cam=new OrthographicCamera(-12,12,12,-12,.1,80);cam.updateMatrixWorld();
   const r=machineContactRecipe("swarm_titan",false)!;try{expect(r.first!.elements).toHaveLength(3);expect(r.second.elements).toHaveLength(3);expect(r.first!.receiptChoreography!.life).toBe(.53);expect(r.second.receiptChoreography!.life).toBe(.52);emitMachineContact(r,1,1,1,1,fx,{nx:-.93,ny:-.36,nz:0},"machine");fx.step(.13,cam);const params=(group.children[0] as InstancedMesh).geometry.getAttribute("motifParams");const styles=Array.from({length:(group.children[0] as InstancedMesh).count},(_,i)=>Math.floor(params.getZ(i)));expect(styles).toContain(13);expect(styles).toContain(20);expect(fx.activeCount).toBe(2);fx.step(1,cam);expect(fx.activeCount).toBe(0);}finally{fx.dispose();}
 });
 it("lattice petals use a true fixed surface-oriented three-axis fold and bounded relief",()=>{
   const group=new Group(),fx=new MotifEffects(group,false),cam=new OrthographicCamera(-12,12,12,-12,.1,80);cam.position.set(6,7,10);cam.lookAt(1,1,1);cam.updateMatrixWorld();
   const r=machineContactRecipe("swarm_titan",false)!.first!,recipe={...r,elements:r.elements.map(e=>({...e,offset:[0,0] as const}))};const normal={nx:-.93,ny:-.36,nz:0},want=new Vector3(normal.nx,normal.ny,normal.nz).normalize(),m=new Matrix4(),origin=new Vector3(1,1,1);
   try{expect(fx.emit(recipe,1,1,1,1,undefined,normal)).toBe(true);fx.step(.15,cam);const mesh=group.children[0] as InstancedMesh;expect(mesh.count).toBe(3);const directions=[];for(let i=0;i<3;i++){mesh.getMatrixAt(i,m);const n=new Vector3(0,0,1).transformDirection(m);expect(n.dot(want)).toBeGreaterThan(Math.cos(1.13));expect(new Vector3().setFromMatrixPosition(m).distanceTo(origin)).toBeLessThan(.09);directions.push(n);}expect(directions[0]!.dot(directions[1]!)).toBeLessThan(.85);cam.position.set(-6,5,-4);cam.lookAt(1,1,1);cam.updateMatrixWorld();fx.step(0,cam);for(let i=0;i<3;i++){mesh.getMatrixAt(i,m);expect(new Vector3(0,0,1).transformDirection(m).dot(directions[i]!)).toBeGreaterThan(.9999);}}finally{fx.dispose();}
 });
 it("preserves exact existing element counts and lifetimes for the two new individual receiving pairs",()=>{
   const exact=[["stellar_siege_titan",3,3,.66,.61],["plasma_sea_fortress",3,3,.65,.56]] as const;
   for(const [id,first,second,lifeA,lifeB] of exact){const r=machineContactRecipe(id,false)!;expect(r.first!.elements).toHaveLength(first);expect(r.second.elements).toHaveLength(second);expect(r.first!.receiptChoreography!.life).toBe(lifeA);expect(r.second.receiptChoreography!.life).toBe(lifeB);expect(r.first!.receiptRichMaterial).toBe(true);expect(r.second.receiptRichMaterial).toBe(true);}
   expect(machineContactRecipe("stellar_siege_titan",false)!.first!.elements.filter(e=>e.kind==="arc")).toHaveLength(2);
   expect(machineContactRecipe("plasma_sea_fortress",false)!.second.receiptMaterial).toBe("wet");
 });
 it("keeps Vanguard independently authored materials within its prior exact event capacity",()=>{
   const exact=[["singularity_vanguard",2,3,.49,.46]] as const;
   for(const [id,first,second,lifeA,lifeB] of exact){const r=machineContactRecipe(id,false)!;expect(r.first!.elements).toHaveLength(first);expect(r.second.elements).toHaveLength(second);expect(r.first!.receiptChoreography!.life).toBe(lifeA);expect(r.second.receiptChoreography!.life).toBe(lifeB);expect(r.first!.receiptRichMaterial).toBe(true);expect(r.second.receiptRichMaterial).toBe(true);}
   expect(machineContactRecipe("singularity_vanguard",false)!.first!.receiptRelief).toBe(.65);
 });
 it("primary material plane follows actual supplied display surface normal, not camera UI",()=>{
   const group=new Group(),fx=new MotifEffects(group,false),cam=new OrthographicCamera(-12,12,12,-12,.1,80);cam.position.set(6,7,10);cam.lookAt(1,1,1);cam.updateMatrixWorld();
   const recipe={...machineContactRecipe("combat_walker",false)!.first!,receiptRelief:0,elements:[machineContactRecipe("combat_walker",false)!.first!.elements[0]!]};
   const normal={nx:.18,ny:.31,nz:-.93},want=new Vector3(normal.nx,normal.ny,normal.nz).normalize();
   try{expect(fx.emit(recipe,1,1,1,1,undefined,normal)).toBe(true);fx.step(.05,cam);const mesh=group.children[0] as InstancedMesh,m=new Matrix4();mesh.getMatrixAt(0,m);expect(new Vector3(0,0,1).transformDirection(m).dot(want)).toBeGreaterThan(.999);cam.position.set(12,5,-4);cam.lookAt(1,1,1);cam.updateMatrixWorld();fx.step(.025,cam);mesh.getMatrixAt(0,m);expect(new Vector3(0,0,1).transformDirection(m).dot(want)).toBeGreaterThan(.999);}
   finally{fx.dispose();}
 });
 it("keeps exact embossed petals tied to the sampled surface at all camera yaw angles",()=>{
   const group=new Group(),fx=new MotifEffects(group,false),cam=new OrthographicCamera(-12,12,12,-12,.1,80);cam.position.set(6,7,10);cam.lookAt(1,1,1);cam.updateMatrixWorld();
   const r=machineContactRecipe("combat_walker",false)!.first!,recipe={...r,elements:[{...r.elements[0]!,offset:[0,0] as const}]};
   const normal={nx:.18,ny:.31,nz:-.93},want=new Vector3(normal.nx,normal.ny,normal.nz).normalize(),m=new Matrix4(),origin=new Vector3(1,1,1);
   try{expect(fx.emit(recipe,1,1,1,1,undefined,normal)).toBe(true);fx.step(.10,cam);const mesh=group.children[0] as InstancedMesh;mesh.getMatrixAt(0,m);const first=new Vector3(0,0,1).transformDirection(m);expect(first.dot(want)).toBeGreaterThan(Math.cos(.65));expect(first.dot(want)).toBeLessThan(.995);expect(new Vector3().setFromMatrixPosition(m).distanceTo(origin)).toBeLessThan(.08);cam.position.set(-6,5,-4);cam.lookAt(1,1,1);cam.updateMatrixWorld();fx.step(0,cam);mesh.getMatrixAt(0,m);expect(new Vector3(0,0,1).transformDirection(m).dot(first)).toBeGreaterThan(.9999);}
   finally{fx.dispose();}
 });
 it("opts only exact premium machine local motifs into broken-grain surface material",()=>{
   const group=new Group(),fx=new MotifEffects(group,false),cam=new OrthographicCamera(-12,12,12,-12,.1,80);cam.updateMatrixWorld();
   const r=machineContactRecipe("combat_walker",false)!.first!,recipe={...r,elements:[r.elements[0]!]};
   try{expect(recipe.receiptMicrograin).toBe(true);fx.emit(recipe,1,1,1,1);fx.step(.05,cam);const mesh=group.children[0] as InstancedMesh;const params=mesh.geometry.getAttribute("motifParams");expect(Math.floor(params.getZ(0))).toBeGreaterThanOrEqual(5);
     const {receiptMicrograin:_,receiptChoreography:__,...legacyMaterial}=recipe;
     fx.reset();fx.emit(legacyMaterial,1,1,1,1);fx.step(.05,cam);expect(Math.floor(params.getZ(0))).toBeGreaterThanOrEqual(1);expect(Math.floor(params.getZ(0))).toBeLessThanOrEqual(4);
     const {receiptMaterial:___,...legacyFlat}=legacyMaterial;
     fx.reset();fx.emit(legacyFlat,1,1,1,1);fx.step(.05,cam);expect(Math.floor(params.getZ(0))).toBe(0);
   }finally{fx.dispose();}
 });
 it("only adds local bounded artwork, quietly refuses saturation and clears on playback reset",()=>{
   const fx=new MotifEffects(undefined,true),camera=new OrthographicCamera(-12,12,12,-12,.1,80);camera.updateMatrixWorld();
   const recipe=machineContactRecipe("exo_trooper",false)!;const spy=vi.spyOn(fx,"emit");
   try{emitMachineContact(recipe,4,1,7,1,fx);expect(spy.mock.calls.map(c=>c[0].shapeId)).toEqual([recipe.first!.shapeId,recipe.second.shapeId]);
   for(let i=0;i<100;i++)emitMachineContact(recipe,4,1,7,1,fx);expect(fx.activeCount).toBeLessThanOrEqual(fx.capacity);fx.step(1,camera);expect(fx.activeCount).toBe(0);}
   finally{spy.mockRestore();fx.dispose();}
 });
});
