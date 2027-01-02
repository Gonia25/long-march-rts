import {readFileSync} from "node:fs";
import {describe,it,expect} from "vitest";
import {BufferAttribute} from "three";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {attachCombatPathing,spawnCatalogUnit} from "../../sim/pathing";
import {createSimWorld,enqueueCommand,computeSimStateHash64} from "../../sim/worldState";
import {fxFromJsonNumber as fx} from "../../sim/math/fixed";
import {wrapEconomySession} from "../../sim/world/session";
import {Terrain} from "../../sim/world/tileMap";
import {stepMatch} from "../../sim/step";
import {ANIM_BIT_MOVING} from "../../sim/world/siteDisplay";
import {encodeLmr1Snapshot} from "../../sim/serialization/renderSnapshot";
import {decodeRenderSnapshot} from "../snapshot";
import {MarchPoses,marchRig} from "../march";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function stage(age:number,water=false){
 const world=createSimWorld({registry,seed:738,playerCount:2});
 const session=attachCombatPathing(world,registry,{width:40,height:40,docs});
 const economy=wrapEconomySession(world,registry);
 world.players.age.fill(age);world.players.popCap.fill(200);
 if(water)for(let y=0;y<40;y++)for(let x=12;x<21;x++)world.match.tiles[40*y+x]=Terrain.Water;
 const unit=(id:string,x:number,z:number,owner=0)=>{
  const slot=spawnCatalogUnit(session,{contentId:id,owner,x:fx(x),y:fx(z),facing:owner?fx(Math.PI):0});
  const def=registry.unitsById.get(id)??registry.mercenariesById.get(id);
  if(def)world.players.pop[owner]=world.players.pop[owner]!+def.pop;
  return slot;
 };
 return{world,session,economy,unit,tick:()=>stepMatch(economy,{aiMode:"none" as const})};
}
describe("native transport travel without transfer fabrication",()=>{
 it.each([["log_ferry",2,true],["troop_galley",4,true],["steam_transport",9,true],["hover_carrier",14,true]] as const)("%s observes actual movement and deterministic state", (id,age,water)=>{
   const {world,unit,tick}=stage(age,water),actor=unit(id,16.5,16.5);
   unit("civilian",36,36,1);
   const p=new MarchPoses(),attr=new BufferAttribute(new Float32Array(4),4),rig=marchRig(id),hashes:string[]=[],drives:number[]=[];
   for(let i=0;i<50;i++){
     if(i===2)enqueueCommand(world,{type:"move",tick:world.tick,playerId:0,entityIds:[actor],x:fx(16.5),y:fx(32.5)});
     if(i===22)enqueueCommand(world,{type:"move",tick:world.tick,playerId:0,entityIds:[actor],x:fx(19.5),y:fx(5.5)});
     if(i===38)enqueueCommand(world,{type:"stop",tick:world.tick,playerId:0,entityIds:[actor]});
     tick();
     const snap=decodeRenderSnapshot(encodeLmr1Snapshot(world)),e=snap.entities.find(x=>x.slot===actor)!;
     p.begin(snap.tick);p.observe(e,rig);p.write(e,snap.tick,attr,0,"ranged",true,0,rig);
     expect(attr.getZ(0)).toBe(0);
     if(e.animBits!&ANIM_BIT_MOVING)drives.push(attr.getY(0));
     hashes.push(String(computeSimStateHash64(world)));
   }
   expect(drives.length).toBeGreaterThan(10);
   expect(drives.some(v=>Math.abs(v%2-1)<.01)).toBe(true);
   console.log("TRANSPORT_HASH "+JSON.stringify({id,hashes,drivenSteps:drives.length}));
 });
});
