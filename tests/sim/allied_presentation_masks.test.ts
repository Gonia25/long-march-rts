import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,serializeSnapshot} from "../../src/sim/simWorker";
import {setPlayerStance} from "../../src/sim/serialization/matchRules";
import {computeSimStateHash64} from "../../src/sim/worldState";
import {encodeLmr1Snapshot} from "../../src/sim/serialization/renderSnapshot";
import {decodeRenderSnapshot} from "../../src/render/snapshot";
import {applyFogToSnapshot,interpolateSnapshots} from "../../src/render/visibleSnapshot";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
it.each([false,true])("snapshot support masks mirror actual mutable or locked relations without changing world/binary, locked=%s",lockTeams=>{
 const lobby=defaultSkirmishLobbyConfig(registry,13579);lobby.mapTypeId="great_plains";lobby.mapSizeId="small";lobby.lockTeams=lockTeams;
 for(let i=0;i<4;i++){const slot=lobby.slots[i]!;slot.occupied=true;slot.kind=i?"ai":"human";slot.team=i<2?1:i;slot.stance=i<2?"Ally":i===2?"Neutral":"Enemy";}
 if(lockTeams)lobby.slots[1]!.stance="Enemy";
 const rt=createDawnRuntime(registry,lobby.seed,4,{lobby});
 const w=rt.world;
 const hash=computeSimStateHash64(w),bytes=encodeLmr1Snapshot(w,0);
 const packet=serializeSnapshot(rt);
 expect(packet.friendlySupportMasks).toEqual([3,3,4,8]);
 expect(packet.snapshot).toEqual(bytes);expect(computeSimStateHash64(w)).toBe(hash);
 const snapshot=decodeRenderSnapshot(packet.snapshot);snapshot.friendlySupportMasks=packet.friendlySupportMasks;
 const visible=applyFogToSnapshot(snapshot,undefined,rt.mapWidth,0);
 expect(interpolateSnapshots(visible,visible,.5).friendlySupportMasks).toEqual([3,3,4,8]);
 if(!lockTeams){expect(setPlayerStance(w,1,"Neutral")).toBe(true);expect(serializeSnapshot(rt).friendlySupportMasks).toEqual([1,2,4,8]);}
 w.players.defeated[1]=1;expect(serializeSnapshot(rt).friendlySupportMasks).toEqual([1,2,4,8]);
});
