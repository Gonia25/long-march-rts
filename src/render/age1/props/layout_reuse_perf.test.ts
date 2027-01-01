import {describe,expect,it} from "vitest";
import { createAge1BuildingMaterial } from "../index";
import {Age1PropsLayer} from "./layer";
import {Age1Environment} from "../../terrain/Age1Environment";
import {buildAge1PropLayout,type PropBuilding,type PropResource} from "./layout";
import type {RenderCatalog,RenderSnapshot,SnapshotBuilding,SnapshotResource} from "../../types";
import {SCALE} from "../../../sim/math/fixed";

describe("unchanged prop layout reuse",()=>{
  it("preserves first-definition lookup, copies mutable inputs and matches a full layout rebuild after any relevant change",()=>{
    const props=new Age1PropsLayer("low",createAge1BuildingMaterial(false,false));
    const env=new Age1Environment(96,96,"low");
    const catalog={buildingIdByTypeIndex:["dwelling","dwelling"],buildings:[
      {id:"dwelling",footprintW:1,footprintH:2},
      {id:"dwelling",footprintW:5,footprintH:6},
    ]} as unknown as RenderCatalog;
    const buildings:SnapshotBuilding[]=Array.from({length:160},(_,slot)=>({slot,owner:slot%8,typeIndex:slot%2,
      tileX:slot%90,tileY:slot*3%90,hp:100,hpMax:100,buildProgress:SCALE,flags:0}));
    const resources:SnapshotResource[]=Array.from({length:600},(_,slot)=>({slot,resourceIndex:slot%6,tileX:slot%90,tileY:slot*7%90,
      remaining:100,siteKind:slot%17===0?10:0,workers:0}));
    const map={width:96,height:96,tiles:new Uint8Array(96*96),elevation:new Uint8Array(96*96),occupied:new Uint8Array(96*96)};
    props.setMapView(map);
    const snap:RenderSnapshot={tick:1,entities:[],buildings,resources,playerCivIndex:[]};
    const read=()=>props as unknown as {buildings:PropBuilding[];resources:PropResource[]};
    try{
      function verify(){
        props.applySnapshot(snap,catalog);env.applySnapshot(snap,catalog);
        const expectedBuildings=snap.buildings.map(b=>({id:"dwelling",owner:b.owner,tileX:b.tileX,tileY:b.tileY,footprintW:1,footprintH:2}));
        const expectedResources=snap.resources.filter(r=>r.resourceIndex!==2&&r.siteKind!==10&&r.remaining>0)
          .map(r=>({resourceIndex:r.resourceIndex,tileX:r.tileX,tileY:r.tileY}));
        expect(read().buildings).toEqual(expectedBuildings);expect(read().resources).toEqual(expectedResources);
        expect(props.bakedLayout()).toEqual(buildAge1PropLayout(map,expectedBuildings,expectedResources));
        const e=(env as unknown as {buildings:Array<PropBuilding&{yaw:number;centralHearth:boolean}>}).buildings;
        expect(e).toEqual(expectedBuildings.map(b=>({...b,yaw:0,centralHearth:false})));
      }
      verify();const first=read().buildings[0],stock=read().resources[0];
      snap.tick++;for(const b of buildings)b.hp=90;for(const r of resources){r.remaining--;r.workers=2;}
      verify();expect(read().buildings[0]).toBe(first);expect(read().resources[0]).toBe(stock);
      snap.tick++;buildings[0]!.tileX+=1;resources[3]!.remaining=0;verify();
      snap.tick++;buildings.pop();resources.shift();verify();
    }finally{props.dispose();env.dispose();}
  });
});
