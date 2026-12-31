import type { DataRegistry } from "./registry";
import type { UnitDef } from "./schema";
import { isInfantry } from "./advances";

export function fortCapacity(registry:DataRegistry,id:string):number{
  const description=registry.buildingsById.get(id)?.function;
  if(!description?.startsWith("Garrisonable"))return 0;
  return Number(/(\d+) infantry/i.exec(description)?.[1]??0);
}
export function footSoldier(u:UnitDef|undefined):u is UnitDef {
  return !!u && isInfantry(u) && (u.armor_class==="heavy_bio" || u.armor_class==="light_bio");
}

/** Each fort's secondary training role is named in buildings.json. The
 * canonical training building for each unit is still available. */
export function trainsHere(registry:DataRegistry,id:string,u:UnitDef,age:number):boolean{
  if(u.age>age)return false;
  if(u.building_id===id)return true;
  if(!footSoldier(u))return false;
  switch(id){
    case "timber_fort": return u.age===3;
    case "castle_keep": return u.age===6;
    case "star_fort": return u.damage_class==="ballistic" && u.age<=9;
    case "bunker_fort": return u.id.startsWith("trench_");
    case "future_fortress": return u.id.startsWith("exo_");
    case "citadel_fort":
      return !registry.units.some(v=>v.upgrade_line===u.upgrade_line && v.age>u.age && v.age<=age && footSoldier(v));
    default: return false;
  }
}
