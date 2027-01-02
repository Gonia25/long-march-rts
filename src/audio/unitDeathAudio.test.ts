import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {describe,it,expect,vi} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../sim/data/registry";
import {presentation} from "../sim/data/presentation";
import {catalogFromRegistry} from "../render/renderConfig";
import {unitArt} from "../render/combatArt";
import {SCALE} from "../sim/math/fixed";
import {OrderKind} from "../sim/world/economyOrders";
import type {RenderSnapshot,SnapshotEntity} from "../render/types";
import {UNIT_DEATH_ART,unitDeathArt} from "./unitDeathProfiles";
import {unitSonicProfile} from "./unitSonicProfiles";
import {renderSonicClip,recipeForCue,unitSonicOwns,UnitSfx,SonicWindowBudget,SONIC_SAMPLE_RATE} from "./unitSonicAudio";
import {SONIC_BANK_SLICES} from "./unitSonicBankIndex";
import {cuesFromSnapshots,type AudioCue} from "./observer";
import {CombatFoley} from "./combat";
import type {HearthMix} from "./mix";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const view=catalogFromRegistry(registry),catalog={...view,resourceIdByIndex:view.resources.map(r=>r.id),eraProfiles:presentation(registry)};
const defs=[...registry.units,...registry.mercenaries];
const u=(id:string,patch:Partial<SnapshotEntity>={}):SnapshotEntity=>({slot:2,owner:0,typeIndex:catalog.unitIdByTypeIndex.indexOf(id),posX:4*SCALE,posY:6*SCALE,hp:100,hpMax:100,flags:1,facing:0,...patch});
const frame=(tick:number,...entities:SnapshotEntity[]):RenderSnapshot=>({tick,entities,buildings:[],resources:[],playerCivIndex:[0,1]});
const hash=(x:Float32Array)=>createHash("sha256").update(Buffer.from(x.buffer,x.byteOffset,x.byteLength)).digest("hex");
describe("one unique ORIGINAL confirmed unit loss sound",()=>{
 it("covers all 168 exact IDs with different names, textures, contours and 504 audible waveforms",()=>{
  expect(Object.keys(UNIT_DEATH_ART).sort()).toEqual(defs.map(d=>d.id).sort());
  expect(defs).toHaveLength(168);
  const names=new Set<string>(),descriptions=new Set<string>(),contours=new Set<string>(),hashes=new Set<string>();
  for(const d of defs){
   const id=d.id,p=unitSonicProfile(id)!,a=unitDeathArt(id)!;
   names.add(a[0]);descriptions.add(a[1]);contours.add(a.slice(2,7).join("|"));
   const cue:AudioCue={unitId:id,group:"fall",confirmedLoss:true,surface:unitArt(id).surface};
   const r=recipeForCue(cue,0)!;
   expect(r.stage,id).toBe("death");
   for(let variant=0;variant<3;variant++){
    const clip=renderSonicClip({id,profile:p,stage:"death",surface:unitArt(id).surface,variant});
    hashes.add(hash(clip));expect(clip.length/SONIC_SAMPLE_RATE,id).toBeCloseTo(a[5],4);
    expect(Math.abs(clip[0]!),id).toBe(0);
    expect(Math.abs(clip[clip.length-1]!),id).toBe(0);
    expect(clip.every(x=>Number.isFinite(x)&&Math.abs(x)<.90),id).toBe(true);
    expect(clip.some(x=>Math.abs(x)>.08),id).toBe(true);
   }
   expect(SONIC_BANK_SLICES[id+"|death"],id).toBeDefined();
   expect(SONIC_BANK_SLICES[id+"|death"],id).toEqual(SONIC_BANK_SLICES[id+"|fall"]);
  }
  expect(names.size).toBe(168);expect(descriptions.size).toBe(168);expect(contours.size).toBe(168);expect(hashes.size).toBe(504);
 });
 it("requires a real native confirmed actor loss, never hidden, garrisoned, reused or unconfirmed legacy disappearance",()=>{
  for(const d of defs){
   const old=u(d.id);
   const exact=cuesFromSnapshots(frame(1,old),{...frame(2),confirmedDeaths:new Set([2])},catalog,0).find(c=>c.group==="fall");
   expect(exact?.unitId,d.id).toBe(d.id);expect(exact?.confirmedLoss,d.id).toBe(true);
   expect(recipeForCue(exact!,0)?.stage,d.id).toBe("death");
   expect(cuesFromSnapshots(frame(1,old),{...frame(2),confirmedDeaths:new Set<number>()},catalog,0),d.id).toEqual([]);
   const legacy=cuesFromSnapshots(frame(1,old),frame(2),catalog,0).find(c=>c.group==="fall");
   expect(legacy?.confirmedLoss,d.id).toBeUndefined();expect(unitSonicOwns(legacy!),d.id).toBe(false);
  }
  const old=u("clubman");
  const reused=cuesFromSnapshots(frame(1,old),{...frame(2,u("civilian")),confirmedDeaths:new Set([2])},catalog,0);
  expect(reused.some(c=>c.group==="fall")).toBe(false);
  expect(cuesFromSnapshots(frame(1,{...old,orderType:OrderKind.Populate}),{...frame(2),confirmedDeaths:new Set([2])},catalog,0)).toEqual([]);
  expect(recipeForCue({group:"fall",structure:true,sourceUnitId:"clubman",surface:"wood"},0)?.stage).toBe("fall");
 });
 it("keeps a unique recipient loss texture beneath one real spectacle and suppresses generic duplicated fall grunt",()=>{
  const ctx={currentTime:1,createBuffer:(_c:number,n:number)=>{const a=new Float32Array(n);return{getChannelData:()=>a};}};
  const playBuffer=vi.fn(),start=vi.fn(),mix={ctx,playBuffer,start} as unknown as HearthMix;
  const cue:AudioCue={unitId:"clubman",sourceUnitId:"orbital_bomber",group:"fall",confirmedLoss:true,surface:"guard",voiceClass:"clubman",sfx:"death_1",at:{x:4,y:6}};
  const budget=new SonicWindowBudget();const foley=new UnitSfx();
  expect(foley.play(mix,[cue],undefined,budget,false,()=>true)).toBe("unit:clubman:death");
  expect(playBuffer).toHaveBeenCalledOnce();expect(playBuffer.mock.calls[0]?.[2]).toMatchObject({delay:.12});
  expect(playBuffer.mock.calls[0]?.[2].gain).toBeLessThan(.30);
  new CombatFoley().play(mix,[cue],undefined,2,true,true,()=>true);
  expect(start).not.toHaveBeenCalled();expect(playBuffer).toHaveBeenCalledOnce();
  const ordinary={...cue,sourceUnitId:undefined};
  ctx.currentTime+=1;expect(foley.play(mix,[ordinary],undefined,budget)).toBe("unit:clubman:death");
  expect(playBuffer).toHaveBeenCalledTimes(2);
 });
});
