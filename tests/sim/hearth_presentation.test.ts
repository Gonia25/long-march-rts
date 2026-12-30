import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { type DataBundleInput, DataRegistry, DATA_FILE_NAMES } from "../../src/sim/data/registry";
import type { InputWorldView, InputHudState } from "../../src/input/types";
import { MapPlacementValidator } from "../../src/input/placement";
import { HUT_BLOCKER, Terrain } from "../../src/sim/world/tileMap";
import { ResolutionGovernor } from "../../src/render/perfBudget";
import { IPAD_PERF_BUDGET, catalogFromRegistry } from "../../src/render/renderConfig";
import { unitDetail } from "../../src/render/age1/units/layer";
import { VfxLayer } from "../../src/render/vfx/vfxLayer";
import { BuildingDebris } from "../../src/render/vfx/debris";
import { paintShroud } from "../../src/render/terrain/shroud";
import { SCALE } from "../../src/sim/math/fixed";
import { applyFogToSnapshot } from "../../src/render/visibleSnapshot";
import { cycleFood } from "../../src/input/InputController";
import { Objectives } from "../../src/ui/hearthGuide";
import { manualEntries } from "../../src/ui/hearthManual";
import { behindRoof } from "../../src/render/age1/units/shelter";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(file=>[
  file.slice(0,-5), JSON.parse(readFileSync("data/"+file,"utf8")) as unknown,
])) as unknown as DataBundleInput);

function player():InputWorldView {
  return {age:1,tick:0,playerId:0,mapWidth:30,mapHeight:30,powerGenerated:0,powerUsed:0,pop:6,popCap:25,
    stocks:{food:320,wood:190,stone:300,water:200,gold:100,copper:100},incomePerMin:{},
    buildings:[],entities:[],resources:[],lastAlert:null,report:{workshops:{},learned:[]}};
}

describe("Hearth Age orders and lessons",()=>{
  it("explains all first-age choices and recalculates shortages from live stock",()=>{
    const world=player();
    const roster=manualEntries(registry,"Units",world);
    expect(roster).toHaveLength(7);
    expect(manualEntries(registry,"Buildings",world)).toHaveLength(11);
    expect(manualEntries(registry,"Research",world)).toHaveLength(4);
    expect(roster.find(row=>row.icon==="civilian")?.shortage).toBe("");
    const empty=manualEntries(registry,"Units",{...world,stocks:{food:0,water:0}});
    expect(empty.find(row=>row.icon==="civilian")?.shortage).toContain("Short by");
    for (const section of ["Units","Buildings","Research"] as const) {
      for (const item of manualEntries(registry,section,world)) {
        expect(item.numbers).not.toContain("undefined");
        expect(item.description.length).toBeGreaterThan(10);
      }
    }
  });
  it("finds food groups before cycling through individual animals",()=>{
    const sites=[10,10,10,6,6,11,13,8,98].map((siteKind,slot)=>({siteKind,slot}));
    expect(cycleFood(sites).map(row=>row.slot)).toEqual([3,0,5,7,8,4,1,6,2]);
    expect(cycleFood([])).toEqual([]);
  });
  const map={mapWidth:30,mapHeight:30,tiles:new Uint8Array(900),occupied:new Uint8Array(900),aquiferNodes:[]};
  const validator=new MapPlacementValidator(registry,()=>map);
  it("allows a real building over a replaceable hut but reserves prior footprints, resources and terrain",()=>{
    const world=player();
    const planned={buildingId:"war_camp",tileX:4,tileY:5};
    const p=30*5+4;
    map.occupied[p]=HUT_BLOCKER;
    expect(validator.problem(planned,[],world)).toBe("");
    expect(validator.problem({...planned,tileX:5},[planned],world)).toContain("Already planned");
    expect(validator.problem({...planned,tileX:13},[planned],world)).toContain("30 more wood");
    map.occupied[p]=1;
    expect(validator.problem(planned,[],world)).toContain("Blocked");
    map.occupied[p]=0;
    map.tiles[p]=Terrain.Water;
    expect(validator.problem(planned,[],world)).toContain("Blocked");
    map.tiles[p]=0;
  });
  it("rejects a farm until a nearby Granary is finished",()=>{
    const world=player();
    const plot={buildingId:"farm_plot",tileX:13,tileY:8};
    world.buildings=[{tileX:10,tileY:8,typeId:"granary_silo",alive:true,hp:75,hpMax:90,slot:3,owner:0}];
    const silo={queue:[],ready:false,occupants:0};
    world.report!.workshops[3]=silo;
    expect(validator.problem(plot,[],world)).toContain("finished Granary");
    silo.ready=true;
    expect(validator.problem(plot,[],world)).toBe("");
    expect(validator.problem({...plot,tileX:25},[],world)).toContain("finished Granary");
  });
  it("advances on real assignments and remembers completed steps during camera moves",()=>{
    const world=player();
    const guide=new Objectives("tut_1");
    const state={queuedFoundations:[],selectedUnits:[1]} as unknown as InputHudState;
    const eye={x:22,y:22,zoom:27};
    guide.observe(world,state,eye,[]);
    expect(guide.next?.key).toBe("camera");
    world.entities=[{slot:1,owner:0,typeId:"civilian",x:1,y:2,hp:34,hpMax:55,alive:true,idle:true}];
    guide.observe(world,state,{...eye,x:40},[]);
    expect(guide.next?.key).toBe("food");
    world.resources=[{resourceId:"food",siteKind:6,workers:1,remaining:300,slot:3,tileX:4,tileY:5,alive:true}];
    guide.observe(world,state,eye,[]);
    expect(new Objectives(guide.lesson,[...guide.done]).next?.key).toBe("wood");
  });
});

describe("Battlefield rendering safeguards",()=>{
  it("considers only roofs between the eye and the actor after rotating",()=>{
    const hut={x:2,z:5,radius:1,height:2};
    expect(behindRoof(2,3,hut,0,1,1)).toBe(true);
    expect(behindRoof(2,3,hut,0,-1,1)).toBe(false);
    expect(behindRoof(2,3,hut,1,0,1)).toBe(false);
    expect(behindRoof(2,1,hut,0,1,1)).toBe(false);
    expect(behindRoof(2,1,hut,0,1,2)).toBe(true);
  });
  it("marks a real allied recovery near a shaman, then clears the mark",()=>{
    const catalog=catalogFromRegistry(registry);
    const priest={slot:20,typeIndex:catalog.unitIdByTypeIndex.indexOf("hearth_shaman"),
      posX:4*SCALE,posY:3*SCALE,owner:0,hp:24,hpMax:24,flags:1,facing:0};
    const soldier={...priest,slot:21,typeIndex:catalog.unitIdByTypeIndex.indexOf("clubman"),posY:6*SCALE,hp:11};
    const initial={tick:1,entities:[priest,soldier],resources:[],playerCivIndex:[0,1],buildings:[]};
    const vfx=new VfxLayer(true);
    vfx.setCatalog(catalog);
    const cross=vfx.group.getObjectByName("Shaman care") as THREE.InstancedMesh;
    const camera=new THREE.OrthographicCamera();
    const hp=(tick:number,health:number,owner=0)=>{
      vfx.ingest({...initial,tick,entities:[{...priest,owner},{...soldier,hp:health}]});
      vfx.update(50,camera);
      return cross.count;
    };
    expect(hp(1,11)).toBe(0);
    expect(hp(2,12,1)).toBe(0);
    expect(hp(3,13)).toBe(1);
    expect(hp(20,13)).toBe(0);
    vfx.dispose();
  });
  it("follows visible population with enough separation between mesh tiers",()=>{
    expect(unitDetail("close",40,"auto_ipad")).toBe("close");
    expect(unitDetail("close",62,"auto_ipad")).toBe("combat");
    expect(unitDetail("combat",50,"auto_ipad")).toBe("combat");
    expect(unitDetail("combat",160,"auto_ipad")).toBe("strategic");
    expect(unitDetail("strategic",100,"auto_ipad")).toBe("strategic");
    expect(unitDetail("strategic",9,"auto_ipad")).toBe("close");
    expect(unitDetail("close",110,"high")).toBe("close");
  });
  it("reduces resolution on a slow frame and recovers after sustained headroom",()=>{
    const g=new ResolutionGovernor();
    let dpr=g.sample(1.5,26,IPAD_PERF_BUDGET,2);
    expect(dpr).toBe(1);
    for(let i=0;i<78;i++)dpr=g.sample(dpr,14,IPAD_PERF_BUDGET,2);
    expect(dpr).toBe(1);
    for(let i=0;i<180;i++)dpr=g.sample(dpr,14,IPAD_PERF_BUDGET,2);
    expect(dpr).toBeGreaterThan(1);
    expect(dpr).toBeLessThanOrEqual(1.5);
    expect(g.sample(dpr,0,IPAD_PERF_BUDGET,2)).toBe(dpr);
  });
  it("softens the boundary without changing visibility or wrapping across the map",()=>{
    const fog=new Uint8Array(17*9);
    fog[4*17]=2;
    const original=fog.slice(),output=new Uint8Array(fog.length);
    paintShroud(fog,17,9,output,new Uint8Array(fog.length));
    expect(fog).toEqual(original);
    expect(output[4*17]).toBe(255);
    expect(output[4*17+2]).toBeGreaterThan(0);
    expect(output[4*17-1]).toBe(0);
  });
  it("only shows collapse for a building destroyed in sight",()=>{
    const full={tick:1,entities:[],resources:[],playerCivIndex:[0,1],buildings:[{
      tileX:4,tileY:5,owner:1,typeIndex:0,hp:3,hpMax:400,buildProgress:SCALE,slot:9,flags:1,
    }]};
    const lost={...full,tick:2,buildings:[]};
    const fog=new Uint8Array(900).fill(2);
    const vis=applyFogToSnapshot(lost,fog,30,0,full);
    expect(vis.destroyedBuildings?.has(9)).toBe(true);
    fog.fill(1);
    expect(applyFogToSnapshot(lost,fog,30,0,full).destroyedBuildings?.size).toBe(0);
    const vfx=new VfxLayer(true);
    vfx.setCatalog(catalogFromRegistry(registry));
    vfx.ingest(full);
    vfx.ingest(vis);
    vfx.update(20,new THREE.OrthographicCamera());
    const debris=vfx.group.getObjectByName("Timber and rubble") as THREE.InstancedMesh;
    expect(debris.count).toBeGreaterThan(0);
    expect(vfx.liveParticleCount()).toBeGreaterThan(0);
    vfx.dispose();
  });
  it("bounds and retires debris even during a simultaneous wall collapse",()=>{
    const pool=new BuildingDebris(16);
    for(let i=0;i<100;i++) pool.collapse(12,13,2,i);
    pool.step(.04);
    expect(pool.mesh.count).toBe(16);
    pool.step(9);
    expect(pool.mesh.count).toBeGreaterThan(0);
    pool.step(8);
    expect(pool.mesh.visible).toBe(false);
    expect(pool.mesh.count).toBe(0);
    pool.dispose();
  });
});
