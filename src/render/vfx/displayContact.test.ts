import {readFileSync} from "node:fs";
import {describe,expect,it,vi} from "vitest";
import {OrthographicCamera} from "three";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {catalogFromRegistry} from "../renderConfig";
import {SCALE} from "../../sim/math/fixed";
import type {RenderSnapshot,SnapshotEntity} from "../types";
import {FlightBatch,Flight} from "./flightBatch";
import {ParticlePool} from "./particles";
import {BuildingDebris} from "./debris";
import {VfxLayer} from "./vfxLayer";
import type {DisplayContactNotice} from "./displayContact";
import * as art from "./individualContactArt";
const actor=(typeIndex=0,slot=1,x=5,owner=0,hp=70):SnapshotEntity=>({
  slot,owner,typeIndex,flags:1,posX:x*SCALE,posY:6*SCALE,hp,hpMax:100,facing:0,cooldownTicks:0,
});
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>
  [name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const cat=catalogFromRegistry(registry);
const frame=(tick:number,entities:SnapshotEntity[],contacts:number[]=[],removed:number[]=[]):RenderSnapshot=>({
  tick,entities,buildings:[],contacts:Int32Array.from(contacts),confirmedDeaths:new Set(removed),destroyedBuildings:new Set(),
  playerCivIndex:[0,1],resources:[],slingReleases:[],
});
describe("existing illustrative display-arrival receipts",()=>{
  function paths(){
    const particles=new ParticlePool(64),debris=new BuildingDebris(32),flights=new FlightBatch(particles,debris,false);
    return {flights,dispose:()=>{flights.dispose();particles.dispose();debris.dispose();}};
  }
  it("uses the existing drawn arrival exactly once without changing launch or path timing",()=>{
    const {flights,dispose}=paths(),arrive=vi.fn(),discard=vi.fn(),target=actor(0,2,8,1);
    try{
      expect(flights.launch(Flight.Stone,10,1,2,target,3,1,6,7.8,1,6,22,1,1,{arrive,discard})).toBe(true);
      flights.step(10);expect(flights.active).toBe(1);expect(arrive).not.toHaveBeenCalled();
      for(let tick=11;tick<=20;tick++){flights.observe(new Map([[2,target]]),new Map());flights.step(tick);}
      expect(arrive).toHaveBeenCalledTimes(1);expect(discard).not.toHaveBeenCalled();
      flights.step(20);flights.reset();expect(arrive).toHaveBeenCalledTimes(1);
    }finally{dispose();}
  });
  it.each(["hidden","reuse-health","confirmed-removal","moved","reset","undrawn-stale"] as const)("discards %s pending art once, never releases a new contact",which=>{
    const {flights,dispose}=paths(),arrive=vi.fn(),discard=vi.fn(),target=actor(0,2,8,1);
    try{
      expect(flights.launch(Flight.Arrow,10,1,2,target,3,1,6,7.8,1,6,22,1,1,{arrive,discard})).toBe(true);
      if(which!=="undrawn-stale")flights.step(10);
      switch(which){
        case "hidden":flights.observe(new Map(),new Map());break;
        case "reuse-health":flights.observe(new Map([[2,{...target,hp:100}]]),new Map());break;
        case "confirmed-removal":flights.observe(new Map([[2,target]]),new Map(),new Set([2]));break;
        case "moved":flights.observe(new Map([[2,{...target,posX:target.posX+SCALE*.5}]]),new Map());break;
        case "reset":flights.reset();break;
        case "undrawn-stale":flights.step(100);break;
      }
      for(let tick=11;tick<=20;tick++)flights.step(tick);
      expect(arrive).not.toHaveBeenCalled();expect(discard).toHaveBeenCalledTimes(1);
    }finally{dispose();}
  });
  it("admitted historical native survivor paints and reports only at the existing displayed arrival; removal remains immediate",()=>{
    const vfx=new VfxLayer(false),lens=new OrthographicCamera(-12,12,12,-12,.1,80),notices:DisplayContactNotice[]=[];
    const a=actor(cat.unitIdByTypeIndex.indexOf("trebuchet"),1,2,0,100),b=actor(cat.unitIdByTypeIndex.indexOf("bastion_knight"),2,8,1,100);
    vfx.setCatalog(cat);vfx.setProfiles(presentation(registry));vfx.onDisplayContact=n=>notices.push(n);
    lens.position.set(6,14,12);lens.lookAt(6,0,6);lens.updateMatrixWorld();
    const display=(snap:RenderSnapshot)=>{vfx.ingest(snap,false);vfx.ingest(snap,true);vfx.update(16,lens);};
    const paint=vi.spyOn(art,"paintIndividualContact");
    try{
      display(frame(1,[a,b]));const surviving=frame(2,[a,{...b,hp:65}],[1,2]);display(surviving);
      expect(notices.map(n=>n.phase)).toEqual(["admitted"]);expect(paint).not.toHaveBeenCalled();
      expect(surviving.entities[1]!.hp).toBe(65);
      for(let tick=3;tick<=12;tick++)display(frame(tick,[a,{...b,hp:65}]));
      expect(notices.map(n=>n.phase)).toEqual(["admitted","arrived"]);expect(paint).toHaveBeenCalledTimes(1);
      expect(notices[1]).toMatchObject({tick:2,source:1,recipient:2,sourceId:"trebuchet"});
      display(frame(13,[a],[1,2],[2]));expect(paint).toHaveBeenCalledTimes(2);
      expect(paint.mock.calls[1]![10]).toBe("removed");expect(notices).toHaveLength(2);
    }finally{paint.mockRestore();vfx.dispose();}
  });
  it("does not suppress the native receiver effect when the existing illustrative flight cannot launch",()=>{
    const vfx=new VfxLayer(false),lens=new OrthographicCamera(-12,12,12,-12,.1,80),notices:DisplayContactNotice[]=[];
    const a=actor(cat.unitIdByTypeIndex.indexOf("heavy_crossbow"),1,7.65,0,100),b=actor(cat.unitIdByTypeIndex.indexOf("clubman"),2,8,1,100);
    vfx.setCatalog(cat);vfx.setProfiles(presentation(registry));vfx.onDisplayContact=n=>notices.push(n);
    lens.position.set(6,14,12);lens.lookAt(6,0,6);lens.updateMatrixWorld();
    try{
      vfx.ingest(frame(1,[a,b]),false);vfx.update(16,lens);
      vfx.ingest(frame(2,[a,{...b,hp:70}],[1,2]),false);vfx.update(16,lens);
      expect(notices.map(n=>n.phase)).toEqual(["fallback"]);
      expect(vfx.liveParticleCount()).toBeGreaterThan(0);
    }finally{vfx.dispose();}
  });
});
