/** Native deterministic initial-world setup for authored editor actors only.
 * Normal games never enter this path; the existing command and economy rules
 * remain unchanged. Authored buildings use native placement/completion. */
import type {EconomySession} from '../world/session';
import type {ScenarioFile} from './scenario';
import {actorFootprint,validateScenarioActors} from '../../scenarioActors';
import {completeBuilding,placeBuildingFoundation} from '../world/placement';
import {unitTypeIndex} from '../world/dataAccess';
import {hearthCiv,hearthUnitStats} from '../data/hearthBonuses';
import {FX_HALF,fxFromInt} from '../math/fixed';
import {EntityFlag,spawnEntity} from '../worldState';
import {Terrain} from '../world/tileMap';
import {refreshHutBlockers} from '../world/hutBlockers';

/** Reserve pre-authored geometry only while the normal initial workers/army
 * pick their legal opening squares. Never reserve a permanent gameplay cell
 * for a unit. The returned function restores the exact original values. */
export function reserveScenarioActors(session:EconomySession,scenario:ScenarioFile):{releaseBuildings:()=>void;releaseUnits:()=>void}{
 validateScenarioActors(session.registry,scenario);
 const buildings:Array<[number,number]>=[],units:Array<[number,number]>=[];
 for(const actor of scenario.actors??[]){const fp=actorFootprint(session.registry,actor);for(let y=actor.tileY;y<actor.tileY+fp.h;y++)for(let x=actor.tileX;x<actor.tileX+fp.w;x++){
  const i=y*session.map.width+x,old=session.map.occupied[i]!;if(old!==0)throw new Error('Authored actor overlaps an actual resource or terrain blocker.');
  (actor.kind==='building'?buildings:units).push([i,old]);session.map.occupied[i]=1;
 }}
 const release=(changes:Array<[number,number]>)=>{for(const [i,old] of changes)session.map.occupied[i]=old;};
 return {releaseBuildings:()=>release(buildings),releaseUnits:()=>release(units)};
}
export function applyScenarioActors(session:EconomySession,scenario:ScenarioFile,releaseUnits:()=>void=()=>{}):void{
 const actors=scenario.actors??[];if(!actors.length)return;
 const world=session.world,registry=session.registry;
 // Farms depend on a real completed granary. Keep all other authored order
 // stable, but finish those dependency buildings before dependent farms.
 const buildings=actors.filter(a=>a.kind==='building').sort((a,b)=>Number(b.id==='granary_silo')-Number(a.id==='granary_silo'));
 for(const actor of buildings){
  const result=placeBuildingFoundation(session,actor.playerId,actor.id,actor.tileX,actor.tileY,true);
  if(!result.ok||result.slot===undefined)throw new Error(`${actor.id}: ${result.reason??'native placement failed'}`);
  completeBuilding(session,result.slot);
 }
 refreshHutBlockers(world,registry);
 // Keep authored units reserved until all native settlement-hut geometry
 // has been selected; then restore their exact non-blocking tile bytes.
 releaseUnits();
 const opening=new Set<number>();for(let i=0;i<world.entities.count;i++)if(world.entities.alive[i])opening.add(Math.floor(world.entities.posY[i]!/65536)*session.map.width+Math.floor(world.entities.posX[i]!/65536));
 for(const actor of actors){if(actor.kind!=='unit')continue;
  const unit=registry.unitsById.get(actor.id),merc=registry.mercenariesById.get(actor.id),def=(unit??merc)!,key=actor.tileY*session.map.width+actor.tileX,terrain=session.map.tiles[key];
  if(opening.has(key)||session.map.occupied[key]||(def.armor_class==='naval_hull'&&terrain!==Terrain.Water)||(def.armor_class!=='naval_hull'&&def.armor_class!=='air_unit'&&(terrain===Terrain.Water||terrain===Terrain.Forest)))throw new Error(`${actor.id}: native opening square is occupied or unsuitable`);
  const player=actor.playerId;
  if(world.players.pop[player]!+def.pop>world.match.lobbyPopCap)throw new Error(`${actor.id}: scenario population limit reached`);
  const slot=spawnEntity(world,{owner:player,typeIndex:unit?unitTypeIndex(registry,actor.id):registry.units.length+registry.mercenaries.findIndex(m=>m.id===actor.id),kind:merc?1:0,x:fxFromInt(actor.tileX)+FX_HALF,y:fxFromInt(actor.tileY)+FX_HALF,facing:0,hp:unit?hearthUnitStats(registry,hearthCiv(world,player),unit).hp:merc!.hp});
  if(slot<0)throw new Error('Scenario unit capacity reached.');
  if(merc&&(merc.restealth_ooc_seconds!==undefined||merc.armor_class==='stealth_bio'))world.entities.stateFlags[slot]=world.entities.stateFlags[slot]!|EntityFlag.Stealthed;
  world.players.pop[player]=world.players.pop[player]!+def.pop;opening.add(key);
 }
}
