import type { DataRegistry } from "./registry";

export interface EraProfile {
  age:number;
  travel:"foot"|"horse"|"wheel"|"track"|"wake"|"fly"|"hover"|"building";
  strike:"bow"|"blade"|"siege"|"rifle"|"shell"|"pulse"|"beam"|"heal"|"arc"|"none";
  machine:boolean;
  range:number;
}

const profiles = new WeakMap<DataRegistry,ReadonlyMap<string,EraProfile>>();

/** Later models only. Training age and role follow the actual unit, even
 * after an advance. The original Hearth recordings and poses stay local. */
export function presentation(registry:DataRegistry):ReadonlyMap<string,EraProfile>{
  const cached=profiles.get(registry);
  if(cached)return cached;
  const map=new Map<string,EraProfile>();
  for(const def of [...registry.units,...registry.mercenaries]){
    const age="unlock_age" in def?def.unlock_age:def.age;
    if(age<=1)continue;
    const {armor_class:armor,damage_class:kind,id,range_tiles:range}=def;
    const line="upgrade_line" in def?def.upgrade_line:"";
    const machine=armor==="heavy_armor" || armor==="light_machine" || armor==="air_unit" || armor==="naval_hull";
    const travel:EraProfile["travel"]=armor==="air_unit"?"fly":armor==="naval_hull"?"wake":
      armor==="cavalry"?"horse":/hover|skimmer/.test(id)?"hover":
      /walker|titan|mech|construct|colossus|harbinger|avatar|vanguard|infantry/.test(id)?"foot":
      machine && age>=9?"track":machine?"wheel":"foot";
    const strike:EraProfile["strike"]=line==="mystic_priest" || line==="field_medic"?"heal":
      line==="calamity_seer"?"arc":!def.attack?"none":
      kind==="energy_singularity" || age>=15 && range>2?"beam":
      age>=13 && range>2?"pulse":kind==="ranged_arrow"?"bow":
      age<7 && (kind==="siege" || kind==="explosive_aoe")?"siege":
      armor==="air_unit" && range<=2?"shell":range<=2?"blade":kind==="ballistic" || kind==="assassin_blade"?"rifle":"shell";
    map.set(id,{age,travel,strike,machine,range});
  }
  for(const b of registry.buildings){
    if(b.age>1)map.set(b.id,{age:b.age,travel:"building",strike:"none",machine:b.age>=9,
      range:b.id==="field_clinic"?Number(/within\s+([\d.]+)\s+tiles/i.exec(b.function)?.[1]??0):0});
  }
  profiles.set(registry,map);
  return map;
}
