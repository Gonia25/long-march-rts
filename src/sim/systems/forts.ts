/** The existing Populate/Garrison order shelters infantry in completed
 * forts. Empty selection on that building releases the occupants. */
import { footSoldier, fortCapacity } from "../data/forts";
import { tileCenter,tileOf } from "../pathing/avoidance";
import { buildingBox,openTile } from "../pathing/perimeter";
import { parseFootprint } from "../world/dataAccess";
import { OrderKind,type EconomySession } from "../world/session";
import { EntityFlag } from "../worldState";
import { NavalOrder,embarked,fortTarget } from "../world/navalOrders";
import type { PopulateCommand } from "../types";
import { workPoint } from "./workPositions";
import { reportOrderResult } from "./eraActions";
import { tryGetAntiquity } from "./morale";
import { forgetTarget } from "./casualties";

function stop(session:EconomySession,i:number){
  const {entities:e}=session.world;
  e.orderType[i]=OrderKind.None;
  e.orderTarget[i]=-1;
  e.orderX[i]=e.posX[i]!;
  e.orderY[i]=e.posY[i]!;
  e.stateFlags[i]=EntityFlag.Alive | EntityFlag.Idle | (e.stateFlags[i]! & EntityFlag.Stealthed);
}

/** Deploy onto distinct, unoccupied, walkable perimeter cells. Occupants
 * without an exit remain inside. Never teleport past an enclosing wall. */
function deploy(session:EconomySession,slot:number,ids:number[]){
  const {world,registry}=session;
  const {entities:e,buildings:b}=world;
  const {w,h}=parseFootprint(registry.buildings[b.typeIndex[slot]!]!.footprint);
  const x=b.tileX[slot]!,y=b.tileY[slot]!;
  const used=new Set<number>(),width=world.match.mapWidth;
  for(let i=0;i<e.count;i++)if(e.alive[i])used.add(tileOf(e.posY[i]!)*width+tileOf(e.posX[i]!));
  let n=0;
  const exit=(tx:number,ty:number)=>{
    if(n===ids.length || !openTile(world,tx,ty) || used.has(ty*width+tx))return;
    const i=ids[n++]!;
    e.posX[i]=tileCenter(tx);
    e.posY[i]=tileCenter(ty);
    e.alive[i]=1;
    stop(session,i);
  };
  for(let dx=0;dx<w;dx++){exit(x+dx,y+h);exit(x+dx,y-1);}
  for(let dy=0;dy<h;dy++){exit(x+w,y+dy);exit(x-1,y+dy);}
  if(!b.owner[slot])reportOrderResult(world,n===ids.length?"Released "+n:"No free exit · "+(ids.length-n)+" sheltered");
}

export function fortOrder(session:EconomySession,cmd:PopulateCommand):boolean{
  const {world,registry}=session;
  const {buildings:b,entities:e,match}=world;
  const {buildingSlot:slot,playerId}=cmd;
  const def=registry.buildings[b.typeIndex[slot]!]!;
  if(!def)return false;
  const cap=fortCapacity(registry,def.id);
  if(!cap)return false;
  if(!b.alive[slot] || b.owner[slot]!==playerId || !session.buildingComplete[slot] || world.players.defeated[playerId]) return true;
  const troops:number[]=[];
  let inbound=0;
  for(let i=0;i<e.count;i++){
    if(embarked(e,i) && e.orderTarget[i]===fortTarget(slot))troops.push(i);
    else if(e.alive[i] && e.orderType[i]===OrderKind.Populate && e.orderTarget[i]===slot)inbound++;
  }
  if(!cmd.entityIds.length){deploy(session,slot,troops);return true;}
  const {w,h}=parseFootprint(def.footprint);
  const box=buildingBox(world,slot,w,h);
  let admitted=0;
  for(const i of cmd.entityIds){
    if(troops.length+inbound+admitted>=cap)break;
    if(!e.alive[i] || e.owner[i]!==playerId || !footSoldier(registry.units[e.typeIndex[i]!]) ||
       (e.orderType[i]===OrderKind.Populate && e.orderTarget[i]===slot))continue;
    const target=workPoint(world,i,box,false);
    if(!target)continue;
    e.orderType[i]=OrderKind.Populate;
    e.orderTarget[i]=slot;
    e.orderX[i]=target.x;
    e.orderY[i]=target.y;
    e.stateFlags[i]=e.stateFlags[i]! & ~EntityFlag.Idle;
    e.stance[i]=0;
    match.targetKind[i]=0;
    match.formationCell[i]=-1;
    match.persistHold[i]=0;
    admitted++;
  }
  if(!playerId)reportOrderResult(world,admitted?"Garrison · "+admitted+" inbound":
    troops.length+inbound>=cap?"Garrison full":"No eligible infantry in reach");
  return true;
}

export function enterFort(session:EconomySession,id:number){
  const {world,registry}=session;
  const {entities:e,buildings:b}=world;
  const slot=e.orderTarget[id]!;
  const type=registry.buildings[b.typeIndex[slot]!];
  if(!type || b.owner[slot]!==e.owner[id] || !b.alive[slot] || !session.buildingComplete[slot] ||
    !fortCapacity(registry,type.id)){stop(session,id);return;}
  const {w,h}=parseFootprint(type.footprint);
  const point=workPoint(world,id,buildingBox(world,slot,w,h));
  if(!point){stop(session,id);return;}
  e.orderX[id]=point.x;
  e.orderY[id]=point.y;
  if(tileOf(e.posX[id]!)!==tileOf(point.x) || tileOf(e.posY[id]!)!==tileOf(point.y))return;
  forgetTarget(world,id,false);
  e.orderTarget[id]=fortTarget(slot);
  e.orderType[id]=NavalOrder.Embarked;
  e.stateFlags[id]=EntityFlag.Garrisoned | (e.stateFlags[id]! & EntityFlag.Stealthed);
  e.alive[id]=0;
  const status=tryGetAntiquity(world);
  if(status)status.lastAlive[id]=0;
}
