import { hearthBonusIds, hearthPct } from "../../sim/data/hearthBonuses";
import type { DataRegistry } from "../../sim/data/registry";
import { defaultSkirmishLobbyConfig, parseLobbySettings } from "../../sim/serialization/lobbySettings";

export interface HearthChoice {
  player: string;
  opponent: string;
  map: string;
  difficulty: string;
  seed: number;
}

export interface HearthCouncil {
  registry: DataRegistry;
  preview(index: number): void;
  play(choice: HearthChoice): void;
}

/** Campaign tutorials, quick play and custom duels share the same Age I rules. */
export function hearthDuel(registry: DataRegistry, choice?: HearthChoice) {
  const match = defaultSkirmishLobbyConfig(registry);
  match.crowdNavigationVersion=1;
  match.terrainTheme="primal";
  match.mapTypeId = "river_valley";
  match.mapSizeId = "tiny";
  match.startAge = match.endAge = 1;
  match.gameModeId = "standard";
  match.tribute = match.diplomacy = false;
  if (choice) {
    const known = (id: string) => registry.civilizations.some(c => c.id === id);
    if (known(choice.player)) match.slots[0]!.civId = choice.player;
    if (known(choice.opponent)) match.slots[1]!.civId = choice.opponent;
    if (registry.maps.types.some(map => map.id === choice.map)) match.mapTypeId = choice.map;
    if (parseLobbySettings(registry).aiDifficulties.includes(choice.difficulty)) match.slots[1]!.aiDifficulty = choice.difficulty;
    if (Number.isInteger(choice.seed) && choice.seed > 0 && choice.seed <= 999999) match.seed = choice.seed;
  }
  return match;
}

const NAMES: Readonly<Record<string, string>> = {
  eco_food_20: "Food gathering",
  eco_water_20: "Water gathering",
  eco_gold_20: "Gold mining",
  eco_copper_20: "Copper mining",
  eco_stone_20: "Stone gathering",
  eco_wood_20: "Wood gathering",
  eco_build_time_20: "Construction time",
  eco_bldg_hp_25: "Building health",
  mil_inf_hp_20: "Clubman health",
  mil_inf_atk_20: "Clubman attack",
  mil_inf_cost_15: "Clubman cost and training time",
  mil_ranged_atk_20: "Slinger attack",
  mil_ranged_rng_15: "Slinger range",
  mil_siege_rng_15: "Ram reach",
  mil_siege_atk_25: "Ram attack",
  mil_priest_energy_25: "Shaman healing range",
  mil_hero_hp_25: "Hero health",
};

function modifier(pct: number) {
  return (pct < 0 ? "−" : "+") + Math.abs(pct) + "%";
}

export function benefits(registry: DataRegistry, index: number) {
  const list: {stat: string; value: string}[] = [];
  for (const id of hearthBonusIds(registry, index)) {
    const def = registry.civBonusPool.bonuses.find(b => b.id === id);
    const stat = NAMES[id];
    if (!stat || !def) continue;
    list.push({stat, value: modifier(def.effect.pct)});
    if (id === "mil_hero_hp_25") {
      const rate = hearthPct(registry, index, "train_time", "hero");
      if (rate) list.push({stat: "Hero training time", value: modifier(rate)});
    }
  }
  return list;
}

/** Early-game guidance only. The same people appear in later ages. */
export const COUNSEL: Readonly<Record<string,string>> = {
  civ_valen: "Send your first workers to the river and berries. Keep slingers behind a line of clubmen.",
  civ_khorvath: "Secure the stone near your hill. Your walls can hold while you assemble a ram crew.",
  civ_solari: "Keep a shaman just behind your clubmen. Long healing reach makes that line hard to break.",
  civ_vargos: "Hunt early for food. Let your hero hold the enemy in place while slingers fire.",
  civ_mireth: "Screen your slingers with low-cost clubmen and keep fresh recruits on the way.",
  civ_alder: "Cut a path through the woods. Your slingers can strike from beyond an enemy line.",
  civ_drakkar: "Gather timber early and send your hero into the first clash alongside the clubmen.",
  civ_bastion: "Fortify a narrow crossing and hold it with clubmen. Bring up rams for the counterattack.",
  civ_ferrum: "Take the copper seam and build forward. Your rams can open the way into a defended camp.",
  civ_zephyria: "Work the richest seams early and put a hero at the head of your first war band.",
  civ_kemet: "Anchor your defense with strong buildings and keep your shaman safely behind them.",
  civ_nexus: "Raise a forward camp. Concentrate your slingers on one target at a time.",
  civ_redmarch: "Turn an early food surplus into a wave of clubmen. Send a ram once the defenders fall back.",
  civ_dunes: "Station workers at the spring and scout for a second gold seam before the enemy arrives.",
  civ_aether: "Send your hero ahead to draw out defenders, then attack the exposed buildings with rams.",
};
