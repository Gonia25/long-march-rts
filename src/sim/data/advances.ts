import { hearthTraining } from "./hearthBonuses";
import type { DataRegistry } from "./registry";
import type { BuildingDef, UnitDef, MercenaryDef, ResourceCost } from "./schema";
import { SIM_TICK_HZ } from "../world/clock";
import { fxFromInt } from "../math/fixed";
import type { ContentCombatStats } from "../pathing/rules";

// Numbers live in technologies.json. Resolve percentages in authored order
// once per registry. Flat bonuses (range, HP/s, radius) use the named value.
const catalogues=new WeakMap<DataRegistry,Map<string,number[]>>();
export function value(registry:DataRegistry, id:string, index=0):number{
  let cache=catalogues.get(registry);
  if(!cache)catalogues.set(registry,cache=new Map());
  let numbers=cache.get(id);
  if(!numbers){
    const effect=registry.technologiesById.get(id)?.effect??"";
    numbers=Array.from(effect.matchAll(/[+-]\d+(?:\.\d+)?/g),m=>Number(m[0]));
    cache.set(id,numbers);
  }
  return numbers[index]??0;
}

type Learned = ReadonlySet<string> | readonly string[] | undefined;
function has(known:Learned,key:string):boolean{
  return !!known && ("has" in known ? known.has(key) : known.includes(key));
}
const trainingRules=["tech_a4_util","tech_a7_eco","tech_a16_eco","tech_a17_util","tech_crucible_keen_watch"];
export function trainingFlags(known:Learned):number{
  let mask=0;
  for(let i=0;i<trainingRules.length;i++)if(has(known,trainingRules[i]!))mask|=1<<i;
  return mask;
}

// Store only the applicable modifiers. That preserves the paid amount if a
// discount arrives while a unit is training, including after save/restore.
export function trainingQuote(registry:DataRegistry,civ:number,troop:UnitDef|MercenaryDef,flags:number):{cost:Pick<ResourceCost,keyof ResourceCost>;ticks:number;applied:number};
export function trainingQuote(registry:DataRegistry,civ:number,troop:UnitDef|MercenaryDef,flags:number,durationOnly:true):number;
export function trainingQuote(registry:DataRegistry, civ:number, troop:UnitDef|MercenaryDef, flags:number,durationOnly=false) {
  const merc="unlock_age" in troop;
  const base=merc?{cost:troop.cost,ticks:Math.round(troop.train_time_s*SIM_TICK_HZ)}:hearthTraining(registry,civ,troop);
  let applied=0,time=0,discount=0,water=0;
  if(merc && flags&1){
    applied|=1;
    time+=value(registry,"tech_a4_util");
    water=value(registry,"tech_a4_util",1);
  }
  if(!merc && troop.upgrade_line==="ranged_artillery" && flags&2){
    applied|=2;
    discount+=value(registry,"tech_a7_eco",1);
  }
  if(!merc && troop.age===16 && flags&4){
    applied|=4;
    discount+=value(registry,"tech_a16_eco",1);
  }
  if(flags&8){
    applied|=8;
    time+=value(registry,"tech_a17_util");
  }
  if(troop.id==="scout_hound" && flags&16){
    applied|=16;
    time+=value(registry,"tech_crucible_keen_watch",1);
  }
  const ticks=Math.max(1,Math.round(base.ticks*(100+time)/100));
  // HUD duration is the exact paid-flag quote, not an independent training
  // formula. It never needs the copied, discounted resource-cost object.
  if(durationOnly)return ticks;
  const cost={...base.cost};
  for(const key of Object.keys(cost) as (keyof ResourceCost)[]){
    cost[key]=Math.round(cost[key]*(100+discount+(key==="water"?water:0))/100);
  }
  return {cost,ticks,applied};
}
export function trainingDurationTicks(registry:DataRegistry,civ:number,troop:UnitDef|MercenaryDef,flags:number):number {
  return trainingQuote(registry,civ,troop,flags,true);
}

export function constructionSeconds(registry:DataRegistry,known:Learned,id:string,base:number){
  const change=(id==="armor_foundry" || id==="airfield") && has(known,"tech_a10_eco") ? value(registry,"tech_a10_eco") : 0;
  const work=has(known,"tech_a18_eco") ? value(registry,"tech_a18_eco") : 0;
  return base*(100+change)/(100+work);
}

export function unitHealthPct(registry:DataRegistry,known:Learned,u:UnitDef):number {
  const bonus=(k:string)=>has(known,k)?value(registry,k):0;
  let hp=0;
  if(u.id==="copper_war_cart")hp+=bonus("tech_a3_mil");
  if(u.upgrade_line==="pierce_anti_armor_inf")hp+=bonus("tech_a4_mil");
  if(u.armor_class==="cavalry")hp+=bonus("tech_a6_mil");
  if(isWarship(u))hp+=bonus("tech_a7_util");
  if(u.armor_class==="heavy_armor")hp+=bonus("tech_a12_mil");
  if(u.id==="singularity_avatar")hp+=bonus("tech_a18_mil");
  return hp;
}

export function buildingHealthPct(registry:DataRegistry,known:Learned,def:BuildingDef):number {
  const bonus=(k:string)=>has(known,k)?value(registry,k):0;
  let hp=0;
  if(def.id==="watchtower" || def.category==="wall" || def.id.endsWith("_wall"))hp+=bonus("tech_a2_util");
  if(def.armor_class==="fortification")hp+=bonus("tech_a9_util");
  if(def.id==="power_plant")hp+=bonus("tech_a15_util");
  if(def.category==="wonder" || def.id==="home_base")hp+=bonus("tech_a18_util");
  return hp;
}

function isWarship(u:UnitDef){
  return u.armor_class==="naval_hull" && u.upgrade_line!=="naval_transport" && u.upgrade_line!=="naval_eco";
}
export function isTank(u:UnitDef){
  return u.id.endsWith("_tank") || u.id==="hover_dreadnought";
}
export function isInfantry(u:UnitDef){
  return u.upgrade_line==="shock_infantry" || u.upgrade_line==="pierce_anti_armor_inf" ||
    u.upgrade_line==="archer_gun_line" || u.upgrade_line==="anti_air_infantry";
}

// Precompute once per completed research, never mutate a shared stat block.
export function advancedStats(registry:DataRegistry,known:Learned,base:ContentCombatStats):ContentCombatStats{
  const bonus=(k:string)=>has(known,k)?value(registry,k):0;
  const u=registry.unitsById.get(base.id);
  const b=registry.buildingsById.get(base.id);
  const detector=base.detectionFx>0 || base.id.endsWith("tower");
  const detectionFx=base.detectionFx+(detector?fxFromInt(bonus("tech_a13_util")):0);
  if(b){
    const tower=b.id==="watchtower" || b.id==="citadel_fort";
    const buildingAttack=Math.round(base.buildingAttack*(100+(tower?bonus("tech_a6_util"):0))/100);
    return {...base,buildingAttack,detectionFx,hp:Math.round(base.hp*(100+buildingHealthPct(registry,known,b))/100)};
  }
  if(!u)return base;
  const archer=u.damage_class==="ranged_arrow" && u.id!=="rock_slinger" && (u.upgrade_line==="archer_gun_line" || u.id==="horse_archer");
  const gun=u.upgrade_line==="archer_gun_line" && u.damage_class==="ballistic";
  const aa=u.damage_class==="anti_air"?bonus("tech_a10_flak")+bonus("tech_a12_util"):0;
  let speed=0,attack=aa,rate=0;
  let range=base.rangeFx;
  if(archer){
    range+=fxFromInt(bonus("tech_a2_mil"));
    attack+=bonus("tech_a5_mil");
  }
  if(u.id==="copper_war_cart")speed+=bonus("tech_a3_mil");
  if(u.armor_class==="cavalry")speed+=bonus("tech_a3_util");
  if(gun || u.upgrade_line==="pierce_anti_armor_inf")attack+=bonus("tech_a7_mil");
  if(isWarship(u))speed+=bonus("tech_a7_util");
  if(gun || u.upgrade_line==="stealth_sniper")range+=fxFromInt(bonus("tech_a8_mil"));
  if(gun)rate+=bonus("tech_a9_mil");
  if(isTank(u))attack+=bonus("tech_a10_mil");
  if(u.id.includes("rail") || u.id.includes("walker") || u.upgrade_line==="heavy_mech_walker")attack+=bonus("tech_a14_mil");
  if(u.id==="synth_construct" || u.id==="swarm_titan")rate+=bonus("tech_a15_mil");
  if(u.armor_class==="air_unit" || u.id.includes("hover") || u.id.includes("skimmer"))speed+=bonus("tech_a16_mil");
  if(u.damage_class==="energy_singularity")attack+=bonus("tech_a17_mil");
  if(u.id==="singularity_avatar")attack+=bonus("tech_a18_mil");
  return {...base,detectionFx,
    hp:Math.round(base.hp*(100+unitHealthPct(registry,known,u))/100),
    attack:Math.round(base.attack*(100+attack)/100),
    speedFx:Math.round(base.speedFx*(100+speed)/100),
    cooldownFx:Math.round(base.cooldownFx*100/(100+rate)),
    rangeFx:Math.round(range*(100+aa)/100)};
}

// The Orbital Tether accelerates work, including an order already in
// progress. Saves keep unaccelerated work left, just as before.
export function tetherTime(registry:DataRegistry, troop:UnitDef|MercenaryDef, active:boolean):number {
  if(!active || (troop.armor_class!=="air_unit" && !("age" in troop && troop.age===16)))return 1;
  const effect=registry.buildingsById.get("wonder_orbital_elevator")?.function;
  return 1-Number(/-(\d+)% Air/.exec(effect??"")?.[1]??0)/100;
}
