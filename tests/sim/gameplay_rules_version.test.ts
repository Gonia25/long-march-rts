import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {getLobbyMatch,lobbyConfigFromSetup,usesCorrectedGameplayRules} from "../../src/sim/serialization/matchRules";
import {decodeReplay,encodeReplay,playReplay} from "../../src/sim/serialization/replay";
import {createDawnRuntime,restoreDawnGame,saveHistory,stepDawnRuntime} from "../../src/sim/simWorker";
import {computeSimStateHash64,serializeSimWorld} from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
 name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);

describe("gameplay rule compatibility lane",()=>{
 it("selects only explicit corrected marker and preserves it with saved lobby and replay",()=>{
  for(const marker of [undefined,1,2] as const){
   const lobby=defaultSkirmishLobbyConfig(registry,13579);
   lobby.mapSizeId="tiny";lobby.endAge=1;delete lobby.homeOrdersVersion;
   if(marker===undefined)delete lobby.gameplayRulesVersion;else lobby.gameplayRulesVersion=marker;
   const source=createDawnRuntime(registry,lobby.seed,2,{lobby});
   expect(usesCorrectedGameplayRules(source.world)).toBe(marker===2);
   for(let i=0;i<5;i++)stepDawnRuntime(source,"none");
   const restored=createDawnRuntime(registry,lobby.seed,2,{lobby:JSON.parse(JSON.stringify(getLobbyMatch(source.world)!.config))});
   restoreDawnGame(restored,serializeSimWorld(source.world),saveHistory(source));
   expect(usesCorrectedGameplayRules(restored.world)).toBe(marker===2);
   expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(source.world));
   const binary=encodeReplay({header:{seed:lobby.seed,playerCount:2,mapTypeId:lobby.mapTypeId,mapSizeId:lobby.mapSizeId,popCap:lobby.populationCap,durationTicks:5,lobby},commands:[]});
   expect(new DataView(binary).getUint16(4,true)).toBe(marker===2?5:3);
   const replay=decodeReplay(binary);
   expect(replay.header.lobby?.gameplayRulesVersion).toBe(marker);
   expect(playReplay(registry,replay).hash).toBe(computeSimStateHash64(source.world));
   if(marker===2){
    const mislabeled=binary.slice(0);new DataView(mislabeled).setUint16(4,3,true);
    expect(()=>decodeReplay(mislabeled)).toThrow(/gameplay rules replay version/i);
   }else{
    const mislabeled=binary.slice(0);new DataView(mislabeled).setUint16(4,5,true);
    expect(()=>decodeReplay(mislabeled)).toThrow(/missing versioned gameplay rules/i);
   }
  }
 });
 it("activates only fresh defaults, not previously saved unmarked settings",()=>{
  const lobby=defaultSkirmishLobbyConfig(registry,13579);
  expect(lobby.gameplayRulesVersion).toBe(2);
  delete lobby.gameplayRulesVersion;delete lobby.homeOrdersVersion;
  expect(lobbyConfigFromSetup(registry,lobby).gameplayRulesVersion).toBeUndefined();
 });
 it("rejects unknown markers instead of treating future rules as legacy",()=>{
  expect(()=>lobbyConfigFromSetup(registry,{gameplayRulesVersion:3 as 2})).toThrow(/unsupported gameplay rules version/i);
 });
});
