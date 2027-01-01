import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from '../../src/sim/data/registry';
import {defaultSkirmishLobbyConfig} from '../../src/sim/serialization/lobbySettings';
import {createDawnRuntime,serializeSnapshot} from '../../src/sim/simWorker';
import {computeSimStateHash64,serializeSimWorld} from '../../src/sim/worldState';
import {setPlayerStance} from '../../src/sim/serialization/matchRules';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
function runtime(locked=false,diplomacy=true){
 const lobby=defaultSkirmishLobbyConfig(registry,13579);lobby.mapTypeId='great_plains';lobby.mapSizeId='small';lobby.endAge=1;lobby.lockTeams=locked;lobby.diplomacy=diplomacy;
 Object.assign(lobby.slots[1]!,{team:1,stance:'Ally'});Object.assign(lobby.slots[2]!,{occupied:true,kind:'ai',team:2,stance:'Neutral'});Object.assign(lobby.slots[3]!,{occupied:true,kind:'ai',team:3,stance:'Enemy'});
 return createDawnRuntime(registry,lobby.seed,4,{lobby});
}
it('publishes the effective local relations without changing world bytes or hash',()=>{
 const rt=runtime();const bytes=new Uint8Array(serializeSimWorld(rt.world)),hash=computeSimStateHash64(rt.world);
 expect(serializeSnapshot(rt).hud.playerRelations).toEqual(['Ally','Ally','Neutral','Enemy']);
 expect(new Uint8Array(serializeSimWorld(rt.world))).toEqual(bytes);expect(computeSimStateHash64(rt.world)).toBe(hash);
 expect(setPlayerStance(rt.world,2,'Enemy')).toBe(true);
 expect(serializeSnapshot(rt).hud.playerRelations).toEqual(['Ally','Ally','Enemy','Enemy']);
});
it('uses authoritative locked-team and disabled-diplomacy behavior, not names or seat colours',()=>{
 expect(serializeSnapshot(runtime(true,false)).hud.playerRelations).toEqual(['Ally','Ally','Enemy','Enemy']);
 expect(serializeSnapshot(runtime(false,false)).hud.playerRelations).toEqual(['Ally','Enemy','Enemy','Enemy']);
});
