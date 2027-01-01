import { recordFieldAction, recordImpact } from "../world/fieldEvents";
import { resolveLoss } from "./casualties";
import { ACTION_NAMES, type CalamityDef } from "../data/actions";
import { fxFloorToInt, fxFromInt, type Fixed } from "../math/fixed";
import { tryGetCombatPathing } from "../pathing/session";
import { arePlayersHostile } from "../serialization/matchRules";
import type { AbilityCommand } from "../types";
import { SIM_TICK_HZ } from "../world/clock";
import type { EconomySession } from "../world/session";
import type { SimWorld } from "../worldState";
import { castCalamity } from "./heroes";
import { getAntiquity } from "./morale";
import { buildingCenterFx, buildingDefAtSlot, launchStrategicSilo, unitDefAtSlot } from "./powerGrid";
import { disableShieldOrPlant, findCoveringAnchor, tryGetShieldRuntime } from "./shieldAnchor";

// Only the local request and its disposition go back to the HUD. No victim
// lists, damage reports, enemy positions or hidden actors cross the fog.
const reports = new WeakMap<SimWorld, {tick:number; text:string}>();
export function localAbilityResult(world:SimWorld) { return reports.get(world); }
export function reportOrderResult(world: SimWorld, text: string): void {
  reports.set(world, { tick: world.tick, text });
}

function affectArea(session: EconomySession, command: AbilityCommand, spec: CalamityDef): void {
  const {world,registry} = session;
  const {entities:e,buildings:b} = world;
  const {id,seconds,damage} = spec;
  const r = fxFromInt(spec.radius);
  const ticks = seconds * SIM_TICK_HZ;
  const status = getAntiquity(world);
  const close = (x: Fixed,y: Fixed) => {
    const dx=x-command.x, dy=y-command.y;
    return dx*dx + dy*dy <= r*r;
  };
  if (id==="ion" || id==="tremor" || id==="ashfall" || id==="seismic") {
    for(let i=0;i<b.count;i++){
      if(!b.alive[i] || !arePlayersHostile(world,command.playerId,b.owner[i]??0)) continue;
      const center=buildingCenterFx(session,i);
      if(!close(center.x,center.y)) continue;
      if(id==="ion") {
        const type=buildingDefAtSlot(session,i)?.id;
        if(type==="radar_array" || type==="shield_anchor") disableShieldOrPlant(world,i,fxFromInt(seconds));
      } else {
        b.hp[i]=Math.max(0,(b.hp[i]??0)-damage);
        if(!b.hp[i]) resolveLoss(world,i,true);
      }
    }
    if(id==="tremor" || id==="ion") return;
  }
  for(let i=0;i<e.count;i++){
    if(!e.alive[i] || !close(e.posX[i]??0,e.posY[i]??0) ||
       !arePlayersHostile(world,command.playerId,e.owner[i]??0)) continue;
    const type=e.typeIndex[i]??0;
    const armor=(registry.units[type]??registry.mercenaries[type-registry.units.length])?.armor_class;
    if(id==="blight"){
      if(armor?.endsWith("_bio") || armor==="cavalry") status.blightTicks[i]=ticks;
    }else if(id==="flare"){
      status.burnTicks[i]=ticks;
    }else if(id==="gravity"){
      if(armor!=="air_unit" && armor!=="naval_hull") world.match.stunTicks[i]=Math.max(world.match.stunTicks[i]??0,ticks);
    }else {
      if(id==="seismic" && (armor==="air_unit" || armor==="naval_hull")) continue;
      if(id==="gale") status.slowTicks[i]=ticks;
      e.hp[i]=Math.max(0,(e.hp[i]??0)-damage);
      if(!e.hp[i]) resolveLoss(world,i,false);
    }
  }
}

function issue(session: EconomySession, cmd: AbilityCommand): {ok:boolean; reason?:string} {
  const {world,registry}=session;
  const {playerId,source,x,y,action}=cmd;
  const combat=tryGetCombatPathing(world);
  const tx=fxFloorToInt(x), ty=fxFloorToInt(y);
  if(!combat || !Number.isSafeInteger(x) || !Number.isSafeInteger(y) || !Number.isInteger(source)
      || !combat.grid.inBounds(tx,ty) || playerId<0 || playerId>=world.players.count) {
    return {ok:false, reason:"invalid target"};
  }
  const actors=action==="launch" ? world.buildings : world.entities;
  if(!actors.alive[source] || actors.owner[source]!==playerId) return {ok:false,reason:"source unavailable"};
  if(action==="launch") return launchStrategicSilo(session,source,x,y);
  const spec=unitDefAtSlot(session,source)?.calamities?.find(choice=>choice.id===action);
  if(!spec || world.match.stunTicks[source]) return {ok:false,reason:"unavailable"};
  const shield=tryGetShieldRuntime(world);
  if(shield && (action==="ion" || action==="seismic" || action==="gravity" || action==="flare")){
    for(let p=0;p<world.players.count;p++){
      if(!arePlayersHostile(world,playerId,p)) continue;
      const anchor=findCoveringAnchor(world,registry,session,p,tx,ty);
      if(anchor>=0 && shield.domeHp[anchor]) return {ok:false,reason:"shielded"};
    }
  }
  const result=castCalamity(world,source,x,y);
  if(result.ok){
    recordFieldAction(world,source,"cast");
    recordImpact(world,playerId,spec.id,x,y,spec.radius);
    affectArea(session,cmd,spec);
  }
  return result;
}

export function stepEraActions(session: EconomySession):void{
  const world=session.world;
  const q=world.commandQueue;
  let keep=0;
  for(const cmd of q.commands){
    if(cmd.type!=="ability" || cmd.tick>world.tick) { q.commands[keep++]=cmd;continue; }
    const result=issue(session,cmd);
    if(cmd.playerId===0) reports.set(world,{tick:world.tick,text:ACTION_NAMES[cmd.action]+(result.ok?" · confirmed":" · "+result.reason)});
  }
  q.count=q.commands.length=keep;
}
