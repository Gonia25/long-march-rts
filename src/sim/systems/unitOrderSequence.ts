/** Native command-order arbitration for actors selected again within one
 * simulation tick. Normally the established subsystem order is intentional:
 * ferry -> economy -> construction -> march. But those phases must not
 * overwrite a newer instruction received for the same unit, or perform a
 * superseded job (even for one tick). Resolve only connected conflicting
 * groups early, using the same validators, then run ordinary phases. */
import type {PlayerCommand} from "../types";
import type {EconomySession} from "../world/session";
import {worldTileMap} from "../worldState";
import {tryGetCombatPathing,type CombatPathingSession} from "../pathing/session";
import {applyCombatOrder} from "./attackMove";
import {applyFerryOrder} from "./ferries";
import {applyGatherOrders,releaseInactiveGather} from "./gather";
import {applyProductionOrders} from "./production";

function phase(cmd: PlayerCommand): number {
  switch(cmd.type) {
    case "embark": case "land": return 1;
    case "gather": case "deliver": case "populate": return 2;
    case "build": case "repair": case "train": case "cancelLast":
    case "autoGather": case "clearRally": case "releaseResidents": return 4;
    case "move": case "attackMove": case "patrol": case "attack": case "stop": case "holdPosition": case "stance": return 8;
    default: return 0;
  }
}
function actors(cmd: PlayerCommand, visit: (id:number)=>void): void {
  if ("entityIds" in cmd) for (const id of cmd.entityIds) visit(id);
  if (cmd.type === "embark" || cmd.type === "land") visit(cmd.transport);
}

interface DeferredMixedOrders {
  commands: ReadonlySet<PlayerCommand>;
  actors: ReadonlySet<number>;
}
function applyOrder(session:EconomySession,combat:CombatPathingSession,cmd:PlayerCommand):void{
  const {world}=session,e=world.entities;
  if(cmd.type==="embark"||cmd.type==="land")applyFerryOrder(session,cmd);
  else if(phase(cmd)===2)applyGatherOrders(session,[cmd]);
  else if(phase(cmd)===4)applyProductionOrders(session,[cmd]);
  else {
    combat.grid.syncFromTileMap(worldTileMap(world));
    applyCombatOrder(combat,cmd);
  }
  // Release a superseded claim before a later order examines its cap.
  actors(cmd,id=>{if(e.owner[id]===cmd.playerId)releaseInactiveGather(session,id);});
}
function isPaid(cmd:PlayerCommand):boolean{
  return cmd.type==="build"||cmd.type==="train"||cmd.type==="cancelLast";
}

export function sequenceMixedUnitOrders(session: EconomySession): DeferredMixedOrders|undefined {
  const {world}=session, q=world.commandQueue, e=world.entities;
  if(q.count<2)return;
  // Common ticks have just one kind of actor command. Avoid per-unit
  // bookkeeping until two different phases actually appear.
  let phases=0;
  for(const cmd of q.commands)if(cmd.tick<=world.tick)phases|=phase(cmd);
  if((phases & (phases-1))===0)return;
  const commands=q.commands, byActor=new Map<number,number[]>(), actorPhases=new Map<number,number>();
  const byClaim = new Map<string,number[]>();
  // Early dispatch must also preserve the original FIFO priority for a
  // shared finite site, fort, or paid production queue. A resource order
  // can redirect to a neighbouring source of the same type.
  const claim=(cmd:PlayerCommand):string|undefined=>{
    if(cmd.type==="gather")return "resource/"+world.resourceSites.resourceIndex[cmd.siteId];
    if(cmd.type==="populate")return "fort/"+cmd.buildingSlot;
    if(cmd.type==="repair")return "repair/"+cmd.buildingSlot;
    if(cmd.type==="build"||cmd.type==="train"||cmd.type==="cancelLast")return "paid/"+cmd.playerId;
  };
  for(let i=0;i<commands.length;i++){
    const cmd=commands[i]!,p=phase(cmd);
    if(!p||cmd.tick>world.tick)continue;
    const key=claim(cmd);
    if(key!==undefined){const list=byClaim.get(key);if(list)list.push(i);else byClaim.set(key,[i]);}
    actors(cmd,id=>{
      // Ignore unowned/dead IDs; these commands cannot supersede their orders.
      if(e.alive[id]!==1||e.owner[id]!==cmd.playerId)return;
      const list=byActor.get(id);if(list)list.push(i);else byActor.set(id,[i]);
      actorPhases.set(id,(actorPhases.get(id)??0)|p);
    });
  }
  // Expand whole connected groups rather than splitting a formation, a
  // build crew or a ferry rendezvous into separately executed commands.
  const selected=new Set<number>(),pending:number[]=[];
  const addIndices=(list:readonly number[]|undefined)=>{
    if(list)for(const i of list)if(!selected.has(i)){selected.add(i);pending.push(i);}
  };
  const add=(id:number)=>addIndices(byActor.get(id));
  for(const [id,p] of actorPhases)if((p&(p-1))!==0)add(id);
  if(!pending.length)return;
  for(let cursor=0;cursor<pending.length;cursor++){
    const cmd=commands[pending[cursor]!]!;
    actors(cmd,id=>{if(e.alive[id]===1&&e.owner[id]===cmd.playerId)add(id);});
    const key=claim(cmd);if(key!==undefined)addIndices(byClaim.get(key));
  }
  const combat=tryGetCombatPathing(world);
  if(!combat)return;
  // Paid construction/queue orders normally see this tick's completed
  // gathering and deliveries. Executing a whole mixed actor group early
  // could reject a perfectly valid build before an independent carrier
  // deposited its last required material. Within each connected group
  // apply the prefix as usual, then defer its first paid order and FIFO
  // tail until the ordinary production phase.
  const delayed=new Set<number>(),visited=new Set<number>();
  for(const first of selected){
    if(visited.has(first)||!isPaid(commands[first]!))continue;
    const component:number[]=[first];visited.add(first);
    let earliest=first;
    const append=(list:readonly number[]|undefined)=>{
      for(const i of list??[])if(selected.has(i)&&!visited.has(i)){visited.add(i);component.push(i);}
    };
    for(let n=0;n<component.length;n++){
      const index=component[n]!,cmd=commands[index]!;
      if(isPaid(cmd))earliest=Math.min(earliest,index);
      actors(cmd,id=>{if(e.alive[id]===1&&e.owner[id]===cmd.playerId)append(byActor.get(id));});
      const key=claim(cmd);if(key!==undefined)append(byClaim.get(key));
    }
    for(const i of component)if(i>=earliest)delayed.add(i);
  }
  for(let id=0;id<e.count;id++)releaseInactiveGather(session,id);
  // Leave the actual queue intact while applying early commands: slot
  // reuse validation must still see scheduled references in other commands.
  const deferredCommands=new Set<PlayerCommand>(),deferredActors=new Set<number>();
  for(let i=0;i<commands.length;i++){
    if(!selected.has(i))continue;
    const cmd=commands[i]!;
    if(delayed.has(i)){
      deferredCommands.add(cmd);
      actors(cmd,id=>{if(e.alive[id]===1&&e.owner[id]===cmd.playerId)deferredActors.add(id);});
    }else applyOrder(session,combat,cmd);
  }
  // Deferred records stay in the native queue across gathering, retaining
  // reference protection; gather/ferry handlers leave them untouched.
  q.commands=commands.filter((_,i)=>!selected.has(i)||delayed.has(i));
  q.count=q.commands.length;
  return deferredCommands.size?{commands:deferredCommands,actors:deferredActors}:undefined;
}

/** Finish paid-mixed command tails after ordinary gather income but before
 * production progresses construction or queues. Their previous jobs did
 * not run during gathering, so no superseded populate/work is consumed. */
export function finishMixedUnitOrders(session:EconomySession,deferred:DeferredMixedOrders):void{
  const {world}=session,q=world.commandQueue,combat=tryGetCombatPathing(world);
  if(!combat)return;
  for(const cmd of q.commands)if(deferred.commands.has(cmd))applyOrder(session,combat,cmd);
  q.commands=q.commands.filter(cmd=>!deferred.commands.has(cmd));
  q.count=q.commands.length;
}
