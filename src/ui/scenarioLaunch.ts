/** The authored map, not the default skirmish, determines an editor launch. */
import type { DataRegistry } from "../sim/data/registry";
import { defaultSkirmishLobbyConfig,type SkirmishLobbyConfig } from "../sim/serialization/lobbySettings";
import { exportScenarioJson,generatedFromScenario,importScenarioJson,type ScenarioFile } from "../sim/serialization/scenario";
import {validateScenarioActors} from "../scenarioActors";
import {applyScenarioActors,reserveScenarioActors} from "../sim/serialization/scenarioSetup";
import {createEconomySession,applyStandardStart} from "../sim/world/session";
import {applyLobbyMatchSetup} from "../sim/serialization/matchRules";
import { openingWorkers } from "../sim/world/maps/approaches";
import { parseFootprint,startingCivilianCount } from "../sim/world/dataAccess";
import { Terrain,markOccupiedRect } from "../sim/world/tileMap";

export function readEditorScenario(registry:DataRegistry,text:string):ScenarioFile {
  const scenario=importScenarioJson(text);
  if(scenario.startAge!==undefined&&!registry.agesById.has(scenario.startAge))throw new Error("Unknown scenario starting age.");
  // Limit allocations and catch unplayable metadata even when an older
  // import parser accepted an empty or malformed file.
  const limit=Math.max(...registry.maps.sizes.map(s=>Math.max(s.width_tiles,s.height_tiles)));
  if(!Number.isInteger(scenario.width)||!Number.isInteger(scenario.height)||
      scenario.width<8||scenario.height<8||scenario.width>limit||scenario.height>limit)
    throw new Error("Scenario map dimensions are outside the supported range.");
  if(scenario.tiles.length!==scenario.width*scenario.height||scenario.elevation.length!==scenario.tiles.length)
    throw new Error("Scenario terrain and elevation do not match its dimensions.");
  if(!registry.maps.sizes.some(s=>s.id===scenario.sizeId)||!registry.maps.types.some(t=>t.id===scenario.typeId))
    throw new Error("Scenario map size or terrain type is unknown.");
  if(!Number.isInteger(scenario.seed)||scenario.seed<0||scenario.seed>0xffffffff)
    throw new Error("Scenario seed must be a whole number between 0 and 4294967295.");
  if(!Array.isArray(scenario.starts)||!Array.isArray(scenario.sites)||!Array.isArray(scenario.triggers))
    throw new Error("Scenario starts, resources and triggers must be lists.");
  if(scenario.starts.some(s=>!s||!Number.isInteger(s.playerId)||!Number.isInteger(s.tileX)||!Number.isInteger(s.tileY)))
    throw new Error("Scenario contains a malformed player starting location.");
  // A full dry reconstruction validates structural tile and site data, but
  // start positions remain editable until the player chooses Play.
  generatedFromScenario(scenario,registry);
  return scenario;
}

export function prepareScenarioLaunch(registry:DataRegistry,text:string,restart?:SkirmishLobbyConfig):{lobby:SkirmishLobbyConfig;scenarioJson:string} {
  const scenario=readEditorScenario(registry,text);
  const maxPlayers=registry.maps.sizes.find(s=>s.id===scenario.sizeId)!.max_players;
  const starts=scenario.starts.slice().sort((a,b)=>a.playerId-b.playerId);
  if(starts.length<2||starts.length>maxPlayers||starts.some((s,i)=>s.playerId!==i))
    throw new Error("Place consecutive Player 1–"+Math.min(maxPlayers,Math.max(2,starts.length))+" starting locations (at least two).");
  const home=registry.buildingsById.get("home_base");
  if(!home)throw new Error("Home Base definition is missing.");
  const fp=parseFootprint(home.footprint);
  const map=generatedFromScenario(scenario,registry).map;
  // Also tolerate the earlier generated-map reconstruction which did not
  // populate occupied cells for trees or edited resource deposits.
  for(let i=0;i<map.tiles.length;i++)if(map.tiles[i]===Terrain.Forest)map.occupied[i]=1;
  for(const s of scenario.sites)if(s.kind!=="aquifer")markOccupiedRect(map,s.tileX,s.tileY,1,1,1);
  for(const start of starts){
    const {tileX:x,tileY:y,playerId:p}=start;
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x+fp.w>=map.width||y+fp.h>map.height)
      throw new Error("Player "+(p+1)+" needs room for a Home Base inside the map.");
    for(let dy=0;dy<fp.h;dy++)for(let dx=0;dx<fp.w;dx++){
      const i=(y+dy)*map.width+x+dx;
      const t=map.tiles[i];
      if(t===Terrain.Water||t===Terrain.Ford||t===Terrain.Forest||map.occupied[i])
        throw new Error("Player "+(p+1)+" needs a clear dry Home Base location, away from other starts and resources.");
    }
    markOccupiedRect(map,x,y,fp.w,fp.h,1);
  }
  for(const start of starts){
    const c={x:start.tileX+(fp.w>>1),y:start.tileY+(fp.h>>1)};
    if(openingWorkers(map,c,startingCivilianCount(registry),scenario.typeId==="tournament"&&start.playerId%2===1).length<startingCivilianCount(registry))
      throw new Error("Player "+(start.playerId+1)+" needs accessible space around the Home Base for starting workers.");
  }
  const normalized={...scenario,starts};
  if(normalized.actors?.length)validateScenarioActors(registry,normalized);
  const lobby=defaultSkirmishLobbyConfig(registry,scenario.seed);
  lobby.crowdNavigationVersion=3;
  lobby.terrainTheme=scenario.terrainTheme??"auto_age";
  if(scenario.startAge!==undefined){
    lobby.startAge=scenario.startAge;
    lobby.endAge=Math.max(lobby.endAge,lobby.startAge);
  }
  // A queued restart reconstructs authored geometry but retains every
  // compatibility marker, including absence, across default activation
  // and rollback. A new editor launch still uses fresh-game defaults.
  if(restart){
    for(const key of ["mapLayoutVersion","navalBerthVersion","startingArmyRosterVersion","gameplayRulesVersion"] as const){
      const value=restart[key];
      if(value===undefined)delete lobby[key];
      else lobby[key]=value;
    }
    if(restart.homeOrdersVersion===undefined)delete lobby.homeOrdersVersion;
    else lobby.homeOrdersVersion=restart.homeOrdersVersion;
    if(scenario.terrainTheme===undefined){
      if(restart.terrainTheme===undefined)delete lobby.terrainTheme;
      else lobby.terrainTheme=restart.terrainTheme;
    }
    if(restart.crowdNavigationVersion===undefined)delete lobby.crowdNavigationVersion;
    else lobby.crowdNavigationVersion=restart.crowdNavigationVersion;
  }
  lobby.mapTypeId=scenario.typeId;
  lobby.mapSizeId=scenario.sizeId;
  lobby.slots=lobby.slots.map((slot,i)=>({...slot,occupied:i<starts.length,kind:i===0?"human":i<starts.length?"ai":"closed",team:i+1}));
  if(normalized.actors?.length){
    // Same native setup as the worker, on Play only: reject an illegal
    // special building or overlapping opening before leaving the editor.
    const generated=generatedFromScenario(normalized,registry);
    const session=createEconomySession({seed:lobby.seed,playerCount:starts.length,populationCap:lobby.populationCap,registry,generated,generateMap:false,applyStandardStart:false});
    const release=reserveScenarioActors(session,normalized);applyStandardStart(session,generated);applyLobbyMatchSetup(session,lobby);release.releaseBuildings();applyScenarioActors(session,normalized,release.releaseUnits);
  }
  return {lobby,scenarioJson:exportScenarioJson(normalized)};
}
