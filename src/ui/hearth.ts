import { ageBuildingPrerequisiteAge } from "../sim/data/agePrerequisite";
import type { DataRegistry } from "../sim/data/registry";
import type { InputResourceView, InputWorldView } from "../input/types";
import { QUEUE_SLOT_CAP } from "../sim/world/matchState";
import type { ProductionOrder } from "../sim/world/playerLedger";

export function hearthOwner(world?: InputWorldView, player = world?.playerId): number {
  return world?.endAge === 1 && player !== undefined ? world.playerCivs?.[player] ?? -1 : -1;
}

export function shownStat(value: number): string {
  return String(Math.round(value * 100) / 100);
}

type Payment = Partial<Record<"food"|"water"|"wood"|"stone"|"gold"|"copper",number>>;

export function costLine(cost:Payment, stock?:InputWorldView["stocks"]):string {
  const parts:string[]=[];
  for(const [key,value] of Object.entries(cost)) {
    const amount=(value??0)-(stock?.[key]??0);
    if(amount>0) parts.push(amount+" "+key);
  }
  return parts.join(" · ");
}

export function blocked(world:InputWorldView, slot:number|undefined, cost:Payment, pop=0, tech?:string):string {
  const workshop=slot===undefined ? undefined : world.report?.workshops[slot];
  if(workshop && !workshop.ready) return "Finish construction first";
  if(tech && world.report?.learned.includes(tech)) return "Already researched";
  if(tech && Object.values(world.report?.workshops??{}).some(w=>w.queue.some(q=>q.kind==="tech" && q.id===tech))) return "Research in progress";
  if(workshop && workshop.queue.length>=QUEUE_SLOT_CAP) return "Queue full";
  if(pop && world.pop+pop>world.popCap) return "Population limit reached · build a Dwelling";
  const missing=costLine(cost,world.stocks);
  return missing ? "Need "+missing : "";
}

export function ageRequirement(registry:DataRegistry, world:InputWorldView):string {
  const home=world.buildings.find(b=>b.owner===world.playerId && b.alive && b.typeId==="home_base");
  if(!home) return "Requires a Home Base";
  const next=registry.agesById.get(world.age+1);
  if(!next || world.age>=(world.endAge??18)) return "Final age";
  const prerequisiteAge=ageBuildingPrerequisiteAge(registry,world.age);
  const buildings=world.buildings.filter(b=>b.owner===world.playerId && b.alive &&
    world.report?.workshops[b.slot]?.ready!==false && registry.buildingsById.get(b.typeId)?.age===prerequisiteAge);
  if (buildings.length<next.req_buildings) return "Age "+prerequisiteAge+" buildings · "+buildings.length+" of "+next.req_buildings;
  if (world.report?.workshops[home.slot]?.queue.some(q=>q.kind==="age")) return "Age advancement in progress";
  return blocked(world,home.slot,next.cost);
}

export function orderName(registry:DataRegistry,order:ProductionOrder):string {
  if(order.kind==="tech") return registry.technologiesById.get(order.id)?.name??order.id;
  if(order.kind==="age") return registry.agesById.get(Number(order.id))?.name??"New age";
  return registry.unitsById.get(order.id)?.name??registry.mercenariesById.get(order.id)?.name??order.id;
}

const captions:Record<string,string>={
  dwelling:"Dwelling",supply_outpost:"Outpost",granary_silo:"Granary",timber_yard:"Timber yard",
  farm_plot:"Farm",war_camp:"War camp",sling_grounds:"Sling range",cartwright_pit:"Cartwright",
  palisade_wall:"Palisade",home_base:"Hearth",tech_a1_eco:"Flint harvest",tech_a1_util:"Clay vessels",
  tech_a1_mil:"Hard spikes",tech_timber_axes:"Logging axes",hero_a1:"Hero",spiked_ram_cart:"Ram cart",
  trail_scout:"Scout",hearth_shaman:"Shaman",rock_slinger:"Slinger","attack-move":"Advance",
};
export const shortName=(key:string,name:string)=>captions[key]??name;

const siteNames:Record<number,string>={
  1:"Riverbank",2:"Aquifer",3:"Stone outcrop",4:"Gold vein",5:"Copper vein",6:"Wild berries",
  7:"Woodland",8:"Farm",9:"Well",10:"Sheep",11:"Deer",12:"Fresh spring",13:"Deer",
};
export function siteName(site:InputResourceView):string {
  return siteNames[site.siteKind??0] ?? (site.resourceId[0]?.toUpperCase()??"")+site.resourceId.slice(1);
}
export function siteStock(site:InputResourceView):string {
  return (site.remaining>=1_000_000?"Abundant":site.remaining.toLocaleString("en-US"))+" "+site.resourceId;
}

export function clockText(tick:number):string {
  const s=Math.floor(tick/20);
  return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");
}
