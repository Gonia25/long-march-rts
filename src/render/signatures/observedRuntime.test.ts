import {readFileSync} from "node:fs";
import {describe,expect,it,vi} from "vitest";
import {BufferAttribute,OrthographicCamera} from "three";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {createDawnRuntime,serializeSnapshot,stepDawnRuntime} from "../../sim/simWorker";
import {attachCombatPathing,spawnCatalogUnit,spawnCatalogBuilding} from "../../sim/pathing";
import {createSimWorld,enqueueCommand} from "../../sim/worldState";
import {fxFromJsonNumber as fx} from "../../sim/math/fixed";
import {wrapEconomySession} from "../../sim/world/session";
import {Terrain} from "../../sim/world/tileMap";
import {NavalOrder} from "../../sim/world/navalOrders";
import {stepMatch} from "../../sim/step";
import {ANIM_BIT_CAST} from "../../sim/world/siteDisplay";
import {encodeLmr1Snapshot} from "../../sim/serialization/renderSnapshot";
import {decodeRenderSnapshot} from "../snapshot";
import {MarchPoses} from "../marchPoses";
import {marchRig} from "../marchRig";
import {catalogFromRegistry} from "../renderConfig";
import {motionSignature} from "../motionSignatures";
import {VfxLayer} from "../vfx/vfxLayer";
import {MotifEffects} from "./motifEffects";
import type {RenderSnapshot} from "../types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const catalog=catalogFromRegistry(registry),profiles=presentation(registry);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function witness(id:string,slot:number,style:"support"|"work",x:number,z:number){
  const profile=motionSignature(id)!,recipe=profile.movement.observed!,rig=marchRig(id),poses=new MarchPoses(),native=new BufferAttribute(new Float32Array(4),4),extra=new BufferAttribute(new Float32Array(4),4);
  const camera=new OrthographicCamera(-12,12,12,-12,.1,80);camera.position.set(x+6,5,z+7);camera.lookAt(x,0,z);camera.updateMatrixWorld();
  const layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setProfiles(profiles);layer.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));
  const emit=vi.spyOn(MotifEffects.prototype,"emit"),own=()=>emit.mock.calls.filter(call=>call[0]===recipe.visual).length;
  let peak=0;
  function display(snap:RenderSnapshot){
    const e=snap.entities.find(row=>row.slot===slot);if(e){poses.begin(snap.tick);poses.observe(e,rig,recipe);poses.write(e,snap.tick,native,0,style,true,0,rig);poses.writeSignature(e,snap.tick,extra,0,profile.movement,rig);peak=Math.max(peak,Array.from(extra.array).reduce((sum,v)=>sum+Math.abs(v),0));}
    layer.ingest(snap,false);layer.ingest(snap);layer.update(16,camera);const count=own();layer.ingest(snap);layer.update(0,camera);expect(own()).toBe(count);
  }
  return {display,own,get peak(){return peak},dispose(){emit.mockRestore();layer.dispose();}};
}
describe("actual native source-only nonrelease presentation",()=>{
  it.each([["storm_caller","tremor"],["elder_prophet","ashfall"],["weather_controller","ion"],["singularity_harbinger","flare"]] as const)("%s shows one distinct actual cast motif and native pose, not repeated rejected cue",(id,action)=>{
    // Same native scenario source and successful fictional ability as the
    // established era_actions tests. Only observed presentation is inspected.
    const rt=createDawnRuntime(registry,194,2,{lobby:{startAge:18,endAge:18,mapSizeId:"tiny",calamities:true,wonders:true}}),w=rt.world;
    const actor=spawnCatalogUnit(rt.session,{owner:0,contentId:id,x:fx(28),y:fx(31)});
    const proof=witness(id,actor,"support",28,31),snap=()=>{const p=serializeSnapshot(rt);return {...decodeRenderSnapshot(p.snapshot),contacts:p.contacts};};
    try{
      proof.display(snap());expect(proof.own()).toBe(0);
      enqueueCommand(w,{type:"ability",source:actor,action,tick:w.tick,playerId:0,x:fx(32),y:fx(31)});stepDawnRuntime(rt,"none");
      const current=snap();expect(current.entities.some(e=>e.slot===actor&&!!((e.animBits??0)&ANIM_BIT_CAST))).toBe(true);proof.display(current);expect(proof.own()).toBe(1);
      enqueueCommand(w,{type:"ability",source:actor,action,tick:w.tick,playerId:0,x:fx(32),y:fx(31)});stepDawnRuntime(rt,"none");
      for(let n=0;n<18;n++){proof.display(snap());stepDawnRuntime(rt,"none");}
      expect(proof.own()).toBe(1);expect(proof.peak).toBeGreaterThan(.03);
    }finally{proof.dispose();}
  });
  it.each([["fishing_raft",2],["fishing_boat",4],["steam_trawler",9],["auto_harvester_ship",14]] as const)("%s reveals only genuine fishing cargo gains and one native haul motif",(id,age)=>{
    // Identical authored native fishing fixture to nativePresentationAudit.
    const world=createSimWorld({registry,seed:738,playerCount:2}),session=attachCombatPathing(world,registry,{width:40,height:40,docs}),economy=wrapEconomySession(world,registry);
    world.players.age.fill(age);world.players.popCap.fill(200);
    for(let y=0;y<40;y++)for(let x=12;x<21;x++)world.match.tiles[40*y+x]=Terrain.Water;
    const dock=spawnCatalogBuilding(session,{owner:0,contentId:"dockyard",tileX:10,tileY:8});world.buildings.buildProgress[dock]=fx(1);world.match.buildingComplete[dock]=1;
    for(let y=8;y<=10;y++)for(let x=10;x<=12;x++)world.match.occupied[y*40+x]=1;
    const boat=spawnCatalogUnit(session,{contentId:id,owner:0,x:fx(13.5),y:fx(10.5),facing:0}),proof=witness(id,boat,"work",16,14);
    enqueueCommand(world,{type:"move",playerId:0,tick:world.tick,entityIds:[boat],x:fx(17.5),y:fx(15.5)});
    let gain=0,prior=0,lastGain=-100,epochs=0;
    try{
      for(let n=0;n<320;n++){
        const snap=decodeRenderSnapshot(encodeLmr1Snapshot(world)),e=snap.entities.find(row=>row.slot===boat)!;
        if((e.orderType===NavalOrder.Fishing||e.orderType===NavalOrder.FishDropoff)&&(e.carryAmount??0)>prior){gain++;if(snap.tick-lastGain>=14)epochs++;lastGain=snap.tick;}
        prior=e.carryAmount??0;proof.display(snap);expect(proof.own()).toBe(epochs);
        stepMatch(economy,{aiMode:"none"});if(gain>1&&proof.peak>.03)break;
      }
      expect(gain).toBeGreaterThan(0);expect(proof.own()).toBeGreaterThan(0);expect(proof.peak).toBeGreaterThan(.03);
    }finally{proof.dispose();}
  });
});
