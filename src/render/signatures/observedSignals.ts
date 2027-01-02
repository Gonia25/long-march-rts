import type { SnapshotEntity } from "../types";
import { isPoseDiscontinuity } from "../poseContinuity";
import { EntityFlag, RESOURCE_CHANNEL_COUNT } from "../../sim/worldState";
import { MAX_PLAYERS } from "../../sim/world/capacity";
import { NavalOrder } from "../../sim/world/navalOrders";
import { ANIM_BIT_CAST } from "../../sim/world/siteDisplay";

export type ObservedSignatureSignal = "cast" | "work";

/** A pure renderer-side cue predicate over consecutive *raw visible* actor
 * rows. Caller must supply visible membership for both snapshots, drop known
 * reused/removed slots and reset history on seek/reconnect. No receiver,
 * target, destination, hidden state or gameplay action is inferred here.
 * Snapshot identity has no generation tag; do not treat this as proof of
 * identity beyond these conservative continuity and caller lifecycle gates. */
export function observedSignatureContinuity(
  previous: SnapshotEntity | undefined,
  current: SnapshotEntity,
  previousTick: number,
  tick: number,
): boolean {
  const gap = tick - previousTick;
  if (!previous || !Number.isSafeInteger(gap) || gap < 1 || gap > 4 ||
      !Number.isSafeInteger(tick) || !Number.isSafeInteger(previousTick) || previousTick < 0 ||
      previous.slot !== current.slot || previous.owner !== current.owner || previous.typeIndex !== current.typeIndex ||
      !Number.isSafeInteger(current.slot) || current.slot < 0 || !Number.isSafeInteger(current.typeIndex) || current.typeIndex < 0 ||
      !Number.isInteger(current.owner) || current.owner < 0 || current.owner >= MAX_PLAYERS ||
      previous.hpMax !== current.hpMax || !(current.hpMax > 0) ||
      !(previous.hp > 0) || !(current.hp > 0) ||
      previous.hp > previous.hpMax || current.hp > current.hpMax ||
      ![previous.posX,previous.posY,current.posX,current.posY].every(Number.isFinite) ||
      isPoseDiscontinuity(current.posX-previous.posX,current.posY-previous.posY,gap)) return false;
  const hidden = EntityFlag.Stealthed | EntityFlag.Garrisoned | EntityFlag.HomeResident;
  if (!(previous.flags & EntityFlag.Alive) || !(current.flags & EntityFlag.Alive) ||
      ((previous.flags | current.flags) & hidden) !== 0) return false;

  return true;
}

export function observedSignatureSignal(
  previous: SnapshotEntity | undefined,current:SnapshotEntity,previousTick:number,tick:number,signal:ObservedSignatureSignal,
):boolean {
  if(!previous||!observedSignatureContinuity(previous,current,previousTick,tick))return false;

  // The actual native cast bit is an ephemeral source-only successful result,
  // not a guard or a cooldown heuristic. Repeated/coalesced held bit = omit.
  if (signal === "cast") return previous.animBits !== undefined && current.animBits !== undefined &&
    !(previous.animBits & ANIM_BIT_CAST) && !!(current.animBits & ANIM_BIT_CAST);
  if (signal !== "work") return false;

  // A fishing catch is actual positive carried cargo. Native fishing changes
  // to FishDropoff on the final gain. Its arrival system runs after movement,
  // so a legitimate gain can coexist with a movement bit in that raw tick.
  // Movement alone, deposit, missing legacy cargo and wrong order are not cues.
  const before = previous.carryAmount, after = current.carryAmount;
  const resource = current.carryResource;
  if (before === undefined || after === undefined || resource === undefined ||
      !Number.isInteger(before) || !Number.isInteger(after) || before < 0 || after <= before ||
      !Number.isInteger(resource) || resource < 0 || resource >= RESOURCE_CHANNEL_COUNT ||
      (before > 0 && previous.carryResource !== resource)) return false;
  return current.orderType === NavalOrder.Fishing ||
    (previous.orderType === NavalOrder.Fishing && current.orderType === NavalOrder.FishDropoff);
}
