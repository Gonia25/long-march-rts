import * as THREE from "three";
import {BuildingActivity,visibleBuildingActivity} from "../../src/sim/world/buildingActivity";
import {BuildingActivityLayer} from "../../src/render/buildingActivityLayer";
import {catalogFromRegistry} from "../../src/render/renderConfig";
import {SCALE} from "../../src/sim/math/fixed";
import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {createDawnRuntime,stepDawnRuntime,restoreDawnGame,saveHistory} from "../../src/sim/simWorker";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {getLobbyMatch,lobbyConfigFromSetup} from "../../src/sim/serialization/matchRules";
import {encodeReplay,decodeReplay,playReplay} from "../../src/sim/serialization/replay";
import {saveWorldBinary} from "../../src/sim/serialization";
import {fxFromInt,FX_HALF} from "../../src/sim/math/fixed";
import {computeSimStateHash64,enqueueCommand,getPlayerStock} from "../../src/sim/worldState";
import {navigableWater} from "../../src/sim/pathing/perimeter";
import type {PlayerCommand} from "../../src/sim/types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const specs=[
  {map:"river_valley",seed:19,x:29,y:49,gx:31,gy:48},
  {map:"twin_continents",seed:8,x:29,y:49,gx:30,gy:48},
  {map:"archipelago",seed:1,x:23,y:7,gx:25,gy:6},
] as const;
type Spec=typeof specs[number];
const safe={...specs[0],x:29,y:48};
function make(spec:Spec|typeof safe,version?:2){
 const lobby=defaultSkirmishLobbyConfig(registry,spec.seed);
 Object.assign(lobby,{mapTypeId:spec.map,mapSizeId:"tiny",startAge:2,endAge:2,wonders:false});
 // Legacy fixtures explicitly carry no new marker, even after B activation.
 delete lobby.navalBerthVersion;if(version)lobby.navalBerthVersion=version;
 delete lobby.gameplayRulesVersion;delete lobby.homeOrdersVersion; // Isolate historical v3/v4 naval rules.
 const game=createDawnRuntime(registry,spec.seed,2,{lobby}),{world,economy}=game,{entities:e,buildings:b,match:m}=world;
 const commands:PlayerCommand[]=[];
 const send=(c:PlayerCommand)=>{expect(enqueueCommand(world,c).ok).toBe(true);commands.push(c);};
 const step=(n=1)=>{for(let i=0;i<n;i++)stepDawnRuntime(game,"none");};
 const wait=(fn:()=>boolean,ticks=2000)=>{for(let i=0;i<ticks;i++){if(fn())return true;step();}return fn();};
 const dock=()=>Array.from({length:b.count},(_,i)=>i).find(i=>b.alive[i]&&b.owner[i]===0&&registry.buildings[b.typeIndex[i]!]!.id==="dockyard"&&b.tileX[i]===spec.x&&b.tileY[i]===spec.y);
 const ferry=()=>Array.from({length:e.count},(_,i)=>i).find(i=>e.alive[i]&&e.owner[i]===0&&registry.units[e.typeIndex[i]!]!.id==="log_ferry");
 const pos=(i:number)=>[e.posX[i]!,e.posY[i]!];
 const basin=(i:number)=>{
  const source=(e.posY[i]!>>16)*m.mapWidth+(e.posX[i]!>>16),n=m.tiles.length,w=m.mapWidth;
  const seen=new Set([source]),q=[source];
  for(let k=0;k<q.length;k++){
   const j=q[k]!,x=j%w;
   for(const a of [x>0?j-1:-1,x<w-1?j+1:-1,j>=w?j-w:-1,j<n-w?j+w:-1]){
    if(a<0||seen.has(a)||!navigableWater(world,a))continue;seen.add(a);q.push(a);
   }
  }return seen.size;
 };
 const stock=()=>Array.from({length:6},(_,r)=>getPlayerStock(world,0,r));
 const start=()=>{
  send({type:"build",tick:world.tick,playerId:0,entityIds:[0],buildingId:"dockyard",x:fxFromInt(spec.x),y:fxFromInt(spec.y)});
  expect(wait(()=>dock()!==undefined&&economy.buildingComplete[dock()!]===1)).toBe(true);
  send({type:"train",tick:world.tick,playerId:0,buildingSlot:dock()!,unitId:"log_ferry"});
  step();
 };
 const move=(i:number)=>{
  send({type:"move",tick:world.tick,playerId:0,entityIds:[i],x:fxFromInt(spec.gx)+FX_HALF,y:fxFromInt(spec.gy)+FX_HALF});
  step(400);
 };
 return {game,world,economy,e,commands,lobby,send,step,wait,dock,ferry,pos,basin,stock,start,move};
}
describe("Versioned naval launch berths on natural generated maps",()=>{
 it("activates version 2 only for brand-new defaults and preserves unmarked existing lobby rules",()=>{
  const fresh=defaultSkirmishLobbyConfig(registry,19);
  expect(fresh.navalBerthVersion).toBe(2);
  expect(lobbyConfigFromSetup(registry,undefined).navalBerthVersion).toBe(2);
  const old={...fresh};delete old.navalBerthVersion;
  expect(lobbyConfigFromSetup(registry,old).navalBerthVersion).toBeUndefined();
  expect(lobbyConfigFromSetup(registry,{navalBerthVersion:1}).navalBerthVersion).toBe(1);
  expect(lobbyConfigFromSetup(registry,fresh).navalBerthVersion).toBe(2);
 });
 it.each(specs)("escapes the real $map seed $seed pocket without changing paid dock or train cost",spec=>{
  const legacy=make(spec),fresh=make(spec,2);legacy.start();fresh.start();
  expect(legacy.stock()).toEqual(fresh.stock());expect(legacy.world.tick).toBe(fresh.world.tick);
  expect(legacy.wait(()=>legacy.ferry()!==undefined)).toBe(true);
  expect(fresh.wait(()=>fresh.ferry()!==undefined)).toBe(true);
  expect(legacy.world.tick).toBe(fresh.world.tick);
  const old=legacy.ferry()!,now=fresh.ferry()!;
  expect(old).toBe(now);expect(legacy.basin(old)).toBeLessThan(32);
  expect(fresh.basin(now)).toBeGreaterThanOrEqual(100);
  expect(fresh.basin(now)).toBeGreaterThanOrEqual(legacy.basin(old)*5);
  const before=legacy.pos(old);legacy.move(old);fresh.move(now);
  // One-cell natural examples cannot move at all on the legacy route.
  if(legacy.basin(old)===1)expect(legacy.pos(old)).toEqual(before);
  expect(fresh.basin(now)).toBeGreaterThanOrEqual(100);
  expect(legacy.stock()).toEqual(fresh.stock());
  expect(legacy.commands).toEqual(fresh.commands);
 });
 it("keeps an already navigable ordinary launch exactly identical",()=>{
  const legacy=make(safe),modern=make(safe,2);
  legacy.start();modern.start();
  expect(legacy.wait(()=>legacy.ferry()!==undefined)).toBe(true);
  expect(modern.wait(()=>modern.ferry()!==undefined)).toBe(true);
  expect(legacy.basin(legacy.ferry()!)).toBeGreaterThan(100);
  expect(legacy.pos(legacy.ferry()!)).toEqual(modern.pos(modern.ferry()!));
  legacy.move(legacy.ferry()!);modern.move(modern.ferry()!);
  expect(computeSimStateHash64(modern.world)).toBe(computeSimStateHash64(legacy.world));
 });
 it("restores a real pending paid ferry queue with old or marked new rule exactly",()=>{
  for(const version of [undefined,2] as const){
   const original=make(specs[0],version);
   original.start();original.step(80);
   const binary=saveWorldBinary(original.world),history=saveHistory(original.game);
   const restored=make(specs[0],version);
   restoreDawnGame(restored.game,binary,history);
   expect(getLobbyMatch(restored.world)?.config.navalBerthVersion).toBe(version);
   original.step(400);restored.step(400);
   expect(original.ferry()).toBe(restored.ferry());
   expect(restored.pos(restored.ferry()!)).toEqual(original.pos(original.ferry()!));
   expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(original.world));
  }
 });
 it("uses v4 only for marked naval sessions, while old v3 recordings reproduce their legacy berth",()=>{
  for(const version of [undefined,2] as const){
   const a=make(specs[0],version);a.start();expect(a.wait(()=>a.ferry()!==undefined)).toBe(true);a.move(a.ferry()!);
   const recording={header:{seed:a.world.seed,playerCount:2,mapTypeId:a.lobby.mapTypeId,mapSizeId:a.lobby.mapSizeId,
      popCap:a.lobby.populationCap,durationTicks:a.world.tick,mapLayoutVersion:2 as const,lobby:getLobbyMatch(a.world)!.config},
      commands:a.commands};
   const bytes=encodeReplay(recording);
   expect(new DataView(bytes).getUint16(4,true)).toBe(version===2?4:3);
   const decoded=decodeReplay(bytes);
   expect(decoded.header.lobby?.navalBerthVersion).toBe(version);
   expect(playReplay(registry,decoded).hash).toBe(computeSimStateHash64(a.world));
   if(version===2){
    const mislabeled=bytes.slice(0);new DataView(mislabeled).setUint16(4,3,true);
    expect(()=>decodeReplay(mislabeled)).toThrow(/naval berth/i);
   }
  }
  const lobby=defaultSkirmishLobbyConfig(registry,1);lobby.endAge=1;lobby.navalBerthVersion=2;delete lobby.gameplayRulesVersion;delete lobby.homeOrdersVersion;
  const bytes=encodeReplay({header:{seed:1,playerCount:2,mapTypeId:lobby.mapTypeId,mapSizeId:lobby.mapSizeId,popCap:lobby.populationCap,durationTicks:1,lobby},commands:[]});
  expect(new DataView(bytes).getUint16(4,true)).toBe(3);
  expect(decodeReplay(bytes).header.lobby?.navalBerthVersion).toBe(2);
 });
 it("opens fitted dock lantern only during an actual paid native boat queue",()=>{
  const a=make(safe,2),{world,economy}=a,cat=catalogFromRegistry(registry),layer=new BuildingActivityLayer();
  const camera=new THREE.OrthographicCamera(-12,12,12,-12,.1,100);camera.position.set(safe.x,18,safe.y+18);camera.lookAt(safe.x,0,safe.y);camera.updateMatrixWorld(true);
  const stepArt=(n=5)=>{for(let i=0;i<n;i++)layer.update(.05,camera)};
  const louvres=()=>{const m=layer.group.children.find(x=>x.name==="Building activity/box") as THREE.InstancedMesh;return Array.from(m.instanceMatrix.array.slice((m.count-4)*16,m.count*16));};
  const fog=new Uint8Array(world.match.mapWidth*world.match.mapHeight).fill(2);
  a.send({type:"build",tick:world.tick,playerId:0,entityIds:[0],buildingId:"dockyard",x:fxFromInt(safe.x),y:fxFromInt(safe.y)});
  expect(a.wait(()=>a.dock()!==undefined&&economy.buildingComplete[a.dock()!]===1)).toBe(true);
  const slot=a.dock()!,b=world.buildings;
  const observe=()=>{
   const signal=visibleBuildingActivity(world,0,fog);
   layer.observe({tick:world.tick,buildings:[{slot,typeIndex:b.typeIndex[slot]!,owner:0,ownerAge:2,tileX:b.tileX[slot]!,tileY:b.tileY[slot]!,hp:b.hp[slot]!,hpMax:b.hpMax[slot]!,flags:0,buildProgress:SCALE}],entities:[],resources:[],playerCivIndex:[0,1],buildingActivity:signal},cat);
   return signal;
  };
  try{const before=observe();expect([...before]).not.toContain(BuildingActivity.Training);stepArt();const idle=louvres(),stock=a.stock();
   a.send({type:"train",tick:world.tick,playerId:0,buildingSlot:slot,unitId:"log_ferry"});a.step();
   expect(a.stock()).not.toEqual(stock);const hash=computeSimStateHash64(world),bytes=saveWorldBinary(world);
   expect([...observe()]).toEqual(expect.arrayContaining([slot,BuildingActivity.Training,0]));stepArt();expect(louvres()).not.toEqual(idle);expect(layer.drawCalls()).toBeLessThanOrEqual(3);
   expect(computeSimStateHash64(world)).toBe(hash);expect(saveWorldBinary(world)).toEqual(bytes);
   expect(a.wait(()=>a.ferry()!==undefined)).toBe(true);expect([...observe()]).not.toContain(BuildingActivity.Training);stepArt(25);expect(louvres()).toEqual(idle);
   console.log("DOCK_NATIVE_LANTERN",JSON.stringify({slot,tick:world.tick,boat:a.ferry(),hash:hash.toString()}));
  }finally{layer.dispose()}
 });
});
