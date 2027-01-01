import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {createDawnRuntime,restoreDawnGame,saveHistory,stepDawnRuntime} from "../../src/sim/simWorker";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {computeSimStateHash64,serializeSimWorld} from "../../src/sim/worldState";
import {saveWorldJson} from "../../src/sim/serialization/saveLoad";
import {duelFingerprint} from "../../src/sim/serialization/duelTape";

const names=["Primal Age","Age of Agriculture","Copper Age","Bronze Age","Roman Age","Medieval Age","Age of Discovery","Age of Revolutions","Industrial Age","World War I Age","World War II Age","Modern Age","Digital Age","AI Age","Quantum Age","Space Age","Interstellar Age","Singularity Age"];
const legacy=["Hearth Age","Flint Age","Smelt Age","Alloy Age","Banner Age","Bastion Age","Matchlock Age","Flintlock Age","Steam Age","Trench Age","Blitz Age","Jet Age","Silicon Age","Neural Age","Lattice Age","Orbital Age","Stellar Age","Singularity Age"];
const bundle=Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput;
const registry=DataRegistry.fromBundle(bundle);
const oldBundle=structuredClone(bundle);
const oldAges=oldBundle.ages as Array<{id:number;name:string}>;
for(const age of oldAges)age.name=legacy[age.id-1]!;
const oldRegistry=DataRegistry.fromBundle(oldBundle);
it("preserves numeric identifiers and every progression field with the approved display labels",()=>{
 expect(registry.ages.map(({id,name})=>({id,name}))).toEqual(names.map((name,i)=>({id:i+1,name})));
 expect(registry.ages.map(({name,...rules})=>rules)).toEqual(oldRegistry.ages.map(({name,...rules})=>rules));
});
it("uses this build's display names at runtime even when an existing PWA serves the old age catalogue",async()=>{
 const loaded=await DataRegistry.load(file=>oldBundle[file.slice(0,-5) as keyof DataBundleInput]);
 expect(loaded.ages.map(age=>age.name)).toEqual(names);
 expect(loaded.ages.map(({name,...rules})=>rules)).toEqual(oldRegistry.ages.map(({name,...rules})=>rules));
});
it.each([1,9,18])("native age %s state and save compatibility are independent of display names",age=>{
 const lobby=defaultSkirmishLobbyConfig(registry,13579);
 lobby.mapTypeId="great_plains";lobby.mapSizeId="tiny";lobby.startAge=age;lobby.endAge=18;lobby.gameModeId="deathmatch";
 const fresh=(data:DataRegistry)=>createDawnRuntime(data,lobby.seed,2,{lobby});
 const old=fresh(oldRegistry),current=fresh(registry);
 for(let i=0;i<20;i++){stepDawnRuntime(old,"none");stepDawnRuntime(current,"none");}
 const hash=computeSimStateHash64(old.world),bytes=serializeSimWorld(old.world);
 expect(computeSimStateHash64(current.world)).toBe(hash);
 expect(serializeSimWorld(current.world)).toEqual(bytes);
 expect(saveWorldJson(current.world)).toBe(saveWorldJson(old.world));
 expect(duelFingerprint(current.world)).toBe(duelFingerprint(old.world));
 const fromOld=fresh(registry);restoreDawnGame(fromOld,bytes,saveHistory(old));
 expect(computeSimStateHash64(fromOld.world)).toBe(hash);
 const rollback=fresh(oldRegistry);restoreDawnGame(rollback,serializeSimWorld(fromOld.world),saveHistory(fromOld));
 expect(computeSimStateHash64(rollback.world)).toBe(hash);
});
