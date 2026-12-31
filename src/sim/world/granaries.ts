/** Granary associations are physical service links, not recycled IDs.
 * Keep the original data-driven radius and per-silo cap. */
import type { DataRegistry } from "../data/registry";
import type { SimWorld } from "../worldState";
import { farmsPerGranary } from "./dataAccess";

function validSilo(world:SimWorld,registry:DataRegistry,owner:number,slot:number):boolean {
  const b=world.buildings;
  return slot>=0 && b.alive[slot]===1 && b.owner[slot]===owner &&
    world.match.buildingComplete[slot]===1 && registry.buildings[b.typeIndex[slot]!]?.id==="granary_silo";
}

function distanceSq(world:SimWorld,slot:number,x:number,y:number):number {
  const b=world.buildings;
  return (b.tileX[slot]!-x)**2+(b.tileY[slot]!-y)**2;
}

function isFarm(world:SimWorld,registry:DataRegistry,owner:number,slot:number):boolean {
  const b=world.buildings;
  return b.alive[slot]===1 && b.owner[slot]===owner && registry.buildings[b.typeIndex[slot]!]?.id==="farm_plot";
}

function farmsAssigned(world:SimWorld,registry:DataRegistry,owner:number,silo:number,radiusSq:number):number {
  let count=0;
  const {buildings:b,match:m}=world;
  for(let i=0;i<b.count;i++){
    if(m.farmSilo[i]===silo && isFarm(world,registry,owner,i) &&
        distanceSq(world,silo,b.tileX[i]!,b.tileY[i]!)<=radiusSq)count++;
  }
  return count;
}

/** Preserve geometric nearest order (stable lower slot on ties), but
 * continue to another qualifying silo when the closest is already full. */
export function nearestCompletedGranary(world:SimWorld,registry:DataRegistry,owner:number,x:number,y:number,
  accepting=true):number {
  const radiusSq=registry.resources.dropoff_bonus_radius_tiles**2;
  const cap=accepting?farmsPerGranary(registry):Infinity;
  let best=-1,distance=Infinity;
  for(let i=0;i<world.buildings.count;i++){
    if(!validSilo(world,registry,owner,i))continue;
    const d=distanceSq(world,i,x,y);
    if(d>radiusSq || d>=distance)continue;
    if(accepting && farmsAssigned(world,registry,owner,i,radiusSq)>=cap)continue;
    best=i;distance=d;
  }
  return best;
}

/** Existing farm production is unchanged. On actual silo loss/completion,
 * detach stale associations and fill nearby available service slots. A
 * rebuilt or distant replacement's numeric index never defines service. */
export function rebindGranaryFarms(world:SimWorld,registry:DataRegistry,owner:number):void {
  const {buildings:b,match:m}=world;
  const radiusSq=registry.resources.dropoff_bonus_radius_tiles**2;
  for(let i=0;i<b.count;i++){
    if(!isFarm(world,registry,owner,i))continue;
    const silo=m.farmSilo[i]!;
    if(!validSilo(world,registry,owner,silo) || distanceSq(world,silo,b.tileX[i]!,b.tileY[i]!)>radiusSq)
      m.farmSilo[i]=-1;
  }
  for(let i=0;i<b.count;i++){
    if(!isFarm(world,registry,owner,i)||m.farmSilo[i]!>=0)continue;
    m.farmSilo[i]=nearestCompletedGranary(world,registry,owner,b.tileX[i]!,b.tileY[i]!);
  }
}
