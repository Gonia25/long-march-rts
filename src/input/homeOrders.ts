import type {DataRegistry} from "../sim/data/registry";
import {trainsHere} from "../sim/data/forts";
import {availableMercenaries} from "../sim/data/mercenaryRoster";
import type {BuildingReport} from "../sim/world/playerLedger";
import type {InputWorldView} from "./types";

interface HomeOrderProducer {slot:number;typeId:string;report:BuildingReport}

/** Home orders are supported only in explicit marked solo matches. Report
 * data is authoritative; never invent a toggle or an unstationed resident. */
export function homeOrderSelection(registry:DataRegistry,world:InputWorldView,selected:readonly number[]){
  const producers:HomeOrderProducer[]=[];
  if(world.gameplayRulesVersion!==2||!world.homeOrdersAvailable||!world.report)return {producers,clearSlots:[] as number[],home:undefined as HomeOrderProducer|undefined};
  const ids=new Set(selected),trainable=new Map<string,boolean>();
  for(const b of world.buildings){
    if(!ids.has(b.slot)||!b.alive||b.owner!==world.playerId)continue;
    const report=world.report.workshops[b.slot];
    if(!report?.ready)continue;
    let canTrain=trainable.get(b.typeId);
    if(canTrain===undefined){canTrain=registry.units.some(u=>trainsHere(registry,b.typeId,u,world.age))||availableMercenaries(registry,b.typeId,world.age).length>0;trainable.set(b.typeId,canTrain);}
    if(!canTrain)continue;
    producers.push({slot:b.slot,typeId:b.typeId,report});
  }
  // One explicit Home Base for stationing/toggle. Clear Rally may apply
  // to a whole selection, just like setting an ordinary group rally.
  const home=ids.size===1?producers.find(b=>b.typeId==="home_base"&&b.report.autoGather!==undefined):undefined;
  const rallied=new Set(producers.filter(b=>!!b.report.rally).map(b=>b.slot));
  const clearSlots=[...ids].filter(slot=>rallied.has(slot));
  return {producers,clearSlots,home};
}

export function residentReleaseMessage(released:number,remaining:number):string {
  const part=(n:number)=>n+" civilian"+(n===1?"":"s");
  const housed=(n:number)=>part(n)+(n===1?" remains housed":" remain housed");
  if(released>0)return "Released "+part(released)+(remaining>0?" · "+housed(remaining)+"; move workers clear and retry":"");
  return remaining>0?"No free exit or unit space · "+housed(remaining):"No civilians stationed";
}
