/** Shared quotes for the Hearth lobby, production, combat and reports.
 * Units have one battlefield role. A slinger is ranged, a ram is siege,
 * and a scout is neither cavalry nor an infantry recruit. Later-age
 * effects and signature perks aren't advertised by this single-age mode. */
import { SIM_TICK_HZ } from "../world/clock";
import type { SimWorld } from "../worldState";
import type { DataRegistry } from "./registry";
import type { BuildingDef, ResourceCost, UnitDef } from "./schema";

const supported = new Set([
  "gather_food", "gather_water", "gather_wood", "gather_stone", "gather_gold", "gather_copper",
  "building_hp", "build_time", "infantry.hp", "infantry.attack", "infantry.cost_and_time",
  "ranged.range", "ranged.attack", "siege.range", "siege.attack", "hero.hp_time", "support.energy_range",
]);
const classes: Record<string, string> = {
  clubman: "infantry", rock_slinger: "ranged", spiked_ram_cart: "siege", hero_a1: "hero", hearth_shaman: "support",
};

interface Profile {
  ids: string[];
  percentages: Map<string, number>;
}
const profiles = new WeakMap<DataRegistry, Profile[]>();

function profile(registry: DataRegistry, civ: number): Profile | undefined {
  if (civ < 0) return;
  let all = profiles.get(registry);
  if (!all) {
    all = registry.civilizations.map(({ bonuses }) => {
      const ids: string[] = [], percentages = new Map<string, number>();
      for (const id of bonuses) {
        const bonus = registry.civBonusPool.bonuses.find(b => b.id === id);
        if (!bonus) continue;
        const { stat, pct, class: role } = bonus.effect;
        const key = role ? role + "." + stat : stat;
        if (!supported.has(key)) continue;
        ids.push(id);
        percentages.set(key, pct);
        // The compound Hero effect stores HP in pct and duration in its label.
        if (key === "hero.hp_time") {
          const time = bonus.label.match(/(-?\d+)% Hero Train Time/i);
          if (time) percentages.set("hero.train_time", Number(time[1]));
        }
      }
      return { ids, percentages };
    });
    profiles.set(registry, all);
  }
  return all[civ];
}

export function hearthBonusIds(registry: DataRegistry, civIndex: number): readonly string[] {
  return profile(registry, civIndex)?.ids ?? [];
}

export function hearthPct(registry: DataRegistry, civIndex: number, stat: string, role?: string): number {
  return profile(registry, civIndex)?.percentages.get(role ? role + "." + stat : stat) ?? 0;
}

/** Lobby settings are rebound on replay. The actual choice always comes
 * from the saved player table, including after loading a different game. */
const hearthMatches = new WeakSet<SimWorld>();

export function setHearthMode(world: SimWorld, active: boolean): void {
  if (active) hearthMatches.add(world);
  else hearthMatches.delete(world);
}

export function hearthCiv(world: SimWorld, player: number): number {
  return hearthMatches.has(world) ? world.players.civIndex[player] ?? -1 : -1;
}

export function hearthTraining(registry: DataRegistry, civIndex: number, unit: UnitDef) {
  const role = classes[unit.id];
  const pct = hearthPct(registry, civIndex, "cost_and_time", role);
  const time = role === "hero" ? hearthPct(registry, civIndex, "train_time", role) : pct;
  const ticks = Math.round(unit.train_time_s * SIM_TICK_HZ * (100 + time) / 100);
  if (!pct) return { cost: unit.cost, ticks };
  const cost = { ...unit.cost };
  for (const key of Object.keys(cost) as (keyof ResourceCost)[]) {
    cost[key] = Math.round(cost[key] * (100 + pct) / 100);
  }
  return { cost, ticks };
}

export function hearthUnitStats(registry: DataRegistry, civIndex: number, unit: UnitDef) {
  const role = classes[unit.id];
  const hp = hearthPct(registry, civIndex, role === "hero" ? "hp_time" : "hp", role);
  const attack = hearthPct(registry, civIndex, "attack", role);
  const range = hearthPct(registry, civIndex, role === "support" ? "energy_range" : "range", role);
  return {
    hp: Math.round(unit.hp * (100 + hp) / 100),
    attack: unit.attack * (100 + attack) / 100,
    range: unit.range_tiles * (100 + range) / 100,
  };
}

export function hearthBuildingStats(registry: DataRegistry, civIndex: number, building: BuildingDef) {
  const hp = hearthPct(registry, civIndex, "building_hp");
  const time = hearthPct(registry, civIndex, "build_time");
  return {
    hp: Math.round(building.hp * (100 + hp) / 100),
    seconds: building.build_time_s * (100 + time) / 100,
  };
}
