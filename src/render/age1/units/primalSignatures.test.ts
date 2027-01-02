import {readFileSync} from "node:fs";
import {NodeIO} from "@gltf-transform/core";
import * as THREE from "three";
import {describe,expect,it} from "vitest";
import {primalSignatureClip,primalSignatureClips} from "./primalSignatures";
import {HEARTH_ASSETS,motionRows,secondStrike} from "./hearth";
const cases=[
  ["clubman","attack",.5],["trail_scout","attack",.5],["rock_slinger","throw",9/16],
  ["hero_a1","attack",.5],["civilian","gather",9/16],["civilian_f","mine",9/16],["hearth_shaman","heal",.5],["hearth_shaman","walk",.5],
] as const;
async function actualClips(role:string){
  const root=(await new NodeIO().readBinary(readFileSync("public/assets/age1/units/"+HEARTH_ASSETS[role]!))).getRoot();
  return root.listAnimations().map(anim=>{
    const tracks:THREE.KeyframeTrack[]=[];
    for(const ch of anim.listChannels()){
      const sampler=ch.getSampler()!,times=sampler.getInput()!.getArray()!,values=sampler.getOutput()!.getArray()!,node=ch.getTargetNode()!.getName();
      if(ch.getTargetPath()==="rotation")tracks.push(new THREE.QuaternionKeyframeTrack(node+".quaternion",times,values));
      else if(ch.getTargetPath()==="translation")tracks.push(new THREE.VectorKeyframeTrack(node+".position",times,values));
      else if(ch.getTargetPath()==="scale")tracks.push(new THREE.VectorKeyframeTrack(node+".scale",times,values));
    }
    return new THREE.AnimationClip(anim.getName(),-1,tracks);
  });
}
const sample=(track:THREE.KeyframeTrack,at:number)=>(track as THREE.KeyframeTrack&{createInterpolant:()=>THREE.Interpolant}).createInterpolant().evaluate(at);
const allowed=new Set(["Chest.quaternion","Spine.quaternion","Head.quaternion"]);
describe("actual authored Primal GLB local motion variation",()=>{
  it.each(cases)("%s preserves native fitted contact bracketing, source, feet and clip budget",async(role,name,phase)=>{
    const all=await actualClips(role),clip=all.find(a=>a.name===name)!,before=clip.tracks.map(t=>Array.from(t.values));
    const result=primalSignatureClip(clip,role);expect(result).not.toBe(clip);expect(result.name).toBe(clip.name);expect(result.duration).toBe(clip.duration);
    expect(result.tracks.length).toBe(clip.tracks.length);let altered=0;
    for(let i=0;i<clip.tracks.length;i++){
      const a=clip.tracks[i]!,b=result.tracks[i]!;expect(a.name).toBe(b.name);expect(Array.from(a.times)).toEqual(Array.from(b.times));expect(Array.from(a.values)).toEqual(before[i]);
      if(!allowed.has(a.name)){expect(Array.from(b.values)).toEqual(Array.from(a.values));continue;}
      const last=a.times.length-1,at=a.times[0]!+(a.times[last]!-a.times[0]!)*phase;let hi=1;while(hi<last&&a.times[hi]!<at)hi++;
      for(const key of [0,hi-1,hi,last])expect(Array.from(b.values.slice(key*4,key*4+4))).toEqual(Array.from(a.values.slice(key*4,key*4+4)));
      const oldContact=sample(a,at),newContact=sample(b,at);
      expect(Array.from(newContact)).toEqual(Array.from(oldContact));
      if(Array.from(b.values).some((v,j)=>v!==a.values[j]))altered++;
    }
    expect(altered).toBeGreaterThan(0);
    const modified=primalSignatureClips(all,role);expect(motionRows(modified).rows).toBe(motionRows(all).rows);if(role==="hearth_shaman")expect(modified.find(c=>c.name==="walk")).not.toBe(all.find(c=>c.name==="walk"));else expect(modified.find(c=>c.name==="walk")).toBe(all.find(c=>c.name==="walk"));
    if(role==="clubman"||role==="hero_a1"||role==="trail_scout"||role==="rock_slinger"){
      const originalAlteration=secondStrike(clip,role),alteredTake=secondStrike(result,role);
      for(let i=0;i<clip.tracks.length;i++){
        const a=originalAlteration.tracks[i]!,b=alteredTake.tracks[i]!,at=a.times[0]!+(a.times[a.times.length-1]!-a.times[0]!)*phase;
        expect(Array.from(sample(b,at))).toEqual(Array.from(sample(a,at)));
      }
    }
  });
});

import {primalRamCompression} from "./primalSignatures";
it("keeps the existing cart's base, contact and recovery scale, with a subtle distinct silhouette settle",()=>{
  for(const phase of [0,.5,1,NaN])expect(primalRamCompression(phase)).toBe(1);
  expect(primalRamCompression(.25)).toBeCloseTo(.964);expect(primalRamCompression(.75)).toBeCloseTo(.948);
  for(let n=0;n<=100;n++)expect(primalRamCompression(n/100)).toBeGreaterThanOrEqual(.948);
});

import {observedPrimalResourceTransfer} from "./primalSignatures";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../../sim/data/registry";
import {createSimWorld,enqueueCommand,spawnResourceSite} from "../../../sim/worldState";
import {attachCombatPathing,spawnCatalogUnit,spawnCatalogBuilding} from "../../../sim/pathing";
import {wrapEconomySession,SiteKind} from "../../../sim/world/session";
import {stepMatch} from "../../../sim/step";
import {fxFromJsonNumber as fx} from "../../../sim/math/fixed";
import {encodeLmr1Snapshot} from "../../../sim/serialization/renderSnapshot";
import {decodeRenderSnapshot} from "../../snapshot";
it("observes actual native civilian gather and deposit rows, never a repeated frame",()=>{
  const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
  const world=createSimWorld({registry,seed:901,playerCount:2}),session=attachCombatPathing(world,registry,{width:40,height:40,docs:{gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")}}),economy=wrapEconomySession(world,registry);
  world.players.age.fill(1);world.players.popCap.fill(200);
  const civ=spawnCatalogUnit(session,{contentId:"civilian",owner:0,x:fx(5.5),y:fx(5.5)}),site=spawnResourceSite(world,{resourceIndex:0,tileX:8,tileY:7,remaining:100});economy.siteKind[site]=SiteKind.Generic;
  const home=spawnCatalogBuilding(session,{contentId:"home_base",owner:0,tileX:3,tileY:12});world.match.buildingComplete[home]=1;world.buildings.buildProgress[home]=fx(1);
  const row=()=>decodeRenderSnapshot(encodeLmr1Snapshot(world)).entities.find(e=>e.slot===civ)!;
  let previous=row(),tick=world.tick,gains=0,deposit=0;
  enqueueCommand(world,{type:"gather",playerId:0,tick:world.tick,entityIds:[civ],siteId:site});
  for(let n=0;n<800;n++){
    stepMatch(economy,{aiMode:"none"});const current=row(),resource=observedPrimalResourceTransfer(previous,current,tick,world.tick);
    if(resource!==undefined){expect(resource).toBe(0);if((current.carryAmount??0)>(previous.carryAmount??0))gains++;else if(current.carryAmount===0)deposit++;}
    expect(observedPrimalResourceTransfer(current,current,world.tick,world.tick)).toBeUndefined();
    previous=current;tick=world.tick;if(gains>0&&deposit>0)break;
  }
  expect(gains).toBeGreaterThan(0);expect(deposit).toBeGreaterThan(0);
});
