import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {compactLobby,defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {lobbyConfigFromSetup,usesHomeOrdersRules} from "../../src/sim/serialization/matchRules";
import {decodeReplay,encodeReplay} from "../../src/sim/serialization/replay";
import {DuelCapture} from "../../src/sim/serialization/duelTape";
import {chooseDuelArchive} from "../../src/ui/duelArchive";
import {encodeCommandBatch} from "../../src/sim/net/codec";
import {createDawnRuntime} from "../../src/sim/simWorker";
import {BuildingFlag,EntityFlag,computeSimStateHash64,deserializeSimWorld,enqueueCommand,serializeSimWorld} from "../../src/sim/worldState";
import {fortTarget,NavalOrder} from "../../src/sim/world/navalOrders";
import type {PlayerCommand} from "../../src/sim/types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
 name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function setup(marked:boolean){
 const lobby=compactLobby(defaultSkirmishLobbyConfig(registry,97531));
 lobby.mapSizeId="tiny";lobby.gameplayRulesVersion=2;
 if(marked)lobby.homeOrdersVersion=1;else delete lobby.homeOrdersVersion;
 return lobby;
}
const homeCommands:PlayerCommand[]=[
 {type:"autoGather",tick:0,playerId:0,buildingSlot:0,enabled:true},
 {type:"clearRally",tick:1,playerId:0,buildingSlot:0},
 {type:"releaseResidents",tick:2,playerId:0,buildingSlot:0},
 {type:"patrol",tick:3,playerId:0,entityIds:[0],x:1<<16,y:2<<16},
];
describe("separate home orders compatibility reader",()=>{
 it("activates only fresh solo default, not earlier saved v5 or legacy setup",()=>{
  const fresh=defaultSkirmishLobbyConfig(registry,13579);
  expect(fresh.gameplayRulesVersion).toBe(2);expect(fresh.homeOrdersVersion).toBe(1);
  const old=setup(false);expect(lobbyConfigFromSetup(registry,old).homeOrdersVersion).toBeUndefined();
  delete old.gameplayRulesVersion;const legacy=lobbyConfigFromSetup(registry,old);
  expect(legacy.gameplayRulesVersion).toBeUndefined();expect(legacy.homeOrdersVersion).toBeUndefined();
 });
 it("keeps earlier marked rules v5 and legacy bytes while v6 explicitly carries all new orders",()=>{
  const marked=setup(true),old=setup(false),header={seed:marked.seed,playerCount:2,mapTypeId:marked.mapTypeId,mapSizeId:marked.mapSizeId,popCap:marked.populationCap,durationTicks:5};
  const v5=encodeReplay({header:{...header,lobby:old},commands:[homeCommands[3]!]});
  expect(new DataView(v5).getUint16(4,true)).toBe(5);
  expect(decodeReplay(v5).commands).toEqual([homeCommands[3]]);
  expect(()=>encodeReplay({header:{...header,lobby:old},commands:homeCommands})).toThrow(/home orders/i);
  const bytes=encodeReplay({header:{...header,lobby:marked},commands:homeCommands});
  expect(new DataView(bytes).getUint16(4,true)).toBe(6);
  expect(decodeReplay(bytes).header.lobby?.homeOrdersVersion).toBe(1);
  expect(decodeReplay(bytes).commands).toEqual(homeCommands);
  const mislabeled=bytes.slice(0);new DataView(mislabeled).setUint16(4,5,true);
  expect(()=>decodeReplay(mislabeled)).toThrow(/home orders replay version/i);
  const invalid={...marked,gameplayRulesVersion:1 as const};
  expect(()=>lobbyConfigFromSetup(registry,invalid)).toThrow(/home orders version/i);
  expect(()=>encodeCommandBatch([homeCommands[0]!])).toThrow(/online protocol 1/);
  expect(()=>encodeCommandBatch([homeCommands[1]!])).toThrow(/online protocol 1/);
  expect(()=>encodeCommandBatch([homeCommands[2]!])).toThrow(/online protocol 1/);
 });
 it("selects capability v6 archive independently while refusing cross-capability continued capture",()=>{
  const marked=setup(true),old=setup(false);
  for(const lobby of [marked,old]){lobby.startAge=lobby.endAge=1;lobby.gameModeId="standard";lobby.tribute=lobby.diplomacy=false;}
  const older=new DuelCapture(old).serialize(4,"older")!,active=new DuelCapture(marked).serialize(4,"active")!;
  expect(new DataView(older.bytes).getUint16(4,true)).toBe(5);
  expect(new DataView(active.bytes).getUint16(4,true)).toBe(6);
  expect(chooseDuelArchive(undefined,[{tape:older,savedAt:1},{tape:active,savedAt:2}])).toBe(active);
  expect(DuelCapture.begin(old,4,active)).toBeUndefined();
  expect(DuelCapture.begin(marked,4,older)).toBeUndefined();
 });
 it("roundtrips exact Home flags, identity/HP/cargo, pending commands and rejects old capability readers",()=>{
  const marked=setup(true),rt=createDawnRuntime(registry,marked.seed,2,{lobby:marked}),world=rt.world;
  expect(usesHomeOrdersRules(world)).toBe(true);
  const home=Array.from({length:world.buildings.count},(_,i)=>i).find(i=>world.buildings.owner[i]===0&&registry.buildings[world.buildings.typeIndex[i]!]!.id==="home_base")!;
  const worker=Array.from({length:world.entities.count},(_,i)=>i).find(i=>world.entities.owner[i]===0&&registry.units[world.entities.typeIndex[i]!]!.id==="civilian")!;
  const e=world.entities,m=world.match;
  world.buildings.stateFlags[home]=world.buildings.stateFlags[home]!|BuildingFlag.AutoGather;
  e.alive[worker]=0;e.stateFlags[worker]=EntityFlag.Garrisoned|EntityFlag.HomeResident;
  e.orderType[worker]=NavalOrder.Embarked;e.orderTarget[worker]=fortTarget(home);e.hp[worker]=11;
  m.carryAmount[worker]=7;m.carryResource[worker]=1;m.populated[home]=1;
  for(const command of homeCommands.slice(0,3))expect(enqueueCommand(world,{...command,buildingSlot:home} as PlayerCommand).ok).toBe(true);
  const binary=serializeSimWorld(world),hash=computeSimStateHash64(world);
  const restored=createDawnRuntime(registry,marked.seed,2,{lobby:marked}).world;
  deserializeSimWorld(binary,restored,registry,true);
  expect(computeSimStateHash64(restored)).toBe(hash);
  expect(restored.entities.hp[worker]).toBe(11);expect(restored.match.carryAmount[worker]).toBe(7);
  expect(restored.entities.orderTarget[worker]).toBe(fortTarget(home));
  expect(restored.buildings.stateFlags[home]!&BuildingFlag.AutoGather).toBe(BuildingFlag.AutoGather);
  const old=createDawnRuntime(registry,marked.seed,2,{lobby:setup(false)}).world,oldHash=computeSimStateHash64(old);
  expect(()=>deserializeSimWorld(binary,old,registry)).toThrow(/home resident|auto-gather/i);
  expect(computeSimStateHash64(old)).toBe(oldHash);
  m.populated[home]=0;
  expect(()=>deserializeSimWorld(serializeSimWorld(world),restored,registry,true)).toThrow(/home resident count/i);
  expect(computeSimStateHash64(restored)).toBe(hash);
 });
 it("rejects malformed or out-of-lane home state before committing binary",()=>{
  const marked=setup(true),rt=createDawnRuntime(registry,marked.seed,2,{lobby:marked}),world=rt.world;
  const old=createDawnRuntime(registry,marked.seed,2,{lobby:setup(false)}).world,oldHash=computeSimStateHash64(old);
  expect(enqueueCommand(world,homeCommands[0]!).ok).toBe(true);
  expect(()=>deserializeSimWorld(serializeSimWorld(world),old,registry)).toThrow(/command queue/i);
  expect(computeSimStateHash64(old)).toBe(oldHash);
  const worker=Array.from({length:world.entities.count},(_,i)=>i).find(i=>world.entities.owner[i]===0&&world.entities.alive[i])!;
  world.entities.stateFlags[worker]=world.entities.stateFlags[worker]!|EntityFlag.HomeResident;
  expect(()=>deserializeSimWorld(serializeSimWorld(world),old,registry,true)).toThrow(/invalid home resident/i);
  expect(computeSimStateHash64(old)).toBe(oldHash);
 });
});
