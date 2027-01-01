/** A dock can straddle two disconnected water pockets. A normal launch
 * remains exactly where the old perimeter score placed it. Only a tiny
 * sealed basin with a substantially more navigable rim can be improved. */
import {fxFloorToInt,type Fixed} from "../math/fixed";
import {navigableWater,perimeterPoint,type Footprint} from "./perimeter";
import type {SimWorld} from "../worldState";

interface Point {x:Fixed;y:Fixed}
const TINY_BASIN=32;
const MIN_OPEN_WATER=100;

/** Same four-connected, unoccupied Water/Ford tiles as waterRoutes and
 * regionAt. Stop as soon as the relevant threshold is established; normal
 * launches visit at most 32 cells, no whole-map flood. */
function reach(world:SimWorld,start:number,limit:number):Set<number>{
  const {mapWidth:w,mapHeight:h}=world.match,n=w*h;
  const seen=new Set<number>([start]),queue=[start];
  const visit=(i:number)=>{
    if(seen.size>=limit||seen.has(i)||!navigableWater(world,i))return;
    seen.add(i);queue.push(i);
  };
  for(let k=0;k<queue.length&&seen.size<limit;k++){
    const i=queue[k]!,x=i%w;
    if(x>0)visit(i-1);if(x<w-1)visit(i+1);
    if(i>=w)visit(i-w);if(i<n-w)visit(i+w);
  }
  return seen;
}

/** Preserve a normal launch, small-water intentional docks, and the old
 * nearest/occupied-berth tie break. A different legal rim must lead to
 * at least 100 connected water cells and 5× the original sealed pocket.
 * Never teleport a ship after spawning or alter map occupancy. */
export function preferNavigableBerth(world:SimWorld,box:Footprint,px:Fixed,py:Fixed,original:Point):Point{
  const w=world.match.mapWidth;
  const start=fxFloorToInt(original.y)*w+fxFloorToInt(original.x);
  const pocket=reach(world,start,TINY_BASIN);
  if(pocket.size>=TINY_BASIN)return original;
  const required=Math.max(MIN_OPEN_WATER,pocket.size*5);
  const small=new Set(pocket),large=new Set<number>();
  const qualifies=(x:number,y:number)=>{
    const i=y*w+x;
    if(small.has(i))return false;
    if(large.has(i))return true;
    const basin=reach(world,i,required);
    const enough=basin.size>=required;
    for(const cell of basin)(enough?large:small).add(cell);
    return enough;
  };
  return perimeterPoint(world,box,px,py,"ship",undefined,qualifies)??original;
}
