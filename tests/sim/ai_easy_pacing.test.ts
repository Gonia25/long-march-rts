import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from '../../src/sim/data/registry';
import {createHeadlessMatch,spawnFriendlyUnit,completeBuildingNearHome} from '../../src/sim/ai/headlessSim';
import {defaultSkirmishLobbyConfig} from '../../src/sim/serialization/lobbySettings';
import {bindLobbyMatch} from '../../src/sim/serialization/matchRules';
import {perceiveWorld} from '../../src/sim/ai/perception';
import {paceEasyLateStart} from '../../src/sim/ai/easyPacing';
import type {DirectorContext} from '../../src/sim/ai/types';
import {fxFromInt} from '../../src/sim/math/fixed';
import {enqueueTrain} from '../../src/sim/systems/production';
import {syncSessionQueuesToMatch} from '../../src/sim/world/session';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(n=>[n.slice(0,-5),JSON.parse(readFileSync('data/'+n,'utf8'))])) as unknown as DataBundleInput);
it('Easy late start suppresses distant raids, permits local defense and civilian training, and caps ordinary paid military recruitment',()=>{
 const m=createHeadlessMatch(registry,91),{world,runtime}=m;
 const lobby=defaultSkirmishLobbyConfig(registry,91);lobby.gameplayRulesVersion=2;lobby.startAge=8;lobby.endAge=18;lobby.mapTypeId='river_valley';bindLobbyMatch(world,lobby);world.players.age[0]=8;
 const home=perceiveWorld(world,0).ownBuildings.find(b=>registry.buildings[world.buildings.typeIndex[b]!]!.id==='home_base')!;
 const x=world.buildings.tileX[home]!, y=world.buildings.tileY[home]!;
 const camp=completeBuildingNearHome(m,'war_camp',x+5,y);
 const army=Array.from({length:3},(_,i)=>spawnFriendlyUnit(m,'clubman',x+5,y+i+2));
 const ctx:DirectorContext={world,runtime,perception:perceiveWorld(world,0),playerId:0,difficulty:'easy',commands:[
  {type:'train',tick:0,playerId:0,buildingSlot:camp,unitId:'clubman'},
  {type:'train',tick:0,playerId:0,buildingSlot:home,unitId:'civilian'},
  {type:'attackMove',tick:0,playerId:0,entityIds:army,x:fxFromInt(x+35),y:fxFromInt(y)},
  {type:'attackMove',tick:0,playerId:0,entityIds:army,x:fxFromInt(x+5),y:fxFromInt(y)},
 ]};
 const original=structuredClone(ctx.commands);paceEasyLateStart(ctx);expect(ctx.commands).toEqual([original[1],original[3]]);
 ctx.commands=structuredClone(original);ctx.difficulty='normal';paceEasyLateStart(ctx);expect(ctx.commands).toEqual(original);
 ctx.difficulty='hard';paceEasyLateStart(ctx);expect(ctx.commands).toEqual(original);
 ctx.difficulty='easy';delete lobby.homeOrdersVersion;for(const version of [undefined,1] as const){if(version===undefined)delete lobby.gameplayRulesVersion;else lobby.gameplayRulesVersion=version;bindLobbyMatch(world,lobby);ctx.commands=structuredClone(original);paceEasyLateStart(ctx);expect(ctx.commands).toEqual(original);}
 lobby.gameplayRulesVersion=2;bindLobbyMatch(world,lobby);world.match.mapTypeId='inland_sea';ctx.commands=structuredClone(original);paceEasyLateStart(ctx);expect(ctx.commands).toEqual([original[1],original[3]]);
 for(const map of ['large_islands','archipelago','twin_continents']){world.match.mapTypeId=map;ctx.commands=structuredClone(original);paceEasyLateStart(ctx);expect(ctx.commands).toEqual(original);}
});

it('counts a paid pending recruit toward Easy opening limit without changing its cost or stock',()=>{
 const m=createHeadlessMatch(registry,91),{world,runtime}=m;
 const lobby=defaultSkirmishLobbyConfig(registry,91);lobby.gameplayRulesVersion=2;lobby.startAge=8;lobby.endAge=18;bindLobbyMatch(world,lobby);world.players.age[0]=8;
 const home=perceiveWorld(world,0).ownBuildings.find(b=>registry.buildings[world.buildings.typeIndex[b]!]!.id==='home_base')!;
 const x=world.buildings.tileX[home]!, y=world.buildings.tileY[home]!;
 const camp=completeBuildingNearHome(m,'war_camp',x+5,y);
 spawnFriendlyUnit(m,'clubman',x+5,y+2);
 expect(enqueueTrain(m.dawn.economy,0,camp,'clubman').ok).toBe(true);syncSessionQueuesToMatch(m.dawn.economy);
 const ctx:DirectorContext={world,runtime,perception:perceiveWorld(world,0),playerId:0,difficulty:'easy',commands:[{type:'train',tick:0,playerId:0,buildingSlot:camp,unitId:'clubman'}]};
 paceEasyLateStart(ctx);expect(ctx.commands).toEqual([]);expect(world.buildings.queueCount[camp]).toBe(1);
});
it('Easy checks paid military queues infrequently and does not trickle an entire force into remote raids',()=>{
 const m=createHeadlessMatch(registry,91),{world,runtime}=m;
 const lobby=defaultSkirmishLobbyConfig(registry,91);lobby.gameplayRulesVersion=2;lobby.startAge=8;lobby.endAge=18;bindLobbyMatch(world,lobby);world.players.age[0]=8;
 const home=perceiveWorld(world,0).ownBuildings.find(b=>registry.buildings[world.buildings.typeIndex[b]!]!.id==='home_base')!;
 const x=world.buildings.tileX[home]!, y=world.buildings.tileY[home]!;
 const camp=completeBuildingNearHome(m,'war_camp',x+5,y);
 const army=[spawnFriendlyUnit(m,'clubman',x+5,y+2)];
 const train={type:'train' as const,tick:0,playerId:0,buildingSlot:camp,unitId:'clubman'};
 const ctx:DirectorContext={world,runtime,perception:perceiveWorld(world,0),playerId:0,difficulty:'easy',commands:[train]};
 world.tick=31*20;paceEasyLateStart(ctx);expect(ctx.commands).toEqual([]);
 world.tick=30*20;ctx.commands=[train];paceEasyLateStart(ctx);expect(ctx.commands).toEqual([train]);
 for(let i=0;i<4;i++)army.push(spawnFriendlyUnit(m,'clubman',x+5+i,y+3));
 ctx.perception=perceiveWorld(world,0);world.tick=400*20;
 const remote={type:'attackMove' as const,tick:world.tick,playerId:0,entityIds:army,x:fxFromInt(x+35),y:fxFromInt(y)};
 ctx.commands=[remote];paceEasyLateStart(ctx);expect(ctx.commands).toEqual([{...remote,entityIds:army.slice(0,2)}]);
 for(const id of army.slice(0,2)){world.entities.orderType[id]=3;world.entities.orderX[id]=remote.x;world.entities.orderY[id]=remote.y;}
 ctx.commands=[{...remote,entityIds:army.slice(2)}];paceEasyLateStart(ctx);expect(ctx.commands).toEqual([]);
 const local={...remote,x:fxFromInt(x+5)};ctx.commands=[local];paceEasyLateStart(ctx);expect(ctx.commands).toEqual([local]);
});
