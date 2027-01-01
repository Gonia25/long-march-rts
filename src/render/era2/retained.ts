import type { Masonry } from "./masonry";
import { depot, grain, timber, fountain, irrigated } from "./storeyards";
import { mustering, practice, carriage, quay, paddock, forge, guildhall, school, clinic, shrine } from "./courts";
import { anchor, barrier, cyberFoundry, fortress, laser } from "../era5_6/arcology";
import { bunker, cannon, concreteWall, flak, missiles, radar, silo, starFort } from "../era3_4/industrialBuilders";
import { stoneWall, timberFort } from "./dawnBuilders";
import { fortress as medievalFort } from "./civicBuilders";
import { gateway, beacon, guardPost } from "./retainedDefense";
import { dynamo, motorWorks, flightDeck } from "../era3_4/industrialRefits";

type Refit = (mesh:Masonry, style:number)=>void;
interface Series { readonly first:number; readonly last?:number; readonly draw:Refit }
const series:Readonly<Record<string,Series>> = {
  supply_outpost:{first:2,draw:depot},
  granary_silo:{first:2,draw:grain},
  timber_yard:{first:2,draw:timber},
  farm_plot:{first:2,last:8,draw:irrigated},
  water_well:{first:3,draw:fountain},
  sanctuary:{first:2,draw:shrine},
  war_camp:{first:2,draw:mustering},
  sling_grounds:{first:2,draw:practice},
  cartwright_pit:{first:2,draw:carriage},
  dockyard:{first:3,draw:quay},
  corral_stables:{first:4,draw:paddock},
  research_hall:{first:5,draw:school},
  war_crucible:{first:5,draw:forge},
  mercenary_guild:{first:5,draw:guildhall},
  field_clinic:{first:6,last:13,draw:clinic},
  wall_gate:{first:3,draw:gateway},
  watchtower:{first:3,draw:beacon},
  guard_tower:{first:5,draw:guardPost},
  power_plant:{first:11,draw:dynamo},
  armor_foundry:{first:11,draw:motorWorks},
  airfield:{first:11,draw:flightDeck},
  cyber_foundry:{first:15,draw:cyberFoundry},
  future_fortress:{first:15,draw:fortress},
  shield_anchor:{first:17,draw:anchor},
  radar_array:{first:12,draw:radar},
  laser_tower:{first:16,draw:(m,a)=>laser(m,true,a)},
  laser_point_defense:{first:16,draw:(m,a)=>laser(m,false,a)},
  energy_wall:{first:14,draw:barrier},
  stone_wall:{first:3,draw:stoneWall},
  concrete_wall:{first:10,draw:concreteWall},
  timber_fort:{first:4,draw:timberFort},
  castle_keep:{first:7,draw:(m,a)=>medievalFort(m,true,a)},
  citadel_fort:{first:7,draw:(m,a)=>medievalFort(m,false,a)},
  star_fort:{first:9,draw:starFort},
  cannon_tower:{first:8,draw:cannon},
  mg_tower:{first:11,draw:(m,a)=>bunker(m,true,a)},
  bunker_fort:{first:11,draw:(m,a)=>bunker(m,false,a)},
  flak_battery:{first:11,draw:flak},
  sam_site:{first:12,draw:(m,a)=>missiles(m,false,a)},
  missile_tower:{first:13,draw:(m,a)=>missiles(m,true,a)},
  strategic_silo:{first:13,draw:silo},
};

// Resolve on kit selection, not per vertex. A legacy replay has no age.
export function retainedStyle(id:string,age?:number):number|undefined {
  if(!age || age<2 || age>18 || !Number.isInteger(age))return;
  const design=series[id];
  if(design && age>=design.first && age<=(design.last??18))return age;
}

export function buildRetained(m:Masonry,id:string,style:number):void {
  series[id]!.draw(m,style);
}
