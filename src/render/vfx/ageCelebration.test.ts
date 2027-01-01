import {describe,expect,it} from "vitest";
import {SCALE} from "../../sim/math/fixed";
import type {RenderCatalog,RenderSnapshot,SnapshotBuilding} from "../types";
import {AgeCelebration} from "./ageCelebration";
import {applyFogToSnapshot} from "../visibleSnapshot";
const catalog={buildingIdByTypeIndex:["home_base","dwelling"],buildings:[{id:"home_base",footprintW:4,footprintH:4}]} as unknown as RenderCatalog;
const home=(age?:number,over:Partial<SnapshotBuilding>={}):SnapshotBuilding=>({slot:1,owner:0,typeIndex:0,tileX:8,tileY:8,hp:500,hpMax:500,flags:0,buildProgress:SCALE,...(age===undefined?{}:{ownerAge:age}),...over});
const frame=(tick:number,...buildings:SnapshotBuilding[]):RenderSnapshot=>({tick,buildings,entities:[],resources:[],playerCivIndex:[]});
describe("civic age celebrations",()=>{
  it("works on real age-one legacy-absent age, never repeats an interpolation sample, expires and reuses bounded effects",()=>{
    const layer=new AgeCelebration(catalog);
    expect(layer.group.children).toHaveLength(0);
    layer.observe(frame(1,home()));layer.observe(frame(2,home(2)));expect(layer.count).toBe(1);
    const object=layer.group.children[0]!;expect(object.position.toArray()).toEqual([10,0,10]);
    layer.observe(frame(2,home(2)));layer.update(500);expect(layer.count).toBe(1);
    expect(object.visible).toBe(true);
    layer.update(3800);expect(layer.count).toBe(0);expect(object.visible).toBe(false);
    layer.observe(frame(3,home(3)));expect(layer.group.children).toHaveLength(1);expect(object.visible).toBe(true);
    layer.dispose();expect(layer.group.children).toHaveLength(0);
  });
  it("keeps late starts, new bases, slots reused by enemies, construction, missing ages and rewind/skip silent",()=>{
    const layer=new AgeCelebration(catalog);
    layer.observe(frame(10,home(12)));expect(layer.count).toBe(0);
    layer.observe(frame(11,home(13,{owner:1})));expect(layer.count).toBe(0);
    layer.observe(frame(12,home(14,{owner:1,tileX:9})));expect(layer.count).toBe(0);
    layer.observe(frame(13,home(15,{owner:1,tileX:9,buildProgress:SCALE-1})));expect(layer.count).toBe(0);
    layer.observe(frame(14,home(16,{owner:1,tileX:9})));expect(layer.count).toBe(0);
    layer.observe(frame(16,home(17,{owner:1,tileX:9})));expect(layer.count).toBe(0);
    layer.observe(frame(3,home(4)));expect(layer.count).toBe(0);layer.dispose();
  });
  it("never plays a hidden enemy transition on reveal and immediately retires a lost landmark",()=>{
    const layer=new AgeCelebration(catalog),fog=new Uint8Array(32*32),h=(a:number)=>home(a,{owner:1});
    const observe=(tick:number,a:number)=>layer.observe(applyFogToSnapshot(frame(tick,h(a)),fog,32,0));
    fog[8*32+8]=2;observe(1,5);fog[8*32+8]=1;observe(2,6);
    fog[8*32+8]=2;observe(3,6);expect(layer.count).toBe(0);
    observe(4,7);expect(layer.count).toBe(1);fog[8*32+8]=0;observe(5,7);expect(layer.count).toBe(0);
    layer.dispose();
  });
  it("one celebration per owner per snapshot, bounded across all seats",()=>{
    const layer=new AgeCelebration(catalog);
    const buildings=(a:number)=>Array.from({length:16},(_,i)=>home(a,{slot:i,owner:i%8,tileX:8+i*5}));
    layer.observe(frame(1,...buildings(17)));layer.observe(frame(2,...buildings(18)));
    expect(layer.count).toBe(8);expect(layer.group.children).toHaveLength(8);
    layer.dispose();
  });
});

const wonders=["wonder_iron_spire","wonder_world_observatory","wonder_orbital_elevator"];
const monuments={buildingIdByTypeIndex:["home_base",...wonders],
  buildings:[...catalog.buildings,...wonders.map(id=>({id,footprintW:6,footprintH:4}))]} as unknown as RenderCatalog;

describe("visible wonder dedications",()=>{
  it.each([1,2,3])("only lights an uninterrupted completion of site %i, then returns the motes to the civic pool",typeIndex=>{
    const layer=new AgeCelebration(monuments);
    const site=(done:boolean)=>home(16,{typeIndex,buildProgress:done?SCALE:SCALE-1});
    layer.observe(frame(11,site(true)));
    expect(layer.count).toBe(0);
    layer.observe(frame(12,site(false)));
    layer.observe(frame(13,site(true)));layer.observe(frame(13,site(true)));
    layer.update(1200);
    expect(layer.count).toBe(1);
    const show=layer.group.children[0]!;
    expect(show.position.toArray()).toEqual([11,0,10]);
    expect(show.children.filter(x=>x.visible)).toHaveLength(1);
    layer.observe(frame(14));
    expect(layer.count).toBe(0);
    layer.observe(frame(15,home(4)));layer.observe(frame(16,home(5)));
    expect(layer.group.children).toHaveLength(1);
    expect(show.children.every(x=>x.visible)).toBe(true);
    layer.dispose();
  });
  it("remains dark on replay jumps, reveal and replacement of a construction slot",()=>{
    const layer=new AgeCelebration(monuments);
    const building=home(16,{typeIndex:1,buildProgress:SCALE-1});
    const done={...building,buildProgress:SCALE};
    for(const change of [{tileY:2},{typeIndex:2},{owner:3},{slot:2},{hp:0}]){
      layer.reset();layer.observe(frame(1,building));layer.observe(frame(2,{...done,...change}));
      expect(layer.count).toBe(0);
    }
    layer.observe(frame(3,building));layer.observe(frame(5,done));
    layer.observe(frame(6,building));layer.observe(frame(7));layer.observe(frame(8,done));
    expect(layer.count).toBe(0);layer.dispose();
  });
});
