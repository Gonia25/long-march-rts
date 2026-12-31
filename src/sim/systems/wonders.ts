/**
 * Wonder construction effects and victory countdowns for Ages 5–18.
 * Countdown length is parsed from `/data/modes.json` and wonder `function`
 * strings. Destroying a Wonder cancels its countdown.
 */

import { enjoysWonder, refreshWonders } from "../world/wonderBenefits";
import { addStock } from "../world/session";
import { resourceIndexOf } from "../world/dataAccess";
import { buildingHealthPct } from "../data/advances";
import { tryGetCombatPathing, FOG_VISIBLE } from "../pathing/session";
import { arePlayersHostile } from "../serialization/matchRules";
import { fxFromInt } from "../math/fixed";
import { secondsFxToTicks } from "../pathing/fxUtil";
import { SIM_TICK_HZ } from "../world/clock";
import type { EconomySession } from "../world/session";
import { wondersAllowed } from "../serialization/matchRules";
import {
  bindModernSim,
  buildingDefAtSlot,
  isBuildingComplete,
  requireModernSim,
} from "./powerGrid";

function optionalMatch(text: string, pattern: RegExp): number | undefined {
  const match = pattern.exec(text);
  const raw = match?.[1];
  if (raw === undefined) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

export function wonderCountdownSeconds(session: EconomySession, wonderId: string): number {
  const wonder = session.registry.buildingsById.get(wonderId);
  if (wonder === undefined) throw new Error(`buildings.json missing ${wonderId}`);
  const fromWonder =
    optionalMatch(wonder.function, /(\d+)\s*-?\s*min(?:ute)?s?/i) ??
    optionalMatch(wonder.function, /(\d+)\s*-\s*minute/i);
  if (fromWonder !== undefined) return fromWonder * 60;
  const mode = session.registry.modes.game_modes.find((row) => row.id === "wonder_race");
  if (mode === undefined) throw new Error("modes.json missing wonder_race");
  if (wonderId === "wonder_singularity_core") {
    const singularity = optionalMatch(mode.description, /Singularity Core:\s*(\d+)\s*minutes/i);
    if (singularity === undefined) throw new Error("wonder_race missing Singularity Core minutes");
    return singularity * 60;
  }
  const minutes = optionalMatch(mode.description, /(\d+)\s*minutes/i);
  if (minutes === undefined) throw new Error("wonder_race missing countdown minutes");
  return minutes * 60;
}

export function wondersEnabled(session: EconomySession): boolean {
  const toggles = session.registry.modes.lobby_settings.toggles;
  const dataDefault =
    typeof toggles === "object" && toggles !== null && "wonders" in toggles
      ? (toggles as { wonders?: unknown }).wonders !== false
      : true;
  return dataDefault && wondersAllowed(session.world);
}

/** Work from the unboosted catalogue to avoid compounding on a second
 * Citadel, restoration or a new defense built inside the hold timer. */
function protectFortifications(session:EconomySession,owner:number):void{
  const def=session.registry.buildingsById.get("wonder_iron_spire");
  const pct=optionalMatch(def?.function??"",/\+(\d+)% HP/i)??0;
  const b=session.world.buildings;
  for(let i=0;i<b.count;i++){
    if(b.owner[i]!==owner || !isBuildingComplete(session,i))continue;
    const type=buildingDefAtSlot(session,i);
    if(!type || !/(?:_wall|_tower|watchtower|wall_gate)$/.test(type.id))continue;
    const max=type.hp+Math.round(type.hp*buildingHealthPct(session.registry,session.researched[owner],type)/100)+
      Math.trunc(type.hp*pct/100);
    const delta=max-b.hpMax[i]!;
    if(delta>0){
      b.hpMax[i]=max;
      b.hp[i]=b.hp[i]!+delta;
    }
  }
}

function signalProduction(session:EconomySession,owner:number):void{
  const combat=tryGetCombatPathing(session.world);
  const fog=combat?.fog[owner];
  if(!fog || !combat)return;
  const b=session.world.buildings;
  for(let i=0;i<b.count;i++){
    if(!isBuildingComplete(session,i) || !arePlayersHostile(session.world,owner,b.owner[i]!))continue;
    const type=buildingDefAtSlot(session,i);
    if(type?.id!=="home_base" && type?.category!=="military" && type?.id!=="sanctuary")continue;
    // Only the building's occupied anchor cell is required by both
    // perception and the renderer. Never stamp a vision/detection circle.
    fog[combat.grid.index(b.tileX[i]!,b.tileY[i]!)]=FOG_VISIBLE;
  }
}

function tetherIncome(session:EconomySession,slot:number,owner:number,description:string,ticks:number):void{
  const rate=optionalMatch(description,/\+(\d+)\/min/i)??0;
  const previous=Math.floor((ticks-1)*rate/(60*SIM_TICK_HZ));
  const amount=Math.floor(ticks*rate/(60*SIM_TICK_HZ))-previous;
  if(amount)for(const id of ["gold","copper"]){
    addStock(session,owner,resourceIndexOf(session.registry,id),amount,slot);
  }
}

/** Arm completed Wonders, tick countdowns, cancel on destruction, award victory. */
export function stepWonders(session: EconomySession): void {
  const state = bindModernSim(session);
  if (session.winner>=0 || !wondersEnabled(session)) return;
  const b = session.world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    const def = buildingDefAtSlot(session, slot);
    const isWonder = def?.category === "wonder";
    if (!isWonder) continue;
    const owner = b.owner[slot] ?? 0;
    const alive = b.alive[slot] === 1 && (b.hp[slot] ?? 0) > 0;
    if (!alive || session.world.players.defeated[owner]) {
      state.wonderArmed[slot] = 0;
      state.wonderTicks[slot] = 0;
      continue;
    }
    if (!isBuildingComplete(session, slot)) continue;
    if ((state.wonderArmed[slot] ?? 0) !== 1) {
      const seconds = wonderCountdownSeconds(session, def.id);
      state.wonderTicks[slot] = secondsFxToTicks(fxFromInt(seconds), SIM_TICK_HZ);
      state.wonderArmed[slot] = 1;

    }
    state.wonderTicks[slot] = (state.wonderTicks[slot] ?? 0) - 1;
    if(def.id==="wonder_orbital_elevator"){
      tetherIncome(session,slot,owner,def.function,wonderCountdownSeconds(session,def.id)*SIM_TICK_HZ-state.wonderTicks[slot]!);
    }
    if ((state.wonderTicks[slot] ?? 0) <= 0) {
      session.winner = owner;
      session.world.match.winner = owner;
      return; // A later structure must not overwrite this match's first winner.
    }
  }

  if(session.world.players.age.some(age=>age>=5)){
    refreshWonders(session);
    for(let p=0;p<session.world.players.count;p++){
      if(enjoysWonder(session,p,"wonder_iron_spire"))protectFortifications(session,p);
      if(enjoysWonder(session,p,"wonder_world_observatory"))signalProduction(session,p);
    }
  }
}

export function wonderCountdownRemainingTicks(session: EconomySession, wonderSlot: number): number {
  const state = requireModernSim(session);
  if ((state.wonderArmed[wonderSlot] ?? 0) !== 1) return 0;
  return state.wonderTicks[wonderSlot] ?? 0;
}

export function wonderGatherBonusPct(session: EconomySession, playerId: number, resourceId: string): number {
  if (!enjoysWonder(session, playerId, "wonder_grand_aqueduct")) return 0;
  const wonder = session.registry.buildingsById.get("wonder_grand_aqueduct");
  if (wonder === undefined) return 0;
  if (resourceId !== "food" && resourceId !== "water") return 0;
  return optionalMatch(wonder.function, /\+(\d+)% Water & Food/i) ?? optionalMatch(wonder.function, /\+(\d+)%/) ?? 0;
}
