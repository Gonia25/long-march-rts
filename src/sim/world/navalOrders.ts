/** The legacy order byte reserves 0–6 for combat and 10–14 for the
 * economy. A passenger retains its original slot, stats and owner in
 * the save but is absent from ground targeting, fog and snapshots. */
import type { UnitDef, MercenaryDef } from "../data/schema";
import type { EntitySoA } from "../worldState";

export const enum NavalOrder {
  Embark = 15,
  Embarked = 16,
  Land = 17,
  Fishing = 18,
  FishDropoff = 19,
}

export function embarked(e: EntitySoA, i: number): boolean {
  return e.alive[i] === 0 && e.orderType[i] === NavalOrder.Embarked;
}

/** Integer credits avoid rounding errors for the steam transport's
 * mixed limit of twenty infantry or six tanks. The save validator and
 * embark orders use the same immutable loading plan. */
export interface LoadingPlan {
  capacity: number;
  tankLimit: number;
  credits: number;
}

const plans = new WeakMap<UnitDef, LoadingPlan>();
export function loadingPlan(vessel: UnitDef | undefined): LoadingPlan | undefined {
  if (vessel?.upgrade_line !== "naval_transport") return;
  let plan = plans.get(vessel);
  if (plan) return plan;
  const text = vessel.special_abilities.join(" ");
  const capacity = Number(/carries (\d+)/i.exec(text)?.[1] ?? 0);
  const tankLimit = Number(/(\d+) tanks/i.exec(text)?.[1] ?? capacity);
  if (!capacity || !tankLimit) return;
  plan = { capacity, tankLimit, credits: capacity * tankLimit };
  plans.set(vessel, plan);
  return plan;
}

export function seatCost(plan: LoadingPlan, passenger: UnitDef | MercenaryDef | undefined): number {
  if (!passenger || passenger.armor_class === "naval_hull" || passenger.armor_class === "air_unit") return Infinity;
  return passenger.upgrade_line === "cavalry_to_ap_tank" && passenger.armor_class === "heavy_armor"
    ? plan.capacity : plan.tankLimit;
}

// A ship uses its non-negative slot. A fort shares the reserved-passenger
// representation but never aliases a ship (or the -1 no-target sentinel).
export function fortTarget(slot:number):number {return -slot-2;}
