import { BufferAttribute,InstancedMesh } from "three";
import { describe,expect,it,vi } from "vitest";
import { readFileSync } from "node:fs";
import { DATA_FILE_NAMES,DataRegistry,type DataBundleInput } from "../sim/data/registry";
import { SCALE } from "../sim/math/fixed";
import { ORDER_ATTACK,ORDER_MOVE } from "../sim/pathing/session";
import { ANIM_BIT_ATTACKING,ANIM_BIT_MOVING } from "../sim/world/siteDisplay";
import { catalogFromRegistry } from "./renderConfig";
import { MarchPoses } from "./marchPoses";
import { marchRig } from "./marchRig";
import { motionSignature,PHASE_ONE_SIGNATURES,sampleMotionSignature,setSignatureValues,uploadSignatureRange } from "./motionSignatures";
import { IsometricRenderer } from "./IsometricRenderer";
import { Age1Environment } from "./terrain/Age1Environment";
import type { SnapshotEntity,RenderSnapshot } from "./types";
const bundle=Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))]));
const registry=DataRegistry.fromBundle(bundle as DataBundleInput),catalog=catalogFromRegistry(registry);
const ids=Object.keys(PHASE_ONE_SIGNATURES);
function unit(id:string,slot=1):SnapshotEntity{return {slot,typeIndex:catalog.unitIdByTypeIndex.indexOf(id),owner:0,flags:1,hp:100,hpMax:100,posX:48*SCALE,posY:48*SCALE,facing:0,cooldownTicks:0,animBits:0,orderType:ORDER_ATTACK};}
const magnitude=(a:ArrayLike<number>)=>Array.from(a).reduce((sum,v)=>sum+Math.abs(v),0);
describe("authored extra local pose signatures",()=>{
  it("opts in exactly the five matched rendered identities; no blanket fallback",()=>{
    expect(ids).toEqual(["bastion_swordsman","trebuchet","trench_rifleman","combat_walker","singularity_colossus"]);
    expect(new Set(ids.map(id=>motionSignature(id)!.visual.shape)).size).toBe(5);
    expect(new Set(ids.map(id=>motionSignature(id)!.movement.kind)).size).toBe(5);
    expect(catalog.unitIdByTypeIndex.filter(id=>PHASE_ONE_SIGNATURES[id])).toHaveLength(5);
    // Exact carrier source-only arrival joins the previously admitted roster.
    expect(motionSignature("hover_carrier")?.movement.observed?.signal).toBe("transportArrival");
    expect(catalog.unitIdByTypeIndex.filter(id=>!motionSignature(id))).toEqual(["civilian","clubman","rock_slinger","spiked_ram_cart","trail_scout","hearth_shaman","log_ferry","troop_galley","steam_transport","hero_a1"]);
    expect(catalog.unitIdByTypeIndex.filter(id=>motionSignature(id))).toHaveLength(158);
  });
  it("has distinct bounded motion, no fabricated positive release, attenuation in travel and alternating asymmetry",()=>{
    const out=new Float32Array(4),responses=[];
    for(const id of ids){const p=motionSignature(id)!.movement;
      sampleMotionSignature(p,1,Infinity,12,0,1,out);expect(magnitude(out)).toBe(0);
      sampleMotionSignature(p,.95,1,12,0,1,out);const hit=Array.from(out);responses.push(hit.join(","));
      expect(magnitude(hit)).toBeGreaterThan(.06);expect(hit.every(x=>Number.isFinite(x)&&Math.abs(x)<.5)).toBe(true);
      sampleMotionSignature(p,.95,1,12,1,1,out);expect(magnitude(out)).toBeLessThan(magnitude(hit)*.12);
      sampleMotionSignature(p,.95,1,12,0,2,out);expect(out[1]).toBeCloseTo(-hit[1]!,5);
      sampleMotionSignature(p,0,15,12,0,1,out);expect(magnitude(out)).toBe(0);
    }
    expect(new Set(responses).size).toBe(5);
  });
  it.each(ids)("%s starts on observed release, repeated paint is deterministic and reused slot clears extra pose",id=>{
    const poses=new MarchPoses(),native=new BufferAttribute(new Float32Array(4),4),extra=new BufferAttribute(new Float32Array(4),4),rig=marchRig(id),profile=motionSignature(id)!.movement;
    const a=unit(id);let e=a;
    const read=(tick:number)=>{poses.write(e,tick,native,0,"ranged",true,0,rig);poses.writeSignature(e,tick,extra,0,profile,rig);return Array.from(extra.array);};
    poses.begin(0);poses.observe(a,rig);expect(magnitude(read(0))).toBe(0);
    e={...a,cooldownTicks:20,animBits:ANIM_BIT_ATTACKING};poses.begin(1);poses.observe(e,rig);
    const release=read(1);expect(magnitude(release)).toBeGreaterThan(.04);expect(read(1)).toEqual(release);
    e={...a,posX:a.posX+Math.floor(SCALE/3),cooldownTicks:19,animBits:ANIM_BIT_MOVING,orderType:ORDER_MOVE};poses.begin(2);poses.observe(e,rig);expect(magnitude(read(2))).toBeLessThan(magnitude(release));
    e={...a,posX:68*SCALE,cooldownTicks:14,animBits:0};poses.begin(3);poses.observe(e,rig);expect(magnitude(read(3))).toBe(0);
    poses.begin(-1);poses.begin(5);poses.observe(a,rig);e=a;expect(magnitude(read(5))).toBe(0);
  });
  it("writes only changed Float32 slots and preserves any pending GPU range",()=>{
    const attr=new BufferAttribute(new Float32Array(40),4),v=new Float32Array([.19,-.12,.08,.04]);
    expect(setSignatureValues(attr,5,0,0,0,0)).toBe(false);
    expect(setSignatureValues(attr,5,v[0]!,v[1]!,v[2]!,v[3]!)).toBe(true);
    expect(setSignatureValues(attr,5,v[0]!,v[1]!,v[2]!,v[3]!)).toBe(false);
    uploadSignatureRange(attr,5,6);expect(attr.updateRanges).toEqual([{start:20,count:4}]);const version=attr.version;
    uploadSignatureRange(attr,Infinity,0);expect(attr.version).toBe(version);expect(attr.updateRanges).toEqual([{start:20,count:4}]);
    expect(setSignatureValues(attr,5,0,0,0,0)).toBe(true);expect(setSignatureValues(attr,5,0,0,0,0)).toBe(false);
    uploadSignatureRange(attr,2,3);expect(attr.updateRanges).toEqual([{start:8,count:16}]);
    attr.clearUpdateRanges();uploadSignatureRange(attr,5,6);expect(attr.updateRanges).toEqual([{start:20,count:4}]);
  });
  it("carries only opted-in streams through batch growth, LOD, concealment, confirmed fall and reset",()=>{
    const load=vi.spyOn(Age1Environment.prototype,"startLoad").mockResolvedValue();
    const r=new IsometricRenderer({canvas:{} as HTMLCanvasElement,width:1280,height:720,quality:"low",mapWidthTiles:96,mapHeightTiles:96,catalog,registry});
    const batch=(id:string)=>(r as unknown as {unitBatches:Map<string,{opaque:InstancedMesh,stealth:InstancedMesh}>}).unitBatches.get(id)!;
    const present=(tick:number,entities:SnapshotEntity[],confirmedDeaths?:Set<number>)=>{const s:RenderSnapshot={tick,entities,buildings:[],resources:[],playerCivIndex:[0],...(confirmedDeaths?{confirmedDeaths}:{})};r.observeTick(s);r.applySnapshot(s,true);r.render(16);};
    try{
      r.cameraController.jumpToWorld(48,48);r.cameraController.setZoomTiles(18);
      const pilot=Array.from({length:42},(_,slot)=>unit("bastion_swordsman",slot)),plain=unit("field_medic",100);
      present(0,[...pilot,plain]);const idle=batch("bastion_swordsman").opaque.geometry.getAttribute("instanceSignature") as BufferAttribute;expect(idle.version).toBe(0);
      present(1,[...pilot.map(u=>({...u,cooldownTicks:24,animBits:ANIM_BIT_ATTACKING})),plain]);
      const b=batch("bastion_swordsman"),attr=b.opaque.geometry.getAttribute("instanceSignature") as BufferAttribute;
      expect(b.opaque.count).toBe(42);expect(attr.version).toBeGreaterThan(0);expect(attr.count).toBeGreaterThanOrEqual(42);expect(magnitude(attr.array.slice(0,4))).toBeGreaterThan(0);
      const medic=batch("field_medic").opaque.geometry.getAttribute("instanceSignature") as BufferAttribute;expect(medic).toBeDefined();expect(magnitude(medic.array.slice(0,4))).toBe(0);expect(motionSignature("log_ferry")).toBeUndefined();expect(b.opaque.customDepthMaterial?.name).toContain("signature");
      r.cameraController.setZoomTiles(68);present(2,[...pilot.map(u=>({...u,cooldownTicks:23,animBits:ANIM_BIT_ATTACKING})),plain]);
      expect(b.opaque.geometry.getAttribute("instanceSignature")).toBe(attr);expect(b.stealth.geometry.hasAttribute("instanceSignature")).toBe(true);
      present(3,[plain],new Set(pilot.map(e=>e.slot)));expect(b.opaque.count).toBeGreaterThan(0);
      expect(magnitude(b.opaque.geometry.getAttribute("instanceSignature").array.slice(0,b.opaque.count*4))).toBe(0);
      r.resetPlayback();present(1,[plain]);expect(b.opaque.count).toBe(0);
    }finally{r.dispose();load.mockRestore();}
  });
});
