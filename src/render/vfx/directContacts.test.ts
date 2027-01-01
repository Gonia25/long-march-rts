import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PerspectiveCamera, type InstancedMesh } from "three";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../sim/data/registry";
import { presentation } from "../../sim/data/presentation";
import { SCALE } from "../../sim/math/fixed";
import { buildingProfile, buildingSurface, confirmedProfile, familyProfile, hasBuildingArt, hasUnitArt,
  unitArt, type Surface } from "../combatArt";
import { catalogFromRegistry } from "../renderConfig";
import { applyFogToSnapshot } from "../visibleSnapshot";
import type { RenderSnapshot, SnapshotBuilding, SnapshotEntity } from "../types";
import { exposureFor, surfaceContact } from "./contactArt";
import { BuildingDebris } from "./debris";
import { Flight } from "./flightBatch";
import { ParticlePool } from "./particles";
import { VfxLayer } from "./vfxLayer";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>
  [name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const catalog=catalogFromRegistry(registry), profiles=presentation(registry);
const unit=(id:string,slot:number,x:number,owner=0):SnapshotEntity=>({
  slot,owner,typeIndex:catalog.unitIdByTypeIndex.indexOf(id),flags:1,posX:x*SCALE,posY:4*SCALE,
  facing:0,hp:100,hpMax:100,cooldownTicks:0,
});
const site=(id:string,slot=0):SnapshotBuilding=>({
  slot,owner:1,typeIndex:catalog.buildingIdByTypeIndex.indexOf(id),flags:1,tileX:10,tileY:4,
  buildProgress:SCALE,hp:100,hpMax:100,
});
function frame(tick:number,entities:SnapshotEntity[],contacts:number[]=[],buildings:SnapshotBuilding[]=[]):RenderSnapshot {
  return {tick,entities,buildings,contacts:Int32Array.from(contacts),playerCivIndex:[0,1],resources:[],
    confirmedDeaths:new Set(),destroyedBuildings:new Set(),slingReleases:[]};
}
function stage(){
  const vfx=new VfxLayer(true);
  vfx.setCatalog(catalog);
  vfx.setProfiles(profiles);
  vfx.setUnitRanges(catalog.unitIdByTypeIndex.map(id=>profiles.get(id)?.range??1));
  const camera=new PerspectiveCamera();
  const display=(snap:RenderSnapshot,sub=1)=>{
    vfx.ingest(snap,false);
    vfx.ingest({...snap,displayTick:snap.tick-1+sub},true);
    vfx.update(16,camera);
  };
  const mesh=vfx.group.getObjectByName("Contact flights") as InstancedMesh;
  return {vfx,display,mesh};
}

describe("observed contact art",()=>{
  it("covers the live roster, every conditional pair and the eight profile exceptions",()=>{
    const units=[...registry.units,...registry.mercenaries], buildings=registry.buildings;
    expect(units.length).toBe(168);
    expect(buildings.length).toBe(49);
    expect(units.every(u=>hasUnitArt(u.id))).toBe(true);
    expect(buildings.every(b=>hasBuildingArt(b.id))).toBe(true);
    const roles=units.map(u=>unitArt(u.id));
    expect(Object.keys(familyProfile)).toHaveLength(54);
    expect(units.filter(u=>unitArt(u.id).profile!==familyProfile[unitArt(u.id).family]).map(u=>u.id).sort())
      .toEqual(["exo_breacher","hover_carrier","merc_phantom_saboteur","merc_void_saboteur",
        "phase_sniper","rail_sniper","recon_gun_truck","recon_jeep"]);
    const sources=[...roles.map(a=>a.profile),...buildings.map(b=>buildingProfile(b.id))];
    const targets=[...roles.map(a=>a.surface),...buildings.map(b=>buildingSurface(b.id,b.age))];
    const profiles=new Set(sources);
    expect(profiles.size).toBe(17);
    expect(sources.filter(Boolean).length*targets.filter(Boolean).length).toBe(47089);
    // Exercise shared art only. No pair in this table grants permission
    // for a game attack. Utility and recovery have separate native routes.
    const pool=new ParticlePool(32), debris=new BuildingDebris(16);
    const materials=new Set<Surface>([...targets,"water","concrete"]);
    try {
      for(const profile of profiles)for(const surface of materials){
        if(profile==="utility" || profile==="support")continue;
        surfaceContact(pool,debris,false,profile,surface,1,1,1,1,0,.13,99);
        pool.step(.016);
        expect(pool.mesh.count).toBeGreaterThan(0);
        expect(pool.mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true);
        pool.step(30);
      }
    }finally{pool.dispose();debris.dispose();}
  });

  it("keeps robot families and distinct artistic releases separate",()=>{
    const cue=(id:string)=>exposureFor(id,unitArt(id).profile);
    expect(["combat_walker","stellar_siege_titan","singularity_colossus","swarm_titan",
      "singularity_avatar","laser_aa_walker"].map(cue)).toEqual([Flight.Pulse,Flight.Titan,"fork",Flight.Swarm,"rim","beam"]);
    expect(cue("plasma_artillery")).toBe(Flight.Plasma);
    expect(["composite_bow","heavy_crossbow","trebuchet","battering_ram","rocket_artillery"].map(cue))
      .toEqual([Flight.Arrow,Flight.Bolt,Flight.Stone,"local",Flight.Rocket]);
    expect(buildingSurface("farm_plot",12)).toBe("earth");
    expect(buildingSurface("farm_plot",13)).toBe("armor");
    expect(buildingSurface("field_clinic",13)).toBe("wood");
    expect(buildingSurface("field_clinic",14)).toBe("armor");
    expect(buildingSurface("granary_silo",1)).toBe("wood");
    expect(buildingSurface("granary_silo",6)).toBe("stone");
    expect(buildingSurface("granary_silo",9)).toBe("armor");
    expect(buildingSurface("granary_silo",18)).toBe("armor");
  });

  it("keeps passive roles quiet and gives every armed later kit a direct response",()=>{
    const contacts=[...registry.units.filter(u=>u.age>1),...registry.mercenaries].filter(u=>u.attack);
    expect(contacts.length).toBe(138);
    for(const u of contacts){
      expect(["utility","support"],u.id).not.toContain(confirmedProfile(u.id));
    }
    const quiet=contacts.filter(u=>unitArt(u.id).profile==="utility");
    expect(quiet.map(u=>u.id).sort()).toEqual(["drone_carrier","fleet_carrier",
      "merc_privateer_sapper","scout_hound","supercarrier"]);
    for(const u of quiet){
      const a=unit(u.id,0,1),b=unit("troop_galley",1,7,1);
      const {display,mesh,vfx}=stage();
      try {
        display(frame(0,[a,b]));
        display(frame(1,[a,b]));
        expect(mesh.count).toBe(0);
        display(frame(2,[{...a,cooldownTicks:22},{...b,hp:87}],[0,1]));
        const count=u.id==="drone_carrier"?3:u.id.endsWith("carrier")?1:0;
        expect(mesh.count,u.id).toBe(count);
        expect(vfx.liveParticleCount()).toBeGreaterThan(0);
      }finally{vfx.dispose();}
    }
  });

  it("shows a blade glint only against a confirmed guarded surface",()=>{
    const p=new ParticlePool(32),debris=new BuildingDebris(16);
    try {
      for(const [attack,surface,expected] of [
        ["blade","guard",true],["pierce","mounted",true],["pierce","armor",true],
        ["blade","cloth",false],["rifle","guard",false],["blade","stone",false],
      ] as const){
        surfaceContact(p,debris,true,attack,surface,2,1,1,1,0,.18,12);
        p.step(.016);
        const edges=p.mesh.geometry.getAttribute("particleEdge");
        expect(Array.from({length:p.mesh.count},(_,i)=>edges.getY(i)).includes(-3)).toBe(expected);
        p.step(2);
      }
    }finally{p.dispose();debris.dispose();}
  });

  it("uses the true paired throwers, preserving a single impact and two separate exposures",()=>{
    const a=unit("trebuchet",1,1), b=unit("heavy_crossbow",2,3);
    const wall=site("stone_wall");
    const {display,mesh,vfx}=stage();
    try {
      display(frame(0,[a,b],[],[wall]));
      const volley=frame(1,[a,b].map(e=>({...e,cooldownTicks:45})),[1,~0,2,~0],[{...wall,hp:54}]);
      for(const fraction of [.1,1/3,2/3,.99]){
        display(volley,fraction);
        expect(mesh.count).toBe(0);
        expect(vfx.liveParticleCount()).toBeGreaterThan(0); // immediate wall impact
      }
      display(volley,1);
      expect(mesh.count).toBe(2);
      const kinds=[mesh.instanceMatrix.array[3],mesh.instanceMatrix.array[19]];
      expect(kinds).toContain(Flight.Stone);
      expect(kinds).toContain(Flight.Bolt);
      const offset=kinds.indexOf(Flight.Stone)*16;
      const start=mesh.instanceMatrix.array[offset+12]!;
      expect(mesh.instanceMatrix.array[offset+13]).toBeCloseTo(3.1);
      display({...volley,tick:2,contacts:new Int32Array()},.5);
      expect(mesh.count).toBe(2);
      expect(mesh.instanceMatrix.array[offset+12]).toBeGreaterThan(start);
      expect(mesh.instanceMatrix.array[offset+13]).toBeGreaterThan(3.1);
      display({...volley,tick:2,contacts:new Int32Array()});
      display({...volley,tick:3,buildings:[],contacts:new Int32Array()});
      expect(mesh.count).toBe(0);
      expect(wall.hp).toBe(100);
      expect(volley.buildings[0]!.hp).toBe(54);
    } finally {vfx.dispose();}
  });

  it("shares one event across a three-part rocket volley, then clears on seek, loss or fog",()=>{
    const a=unit("rocket_artillery",0,1), b=unit("combat_walker",1,9,1);
    const {display,mesh,vfx}=stage();
    const before=frame(0,[a,b]);
    const start=frame(1,[{...a,cooldownTicks:21},{...b,hp:43}],[0,1]);
    try{
      for(const row of [null,{...b,owner:0},{...b,typeIndex:a.typeIndex},{...b,posX:13*SCALE}]){
        display(before);display(start,.2);
        expect(mesh.count).toBe(3);
        expect(new Set([12,28,44].map(i=>mesh.instanceMatrix.array[i+2])).size).toBe(3);
        display(frame(2,row?[a,row]:[a]));
        expect(mesh.count).toBe(0);
      }
      display(before);display(start);
      vfx.resetPlayback();
      expect(mesh.count).toBe(0);
      expect(mesh.visible).toBe(false);
      expect(vfx.liveParticleCount()).toBe(0);
    }finally{vfx.dispose();}
  });

  it("never infers crossfire, a friendly conversion, a lost target or a lethal wall as a pending flight",()=>{
    const a=unit("shortbowman",0,1),b=unit("trench_rifleman",1,4,1);
    const fired={...a,cooldownTicks:40};
    const wall=site("stone_wall");
    const {display,mesh,vfx}=stage();
    try {
      for(const end of [
        frame(1,[fired,{...b,hp:91}]),
        frame(1,[fired,b],[0,1]),
        frame(1,[fired,{...b,hp:64,owner:0}],[0,1]),
        frame(1,[fired,{...b,hp:64,hpMax:81}],[0,1]),
        frame(1,[fired],[0,1]),
        {...frame(1,[fired],[0,1]),confirmedDeaths:new Set([1])},
        {...frame(1,[fired,b],[0,~0]),destroyedBuildings:new Set([0])}
      ]){
        display(frame(0,[a,b],[],[wall]));
        display(end);
        expect(mesh.count).toBe(0);
      }
    }finally{vfx.dispose();}
  });

  it("keeps only consecutive visible pairs and excludes concealed slots",()=>{
    const a=unit("composite_bow",0,1), b=unit("horse_archer",1,3,1), c=unit("shortbowman",2,2,1);
    const fog=new Uint8Array(100).fill(2);
    const old=frame(9,[a,b,c]);
    const now=frame(10,[a,b,c],[0,1,0,2,2,0]);
    fog[42]=0;
    const visible=applyFogToSnapshot(now,fog,10,0,old);
    expect(Array.from(visible.contacts!)).toEqual([0,1]);
    expect(visible.contacts!.buffer.byteLength).toBe(8);
    expect(applyFogToSnapshot({...now,entities:[a,b],concealedSlots:new Set([2])},fog,10,0,old).contacts)
      .toEqual(Int32Array.of(0,1));
    expect(applyFogToSnapshot({...now,tick:11},fog,10,0,old).contacts).toHaveLength(0);
    expect(applyFogToSnapshot(now,fog,10,0).contacts).toHaveLength(0);
  });

  it("silences simultaneous loss of the enemy and sight, retaining our own casualty",()=>{
    const a=unit("shortbowman",0,2), enemy=unit("bastion_knight",1,4,1);
    const friendly=unit("civilian",2,4);
    const wall={...site("stone_wall"),tileX:4};
    const previous=frame(20,[a,enemy,friendly],[],[wall]);
    const next=frame(21,[a],[0,1,0,~0]);
    const fog=new Uint8Array(100).fill(2);
    const clear=applyFogToSnapshot(next,fog,10,0,previous);
    expect(clear.confirmedDeaths).toEqual(new Set([1,2]));
    expect(clear.contacts).toEqual(Int32Array.of(0,1,0,~0));
    for(const value of [0,1]){
      fog[44]=value;
      const hidden=applyFogToSnapshot(next,fog,10,0,previous);
      expect(hidden.confirmedDeaths).toEqual(new Set([2]));
      expect(hidden.destroyedBuildings?.size).toBe(0);
      expect(hidden.contacts).toHaveLength(0);
    }
  });

  it("compacts transient particles without losing active entries or growing through saturation",()=>{
    const p=new ParticlePool(48);
    try{
      for(let tick=0;tick<77;tick++){
        p.scatter("ion",1,.7,2,1,0,4,tick);
        p.ribbon("exhaust",1,1,1,2,2,2);
        p.trace({x:1,y:1,z:1},{x:2,y:2,z:2});
        p.step(.008);
        expect(p.liveCount()).toBeLessThanOrEqual(48);
        expect(p.mesh.count).toBeGreaterThanOrEqual(p.liveCount());
        expect(p.mesh.count).toBeLessThanOrEqual(48);
      }
      p.step(20);expect(p.liveCount()).toBe(0);
      p.spawn("smoke",1,0,1,1);
      p.step(.01);expect(p.mesh.count).toBe(1);
    }finally{p.dispose();}
  });
});
