import {readFileSync} from "node:fs";
import {describe,expect,it,vi} from "vitest";
import {OrthographicCamera} from "three";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {SCALE} from "../../sim/math/fixed";
import {catalogFromRegistry} from "../renderConfig";
import type {RenderSnapshot,SnapshotEntity} from "../types";
import {ParticlePool} from "./particles";
import {VfxLayer} from "./vfxLayer";
import {FlightBatch} from "./flightBatch";
import {interactionRecipe} from "./interactionArt";
import {unitSurfaceAnchor,structureSurfaceAnchor} from "./interactionAnchor";
import * as art from "./individualContactArt";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>
  [name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const cat=catalogFromRegistry(registry);
const actor=(id:string,slot:number,x:number,owner=0):SnapshotEntity=>({
  slot,owner,typeIndex:cat.unitIdByTypeIndex.indexOf(id),flags:1,posX:x*SCALE,posY:6*SCALE,
  hp:100,hpMax:100,facing:0,cooldownTicks:0,
});
const frame=(tick:number,entities:SnapshotEntity[],contacts:number[]=[]):RenderSnapshot=>({
  tick,entities,buildings:[],contacts:Int32Array.from(contacts),confirmedDeaths:new Set(),destroyedBuildings:new Set(),
  playerCivIndex:[0,1],resources:[],slingReleases:[],
});
describe("cosmetic receiving-surface anchors",()=>{
  it("uses the source-facing fitted exterior, respects orientation, and refuses coincident/overlapping source",()=>{
    const c={x:10,y:2,z:10};
    expect(unitSurfaceAnchor({x:13,z:10},c,0,1,2)).toEqual({x:11,y:2,z:10});
    expect(unitSurfaceAnchor({x:10,z:13},c,0,1,2)).toEqual({x:10,y:2,z:12});
    expect(unitSurfaceAnchor({x:13,z:10},c,Math.PI/2,1,2)!.x).toBeCloseTo(12);
    const p=unitSurfaceAnchor({x:14,z:14},c,0,1,2)!;
    expect((p.x-c.x)**2+((p.z-c.z)/2)**2).toBeCloseTo(1);
    expect(unitSurfaceAnchor({x:10,z:10},c,0,1,2)).toBeUndefined();
    expect(unitSurfaceAnchor({x:10.1,z:10},c,0,1,2)).toBeUndefined();
  });
  it("finds the visible footprint face along source direction, not a center or fabricated point inside",()=>{
    expect(structureSurfaceAnchor({x:0,z:10},10,9,4,2,1)).toEqual({x:10,y:1,z:10});
    expect(structureSurfaceAnchor({x:12,z:0},10,9,4,2,1)).toEqual({x:12,y:1,z:9});
    expect(structureSurfaceAnchor({x:12,z:10},10,9,4,2,1)).toBeUndefined();
  });
  it("uses one renderer-only endpoint for existing flight exposure and genuine contact marks, not the receiver center",()=>{
    const vfx=new VfxLayer(false),lens=new OrthographicCamera(-12,12,12,-12,.1,80);
    vfx.setCatalog(cat);vfx.setProfiles(presentation(registry));lens.position.set(6,14,12);lens.lookAt(6,0,6);lens.updateMatrixWorld();
    const a=actor("trebuchet",1,2),b=actor("bastion_knight",2,8,1);
    const paint=vi.spyOn(art,"paintIndividualContact"),launch=vi.spyOn(FlightBatch.prototype,"launch");
    try{
      vfx.ingest(frame(1,[a,b]),false);vfx.update(16,lens);
      const f=frame(2,[a,{...b,hp:70}],[1,2]);vfx.ingest(f,false);vfx.ingest(f,true);vfx.update(16,lens);
      expect(paint).not.toHaveBeenCalled();expect(launch).toHaveBeenCalledTimes(1);
      for(let tick=3;tick<=12;tick++){const next=frame(tick,[a,{...b,hp:70}]);vfx.ingest(next,false);vfx.ingest(next,true);vfx.update(16,lens);}
      expect(paint).toHaveBeenCalledTimes(1);
      const p=paint.mock.calls[0]!,l=launch.mock.calls[0]!;
      expect(p[2]).toBe("trebuchet");expect(p[4]).toBeLessThan(8);expect(p[4]).toBeGreaterThan(7.5);
      expect([p[4],p[5],p[6]]).toEqual([l[8],l[9],l[10]]);
      expect(f.entities[1]!.posX).toBe(8*SCALE);
    }finally{paint.mockRestore();launch.mockRestore();vfx.dispose();}
  });
});
const twoLowMarks=new Set<string>(["merc_veiled_blade","hero_a3","hero_a4","hero_a2","scout_rider","river_galley","torsion_catapult","flint_spearman","alloy_phalanx","cataphract","bastion_knight","copper_war_cart","heavy_crossbow","copper_axeman","battering_ram","trebuchet","legionary","bastion_swordsman","halberdier","merc_silenced_hitman","sharpshooter","matchlock_gunner","shortbowman","composite_bow","horse_archer","stealth_fighter","stealth_gunship","rail_sniper","phase_sniper"]);
describe("exact-ID contact signature first wave",()=>{
  it.each([false,true])("ninety-six distinct local mark compositions, two unique titles per actor, bounded existing pool (low=%s)",low=>{
    const pool=new ParticlePool(128),ribbon=vi.spyOn(pool,"ribbon"),scatter=vi.spyOn(pool,"scatter");
    const traces:string[]=[];
    try{
      for(const id of Object.keys(art.INDIVIDUAL_CONTACT_SIGNATURES) as art.IndividualContactId[]){
        const r=interactionRecipe(id,"guard")!;
        art.paintIndividualContact(pool,low,id,r,3,1,6,1,0,.7,"survives",41);
        if(id!=="stealth_bomber"||!low)expect(ribbon.mock.calls.length).toBeGreaterThan(0);
        expect(scatter.mock.calls).toHaveLength(id==="stealth_bomber"?(low?1:2):low&&twoLowMarks.has(id)?2:3);
        expect(pool.liveCount()).toBeLessThanOrEqual(low?4:8);
        expect(scatter.mock.calls.map(c=>String(c[0]))).not.toContain("blood");
        traces.push(JSON.stringify({r:ribbon.mock.calls,s:scatter.mock.calls}));
        ribbon.mockClear();scatter.mockClear();pool.step(2);
      }
      expect(new Set(traces).size).toBe(96);
      expect(new Set(Object.values(art.INDIVIDUAL_CONTACT_SIGNATURES).flat()).size).toBe(192);
    }finally{ribbon.mockRestore();scatter.mockRestore();pool.dispose();}
  });
});

describe("readable paired receiving silhouettes under the unchanged low-detail budget",()=>{
  it.each(["cloth","guard","armor","wood","stone","water","air","energy","earth"] as const)("each supported %s recipe carries both independent low-detail marks",surface=>{
    const pool=new ParticlePool(128),ribbon=vi.spyOn(pool,"ribbon"),scatter=vi.spyOn(pool,"scatter");
    const ordered=Array.from(twoLowMarks) as art.IndividualContactId[];
    try{
      const silhouettes=new Set<string>();
      for(const id of ordered){
        const r=interactionRecipe(id,surface);if(!r)continue;
        for(const low of [true,false])for(const outcome of ["survives","removed"] as const){
          for(const [nx,nz] of [[1,0],[0,-1]] as const){
            art.paintIndividualContact(pool,low,id,r,3,1,6,nx,nz,.7,outcome,41);
            expect(pool.liveCount(),id).toBeLessThanOrEqual(low?4:8);
            if(id==="trebuchet"&&r.receiver==="masonry"){
              expect(ribbon.mock.calls).toHaveLength(low?1:2);
              expect(scatter.mock.calls.map(c=>c[0])).toEqual(low?[r.chips,"trebuchetStoneFlour"]:[r.chips,"trebuchetStoneFlour","trebuchetDustCurtain"]);
              for(const c of scatter.mock.calls.slice(1))expect(Math.hypot(c[1]-3,c[3]-6)).toBeLessThan(.25);
              pool.step(3);ribbon.mockClear();scatter.mockClear();continue;
            }
            expect(ribbon.mock.calls.length,id).toBeGreaterThanOrEqual(2);
            expect(scatter.mock.calls).toHaveLength(low?2:3);
            expect(scatter.mock.calls.map(c=>String(c[0]))).not.toContain("blood");
            const first=ribbon.mock.calls[0]!,second=ribbon.mock.calls[1]!;
            const len=(c:typeof first)=>Math.hypot(c[4]-c[1],c[5]-c[2],c[6]-c[3]);
            expect(len(first)).toBeGreaterThan(.03);
            expect(len(second)).toBeGreaterThan(.025);
            const midpoint=(c:typeof first)=>[(c[1]+c[4])/2,(c[2]+c[5])/2,(c[3]+c[6])/2];
            const a=midpoint(first),b=midpoint(second);expect(Math.hypot(a[0]!-b[0]!,a[1]!-b[1]!,a[2]!-b[2]!)).toBeGreaterThan(.025);
            // Every mark remains on the cosmetic local receiving envelope.
            for(const c of ribbon.mock.calls)for(const j of [1,4])expect(Math.hypot(Number(c[j])-3,Number(c[j+2])-6)).toBeLessThan(.75);
            if(low&&outcome==="survives"&&nx===1){const shape=([k,x,y,z,X,Y,Z]:typeof first)=>[k,Math.round((X-x)*30),Math.round((Y-y)*30),Math.round((Z-z)*30)];const key=JSON.stringify([shape(first),shape(second)]);expect(silhouettes.has(key),id).toBe(false);silhouettes.add(key);}
            pool.step(3);ribbon.mockClear();scatter.mockClear();
          }
        }
        art.paintIndividualContact(pool,true,id,r,3,1,6,1,0,0,"survives",41);
        expect(pool.liveCount()).toBe(0);expect(ribbon).not.toHaveBeenCalled();expect(scatter).not.toHaveBeenCalled();
      }
    }finally{ribbon.mockRestore();scatter.mockRestore();pool.dispose();}
  });
});
