import {describe,expect,it} from "vitest";
import {BufferAttribute,ShaderMaterial,Vector3} from "three";
import {readFileSync} from "node:fs";
import units from "../../../data/units.json";
import mercenaries from "../../../data/mercenaries.json";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {createDawnRuntime,serializeSnapshot,stepDawnRuntime} from "../../sim/simWorker";
import {spawnCatalogUnit} from "../../sim/pathing";
import {enqueueCommand,EntityFlag,computeSimStateHash64} from "../../sim/worldState";
import {fxFromJsonNumber as fx,SCALE} from "../../sim/math/fixed";
import {ANIM_BIT_ATTACKING,ANIM_BIT_MOVING,ANIM_BIT_DELAY} from "../../sim/world/siteDisplay";
import {ORDER_ATTACK,ORDER_MOVE} from "../../sim/pathing/session";
import {decodeRenderSnapshot} from "../snapshot";
import {MarchPoses} from "../marchPoses";
import {motionSignature} from "../motionSignatures";
import {marchRig} from "../marchRig";
import {marchMaterial,marchDepthMaterial} from "../march";
import {buildEraUnitKit} from ".";
import {AVATAR_ARM_TAG,AVATAR_BEAT_TICKS,AVATAR_FINISH_TICK,AVATAR_SIGNATURE_MARKER,AVATAR_SHOULDER_X,AVATAR_SHOULDER_Y,avatarPalmLocal,sampleAvatarRhythm,avatarConductorAngles,avatarConductorPalmLocal} from "./avatarRhythm";
import type {SnapshotEntity} from "../types";
const id="singularity_avatar",rig=marchRig(id),profile=motionSignature(id)!.movement;
const source=(fields:Partial<SnapshotEntity>={}):SnapshotEntity=>({slot:9,owner:0,typeIndex:24,flags:EntityFlag.Alive,hp:1950,hpMax:1950,posX:20*SCALE,posY:20*SCALE,facing:0,orderType:ORDER_ATTACK,animBits:0,cooldownTicks:0,...fields});
function driver(){
  const poses=new MarchPoses(),native=new BufferAttribute(new Float32Array(4),4),extra=new BufferAttribute(new Float32Array(4),4);
  return {observe(row:SnapshotEntity,tick:number,raw=true){poses.begin(tick);poses.observe(row,rig,undefined,raw);},paint(row:SnapshotEntity,tick:number){poses.write(row,tick,native,0,"ranged",false,0,rig);poses.writeSignature(row,tick,extra,0,profile,rig);return Array.from(extra.array);},poses};
}
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
describe("Avatar's six independent native-cycle cosmetic arm poses",()=>{
  it("uses only the Avatar arm tag, fitted to both shoulders across all LODs, within unchanged triangle budgets",()=>{
    for(const entry of [...units.filter(u=>u.age>1),...mercenaries]){
      const kit=buildEraUnitKit(entry.id);try{
        for(const tier of ["close","combat","strategic"] as const){
          const g=kit[tier],p=g.getAttribute("position"),m=g.getAttribute("marchMotion"),sides=new Set<number>();let count=0;
          for(let i=0;i<m.count;i++)if(m.getZ(i)===AVATAR_ARM_TAG){
            count++;const x=p.getX(i)-m.getX(i)/64,y=p.getY(i)-m.getY(i)/64;
            expect(entry.id).toBe(id);
            expect(Math.abs(Math.abs(x)-(tier==="strategic"?.214:AVATAR_SHOULDER_X))).toBeLessThan(.02);
            expect(Math.abs(y-AVATAR_SHOULDER_Y)).toBeLessThan(.02);
            sides.add(Math.sign(x));
          }
          if(entry.id===id){expect(sides).toEqual(new Set([-1,1]));expect(count).toBeGreaterThan(tier==="strategic"?4:10);expect(g.index!.count/3).toBeLessThanOrEqual(tier==="close"?440:tier==="combat"?150:20);}
          else expect(count,entry.id+" "+tier).toBe(0);
        }
      }finally{kit.close.dispose();kit.combat.dispose();kit.strategic.dispose();}
    }
  });
  it("keeps ordinary signatures on the shared material, and only the Avatar compiles the arm shader in visible and depth variants",()=>{
    const hearth=new ShaderMaterial({uniforms:{uSunDir:{value:new Vector3()},uShadowLift:{value:0}}}),
      other=marchMaterial(hearth,false,false,true),avatar=marchMaterial(hearth,false,false,true,true),
      baseDepth=marchDepthMaterial(other),avatarDepth=marchDepthMaterial(avatar);
    try{
      expect(other.defines.MARCH_AVATAR_RHYTHM).toBeUndefined();expect(avatar.defines.MARCH_AVATAR_RHYTHM).toBe(1);
      expect(baseDepth.customProgramCacheKey()).not.toBe(avatarDepth.customProgramCacheKey());
    }finally{baseDepth.dispose();avatarDepth.dispose();other.dispose();avatar.dispose();hearth.dispose();}
  });
  it("has exactly six individually alternating high crests, softly recentering; each lifted hand changes fitted height substantially",()=>{
    const out=new Float32Array(4),stages=[];
    for(const [i,t] of AVATAR_BEAT_TICKS.entries()){
      sampleAvatarRhythm(t,0,out);
      expect(out[2]).toBe(AVATAR_SIGNATURE_MARKER);expect(out[i%2]).toBeCloseTo(1,6);expect(out[(i+1)%2]).toBeCloseTo(0,6);
      stages.push(Array.from(out));const side=i%2===0?1:-1;
      expect(avatarPalmLocal(side,1)[1]-avatarPalmLocal(side,0)[1]).toBeGreaterThan(.30);
    }
    let previous=[0,0],overlaps=0;
    for(let i=0;i<AVATAR_FINISH_TICK*40;i++){
      sampleAvatarRhythm(i/40,0,out);
      if(out[0]!>.5&&out[1]!>.5)overlaps++;
      expect(Math.abs(out[0]!-previous[0]!)).toBeLessThan(.07);
      expect(Math.abs(out[1]!-previous[1]!)).toBeLessThan(.07);
      previous=[out[0]!,out[1]!];
    }
    expect(overlaps).toBe(0);
    sampleAvatarRhythm(AVATAR_FINISH_TICK,0,out);expect(Array.from(out)).toEqual([0,0,0,0]);
    sampleAvatarRhythm(-.2,.7,out);expect(out[0]).toBeLessThan(.06);expect(out[0]).toBe(out[1]);
    console.log("AVATAR_CRESTS",JSON.stringify({stages,palms:[avatarPalmLocal(1,1),avatarPalmLocal(-1,1)]}));
  });
  it("traces an asymmetric continuous two-axis conductor loop, blends out at every confirmed crest, and does not add idle release weight",()=>{
    const period=2*Math.PI/1.65,phase=17;
    for(const side of [1,-1] as const){
      const pos=Array.from({length:361},(_,i)=>avatarConductorPalmLocal(side,period*i/360,phase));
      for(let j=0;j<3;j++)expect(pos[360]![j]).toBeCloseTo(pos[0]![j]!,9);
      let maxJump=0;for(let i=1;i<pos.length;i++)maxJump=Math.max(maxJump,Math.hypot(...pos[i]!.map((n,j)=>n-pos[i-1]![j]!)));
      expect(maxJump).toBeLessThan(.02);
      const ranges=[0,1,2].map(j=>Math.max(...pos.map(p=>p[j]!))-Math.min(...pos.map(p=>p[j]!)));
      expect(ranges[1]).toBeGreaterThan(.13);expect(ranges[2]).toBeGreaterThan(.07);
      console.log("AVATAR_CONDUCTOR",JSON.stringify({side,maxJump,ranges}));
      for(let i=0;i<36;i++){
        expect(avatarConductorAngles(side,i/20,phase,1,0)).toEqual([0,0,0]);
        expect(avatarConductorAngles(side,i/20,phase,0,1)).toEqual([0,0,0]);
        const idle=avatarConductorAngles(side,i/20,phase),moving=avatarConductorAngles(side,i/20,phase,0,0,1);
        moving.forEach((v,j)=>expect(v).toBeCloseTo(.3*idle[j]!,10));
      }
    }
    let asym=0;for(let i=0;i<60;i++){
      const l=avatarConductorAngles(1,i/20,phase),r=avatarConductorAngles(-1,i/20,phase);asym+=Math.abs(l[0]+r[0]);
    }
    expect(asym/60).toBeGreaterThan(.1);
    expect(avatarConductorAngles(1,NaN,phase)).toEqual([0,0,0]);
    const d=driver(),idle=source({orderType:0});d.observe(idle,10);
    for(let i=0;i<20;i++)expect(d.paint(idle,10+i/20)).toEqual([0,0,AVATAR_SIGNATURE_MARKER,0]);
    const hidden=source({flags:EntityFlag.Alive|EntityFlag.Stealthed,orderType:0});d.observe(hidden,11);expect(d.paint(hidden,11)).toEqual([0,0,0,0]);
  });
  it("does not cue after click/guard, interpolation-only input, concealed or replaced identity, missing packet, rewind, delayed event or stop",()=>{
    const start=source(),released=source({cooldownTicks:20,animBits:ANIM_BIT_ATTACKING}),moving=source({cooldownTicks:18,animBits:ANIM_BIT_MOVING,orderType:ORDER_MOVE,posX:start.posX+100});
    let d=driver();d.observe(start,10);expect(d.paint(start,10)[0]).toBeLessThan(.06);
    d.observe(released,11,false);expect(d.paint(released,12.25)[0]).toBe(0);
    const bad=[source({owner:1,cooldownTicks:20,animBits:ANIM_BIT_ATTACKING}),source({typeIndex:25,cooldownTicks:20,animBits:ANIM_BIT_ATTACKING}),source({flags:EntityFlag.Alive|EntityFlag.Stealthed,cooldownTicks:20,animBits:ANIM_BIT_ATTACKING}),source({cooldownTicks:20,animBits:ANIM_BIT_ATTACKING|ANIM_BIT_DELAY})];
    for(const row of bad){d=driver();d.observe(start,10);d.observe(row,11);expect(d.paint(row,12.25)[0]).toBeLessThan(.06);}
    d=driver();d.observe(start,10);d.poses.begin(11);d.observe(released,12);expect(d.paint(released,13.25)[0]).toBeLessThan(.06);
    d=driver();d.observe(start,10);d.observe(released,11);expect(d.paint(released,12.25)[0]).toBeGreaterThan(.9);
    d.observe(moving,12);expect(d.paint(moving,12.25)[0]).toBeLessThan(.06);
    d=driver();d.observe(start,10);d.observe(released,11);d.observe(source({cooldownTicks:19,animBits:ANIM_BIT_ATTACKING,orderType:0}),12);
    expect(d.paint(released,15)[1]).toBeLessThan(.06);
    d=driver();d.observe(start,10);d.observe(released,11);d.observe(source({flags:EntityFlag.Alive|EntityFlag.Stealthed,cooldownTicks:19,animBits:ANIM_BIT_ATTACKING}),12);
    d.observe(source({cooldownTicks:18,animBits:ANIM_BIT_ATTACKING}),13);expect(d.paint(released,15)[1]).toBeLessThan(.06);
    d.observe(released,5);expect(d.paint(released,6)[0]).toBeLessThan(.06);
  });
  it("observes six actual poses after one genuine native Avatar contact, without modifying packet bytes, order, cooldown, speed or sim hash",()=>{
    const rt=createDawnRuntime(registry,194,2,{lobby:{startAge:18,endAge:18,mapSizeId:"tiny"}}),world=rt.world;
    const a=spawnCatalogUnit(rt.session,{owner:0,contentId:id,x:fx(28),y:fx(31),facing:0});
    const b=spawnCatalogUnit(rt.session,{owner:1,contentId:id,x:fx(34),y:fx(31),facing:fx(Math.PI)});
    const d=driver();let event=-1,moment=0;const peaks:number[][]=[],contacts:number[]=[];
    for(let n=0;n<40;n++){
      const packet=serializeSnapshot(rt),snap=decodeRenderSnapshot(packet.snapshot),row=snap.entities.find(x=>x.slot===a)!;
      expect(row).toBeTruthy();const hash=String(computeSimStateHash64(world));
      d.observe(row,snap.tick);
      if(Array.from(packet.contacts).some((source,i)=>i%2===0&&source===a&&packet.contacts[i+1]===b)){
        contacts.push(snap.tick);if(event<0)event=snap.tick;
      }
      while(event>=0&&moment<AVATAR_BEAT_TICKS.length&&snap.tick>=event+AVATAR_BEAT_TICKS[moment]!){
        const pose=d.paint(row,event+AVATAR_BEAT_TICKS[moment]!);
        peaks.push(pose);moment++;
      }
      d.paint(row,snap.tick);
      expect(String(computeSimStateHash64(world))).toBe(hash);
      expect(new Uint8Array(serializeSnapshot(rt).snapshot)).toEqual(new Uint8Array(packet.snapshot));
      if(n===0)enqueueCommand(world,{type:"attack",tick:world.tick,playerId:0,entityIds:[a],targetId:b,targetKind:"unit"});
      if(moment===6)break;
      stepDawnRuntime(rt,"none");
    }
    expect(event).toBeGreaterThanOrEqual(0);expect(contacts).toHaveLength(1);expect(peaks).toHaveLength(6);
    peaks.forEach((v,i)=>{expect(v[i%2]).toBeGreaterThan(.95);expect(v[(i+1)%2]).toBeLessThan(.06);});
    console.log("AVATAR_NATIVE_CHOREOGRAPHY",JSON.stringify({event,contacts,peaks,hash:String(computeSimStateHash64(world))}));
  });
});
