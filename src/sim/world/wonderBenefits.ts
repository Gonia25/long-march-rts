import type { EconomySession } from "./session";
import { wondersAllowed } from "../serialization/matchRules";

/** World-derived only. No player flag can survive the destruction of
 * the last intact Wonder. Reuse the census between worker and queue
 * queries, and refresh it after construction and combat. */
interface Census {
  tick:number;
  count:number;
  owners:Map<string,number>;
}
const censuses=new WeakMap<EconomySession,Census>();
export function refreshWonders(session:EconomySession):void {
  const {world,registry}=session;
  const b=world.buildings;
  let state=censuses.get(session);
  if(!state)censuses.set(session,state={tick:-1,count:0,owners:new Map()});
  state.tick=world.tick;
  state.count=b.count;
  state.owners.clear();
  if(!wondersAllowed(world))return;
  for(let i=0;i<b.count;i++){
    if(!b.alive[i] || !session.buildingComplete[i] || !b.hp[i])continue;
    const def=registry.buildings[b.typeIndex[i]!];
    if(def?.category==="wonder")state.owners.set(def.id,(state.owners.get(def.id)??0)|(1<<b.owner[i]!));
  }
}
export function enjoysWonder(session:EconomySession,owner:number,id:string):boolean{
  const state=censuses.get(session);
  if(!state || state.tick!==session.world.tick || state.count!==session.world.buildings.count)refreshWonders(session);
  return !!((censuses.get(session)!.owners.get(id)??0)&(1<<owner));
}
