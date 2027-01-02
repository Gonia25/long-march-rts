/** Preserve a Home Base civilian as a concealed, reserved native entity.
 * Only explicitly versioned matches use this representation. */
import { tileCenter, tileOf } from "../pathing/avoidance";
import { openTile } from "../pathing/perimeter";
import { tryGetCombatPathing } from "../pathing/session";
import { parseFootprint } from "../world/dataAccess";
import { embarked, fortTarget, NavalOrder } from "../world/navalOrders";
import { OrderKind, type EconomySession } from "../world/session";
import { EntityFlag, type SimWorld } from "../worldState";
import { forgetTarget } from "./casualties";
import { tryGetAntiquity } from "./morale";

export interface ResidentReleaseResult { tick:number; released:number; remaining:number; releasedSlots:readonly number[] }
const releases = new WeakMap<SimWorld, Map<number, ResidentReleaseResult>>();
export function lastResidentRelease(world:SimWorld, slot:number):ResidentReleaseResult|undefined {
 const result=releases.get(world)?.get(slot);
 return result && world.tick>=result.tick && world.tick-result.tick<60 ? result : undefined;
}
export function clearResidentRelease(world:SimWorld, slot:number):void { releases.get(world)?.delete(slot); }
export function resetResidentReleases(world:SimWorld):void { releases.delete(world); }

export function enterHomeResident(session:EconomySession, i:number, home:number):void {
 const {world}=session, {entities:e,match:m}=world;
 forgetTarget(world,i,false);
 m.targetKind[i]=0; m.formationCell[i]=-1; m.persistHold[i]=0;
 session.dropoffSlot[i]=-1; session.buildTarget[i]=-1;
 e.orderX[i]=e.posX[i]!; e.orderY[i]=e.posY[i]!;
 e.orderTarget[i]=fortTarget(home);
 e.orderType[i]=NavalOrder.Embarked;
 e.stance[i]=0;
 e.stateFlags[i]=EntityFlag.Garrisoned|EntityFlag.HomeResident;
 e.alive[i]=0;
 const status=tryGetAntiquity(world);
 if(status)status.lastAlive[i]=0;
}

/** Release exact saved actors onto distinct vacant cardinal rim cells.
 * No newly manufactured actor, pop change, cost or replacement cargo. */
export function releaseHomeResidents(session:EconomySession,home:number):ResidentReleaseResult {
 const {world,registry}=session,{entities:e,buildings:b,match:m}=world;
 const ids:number[]=[];
 for(let i=0;i<e.count;i++)if(embarked(e,i) && e.orderTarget[i]===fortTarget(home) &&
   (e.stateFlags[i]!&EntityFlag.HomeResident) && e.owner[i]===b.owner[home])ids.push(i);
 const {w,h}=parseFootprint(registry.buildings[b.typeIndex[home]!]!.footprint);
 const x=b.tileX[home]!,y=b.tileY[home]!,width=m.mapWidth;
 const used=new Set<number>();
 for(let i=0;i<e.count;i++)if(e.alive[i])used.add(tileOf(e.posY[i]!)*width+tileOf(e.posX[i]!));
 const grid=tryGetCombatPathing(world)?.grid;
 const friendlyGate=(tx:number,ty:number)=>!!grid && grid.inBounds(tx,ty) &&
   grid.gateOwner[grid.index(tx,ty)]!>=0 && grid.isWalkable(tx,ty,b.owner[home]!);
 let n=0;
 const exit=(tx:number,ty:number,allowGate:boolean)=>{
   if(n>=ids.length || !m.populated[home] || used.has(ty*width+tx) ||
     (!openTile(world,tx,ty) && !(allowGate&&friendlyGate(tx,ty))))return;
   const i=ids[n++]!;
   e.posX[i]=e.orderX[i]=tileCenter(tx);
   e.posY[i]=e.orderY[i]=tileCenter(ty);
   e.orderType[i]=OrderKind.None; e.orderTarget[i]=-1; e.stance[i]=0;
   e.stateFlags[i]=EntityFlag.Alive|EntityFlag.Idle;
   e.alive[i]=1;
   m.populated[home]=m.populated[home]!-1;
   used.add(ty*width+tx);
 };
 const rim=(allowGate:boolean)=>{
   for(let dx=0;dx<w;dx++){exit(x+dx,y+h,allowGate);exit(x+dx,y-1,allowGate);}
   for(let dy=0;dy<h;dy++){exit(x+w,y+dy,allowGate);exit(x-1,y+dy,allowGate);}
 };
 rim(false); if(n<ids.length)rim(true);
 // Ephemeral local presentation identity; never part of save/replay/hash.
 const result={tick:world.tick,released:n,remaining:m.populated[home]!,releasedSlots:ids.slice(0,n)};
 let map=releases.get(world);
 if(!map){map=new Map();releases.set(world,map);}
 map.set(home,result);
 return result;
}
