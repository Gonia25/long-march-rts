import { getLobbyMatch, endAgeReached } from "../serialization/matchRules";
import { waterFocusedMap } from "./strategicMap";
import type { DirectorContext } from "./types";
import type { ResourceCost, UnitDef } from "../data/schema";
import { canAfford } from "./content";

export function localDanger(ctx:DirectorContext):boolean {
  const b=ctx.world.buildings;
  const home=ctx.perception.ownBuildings.find(i=>ctx.runtime.registry.buildings[b.typeIndex[i]!]!.id==="home_base");
  if(home===undefined)return true;
  const hx=(b.tileX[home]??0)+2,hy=(b.tileY[home]??0)+2;
  return ctx.perception.scoutedEnemies.some(e=>e.typeId!=="civilian" && ((e.x>>16)-hx)**2+((e.y>>16)-hy)**2<18**2);
}
export function isIslandMap(ctx:DirectorContext):boolean {
  return ["large_islands","archipelago"].includes(ctx.world.match.mapTypeId);
}
export function quietLateEconomy(ctx:DirectorContext):boolean {
  return !!getLobbyMatch(ctx.world)&&ctx.perception.age>=4&&ctx.perception.civilians.length>=12&&
    ctx.perception.military.length>=5&&!localDanger(ctx);
}
/** Do not spend the whole reserve on the next redundant local guard. No
 * stock injection; a threatened settlement is always free to recruit. */
export function essentialWaterProducer(ctx:DirectorContext){
  if(!quietLateEconomy(ctx)||!isIslandMap(ctx))return undefined;
  const registry=ctx.runtime.registry;
  const owns=(id:string)=>ctx.perception.ownBuildings.some(i=>registry.buildings[ctx.world.buildings.typeIndex[i]!]!.id===id);
  for(const id of (ctx.perception.age>=10?["airfield","dockyard"]:["dockyard"])){
    const spec=registry.buildingsById.get(id);
    if(spec && spec.age<=ctx.perception.age && !owns(id))return spec;
  }
  return undefined;
}
export function reserveForConstruction(ctx:DirectorContext,cost:ResourceCost):boolean {
  const plan=essentialWaterProducer(ctx);if(!plan)return true;
  const need=Object.fromEntries((Object.keys(plan.cost) as (keyof ResourceCost)[]).map(k=>[k,plan.cost[k]+cost[k]])) as unknown as ResourceCost;
  return canAfford(ctx.world,ctx.runtime.registry,ctx.playerId,need);
}
export function reserveForAge(ctx:DirectorContext,cost:ResourceCost):boolean {
  if(!reserveForConstruction(ctx,cost))return false;
  if(!quietLateEconomy(ctx)||endAgeReached(ctx.world,ctx.playerId))return true;
  // When a known opposing force is reachable on a normal land map,
  // reinforce it rather than hoarding for a future tier.
  if(!isIslandMap(ctx)&&(ctx.perception.scoutedEnemies.length||ctx.perception.visibleEnemyBuildings.length))return true;
  const next=ctx.runtime.registry.agesById.get(ctx.perception.age+1);
  if(!next)return true;
  const need=Object.fromEntries((Object.keys(next.cost) as (keyof ResourceCost)[]).map(k=>[k,next.cost[k]+cost[k]])) as unknown as ResourceCost;
  return canAfford(ctx.world,ctx.runtime.registry,ctx.playerId,need);
}
export function navalOrAir(u:UnitDef):boolean{return u.armor_class==="naval_hull"||u.armor_class==="air_unit";}
export function preferAccessibleArmy(ctx:DirectorContext):boolean {
 return !!getLobbyMatch(ctx.world)&&ctx.perception.age>=4&&waterFocusedMap(ctx)&&isIslandMap(ctx)&&!localDanger(ctx);
}

/** Saving for a first airborne cross-water combat group after the field is ready. */
export function needsAccessibleAirGroup(ctx:DirectorContext):boolean {
  if(!quietLateEconomy(ctx)||!isIslandMap(ctx)||ctx.perception.age<10)return false;
  const r=ctx.runtime.registry,w=ctx.world;
  const ready=ctx.perception.ownBuildings.some(i=>ctx.runtime.completedBuildings[i]===1&&r.buildings[w.buildings.typeIndex[i]!]!.id==="airfield");
  if(!ready)return false;
  const number=ctx.perception.military.filter(i=>{const u=r.units[w.entities.typeIndex[i]!];return u?.armor_class==="air_unit"&&u.attack>0;}).length;
  return number<2;
}
