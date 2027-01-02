import { readFileSync } from "node:fs";
import { Box3, OrthographicCamera, PerspectiveCamera, Vector3, type InstancedMesh } from "three";
import { describe, expect, it, vi } from "vitest";
import { presentation } from "../../sim/data/presentation";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../sim/data/registry";
import { SCALE } from "../../sim/math/fixed";
import { createDawnRuntime,serializeSnapshot,stepDawnRuntime } from "../../sim/simWorker";
import { spawnCatalogUnit } from "../../sim/pathing/session";
import { decodeRenderSnapshot } from "../snapshot";
import { EntityFlag } from "../../sim/worldState";
import { catalogFromRegistry } from "../renderConfig";
import type { RenderSnapshot, SnapshotBuilding, SnapshotEntity } from "../types";
import { detectHits, swingAt, swings } from "./detect";
import { ParticlePool } from "./particles";
import { VfxLayer } from "./vfxLayer";
import type { EraEffects } from "./eraEffects";

const bundle=Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))]));
const registry=DataRegistry.fromBundle(bundle as DataBundleInput);
const profiles=presentation(registry);
const catalog=catalogFromRegistry(registry);
const ranges=[...registry.units,...registry.mercenaries].map(u=>u.range_tiles);
const camera=new PerspectiveCamera();

function unit(id:string,slot:number,x:number,owner=0,z=1):SnapshotEntity {
  const typeIndex=catalog.unitIdByTypeIndex.indexOf(id);
  if(typeIndex<0)throw new Error(id);
  return {slot,typeIndex,owner,hp:100,hpMax:100,posX:x*SCALE,posY:z*SCALE,flags:1,facing:0,cooldownTicks:0};
}

function building(id:string):SnapshotBuilding {
  const typeIndex=catalog.buildingIdByTypeIndex.indexOf(id);
  if(typeIndex<0)throw new Error(id);
  return {slot:21,typeIndex,owner:0,hp:100,hpMax:100,tileX:0,tileY:0,flags:1,buildProgress:SCALE};
}

function frame(tick:number,entities:SnapshotEntity[],buildings:SnapshotBuilding[]=[]):RenderSnapshot {
  return {tick,entities,buildings,resources:[],confirmedDeaths:new Set(),slingReleases:[],playerCivIndex:[0,1]};
}

function setup(low=false){
  const layer=new VfxLayer(low);
  layer.setCatalog(catalog);
  layer.setProfiles(profiles);
  layer.setUnitRanges(ranges);
  const render=(s:RenderSnapshot,elapsed=16)=>{
    // Match the worker feed and presentation pass on the very same tick.
    layer.ingest(s,false);
    layer.ingest(s);
    layer.update(elapsed,camera);
  };
  const shadows=layer.group.getObjectByName("Projectile shadows") as InstancedMesh;
  const care=layer.group.getObjectByName("Shaman care") as InstancedMesh;
  const parts=layer.group.children[0] as InstancedMesh;
  const ribbons=(edge=-3)=>{
    const traces:number[]=[];
    const edges=parts.geometry.getAttribute("particleEdge");
    for(let i=0;i<parts.count;i++)if(edges.getY(i)===edge)traces.push(i);
    return traces;
  };
  return {layer,render,parts,ribbons,care,shadows};
}

const tank=unit("medium_ap_tank",2,6,1);

describe("Later-age contact feedback",()=>{
  it.each([
    ["heavy_crossbow","bow",2],["trebuchet","siege",1],["trench_rifleman","rifle",1],
    ["medium_ap_tank","shell",1],["combat_walker","pulse",0],["singularity_avatar","beam",0],
  ] as const)("exposes local %s release without inventing target traces; confirmed damage only once",(id,kind,count)=>{
    const {layer,render,parts,ribbons,shadows}=setup();
    const a=unit(id,1,1),era=(layer as unknown as {era:EraEffects}).era;
    expect(profiles.get(id)?.strike).toBe(kind);
    render(frame(0,[a,tank]));
    render(frame(1,[{...a,cooldownTicks:14},tank]));
    expect(parts.count).toBeGreaterThan(0);
    expect(ribbons()).toHaveLength(0);
    if(id==="singularity_avatar")expect(era.motifLayer?.activeCount).toBeGreaterThan(0);
    render(frame(2,[a,tank]));
    const next=frame(3,[{...a,cooldownTicks:14},{...tank,hp:78}]);
    render(next,170);
    expect(ribbons()).toHaveLength(count);
    expect(ribbons(-1).length).toBeGreaterThan(0);
    expect(shadows.count).toBe(0);
    const active=era.motifLayer?.activeCount??0;render(next);
    expect(ribbons()).toHaveLength(count);expect(era.motifLayer?.activeCount??0).toBe(active);
    layer.update(150,camera);
    expect(ribbons()).toHaveLength(0);
    layer.resetPlayback();
    expect(layer.liveParticleCount()).toBe(0);expect(era.motifLayer?.activeCount??0).toBe(0);
    layer.dispose();
  });


  it("does not mistake a distant recycled receiver's HP difference for a new cosmetic contact",()=>{
    const {layer,render,parts}=setup();
    const old=unit("medium_ap_tank",7,1,1);
    const scatter=vi.spyOn(ParticlePool.prototype,"scatter");
    try{
      render({...frame(1,[old]),contacts:new Int32Array()});
      scatter.mockClear();
      const reused={...old,posX:21*SCALE,hp:79};
      render({...frame(2,[reused]),contacts:new Int32Array()});
      expect(scatter.mock.calls).toHaveLength(0);
      expect(parts.count).toBe(0);
      // A subsequent continuous receiver change still gets its existing
      // material cue, including a genuine small coalesced movement.
      render({...frame(5,[{...reused,posX:23*SCALE,hp:65}]),contacts:new Int32Array()});
      expect(scatter.mock.calls.map(c=>c[0])).toContain("alloy");
    }finally{scatter.mockRestore();layer.dispose();}
  });

  it("does not turn a distant reused receiver's new HP into a care cue even beside visible support",()=>{
    const {layer,render,care}=setup();
    const patient={...unit("trench_rifleman",7,1),hp:42};
    const support=unit("nano_medic",9,21);
    const scatter=vi.spyOn(ParticlePool.prototype,"scatter");
    try{
      render(frame(1,[patient,support]));
      scatter.mockClear();
      const reused={...patient,posX:21*SCALE,hp:82};
      render(frame(2,[reused,support]));
      expect(scatter.mock.calls.map(c=>c[0])).not.toContain("recovery");
      expect(care.count).toBe(0);
      expect(layer.supportGesture(support.slot,4)).toBe(0);
      render(frame(3,[{...reused,hp:92},support]));
      expect(scatter.mock.calls.map(c=>c[0])).toContain("recovery");
      expect(care.count).toBe(1);
    }finally{scatter.mockRestore();layer.dispose();}
  });

  it("preserves a genuinely confirmed contact even when observed receiver displacement is large",()=>{
    const source=unit("clubman",1,1),old=unit("trench_rifleman",2,3,1);
    const before=frame(1,[source,old]),now=frame(2,[{...source,cooldownTicks:12},{...old,posX:20*SCALE,hp:70}]);
    const swing=swings(before,now,ranges)[0]!;
    expect(swing).toBeDefined();
    expect(detectHits(before,now,ranges,[])).toHaveLength(0);
    expect(detectHits(before,now,ranges,[],undefined,undefined,new Map([[old.slot,swing]]))).toHaveLength(1);
  });

  it.each([["frigate","wood","alloy"],["ironclad","alloy","wood"]] as const)(
    "uses authored receiving material for %s on an observed damage-only packet gap",(id,material,wrong)=>{
      const {layer,render,ribbons}=setup();
      const receiver=unit(id,7,5,1);
      const scatter=vi.spyOn(ParticlePool.prototype,"scatter");
      try{
        render({...frame(1,[receiver]),contacts:new Int32Array()});
        scatter.mockClear();
        const observed={...frame(4,[{...receiver,hp:79}]),contacts:new Int32Array()};
        render(observed);
        const kinds=scatter.mock.calls.map(c=>c[0]);
        expect(kinds).toContain(material);
        expect(kinds).not.toContain(wrong);
        expect(kinds).toContain("spray");
        expect(ribbons()).toHaveLength(0);
        const count=scatter.mock.calls.length;
        render(observed);
        expect(scatter.mock.calls).toHaveLength(count);
      }finally{scatter.mockRestore();layer.dispose();}
    });

  it.each([true,false])("keeps authored submerged receiving cues water-only on discontinuous HP packets and confirmed disappearance (low=%s)",low=>{
    const {layer,render,ribbons}=setup(low);
    const scatter=vi.spyOn(ParticlePool.prototype,"scatter");
    try{
      for(const id of ["attack_sub","nuclear_sub","drone_sub"]){
        const actor=unit(id,7,5,1);
        render({...frame(0,[actor]),contacts:new Int32Array()});
        scatter.mockClear();
        const observed={...frame(3,[{...actor,hp:79}]),contacts:new Int32Array()};
        render(observed);
        expect(scatter.mock.calls.map(c=>c[0])).toEqual(["spray"]);
        expect(ribbons(-4)).toHaveLength(1);
        expect(ribbons()).toHaveLength(0);
        const count=scatter.mock.calls.length;
        render(observed);
        expect(scatter.mock.calls).toHaveLength(count);
        // Mere observer disappearance is not an authoritative end event.
        render({...frame(4,[]),contacts:new Int32Array()});
        expect(scatter.mock.calls).toHaveLength(count);
        render({...frame(0,[actor]),contacts:new Int32Array()});
        scatter.mockClear();
        const confirmed={...frame(1,[]),contacts:new Int32Array(),confirmedDeaths:new Set([actor.slot])};
        render(confirmed);
        expect(scatter.mock.calls.map(c=>c[0])).toEqual(["spray"]);
        expect(ribbons(-4)).toHaveLength(1);
        expect(ribbons(-6)).toHaveLength(0);
        render(confirmed);
        expect(scatter.mock.calls).toHaveLength(1);
      }
    }finally{scatter.mockRestore();layer.dispose();}
  });

  it.each([["energy_wall","halo","alloy"],["stone_wall","mortar","halo"]] as const)(
    "uses authored undirected receiver response for observed %s damage",(id,material,wrong)=>{
      const {layer,render,ribbons}=setup();
      const receiver={...building(id),ownerAge:18};
      const scatter=vi.spyOn(ParticlePool.prototype,"scatter");
      try{
        render({...frame(1,[],[receiver]),contacts:new Int32Array()});
        scatter.mockClear();
        const observed={...frame(4,[],[{...receiver,hp:79}]),contacts:new Int32Array()};
        render(observed);
        const kinds=scatter.mock.calls.map(c=>c[0]);
        expect(kinds).toContain(material);
        expect(kinds).not.toContain(wrong);
        if(id==="energy_wall")expect(kinds).toContain("ion");
        expect(ribbons()).toHaveLength(0);
        const count=scatter.mock.calls.length;
        render(observed);
        expect(scatter.mock.calls).toHaveLength(count);
      }finally{scatter.mockRestore();layer.dispose();}
    });

  it("preserves the visible fantasy field cue when earlier packet events are off camera",()=>{
    const {layer}=setup();
    const lens=new OrthographicCamera(-7,7,7,-7,.1,80);
    lens.position.set(6,12,10);lens.lookAt(6,0,6);lens.updateMatrixWorld();
    const scatter=vi.spyOn(ParticlePool.prototype,"scatter");
    try{
      layer.ingest(frame(1,[]),false);layer.update(16,lens);
      scatter.mockClear();
      const events=[{tick:2,x:100,y:100,radius:2,kind:"gale" as const},
        {tick:2,x:110,y:100,radius:2,kind:"gale" as const},
        {tick:2,x:120,y:100,radius:2,kind:"gale" as const},
        {tick:2,x:6,y:6,radius:2,kind:"gale" as const}];
      const observed={...frame(2,[]),impacts:events};
      layer.ingest(observed,false);layer.update(16,lens);
      const positions=scatter.mock.calls.map(c=>[c[1],c[3]]);
      expect(positions.some(([x,z])=>Math.hypot(x!-6,z!-6)<3)).toBe(true);
      expect(positions.every(([x,z])=>Math.hypot(x!-6,z!-6)<3)).toBe(true);
      const count=scatter.mock.calls.length;
      layer.ingest(observed);layer.update(16,lens);
      layer.ingest({...frame(3,[]),impacts:events},false);layer.update(16,lens);
      expect(scatter.mock.calls).toHaveLength(count);
    }finally{scatter.mockRestore();layer.dispose();}
  });
  it("matches exhaustive assignment across sector edges in a synchronized volley",()=>{
    const before:SnapshotEntity[]=[],after:SnapshotEntity[]=[];
    for(let i=0;i<480;i++){
      const x=i%30*6+(i%2?.01:-.01),z=Math.floor(i/30)*6+.003;
      const facing=i*.674;
      const gun=unit("medium_ap_tank",i*2,x-9.37*Math.cos(facing),0,z-9.37*Math.sin(facing));
      const victim=unit("trench_rifleman",i*2+1,x,1,z);
      before.push(gun,victim);
      after.push({...gun,facing:facing*SCALE,cooldownTicks:32},{...victim,hp:80});
    }
    const start=frame(0,before),end=frame(1,after);
    const sources=swings(start,end,ranges);
    const hits=detectHits(start,end,ranges,sources);
    expect(hits).toHaveLength(480);
    const indexed=hits.map(h=>h.swing?.source.slot);
    const exhaustive=hits.map(h=>swingAt(sources,h.target.owner,h.x,h.z)?.source.slot);
    expect(indexed).toEqual(exhaustive);
    expect(indexed.every(s=>s!==undefined)).toBe(true);
  });

  it("displays one short tracer for one visible rifleman across several damaged targets",()=>{
    const {layer,render,ribbons,parts}=setup();
    const rifle=unit("trench_rifleman",1,1);
    const other=unit("medium_ap_tank",3,8,1);
    render(frame(0,[rifle,tank,other]));
    render(frame(1,[{...rifle,cooldownTicks:16},{...tank,hp:50},{...other,hp:50}]));
    expect(ribbons()).toHaveLength(1);
    const length=parts.instanceMatrix.array[ribbons()[0]!*16+8]!;
    expect(length).toBeGreaterThan(.4);
    expect(length).toBeLessThan(2.1);
    layer.dispose();
  });

  it("separates a point-blank ram from a short-range aerial strike",()=>{
    const {layer,render,ribbons}=setup();
    for(const id of ["battering_ram","biplane_bomber"]){
      const a=unit(id,1,5);
      render(frame(0,[a,tank]));
      render(frame(1,[{...a,cooldownTicks:24},{...tank,hp:50}]));
      expect(ribbons()).toHaveLength(id==="battering_ram"?0:1);
    }
    layer.dispose();
  });

  it("never traces an unseen shooter, a reused slot, or a fog disappearance",()=>{
    const {layer,render,ribbons,parts}=setup();
    const a=unit("singularity_avatar",1,1);
    render(frame(0,[a,tank]));
    render(frame(1,[{...a,cooldownTicks:12}]));
    expect(parts.count).toBeGreaterThan(0);expect(ribbons()).toHaveLength(0);
    render(frame(2,[a,tank]));
    render(frame(3,[{...a,cooldownTicks:12},{...tank,hpMax:82,hp:82}]));
    expect(parts.count).toBeGreaterThan(0);expect(ribbons()).toHaveLength(0);
    render(frame(4,[tank]));
    render(frame(5,[{...tank,hp:64}]));
    expect(parts.count).toBeGreaterThan(0);
    expect(ribbons()).toHaveLength(0);
    render(frame(0,[a,tank]));
    expect(parts.count).toBe(0);
    layer.dispose();
  });

  it("does not produce local release cues on a first-seen or concealed source, and bounds a synchronized discharge",()=>{
    const {layer,render,parts,ribbons}=setup(true);const a=unit("pulse_vanguard",1,1);
    const era=(layer as unknown as {era:EraEffects}).era, motifs=()=>era.motifLayer?.activeCount??0;
    render(frame(0,[]));render(frame(1,[{...a,cooldownTicks:12}]));expect(parts.count).toBe(0);expect(motifs()).toBe(0);
    render(frame(0,[a]));render(frame(1,[{...a,cooldownTicks:12,flags:a.flags|EntityFlag.Stealthed}]));expect(parts.count).toBe(0);expect(motifs()).toBe(0);
    const before=Array.from({length:360},(_,i)=>({...a,slot:i+2}));render(frame(0,before));render(frame(1,before.map(e=>({...e,cooldownTicks:13}))));
    // Pulse Vanguard now has its own authored local motif, not the generic
    // particle-only cue. Verify the replacement still obeys both caps.
    expect(motifs()).toBeGreaterThan(0);expect(motifs()).toBeLessThanOrEqual(14);
    expect(parts.count).toBeLessThanOrEqual(122);expect(ribbons()).toHaveLength(0);layer.dispose();
  });

  it.each([true,false])("keeps later impacts bounded and avoids off-camera effects (low=%s)",low=>{
    const {layer,render,parts}=setup(low);
    const old=Array.from({length:360},(_,i)=>({...tank,slot:i+3}));
    const hit=old.map(e=>({...e,hp:65}));
    render(frame(0,old));
    const ortho=new OrthographicCamera(-6,6,6,-6,.1,40);
    ortho.position.set(120,8,0);ortho.lookAt(120,0,0);ortho.updateMatrixWorld();
    layer.update(10,ortho);
    render(frame(1,hit));
    expect(parts.count).toBe(0);
    render(frame(2,hit.map(e=>({...e,hp:46}))));
    expect(parts.count).toBeGreaterThan(0);
    expect(parts.count).toBeLessThanOrEqual(low?122:326);
    layer.dispose();
  });

  it.each([
    ["war_trireme",-4],["medium_ap_tank",-5],["fast_hover_skimmer",0],["supersonic_jet",0],
  ] as const)("attaches paired contact marks to %s only where appropriate", (id,edge)=>{
    const {layer,render,ribbons,parts}=setup();
    const e=unit(id,1,1);
    render(frame(0,[e]));
    render(frame(1,[{...e,posX:2*SCALE}]));
    if(edge)expect(ribbons(edge)).toHaveLength(2);
    else expect(parts.count).toBe(0);
    render(frame(0,[e]));
    render(frame(1,[{...e,flags:e.flags|EntityFlag.Stealthed,posX:2*SCALE}]));
    expect(parts.count).toBe(0);
    layer.dispose();
  });

  it("lets the two foam crests spread after the hull has passed",()=>{
    const {layer,render,ribbons,parts}=setup();
    const hull=unit("war_trireme",1,1);
    render(frame(0,[hull]));
    render(frame(4,[{...hull,posX:2*SCALE}]));
    const gap=()=>{
      const crests=ribbons(-4),array=parts.instanceMatrix.array;
      return Math.abs(array[crests[0]!*16+14]!-array[crests[1]!*16+14]!);
    };
    const initial=gap();
    layer.update(160,camera);
    expect(gap()).toBeGreaterThan(initial);
    layer.update(950,camera);
    expect(ribbons(-4)).toHaveLength(0);
    layer.dispose();
  });

  it("aims at the current flight bounds and leaves no ground wreck at altitude",()=>{
    const {layer,render,ribbons}=setup();
    const id="supersonic_jet",enemy=unit(id,4,5,1),a=unit("singularity_avatar",1,1);
    layer.setUnitBounds(id,new Box3(new Vector3(-.7,2.8,-1),new Vector3(.7,3.2,1)));
    const scatter=vi.spyOn(ParticlePool.prototype,"scatter");
    try{
      render(frame(0,[a,enemy]));scatter.mockClear();
      render({...frame(1,[{...a,cooldownTicks:21}]),confirmedDeaths:new Set([4])});
      // Avatar's authored source-local motif replaces the connecting ribbon;
      // the actual confirmed recipient material remains at the fitted height.
      expect(ribbons()).toHaveLength(0);
      expect(scatter.mock.calls.some(([,x,y,z])=>x>3&&x<6&&Math.abs(z-1)<.1&&Math.abs(y-3.068)<.001)).toBe(true);
      expect(ribbons(-6)).toHaveLength(0);
      render(frame(0,[tank]));
      render({...frame(1,[]),confirmedDeaths:new Set([tank.slot])});
      expect(ribbons(-6)).toHaveLength(1);
    }finally{scatter.mockRestore();layer.dispose();}
  });

  it.each(["temple_oracle","field_medic","nano_medic","singularity_harmonizer"])(
    "marks only visible, allied, in-range recovery from %s",id=>{
      const {layer,render,care}=setup();
      const patient={...unit("trench_rifleman",2,6),hp:55};
      const medic=unit(id,1,6+profiles.get(id)!.range);
      for(const h of [{...medic,owner:1},{...medic,posX:medic.posX+SCALE},medic]){
        render(frame(0,[patient,h]));
        render(frame(1,[{...patient,hp:62},h]));
        expect(care.count).toBe(h===medic?1:0);
        const stroke=(frame:number)=>layer.supportGesture(h.slot,frame);
        expect(stroke(0)).toBe(0);
        expect(stroke(4)).toBeCloseTo(h===medic?.8:0);
        if(h===medic)expect(stroke(1.5)).toBeGreaterThan(stroke(1));
        expect(stroke(8)).toBe(0);
      }
      layer.dispose();
    });


  it("shows a real receiver-only HP recovery without crediting its omitted support source",()=>{
    const rt=createDawnRuntime(registry,17,2,{lobby:{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:9,endAge:9}});
    const e=rt.world.entities;
    const patient=Array.from({length:e.count},(_,i)=>i).find(i=>e.alive[i]&&e.owner[i]===0&&registry.units[e.typeIndex[i]!]!.id==="civilian")!;
    const medic=spawnCatalogUnit(rt.session,{contentId:"field_medic",owner:0,x:e.posX[patient]!+SCALE,y:e.posY[patient]!});
    expect(medic).toBeGreaterThanOrEqual(0);
    stepDawnRuntime(rt,"none");
    e.hp[patient]=e.hpMax[patient]!-10;
    const observed=()=>decodeRenderSnapshot(serializeSnapshot(rt).snapshot).entities.find(x=>x.slot===patient)!;
    const before=observed(),firstTick=rt.world.tick;
    for(let i=0;i<60&&e.hp[patient]===before.hp;i++)stepDawnRuntime(rt,"none");
    const after=observed(),nextTick=rt.world.tick;
    expect(after.hp).toBeGreaterThan(before.hp);
    expect(after.hpMax).toBe(before.hpMax);
    const {layer,render,care}=setup();
    const scatter=vi.spyOn(ParticlePool.prototype,"scatter");
    try{
      // The observer receives the actual patient rows but not the source.
      render(frame(firstTick,[before]));
      scatter.mockClear();
      const packet=frame(nextTick,[after]);
      render(packet);
      expect(scatter.mock.calls.map(c=>c[0])).toContain("recovery");
      expect(care.count).toBe(0);
      expect(layer.supportGesture(medic,nextTick+2)).toBe(0);
      const count=scatter.mock.calls.length;
      render(packet);
      expect(scatter.mock.calls).toHaveLength(count);
      render(frame(nextTick+1,[{...after,hp:after.hp+1}]));
      expect(scatter.mock.calls).toHaveLength(count);
      render(frame(nextTick+2,[{...after,hp:after.hp+2,hpMax:after.hpMax+1}]));
      expect(scatter.mock.calls).toHaveLength(count);
      layer.resetPlayback();
      render(frame(firstTick,[before]));
      scatter.mockClear();
      render(packet);
      expect(scatter.mock.calls.map(c=>c[0])).toContain("recovery");
    }finally{scatter.mockRestore();layer.dispose();}
  });

  it("uses the current support mask for visible allied medics and clinics",()=>{
    const {layer,render,care}=setup();
    const medic=unit("field_medic",1,5,1);
    const clinic={...building("field_clinic"),owner:1};
    const patient={...unit("trench_rifleman",2,4),hp:55};
    for (const viaClinic of [false,true]) for(const masks of [[3,3],[1,2]]){
      const team=viaClinic ? [] : [medic], facilities=viaClinic ? [clinic] : [];
      render({...frame(0,[patient,...team],facilities),friendlySupportMasks:[3,3]});
      render({...frame(1,[{...patient,hp:62},...team],facilities),friendlySupportMasks:masks});
      const allowed=masks[1]===3;
      expect(care.count).toBe(allowed?1:0);
      expect(layer.supportGesture(medic.slot,4)).toBeCloseTo(allowed&&!viaClinic?.8:0);
    }
    layer.dispose();
  });

  it("respects which support families can service a machine",()=>{
    const {layer,render,care}=setup();
    const patient={...tank,owner:0,hp:55};
    for(const healer of ["field_medic","temple_oracle","psi_splicer","nano_medic"]){
      const source=unit(healer,1,5);
      render(frame(0,[patient,source]));
      render(frame(1,[{...patient,hp:60},source]));
      expect(care.count).toBe(["psi_splicer","nano_medic"].includes(healer)?1:0);
    }
    layer.dispose();
  });

  it.each(["stone_wall","concrete_wall","energy_wall"])(
    "shows structural damage only for a matching visible %s",id=>{
      const {layer,render,ribbons,parts}=setup();
      const wall={...building(id),owner:1,tileX:6,tileY:1};
      const attacker=unit("medium_ap_tank",1,1);
      const strike={...attacker,cooldownTicks:15};
      render(frame(0,[attacker],[wall]));
      render(frame(1,[strike],[{...wall,owner:0,hp:74}]));
      expect(parts.count).toBeGreaterThan(0);expect(ribbons()).toHaveLength(0);
      for(let i=0;i<parts.count;i++)expect(parts.instanceMatrix.array[i*16+12]).toBeLessThan(3);
      render(frame(0,[attacker],[wall]));
      render(frame(1,[strike],[{...wall,hp:74}]));
      expect(ribbons()).toHaveLength(1);
      expect(ribbons(-1).length).toBeGreaterThan(0);
      render(frame(0,[attacker],[wall]));
      render(frame(1,[strike]));
      expect(parts.count).toBeGreaterThan(0);expect(ribbons()).toHaveLength(0);
      for(let i=0;i<parts.count;i++)expect(parts.instanceMatrix.array[i*16+12]).toBeLessThan(3);
      layer.dispose();
    });

  it("anchors health above the matching completed kit without raising an older skin",()=>{
    const {layer,render}=setup();
    const b=building("field_clinic");
    const box=new Box3(new Vector3(-2,0,-2),new Vector3(2,1.94,2));
    layer.setBuildingBounds("field_clinic",box);
    box.max.y=3.48;
    layer.setBuildingBounds("field_clinic::evolution::6",box);
    layer.setSelection({units:[],buildings:[b.slot]});
    const bars=layer.group.children[3] as InstancedMesh;
    render(frame(0,[],[{...b,ownerAge:9}]));
    expect(bars.count).toBe(1);
    expect(bars.instanceMatrix.array[13]).toBeCloseTo(2.26);
    render(frame(1,[],[{...b,ownerAge:16}]));
    expect(bars.instanceMatrix.array[13]).toBeCloseTo(3.8);
    box.max.y=2.76;
    layer.setBuildingBounds("field_clinic::retained9",box);
    render(frame(2,[],[{...b,ownerAge:9}]));
    expect(bars.instanceMatrix.array[13]).toBeCloseTo(3.08);
    render(frame(3,[],[{...b,ownerAge:5}]));
    expect(bars.instanceMatrix.array[13]).toBeCloseTo(2.26);
    layer.dispose();
  });

  it("keeps selection and camera-facing meters visible after a large paused pan",()=>{
    const {layer}=setup();
    const ortho=new OrthographicCamera(-6,6,6,-6,.1,40);
    const distant=Array.from({length:540},(_,i)=>({...tank,slot:i+4,hp:80,posX:120*SCALE}));
    const local={...tank,hp:55};
    layer.setSelection({units:[local.slot],buildings:[]});
    layer.ingest(frame(0,[...distant,local]));
    const ring=layer.group.children[2] as InstancedMesh;
    const bars=layer.group.children[3] as InstancedMesh;
    const fill=layer.group.children[4] as InstancedMesh;
    const face=(x:number)=>{
      ortho.position.set(x+7,10,4);ortho.lookAt(x,0,0);ortho.updateMatrixWorld();
      layer.update(16,ortho);
    };
    face(120);
    expect(bars.count).toBe(512);
    expect(ring.count).toBe(0);
    face(6);
    expect(bars.count).toBe(1);
    expect(ring.count).toBe(1);
    const x=new Vector3(1,0,0).applyQuaternion(ortho.quaternion);
    const position=new Vector3().fromArray(bars.instanceMatrix.array,12);
    const front=new Vector3().fromArray(fill.instanceMatrix.array,12);
    expect(front.sub(position).dot(x)).toBeCloseTo(-.43*.45);
    expect(new Vector3().fromArray(fill.instanceMatrix.array,0).dot(x)).toBeCloseTo(.55);
    layer.dispose();
  });

  it("requires a completed, allied field clinic and a real HP increase",()=>{
    const {layer,render,care}=setup();
    const b=building("field_clinic");
    const patient={...tank,owner:0,hp:55};
    for(const clinic of [{...b,owner:1},{...b,tileX:20},{...b,buildProgress:SCALE/2},b]){
      render(frame(0,[patient],[clinic]));
      render(frame(1,[patient],[clinic]));
      expect(care.count).toBe(0);
      render(frame(2,[{...patient,hp:60}],[clinic]));
      expect(care.count).toBe(clinic===b?1:0);
    }
    layer.dispose();
  });
});
