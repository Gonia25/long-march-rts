import { trainingFlags,trainingQuote } from '../sim/data/advances';
import { trainsHere } from '../sim/data/forts';
import { availableMercenaries } from '../sim/data/mercenaryRoster';
import type { DataRegistry } from '../sim/data/registry';
import { QUEUE_SLOT_CAP } from '../sim/world/matchState';
import type { InputWorldView } from './types';

/** Provisional local accounting for gestures issued before the next worker report.
 * It only influences ordering and estimates; never filters native commands. */
export interface TrainingProjection {
  report:NonNullable<InputWorldView["report"]>;
  stocks:Record<string,number>;
  queued:Map<number,number>;
}

export function productionBatch(registry:DataRegistry,world:InputWorldView,selected:readonly number[],unitId:string,projection?:TrainingProjection){
  const unit=registry.unitsById.get(unitId),merc=registry.mercenariesById.get(unitId);
  const buildings=new Map(world.buildings.filter(b=>b.alive&&b.owner===world.playerId).map(b=>[b.slot,b]));
  const candidates=[...new Set(selected)].filter(slot=>{
    const b=buildings.get(slot),w=world.report?.workshops[slot];
    if(!b||w?.ready===false||(w?.queue.length??0)>=QUEUE_SLOT_CAP)return false;
    return unit?trainsHere(registry,b.typeId,unit,world.age)&&!(world.sovereign&&unit.upgrade_line==='hero_warrior'):
      availableMercenaries(registry,b.typeId,world.age).some(m=>m.id===unitId);
  });
  const def=unit??merc;
  if(!def||!world.report)return {candidates,affordable:candidates.length,cost:{}};
  const civ=world.endAge===1?world.playerCivs?.[world.playerId]??-1:-1;
  const cost=trainingQuote(registry,civ,def,trainingFlags(world.report.learned)).cost;
  let affordable=world.pop+def.pop>world.popCap?0:candidates.length;
  for(const [id,value] of Object.entries(cost))if(value&&value>0)affordable=Math.min(affordable,Math.max(0,Math.floor(((projection?.stocks??world.stocks)[id]??0)/value)));
  return {candidates,affordable,cost};
}

export function fairProductionOrder(world:InputWorldView,slots:readonly number[],affordable:number,cursor:number,projection?:TrainingProjection){
  if(affordable>=slots.length||slots.length<2)return {order:[...slots],cursor};
  const order=slots.map((slot,i)=>({slot,i,queue:(world.report?.workshops[slot]?.queue.length??0)+(projection?.queued.get(slot)??0)}))
    .sort((a,b)=>a.queue-b.queue||(a.i-cursor+slots.length)%slots.length-(b.i-cursor+slots.length)%slots.length);
  const last=affordable>0?order[Math.min(affordable,order.length)-1]:undefined;
  return {order:order.map(a=>a.slot),cursor:last?(last.i+1)%slots.length:cursor};
}

/** Reserve only estimated admissions. All commands are still sent through
 * the ordinary native queue even if this provisional budget is exhausted. */
export function reserveProjectedTraining(world:InputWorldView,projection:TrainingProjection,order:readonly number[],affordable:number,cost:Readonly<Record<string,number|undefined>>):void {
  for(const slot of order){
    if(affordable<=0)break;
    const pending=projection.queued.get(slot)??0;
    if((world.report?.workshops[slot]?.queue.length??0)+pending>=QUEUE_SLOT_CAP)continue;
    for(const [id,value] of Object.entries(cost))if(value!==undefined&&value>0)projection.stocks[id]=Math.max(0,(projection.stocks[id]??0)-value);
    projection.queued.set(slot,pending+1);affordable--;
  }
}

export interface RefundTail {buildingSlot:number;expectedLength:number;id:string;kind:'unit'|'tech'}
export function refundableTails(registry:DataRegistry,world:InputWorldView,selected:readonly number[]):RefundTail[]{
  return [...new Set(selected)].flatMap(buildingSlot=>{
    const w=world.report?.workshops[buildingSlot],tail=w?.queue.at(-1);
    if(!w?.ready||!tail||tail.kind==='age'||!world.buildings.some(b=>b.slot===buildingSlot&&b.alive&&b.owner===world.playerId))return [];
    const def=tail.kind==='unit'?registry.unitsById.get(tail.id)??registry.mercenariesById.get(tail.id):registry.technologiesById.get(tail.id);
    // Old saved matches retain the Primal restriction; corrected matches
    // refund exact paid unit/technology tails, including mercenaries.
    return def&&(world.gameplayRulesVersion===2||('age' in def&&def.age===1))?[{buildingSlot,expectedLength:w.queue.length,id:tail.id,kind:tail.kind}]:[];
  });
}
