import {readFileSync} from "node:fs";
import {describe,expect,it,vi} from "vitest";
import {OrthographicCamera} from "three";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {SCALE} from "../../sim/math/fixed";
import {catalogFromRegistry} from "../renderConfig";
import type {RenderSnapshot,SnapshotEntity,SnapshotBuilding} from "../types";
import {ParticlePool} from "./particles";
import {VfxLayer} from "./vfxLayer";
import * as art from "./interactionArt";
import * as individual from "./individualContactArt";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>
  [name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const cat=catalogFromRegistry(registry);
const actor=(id:string,slot:number,x:number,owner=0):SnapshotEntity=>({
  slot,owner,typeIndex:cat.unitIdByTypeIndex.indexOf(id),flags:1,posX:x*SCALE,posY:6*SCALE,
  hp:100,hpMax:100,facing:0,cooldownTicks:0,
});
const frame=(tick:number,entities:SnapshotEntity[],contacts:number[]=[],buildings:SnapshotBuilding[]=[],removed:number[]=[],destroyed:number[]=[]):RenderSnapshot=>({
  tick,entities,buildings,contacts:Int32Array.from(contacts),confirmedDeaths:new Set(removed),destroyedBuildings:new Set(destroyed),
  playerCivIndex:[0,1],resources:[],slingReleases:[],
});
function layer(){
  const vfx=new VfxLayer(false),lens=new OrthographicCamera(-12,12,12,-12,.1,80);
  vfx.setCatalog(cat);vfx.setProfiles(presentation(registry));lens.position.set(6,14,12);lens.lookAt(6,0,6);lens.updateMatrixWorld();
  const show=(snap:RenderSnapshot)=>{vfx.ingest(snap,false);vfx.ingest(snap,true);vfx.update(16,lens);};
  return {vfx,show};
}
describe("historical contact art matrix",()=>{
  it("uses only actual registered historical sources and explicit material/shape recipes",()=>{
    expect(art.INTERACTION_SOURCE_IDS.length).toBeGreaterThan(20);
    expect(art.INTERACTION_SOURCE_IDS.every(id=>cat.unitIdByTypeIndex.includes(id))).toBe(true);
    for(const id of art.INTERACTION_SOURCE_IDS){
      const chosen=art.INTERACTION_SURFACES.map(s=>art.interactionRecipe(id,s)).filter(Boolean);
      expect(chosen.length).toBeGreaterThanOrEqual(6);
      if(["stealth_fighter","stealth_gunship","rail_sniper","de_aa_squad","rail_lance_inf","phase_sniper"].includes(id)){
        expect(art.interactionRecipe(id,"energy")!.receiver).toBe("field");
        expect(art.interactionRecipe(id,"air")!.receiver).toBe("aerial");
      }else {
        expect(art.interactionRecipe(id,"energy")).toBeUndefined();
        expect(art.interactionRecipe(id,"air")).toBeUndefined();
      }
      for(const row of chosen)expect([row!.mark,row!.chips,row!.cloud,row!.finish]).not.toContain("blood");
    }
    for(const id of ["singularity_colossus","singularity_avatar","orbital_bomber","hearth_shaman","civilian"])
      expect(art.interactionRecipe(id,"cloth")).toBeUndefined();
    // The existing Stealth spectacle is unchanged; only the separately fitted secondary edge uses this contextual art recipe.
    expect(art.interactionRecipe("stealth_bomber","cloth")!.family).toBe("warmBloom");
    const shapes=["trebuchet","legionary","halberdier","heavy_crossbow","cataphract","battering_ram"]
      .map(id=>art.interactionRecipe(id,"cloth")!.shape);
    expect(new Set(shapes).size).toBe(6);
    expect(art.interactionRecipe("trebuchet","wood")!.chips).toBe("wood");
    expect(art.interactionRecipe("trebuchet","stone")!.chips).toBe("mortar");
    expect(art.interactionRecipe("trebuchet","woodHull")!.chips).toBe("spray");
  });
  it.each([false,true])("paints bounded deterministic material marks and only a richer finish when removed (low=%s)",low=>{
    const pool=new ParticlePool(128),scatter=vi.spyOn(pool,"scatter"),ribbon=vi.spyOn(pool,"ribbon");
    try{
      const r=art.interactionRecipe("trebuchet","cloth")!;
      art.paintInteractionAccent(pool,low,r,3,1,6,1,0,0,"survives",33);
      expect(scatter).not.toHaveBeenCalled();expect(ribbon).not.toHaveBeenCalled();
      art.paintInteractionAccent(pool,low,r,3,1,6,1,0,.2,"survives",33);
      const live=[...scatter.mock.calls],marks=[...ribbon.mock.calls];
      expect(live).toHaveLength(3);expect(marks.length).toBe(low?1:2);
      expect(live[2]![6]).toBe(1);
      expect(live.map(c=>String(c[0]))).not.toContain("blood");
      scatter.mockClear();ribbon.mockClear();pool.step(2);
      art.paintInteractionAccent(pool,low,r,3,1,6,1,0,1,"removed",33);
      expect(scatter.mock.calls).toHaveLength(3);expect(ribbon.mock.calls.length).toBe(marks.length);
      expect(scatter.mock.calls[2]![6]).toBe(low?1:3);
      expect(pool.liveCount()).toBeLessThanOrEqual(low?4:8);
    }finally{scatter.mockRestore();ribbon.mockRestore();pool.dispose();}
  });
  it("requires true paired native receiver observations; deduplicates replayed packets; preserves exact removed vs surviving status",()=>{
    const {vfx,show}=layer(),paint=vi.spyOn(individual,"paintIndividualContact");
    const a=actor("trebuchet",1,2),b=actor("bastion_knight",2,8,1);
    try{
      show(frame(1,[a,b]));show(frame(2,[a,{...b,hp:92}]));expect(paint).not.toHaveBeenCalled();
      show(frame(3,[a,{...b,hp:92}],[1,2]));expect(paint).not.toHaveBeenCalled();
      const f=frame(4,[a,{...b,hp:65}],[1,2]);
      show(f);show(f);expect(paint).not.toHaveBeenCalled();
      for(let tick=5;tick<=15;tick++)show(frame(tick,[a,{...b,hp:65}]));
      expect(paint).toHaveBeenCalledTimes(1);expect(paint.mock.calls[0]![3].receiver).toBe("mounted");
      expect(paint.mock.calls[0]![10]).toBe("survives");
      show(frame(16,[a],[1,2]));expect(paint).toHaveBeenCalledTimes(1); // concealment/missing alone
      show(frame(17,[a,b]));show(frame(18,[a],[1,2],[],[2]));
      expect(paint).toHaveBeenCalledTimes(2);expect(paint.mock.calls[1]![10]).toBe("removed");
    }finally{paint.mockRestore();vfx.dispose();}
  });
  it("distinguishes confirmed structure destruction from surviving material loss",()=>{
    const {vfx,show}=layer(),paint=vi.spyOn(individual,"paintIndividualContact");
    const a=actor("torsion_catapult",1,2);
    const b:SnapshotBuilding={slot:2,owner:1,typeIndex:cat.buildingIdByTypeIndex.indexOf("stone_wall"),flags:1,tileX:8,tileY:6,
      buildProgress:SCALE,hp:100,hpMax:100};
    try{
      show(frame(1,[a],[],[b]));show(frame(2,[a],[1,~2],[{...b,hp:80}]));expect(paint).not.toHaveBeenCalled();
      for(let tick=3;tick<=12;tick++)show(frame(tick,[a],[],[{...b,hp:80}]));
      expect(paint).toHaveBeenCalledTimes(1);expect(paint.mock.calls[0]![3].receiver).toBe("masonry");expect(paint.mock.calls[0]![10]).toBe("survives");
      show(frame(13,[a],[1,~2],[],[],[2]));
      expect(paint).toHaveBeenCalledTimes(2);expect(paint.mock.calls[1]![10]).toBe("destroyed");
    }finally{paint.mockRestore();vfx.dispose();}
  });
});
