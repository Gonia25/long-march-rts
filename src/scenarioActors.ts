/** Scenario-only authoring data. The ordinary match command engine never reads it. */
import type {DataRegistry} from './sim/data/registry';
import type {ScenarioFile} from './sim/serialization/scenario';
import {parseFootprint,startingCivilianCount} from './sim/world/dataAccess';
import {Terrain} from './sim/world/tileMap';
export const MAX_AUTHORED_ACTORS=4096;
export interface ScenarioActor {kind:'unit'|'building';id:string;playerId:number;tileX:number;tileY:number;}
export function readScenarioActors(value:unknown,width:number,height:number):ScenarioActor[]|undefined{
 if(value===undefined)return undefined;
 if(!Array.isArray(value)||value.length>MAX_AUTHORED_ACTORS)throw new Error('Scenario actor list exceeds the supported limit.');
 const result:ScenarioActor[]=[];const seen=new Set<string>();
 for(const row of value){
  if(!row||(row.kind!=='unit'&&row.kind!=='building')||typeof row.id!=='string'||row.id.length<1||row.id.length>120||!Number.isInteger(row.playerId)||row.playerId<0||row.playerId>=8||!Number.isInteger(row.tileX)||!Number.isInteger(row.tileY)||row.tileX<0||row.tileY<0||row.tileX>=width||row.tileY>=height)throw new Error('Malformed scenario actor.');
  const key=row.tileY*width+row.tileX;if(seen.has(String(key)))throw new Error('Two scenario actors occupy the same tile.');seen.add(String(key));
  result.push({kind:row.kind,id:row.id,playerId:row.playerId,tileX:row.tileX,tileY:row.tileY});
 }
 return result;
}
export function actorFootprint(registry:DataRegistry,actor:ScenarioActor):{w:number;h:number}{return actor.kind==='building'?parseFootprint(registry.buildingsById.get(actor.id)?.footprint??'1x1'):{w:1,h:1};}
export function actorContains(registry:DataRegistry,actor:ScenarioActor,x:number,y:number):boolean{const {w,h}=actorFootprint(registry,actor);return x>=actor.tileX&&y>=actor.tileY&&x<actor.tileX+w&&y<actor.tileY+h;}
function intersects(a:ScenarioActor,af:{w:number;h:number},b:ScenarioActor,bf:{w:number;h:number}):boolean{return a.tileX<b.tileX+bf.w&&a.tileX+af.w>b.tileX&&a.tileY<b.tileY+bf.h&&a.tileY+af.h>b.tileY;}
/** Immediate editor geometry validation, repeated against the actual native
 * initial world at Play. No stock cost: these are pre-placed scenario assets. */
export function checkScenarioActor(registry:DataRegistry,scenario:ScenarioFile,actor:ScenarioActor,other:readonly ScenarioActor[]=scenario.actors??[]):string|undefined{
 const age=scenario.startAge??registry.ages[0]?.id??1;
 const def=actor.kind==='unit'?(registry.unitsById.get(actor.id)??registry.mercenariesById.get(actor.id)):registry.buildingsById.get(actor.id);
 if(!def)return 'That actor is not in the native game roster.';
 if(!scenario.starts.some(s=>s.playerId===actor.playerId))return 'Place this player’s starting location first.';
 const earliest='unlock_age' in def?def.unlock_age:def.age;
 if(earliest>age)return 'Choose a later starting age for this actor.';
 if('obsolete_age' in def&&def.obsolete_age<=age)return 'This mercenary is obsolete at the chosen starting age.';
 const fp=actorFootprint(registry,actor),{tileX:x,tileY:y}=actor;
 if(x<0||y<0||x+fp.w>scenario.width||y+fp.h>scenario.height)return 'The footprint extends outside the map.';
 const home=parseFootprint(registry.buildingsById.get('home_base')!.footprint);
 if(scenario.starts.some(s=>intersects(actor,fp,{kind:'building',id:'home_base',...s},home)))return 'Keep the Home Base footprint clear.';
 if(other.some(a=>intersects(actor,fp,a,actorFootprint(registry,a))))return 'Another authored actor occupies this footprint.';
 const same=other.filter(a=>a.playerId===actor.playerId&&a.kind===actor.kind&&a.id===actor.id).length;
 if(actor.kind==='unit'){
  const unit=(registry.unitsById.get(actor.id)??registry.mercenariesById.get(actor.id))!;const already=unit.id==='civilian'?startingCivilianCount(registry):0;
  if(unit.hard_cap>0&&same+already>=unit.hard_cap)return 'This player has reached this unit’s native limit.';
  const existingPop=other.filter(a=>a.kind==='unit'&&a.playerId===actor.playerId).reduce((sum,a)=>sum+((registry.unitsById.get(a.id)??registry.mercenariesById.get(a.id))?.pop??0),0)+startingCivilianCount(registry)*(registry.unitsById.get('civilian')?.pop??1);
  if(existingPop+unit.pop>registry.modes.population_per_player_default)return 'This player has reached the scenario population limit.';
 }else{
  const building=registry.buildingsById.get(actor.id)!;const already=building.id==='home_base'?1:0;
  if(building.max_per_player>0&&same+already>=building.max_per_player)return 'This player has reached this building’s native limit.';
 }
 let water=false,land=false;
 for(let dy=0;dy<fp.h;dy++)for(let dx=0;dx<fp.w;dx++){
  const tx=x+dx,ty=y+dy,t=scenario.tiles[ty*scenario.width+tx];
  if(t===Terrain.Forest)return 'Clear the forest before placing an actor.';
  if(scenario.sites.some(s=>s.kind!=='aquifer'&&s.tileX===tx&&s.tileY===ty))return 'A resource occupies this footprint.';
  if(t===Terrain.Water)water=true;else if(t!==Terrain.Ford)land=true;
  if(actor.kind==='building'&&actor.id!=='dockyard'&&(t===Terrain.Water||t===Terrain.Ford))return 'This building needs dry land.';
 }
 if(actor.kind==='building'&&actor.id==='dockyard'&&(!land||!water))return 'A dockyard must straddle the shore.';
 if(actor.kind==='building'&&actor.id==='water_well'&&!scenario.sites.some(s=>s.kind==='aquifer'&&s.tileX>=x&&s.tileY>=y&&s.tileX<x+fp.w&&s.tileY<y+fp.h))return 'A well needs an aquifer underneath.';
 if(actor.kind==='unit'){
  const unit=(registry.unitsById.get(actor.id)??registry.mercenariesById.get(actor.id))!;
  if(unit.armor_class==='naval_hull'&&!water)return 'Naval units need water.';
  if(unit.armor_class!=='naval_hull'&&unit.armor_class!=='air_unit'&&water)return 'Ground units need walkable land.';
 }
 return undefined;
}
export function validateScenarioActors(registry:DataRegistry,scenario:ScenarioFile):void{
 const actors=scenario.actors??[];if(actors.length>MAX_AUTHORED_ACTORS)throw new Error('Scenario actor limit reached.');
 const accepted:ScenarioActor[]=[];
 for(const actor of actors){const reason=checkScenarioActor(registry,scenario,actor,accepted);if(reason)throw new Error(`${actor.id}: ${reason}`);accepted.push(actor);}
}
