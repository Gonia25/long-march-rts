import { EntityFlag } from "../worldState";
import { releaseSite } from "./gather";
import { OrderKind, type EconomySession } from "../world/session";

/** Regicide defeat is final for a seat, but surviving assets are not
 * deleted or transferred. Cancel its remaining and delayed orders, and
 * release resource reservations. Do not clear already-released impacts,
 * passenger/garrison links, carried cargo or living opponents' targets.
 * The common (no defeated seats) path does no unit or command scanning. */
export function freezeEliminatedOrders(session:EconomySession):void {
  const {world}=session;
  const {players,entities:e,match:m,commandQueue:q}=world;
  if (!players.defeated.some(Boolean)) return;
  let keep=0;
  for(const command of q.commands) {
    if(!players.defeated[command.playerId])q.commands[keep++]=command;
  }
  q.count=q.commands.length=keep;
  for(let id=0;id<e.count;id++){
    if(!e.alive[id]||!players.defeated[e.owner[id]!])continue;
    releaseSite(session,id);
    session.dropoffSlot[id]=-1;
    session.buildTarget[id]=-1;
    e.orderType[id]=OrderKind.None;
    e.orderTarget[id]=-1;
    e.orderX[id]=e.posX[id]!;
    e.orderY[id]=e.posY[id]!;
    m.targetKind[id]=0;
    m.formationCell[id]=-1;
    m.persistHold[id]=0;
    e.stateFlags[id]=e.stateFlags[id]!|EntityFlag.Idle;
  }
}
