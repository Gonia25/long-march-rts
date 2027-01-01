import {describe,expect,it} from "vitest";
import {createAge1BuildingMaterial} from "../index";
import {Age1PropsLayer} from "./layer";
import {Age1Environment} from "../../terrain/Age1Environment";
import {buildAge1PropLayout,type PropBuilding} from "./layout";
import type {RenderCatalog,RenderSnapshot,SnapshotBuilding} from "../../types";
import {SCALE} from "../../../sim/math/fixed";
const catalog={buildingIdByTypeIndex:["home_base","dwelling"],buildings:[{id:"home_base",footprintW:4,footprintH:4},{id:"dwelling",footprintW:2,footprintH:2}]} as unknown as RenderCatalog;
const map={width:64,height:64,tiles:new Uint8Array(4096),occupied:new Uint8Array(4096),elevation:new Uint8Array(4096)};
function building(slot:number,owner:number,typeIndex:number,tileX:number,tileY:number,age?:number):SnapshotBuilding{
  return {slot,owner,typeIndex,tileX,tileY,hp:500,hpMax:500,flags:0,buildProgress:SCALE,...(age===undefined?{}:{ownerAge:age})};
}
function snapshot(tick:number,...buildings:SnapshotBuilding[]):RenderSnapshot{return {tick,buildings,entities:[],resources:[],playerCivIndex:[]};}
describe("civic evolution ground dressing",()=>{
  it("retains byte-identical Primal props and natural scatter but does not dress a civic basilica with primitive fences, hide racks and log piles",()=>{
    const props:PropBuilding[]=[{id:"home_base",owner:0,tileX:24,tileY:24,footprintW:4,footprintH:4},{id:"dwelling",owner:0,tileX:30,tileY:31,footprintW:2,footprintH:2}];
    const primal=buildAge1PropLayout(map,props),town=buildAge1PropLayout(map,props.map(p=>({...p,civic:true})));
    expect(primal.palisades.length).toBeGreaterThan(0);expect(primal.hideRacks.length).toBeGreaterThan(0);
    expect(town.palisades).toEqual([]);expect(town.hideRacks).toEqual([]);expect(town.logPiles).toEqual([]);
    expect(town.ferns).toEqual(primal.ferns);expect(town.grassTufts).toEqual(primal.grassTufts);expect(town.rocks).toEqual(primal.rocks);
  });
  it("changes the observed layout and ground threshold orientation once for civic evolution, without rebuilding every subsequent age",()=>{
    const props=new Age1PropsLayer("low",createAge1BuildingMaterial(false,false)),env=new Age1Environment(64,64,"low");
    props.setMapView(map);env.setMapView(map);
    const frame=(tick:number,age?:number)=>snapshot(tick,building(0,0,0,24,24,age),building(1,0,1,30,31,age));
    try{
      props.applySnapshot(frame(1),catalog);env.applySnapshot(frame(1),catalog);
      const first=props.bakedLayout()!;
      expect(first.palisades.length).toBeGreaterThan(0);
      expect((env as unknown as {buildings:{yaw:number}[]}).buildings[0]!.yaw).toBe(.79);
      props.applySnapshot(frame(2,4),catalog);env.applySnapshot(frame(2,4),catalog);
      const later=props.bakedLayout()!;expect(later).not.toBe(first);expect(later.palisades).toEqual([]);
      expect((env as unknown as {buildings:{yaw:number}[]}).buildings[0]!.yaw).toBe(0);
      props.applySnapshot(frame(3,5),catalog);env.applySnapshot(frame(3,5),catalog);
      expect(props.bakedLayout()).toBe(later);
      // Fog-filtered viewers may only observe one player's town, never
      // remove another player's visible primitive settlement dressing.
      props.applySnapshot(snapshot(4,building(0,0,0,24,24,5),building(1,1,0,45,45,1)),catalog);
      expect(props.bakedLayout()!.palisades.length).toBeGreaterThan(0);
    }finally{props.dispose();env.dispose();}
  });
});
