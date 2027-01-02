import {readFileSync,statSync} from "node:fs";
import {createHash} from "node:crypto";
import {describe,it,expect,vi} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../sim/data/registry";
import {presentation} from "../sim/data/presentation";
import {SCALE} from "../sim/math/fixed";
import {ANIM_BIT_ATTACKING,ANIM_BIT_MOVING,ANIM_BIT_CAST} from "../sim/world/siteDisplay";
import {catalogFromRegistry} from "../render/renderConfig";
import type {SnapshotEntity,RenderSnapshot} from "../render/types";
import type {HearthMix} from "./mix";
import {cuesFromSnapshots,cueFromSelection,type AudioCue} from "./observer";
import {UNIT_SONIC_PROFILES,unitSonicProfile} from "./unitSonicProfiles";
import {UnitSfx,SonicWindowBudget,UNIT_SONIC_CACHE_BYTES,recipeForCue,renderSonicClip,unitSonicOwns,type SonicRecipe} from "./unitSonicAudio";
import {SONIC_BANK_META,SONIC_BANK_SLICES} from "./unitSonicBankIndex";
import {CombatFoley} from "./combat";
import {PeriodFoley} from "./periodFoley";
import {VillageFoley} from "./village";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const view=catalogFromRegistry(registry);
const catalog={...view,resourceIdByIndex:view.resources.map(r=>r.id),eraProfiles:presentation(registry)};
const defs=[...registry.units,...registry.mercenaries];
const unit=(id:string,patch:Partial<SnapshotEntity>={}):SnapshotEntity=>({typeIndex:catalog.unitIdByTypeIndex.indexOf(id),slot:2,owner:0,posX:4*SCALE,posY:6*SCALE,hpMax:100,hp:100,flags:1,facing:0,orderType:0,animBits:0,cooldownTicks:0,...patch});
const frame=(tick:number,...entities:SnapshotEntity[]):RenderSnapshot=>({tick,entities,buildings:[],resources:[],playerCivIndex:[0,1]});
const hash=(x:Float32Array)=>createHash("sha256").update(Buffer.from(x.buffer,x.byteOffset,x.byteLength)).digest("hex");
const camera={x:4,y:6,zoom:22,yaw:0};
function studio(){
 const ctx={currentTime:1,state:"running",createBuffer:(_c:number,n:number)=>{const a=new Float32Array(n);return{getChannelData:()=>a};}};
 const start=vi.fn(),playBuffer=vi.fn();const mix={ctx,start,playBuffer} as unknown as HearthMix;
 return {ctx,start,playBuffer,mix};
}
describe("individual original sonic identity",()=>{
 it("covers the exact entire native roster with authored unique motifs and 3 deterministic variants",()=>{
  expect(Object.keys(UNIT_SONIC_PROFILES).sort()).toEqual(defs.map(x=>x.id).sort());expect(defs).toHaveLength(168);
  const names=new Set<string>(),travelHashes=new Set<string>();
  for(const def of defs){
   const id=def.id,profile=unitSonicProfile(id)!;names.add(profile[7]);
   const r:SonicRecipe={id,profile,stage:"travel",variant:0};
   const a=renderSonicClip(r),b=renderSonicClip({...r,variant:1}),c=renderSonicClip({...r,variant:2});
   const hs=[a,b,c].map(hash);expect(new Set(hs).size,id).toBe(3);expect(hash(renderSonicClip(r)),id).toBe(hs[0]);
   travelHashes.add(hs[0]!);
   for(const waveform of [a,b,c]){
    expect(Math.abs(waveform[0]!),id).toBe(0);expect(Math.abs(waveform[waveform.length-1]!),id).toBe(0);
    expect(waveform.every(x=>Number.isFinite(x)&&Math.abs(x)<.96),id).toBe(true);
    expect(waveform.some(x=>Math.abs(x)>.06),id).toBe(true);
   }
  }
  expect(names.size).toBe(168);expect(travelHashes.size).toBe(168);
 });
 it("provides exact pre-baked low-cost entry for all 168 actors and bounded age banks",()=>{
  for(const def of defs){
   const id=def.id,p=unitSonicProfile(id)!;
   for(const stage of ["travel","contact","fall","death","response"])expect(SONIC_BANK_SLICES[id+"|"+stage],id).toBeDefined();
   if(def.attack)expect(SONIC_BANK_SLICES[id+"|release"],id).toBeDefined();
   if(p[6]==="care"||p[6]==="cast")expect(SONIC_BANK_SLICES[id+"|role"],id).toBeDefined();
  }
  expect(Object.keys(SONIC_BANK_SLICES)).toHaveLength(1118);
  expect(new Set(Object.values(SONIC_BANK_SLICES).map(s=>s.join("|"))).size).toBe(950);
  for(const [name,[duration,padded]] of Object.entries(SONIC_BANK_META)){
   expect(statSync("public/assets/age1/audio/hearth/unit-sonic-v2-"+name+".mp3").size).toBeGreaterThan(10000);
   expect(duration*22050*4).toBeLessThan(10*1024*1024);expect(padded-duration).toBeGreaterThan(0);
  }
  for(const [bank,start,length] of Object.values(SONIC_BANK_SLICES)){expect(start).toBeGreaterThanOrEqual(0);expect(start+length).toBeLessThanOrEqual(SONIC_BANK_META[bank]![0]);}
 });
 it("attaches real native release, motion, and confirmed loss IDs to all roster rows",()=>{
  for(const def of defs){
   const id=def.id,u=unit(id),era=catalog.eraProfiles.get(id);
   expect(cueFromSelection([id],[2],catalog)?.unitId,id).toBe(id);
   const moving={...u,posX:5.25*SCALE,animBits:ANIM_BIT_MOVING};
   const travel=cuesFromSnapshots(frame(1,u),frame(2,moving),catalog,0).find(c=>c.group==="step"||c.group==="cart");
   expect(travel?.unitId,id).toBe(id);expect(unitSonicOwns(travel!),id).toBe(true);
   if(def.attack){
    const c=cuesFromSnapshots(frame(1,u),frame(2,{...u,cooldownTicks:21,animBits:ANIM_BIT_ATTACKING}),catalog,0).find(c=>c.group==="impact");
    expect(c?.unitId,id).toBe(id);expect(unitSonicOwns(c!),id).toBe(true);
   }else if(era?.strike==="arc"){
    const c=cuesFromSnapshots(frame(1,u),frame(2,{...u,animBits:ANIM_BIT_CAST}),catalog,0).find(c=>c.group==="cast");
    expect(c?.unitId,id).toBe(id);expect(unitSonicOwns(c!),id).toBe(true);
   }
   const hit=cuesFromSnapshots(frame(1,u),frame(2,{...u,hp:90}),catalog,0).find(c=>c.group==="hit");
   expect(hit?.unitId,id).toBe(id);expect(unitSonicOwns(hit!),id).toBe(true);
   const absent={...frame(2),confirmedDeaths:new Set<number>()};
   expect(cuesFromSnapshots(frame(1,u),absent,catalog,0),id).toEqual([]);
   const fall=cuesFromSnapshots(frame(1,u),{...absent,confirmedDeaths:new Set([u.slot])},catalog,0).find(c=>c.group==="fall");
   expect(fall?.unitId,id).toBe(id);
  }
 });
 it("attributes only same-identity consecutive visible direct contact; differentiates material and source",()=>{
  const source=unit("singularity_avatar",{slot:8,owner:1}),target=unit("clubman",{slot:2});
  const old=frame(5,source,target),newTarget={...target,hp:80};
  const updated={...frame(6,source,newTarget),contacts:new Int32Array([8,2])};
  const contact=cuesFromSnapshots(old,updated,catalog,0).find(c=>c.group==="hit")!;
  expect(contact.sourceUnitId).toBe("singularity_avatar");
  for(const candidate of [{...updated,contacts:new Int32Array()},{...frame(6,{...source,typeIndex:target.typeIndex},newTarget),contacts:new Int32Array([8,2])},{...updated,tick:7}]){
   expect(cuesFromSnapshots(old,candidate,catalog,0).find(c=>c.group==="hit")?.sourceUnitId).toBeUndefined();
  }
  const base=recipeForCue(contact,0)!;
  const variants=[base,{...base,surface:"stone" as const},{...base,surface:"concrete" as const},{...base,sourceId:"clubman",source:unitSonicProfile("clubman")!}];
  expect(new Set(variants.map(x=>hash(renderSonicClip(x)))).size).toBe(4);
 });
 it("uses explicit treatment pairs only on new native packets and keeps unconfirmed recovery recipient-only",()=>{
  const medic=unit("nano_medic",{slot:8}), patient=unit("clubman",{slot:2,hp:70});
  const old=frame(5,medic,patient),newPatient={...patient,hp:85};
  type Treatment=RenderSnapshot & {treatmentPairs?:Int32Array};
  const verified:Treatment={...frame(6,medic,newPatient),treatmentPairs:new Int32Array([8,2])};
  const exact=cuesFromSnapshots(old,verified,catalog,0).filter(c=>c.group==="care");
  expect(exact).toHaveLength(1);expect(exact[0]?.unitId).toBe("nano_medic");expect(exact[0]?.slot).toBe(8);
  const empty={...verified,treatmentPairs:new Int32Array()};
  const generic=cuesFromSnapshots(old,empty,catalog,0).find(c=>c.group==="care");
  expect(generic?.unitId).toBeUndefined();expect(generic?.at).toEqual({x:4,y:6});
  const gap=cuesFromSnapshots(old,{...verified,tick:7},catalog,0).find(c=>c.group==="care");
  expect(gap?.unitId).toBeUndefined();
  const reused=cuesFromSnapshots(old,{...verified,entities:[{...medic,typeIndex:patient.typeIndex},newPatient]},catalog,0).find(c=>c.group==="care");
  expect(reused?.unitId).toBeUndefined();
  const missing=cuesFromSnapshots(old,{...verified,entities:[newPatient]},catalog,0).find(c=>c.group==="care");
  expect(missing?.unitId).toBeUndefined();
  const oldPacket=cuesFromSnapshots(old,frame(6,medic,newPatient),catalog,0).find(c=>c.group==="care");
  expect(oldPacket?.unitId).toBe("nano_medic");
 });
 it("shares the bounded audio-window cap, preserves unknown fallback, excludes distant sources, bounds generated PCM",()=>{
  const {ctx,mix,start,playBuffer}=studio(),budget=new SonicWindowBudget(),foley=new UnitSfx();
  const cues=defs.map((d):AudioCue=>({unitId:d.id,group:"step",at:{x:4,y:6}}));
  expect(foley.play(mix,cues,camera,budget)).toBeTruthy();expect(playBuffer).toHaveBeenCalledTimes(1);expect(budget.available(ctx.currentTime)).toBe(2);
  ctx.currentTime+=1;const before=playBuffer.mock.calls.length;
  expect(foley.play(mix,[{unitId:"clubman",group:"hit",at:{x:1000,y:1000}}],camera,budget)).toBeUndefined();
  expect(playBuffer.mock.calls.length).toBe(before);
  for(const cue of cues){ctx.currentTime+=1;foley.play(mix,[cue],camera,budget);}
  expect(foley.cacheBytes).toBeLessThanOrEqual(UNIT_SONIC_CACHE_BYTES);expect(foley.cacheClips).toBeGreaterThan(3);
  const actor={unitId:"singularity_avatar",group:"impact",at:{x:4,y:6},era:catalog.eraProfiles.get("singularity_avatar")!} as const;
  expect(unitSonicOwns(actor)).toBe(true);ctx.currentTime+=1;
  const mark=playBuffer.mock.calls.length;
  new PeriodFoley().play(mix,[actor],camera,unitSonicOwns,budget);
  new CombatFoley().play(mix,[actor],camera,2,true,false,unitSonicOwns);
  new VillageFoley().play(mix,[{unitId:"clubman",group:"step",at:{x:4,y:6}}],camera,false,false,unitSonicOwns);
  expect(playBuffer.mock.calls.length).toBe(mark);expect(start).not.toHaveBeenCalled();
  expect(unitSonicOwns({group:"hit",structure:true,at:{x:4,y:6}})).toBe(false);
  foley.reset();expect(foley.cacheBytes).toBe(0);
 });
});
