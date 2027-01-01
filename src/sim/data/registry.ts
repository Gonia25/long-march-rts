import { ACTIONS, type CalamityDef } from "./actions";
import { ageDisplayName } from "./ageDisplay";
/**
 * DataRegistry loads and strictly validates all 13 `/data/*.json` files.
 * Fractional gameplay numbers are converted to Fixed 16.16 at load time.
 */

import { fxFromJsonNumber, type Fixed } from "../math/fixed";
import {
  DATA_BUNDLE_KEYS,
  DATA_FILE_NAMES,
  fileNameToBundleKey,
  type DataBundleInput,
  type DataBundleKey,
  type DataFileName,
} from "./files";
import type {
  AgeDef,
  ArmorDamageMatrixDef,
  BuildingDef,
  CampaignDef,
  CivBonusPoolDef,
  CivilizationDef,
  ControlsDef,
  DataRegistryCounts,
  MapsDef,
  MercenaryDef,
  ModesDef,
  ResourceCost,
  ResourcesDef,
  TechnologyDef,
  UnitDef,
} from "./schema";
import {
  DataValidationError,
  expectArray,
  expectBoolean,
  expectCost,
  expectInt,
  expectNumber,
  expectRecord,
  expectString,
  expectStringArray,
  expectStringOrNull,
  isRecord,
  pushIssue,
  uniqueIds,
} from "./validate";

export type JsonReader = (fileName: DataFileName) => Promise<unknown> | unknown;

const RESOURCE_COST_KEYS = ["food", "water", "wood", "stone", "gold", "copper"] as const;

function asCost(raw: Record<string, number>): ResourceCost {
  return {
    food: raw.food ?? 0,
    water: raw.water ?? 0,
    wood: raw.wood ?? 0,
    stone: raw.stone ?? 0,
    gold: raw.gold ?? 0,
    copper: raw.copper ?? 0,
  };
}

function requireFields(
  issues: string[],
  path: string,
  rec: Record<string, unknown>,
  fields: readonly string[],
): void {
  for (const field of fields) {
    if (!(field in rec)) pushIssue(issues, `${path}.${field}`, "missing required field");
  }
}

function parseAges(issues: string[], raw: unknown, resourceIds: readonly string[]): AgeDef[] {
  const arr = expectArray(issues, "ages", raw);
  if (arr === undefined) return [];
  const out: AgeDef[] = [];
  for (let i = 0; i < arr.length; i++) {
    const path = `ages[${i}]`;
    const rec = expectRecord(issues, path, arr[i]);
    if (rec === undefined) continue;
    requireFields(issues, path, rec, [
      "id",
      "name",
      "era",
      "era_index",
      "cost",
      "research_time_s",
      "req_buildings",
      "target_minute",
      "damage_lead_bonus_per_age",
      "damage_lead_cap",
      "summary",
    ]);
    const id = expectInt(issues, `${path}.id`, rec.id);
    const name = expectString(issues, `${path}.name`, rec.name);
    const era = expectString(issues, `${path}.era`, rec.era);
    const eraIndex = expectInt(issues, `${path}.era_index`, rec.era_index);
    const costRaw = expectCost(issues, `${path}.cost`, rec.cost, resourceIds);
    const research = expectInt(issues, `${path}.research_time_s`, rec.research_time_s);
    const req = expectInt(issues, `${path}.req_buildings`, rec.req_buildings);
    const target = expectInt(issues, `${path}.target_minute`, rec.target_minute);
    const lead = expectNumber(issues, `${path}.damage_lead_bonus_per_age`, rec.damage_lead_bonus_per_age);
    const cap = expectNumber(issues, `${path}.damage_lead_cap`, rec.damage_lead_cap);
    const summary = expectString(issues, `${path}.summary`, rec.summary);
    if (
      id === undefined ||
      name === undefined ||
      era === undefined ||
      eraIndex === undefined ||
      costRaw === undefined ||
      research === undefined ||
      req === undefined ||
      target === undefined ||
      lead === undefined ||
      cap === undefined ||
      summary === undefined
    ) {
      continue;
    }
    out.push({
      id,
      name,
      era,
      era_index: eraIndex,
      cost: asCost(costRaw),
      research_time_s: research,
      req_buildings: req,
      target_minute: target,
      damage_lead_bonus_per_age: lead,
      damage_lead_cap: cap,
      damageLeadBonusPerAgeFx: fxFromJsonNumber(lead),
      damageLeadCapFx: fxFromJsonNumber(cap),
      summary,
    });
  }
  for (let i = 0; i < out.length; i++) {
    const age = out[i];
    if (age !== undefined && age.id !== i + 1) {
      pushIssue(issues, `ages[${i}].id`, `expected sequential id ${i + 1}, got ${age.id}`);
    }
  }
  return out;
}

function parseResources(issues: string[], raw: unknown): ResourcesDef | undefined {
  const rec = expectRecord(issues, "resources", raw);
  if (rec === undefined) return undefined;
  const carry = expectInt(issues, "resources.carry_load_base", rec.carry_load_base);
  const radius = expectNumber(issues, "resources.dropoff_bonus_radius_tiles", rec.dropoff_bonus_radius_tiles);
  const tiersRaw = expectArray(issues, "resources.dropoff_tiers", rec.dropoff_tiers);
  const typesRaw = expectArray(issues, "resources.types", rec.types);
  if (carry === undefined || radius === undefined || tiersRaw === undefined || typesRaw === undefined) {
    return undefined;
  }
  const dropoff_tiers = [];
  for (let i = 0; i < tiersRaw.length; i++) {
    const path = `resources.dropoff_tiers[${i}]`;
    const tier = expectRecord(issues, path, tiersRaw[i]);
    if (tier === undefined) continue;
    const structure = expectString(issues, `${path}.structure`, tier.structure);
    const pop = expectInt(issues, `${path}.populated_civilians`, tier.populated_civilians);
    const load = expectInt(issues, `${path}.load_delivered`, tier.load_delivered);
    const bonus = expectInt(issues, `${path}.bonus_pct`, tier.bonus_pct);
    if (structure && pop !== undefined && load !== undefined && bonus !== undefined) {
      dropoff_tiers.push({
        structure,
        populated_civilians: pop,
        load_delivered: load,
        bonus_pct: bonus,
      });
    }
  }
  const types = [];
  for (let i = 0; i < typesRaw.length; i++) {
    const path = `resources.types[${i}]`;
    const t = expectRecord(issues, path, typesRaw[i]);
    if (t === undefined) continue;
    const id = expectString(issues, `${path}.id`, t.id);
    const name = expectString(issues, `${path}.name`, t.name);
    const color = expectString(issues, `${path}.color_hex`, t.color_hex);
    const depletable = expectString(issues, `${path}.depletable`, t.depletable);
    const siteType = expectString(issues, `${path}.site_type`, t.site_type);
    const capacity = expectInt(issues, `${path}.site_capacity`, t.site_capacity);
    const maxCiv = expectInt(issues, `${path}.max_civilians_per_site`, t.max_civilians_per_site);
    const rate = expectNumber(issues, `${path}.base_gather_rate_per_sec`, t.base_gather_rate_per_sec);
    const eraMeaningRec = expectRecord(issues, `${path}.era_meaning`, t.era_meaning);
    if (
      id &&
      name &&
      color &&
      depletable &&
      siteType &&
      capacity !== undefined &&
      maxCiv !== undefined &&
      rate !== undefined &&
      eraMeaningRec
    ) {
      const era_meaning: Record<string, string> = {};
      for (const [k, v] of Object.entries(eraMeaningRec)) {
        const s = expectString(issues, `${path}.era_meaning.${k}`, v);
        if (s) era_meaning[k] = s;
      }
      types.push({
        id,
        name,
        color_hex: color,
        depletable,
        site_type: siteType,
        site_capacity: capacity,
        max_civilians_per_site: maxCiv,
        base_gather_rate_per_sec: rate,
        baseGatherRatePerSecFx: fxFromJsonNumber(rate),
        era_meaning,
      });
    }
  }
  uniqueIds(
    issues,
    "resources.types",
    types.map((t) => t.id),
  );
  return {
    carry_load_base: carry,
    dropoff_bonus_radius_tiles: radius,
    dropoffBonusRadiusTilesFx: fxFromJsonNumber(radius),
    dropoff_tiers,
    types,
  };
}

function parseMatrix(issues: string[], raw: unknown): ArmorDamageMatrixDef | undefined {
  const rec = expectRecord(issues, "armor_damage_matrix", raw);
  if (rec === undefined) return undefined;
  const armor = expectStringArray(issues, "armor_damage_matrix.armor_classes", rec.armor_classes);
  const damage = expectStringArray(issues, "armor_damage_matrix.damage_classes", rec.damage_classes);
  const multipliersRec = expectRecord(issues, "armor_damage_matrix.multipliers", rec.multipliers);
  if (!armor || !damage || !multipliersRec) return undefined;
  uniqueIds(issues, "armor_damage_matrix.armor_classes", armor);
  uniqueIds(issues, "armor_damage_matrix.damage_classes", damage);
  const multipliers: Record<string, Record<string, number>> = {};
  const multipliersFx: Record<string, Record<string, Fixed>> = {};
  for (const dmg of damage) {
    const row = expectRecord(issues, `armor_damage_matrix.multipliers.${dmg}`, multipliersRec[dmg]);
    if (!row) continue;
    multipliers[dmg] = {};
    multipliersFx[dmg] = {};
    for (const arm of armor) {
      const n = expectNumber(issues, `armor_damage_matrix.multipliers.${dmg}.${arm}`, row[arm]);
      if (n !== undefined) {
        multipliers[dmg][arm] = n;
        multipliersFx[dmg][arm] = fxFromJsonNumber(n);
      }
    }
    for (const key of Object.keys(row)) {
      if (!armor.includes(key)) {
        pushIssue(issues, `armor_damage_matrix.multipliers.${dmg}.${key}`, "unknown armor class");
      }
    }
  }
  for (const key of Object.keys(multipliersRec)) {
    if (!damage.includes(key)) {
      pushIssue(issues, `armor_damage_matrix.multipliers.${key}`, "unknown damage class");
    }
  }
  return { armor_classes: armor, damage_classes: damage, multipliers, multipliersFx };
}

function parseBuildings(
  issues: string[],
  raw: unknown,
  resourceIds: readonly string[],
  armorClasses: readonly string[],
): BuildingDef[] {
  const arr = expectArray(issues, "buildings", raw);
  if (!arr) return [];
  const out: BuildingDef[] = [];
  for (let i = 0; i < arr.length; i++) {
    const path = `buildings[${i}]`;
    const rec = expectRecord(issues, path, arr[i]);
    if (!rec) continue;
    requireFields(issues, path, rec, [
      "id",
      "name",
      "age",
      "category",
      "cost",
      "hp",
      "build_time_s",
      "footprint",
      "armor_class",
      "pop_provide",
      "max_per_player",
      "function",
    ]);
    const id = expectString(issues, `${path}.id`, rec.id);
    const name = expectString(issues, `${path}.name`, rec.name);
    const age = expectInt(issues, `${path}.age`, rec.age);
    const category = expectString(issues, `${path}.category`, rec.category);
    const costRaw = expectCost(issues, `${path}.cost`, rec.cost, resourceIds);
    const hp = expectInt(issues, `${path}.hp`, rec.hp);
    const buildTime = expectInt(issues, `${path}.build_time_s`, rec.build_time_s);
    const footprint = expectString(issues, `${path}.footprint`, rec.footprint);
    const armor = expectString(issues, `${path}.armor_class`, rec.armor_class);
    const pop = expectInt(issues, `${path}.pop_provide`, rec.pop_provide);
    const maxPer = expectInt(issues, `${path}.max_per_player`, rec.max_per_player);
    const fn = expectString(issues, `${path}.function`, rec.function);
    if (
      !id ||
      !name ||
      age === undefined ||
      !category ||
      !costRaw ||
      hp === undefined ||
      buildTime === undefined ||
      !footprint ||
      !armor ||
      pop === undefined ||
      maxPer === undefined ||
      !fn
    ) {
      continue;
    }
    if (!armorClasses.includes(armor)) {
      pushIssue(issues, `${path}.armor_class`, `unknown armor class '${armor}'`);
    }
    if (!/^\d+x\d+$/.test(footprint)) {
      pushIssue(issues, `${path}.footprint`, "expected WxH footprint");
    }
    out.push({
      id,
      name,
      age,
      category,
      cost: asCost(costRaw),
      hp,
      build_time_s: buildTime,
      buildTimeFx: fxFromJsonNumber(buildTime),
      footprint,
      armor_class: armor,
      pop_provide: pop,
      max_per_player: maxPer,
      function: fn,
    });
  }
  uniqueIds(
    issues,
    "buildings",
    out.map((b) => b.id),
  );
  return out;
}

function parseUnits(
  issues: string[],
  raw: unknown,
  resourceIds: readonly string[],
  armorClasses: readonly string[],
  damageClasses: readonly string[],
  buildingIds: ReadonlySet<string>,
): UnitDef[] {
  const arr = expectArray(issues, "units", raw);
  if (!arr) return [];
  const out: UnitDef[] = [];
  for (let i = 0; i < arr.length; i++) {
    const path = `units[${i}]`;
    const rec = expectRecord(issues, path, arr[i]);
    if (!rec) continue;
    const id = expectString(issues, `${path}.id`, rec.id);
    const name = expectString(issues, `${path}.name`, rec.name);
    const age = expectInt(issues, `${path}.age`, rec.age);
    const era = expectInt(issues, `${path}.era`, rec.era);
    const buildingId = expectString(issues, `${path}.building_id`, rec.building_id);
    const role = expectString(issues, `${path}.role`, rec.role);
    const line = expectString(issues, `${path}.upgrade_line`, rec.upgrade_line);
    const upgradesFrom = expectStringOrNull(issues, `${path}.upgrades_from`, rec.upgrades_from);
    const costRaw = expectCost(issues, `${path}.cost`, rec.cost, resourceIds);
    const pop = expectInt(issues, `${path}.pop`, rec.pop);
    const train = expectNumber(issues, `${path}.train_time_s`, rec.train_time_s);
    const hardCap = expectInt(issues, `${path}.hard_cap`, rec.hard_cap);
    const hp = expectInt(issues, `${path}.hp`, rec.hp);
    const attack = expectInt(issues, `${path}.attack`, rec.attack);
    const cooldown = expectNumber(issues, `${path}.attack_cooldown_s`, rec.attack_cooldown_s);
    const range = expectNumber(issues, `${path}.range_tiles`, rec.range_tiles);
    const minRange = expectNumber(issues, `${path}.min_range_tiles`, rec.min_range_tiles);
    const speed = expectNumber(issues, `${path}.speed_tiles_s`, rec.speed_tiles_s);
    const armor = expectString(issues, `${path}.armor_class`, rec.armor_class);
    const damage = expectString(issues, `${path}.damage_class`, rec.damage_class);
    const vision = expectNumber(issues, `${path}.vision_tiles`, rec.vision_tiles);
    const abilities = expectStringArray(issues, `${path}.special_abilities`, rec.special_abilities);
    const calamities: CalamityDef[] = [];
    if (rec.calamities !== undefined) {
      const list = expectArray(issues, path+".calamities", rec.calamities) ?? [];
      for (const [index, value] of list.entries()) {
        const location = path+".calamities["+index+"]";
        const spec = expectRecord(issues,location,value);
        if (!spec) continue;
        const action = ACTIONS.find(key => key === spec.id);
        const radius = expectInt(issues,location+".radius",spec.radius);
        const damage = expectInt(issues,location+".damage",spec.damage);
        const seconds = expectInt(issues,location+".seconds",spec.seconds);
        if (line !== "calamity_seer" || !action || action === "launch" || radius === undefined ||
            damage === undefined || seconds === undefined || radius <= 0 || damage < 0 || seconds < 0 ||
            (["blight","gale","ion","flare","gravity"].includes(action) && seconds===0) ||
            calamities.some(row => row.id===action)) {
          pushIssue(issues,location,"invalid seer action");
        } else calamities.push({id:action,radius,damage,seconds});
      }
    }
    const counters = expectStringArray(issues, `${path}.counters`, rec.counters);
    const counteredBy = expectStringArray(issues, `${path}.countered_by`, rec.countered_by);
    if (
      !id ||
      !name ||
      age === undefined ||
      era === undefined ||
      !buildingId ||
      !role ||
      !line ||
      upgradesFrom === undefined ||
      !costRaw ||
      pop === undefined ||
      train === undefined ||
      hardCap === undefined ||
      hp === undefined ||
      attack === undefined ||
      cooldown === undefined ||
      range === undefined ||
      minRange === undefined ||
      speed === undefined ||
      !armor ||
      !damage ||
      vision === undefined ||
      !abilities ||
      !counters ||
      !counteredBy
    ) {
      continue;
    }
    if (!buildingIds.has(buildingId)) {
      pushIssue(issues, `${path}.building_id`, `unknown building '${buildingId}'`);
    }
    if (!armorClasses.includes(armor)) {
      pushIssue(issues, `${path}.armor_class`, `unknown armor class '${armor}'`);
    }
    if (!damageClasses.includes(damage)) {
      pushIssue(issues, `${path}.damage_class`, `unknown damage class '${damage}'`);
    }
    if (minRange !== 0) {
      pushIssue(issues, `${path}.min_range_tiles`, "min_range_tiles must be 0");
    }
    if (hardCap !== 0) {
      pushIssue(issues, `${path}.hard_cap`, "hard_cap must be 0");
    }
    out.push({
      id,
      name,
      age,
      era,
      building_id: buildingId,
      role,
      upgrade_line: line,
      upgrades_from: upgradesFrom,
      cost: asCost(costRaw),
      pop,
      train_time_s: train,
      trainTimeFx: fxFromJsonNumber(train),
      hard_cap: hardCap,
      hp,
      attack,
      attack_cooldown_s: cooldown,
      attackCooldownFx: fxFromJsonNumber(cooldown),
      range_tiles: range,
      rangeTilesFx: fxFromJsonNumber(range),
      min_range_tiles: minRange,
      minRangeTilesFx: fxFromJsonNumber(minRange),
      speed_tiles_s: speed,
      speedTilesFx: fxFromJsonNumber(speed),
      armor_class: armor,
      damage_class: damage,
      vision_tiles: vision,
      visionTilesFx: fxFromJsonNumber(vision),
      special_abilities: abilities,
      ...(calamities.length ? {calamities} : {}),
      counters,
      countered_by: counteredBy,
    });
  }
  uniqueIds(
    issues,
    "units",
    out.map((u) => u.id),
  );
  const ids = new Set(out.map((u) => u.id));
  for (const unit of out) {
    if (unit.upgrades_from !== null && !ids.has(unit.upgrades_from)) {
      pushIssue(issues, `units.${unit.id}.upgrades_from`, `unknown unit '${unit.upgrades_from}'`);
    }
  }
  return out;
}

function optionalNumber(
  issues: string[],
  path: string,
  rec: Record<string, unknown>,
  key: string,
): number | undefined {
  if (!(key in rec) || rec[key] === undefined) return undefined;
  return expectNumber(issues, `${path}.${key}`, rec[key]);
}

function optionalInt(
  issues: string[],
  path: string,
  rec: Record<string, unknown>,
  key: string,
): number | undefined {
  if (!(key in rec) || rec[key] === undefined) return undefined;
  return expectInt(issues, `${path}.${key}`, rec[key]);
}

function optionalBool(
  issues: string[],
  path: string,
  rec: Record<string, unknown>,
  key: string,
): boolean | undefined {
  if (!(key in rec) || rec[key] === undefined) return undefined;
  return expectBoolean(issues, `${path}.${key}`, rec[key]);
}

function optionalString(
  issues: string[],
  path: string,
  rec: Record<string, unknown>,
  key: string,
): string | undefined {
  if (!(key in rec) || rec[key] === undefined) return undefined;
  return expectString(issues, `${path}.${key}`, rec[key]);
}

function parseMercenaries(
  issues: string[],
  raw: unknown,
  resourceIds: readonly string[],
  armorClasses: readonly string[],
  damageClasses: readonly string[],
): MercenaryDef[] {
  const arr = expectArray(issues, "mercenaries", raw);
  if (!arr) return [];
  const out: MercenaryDef[] = [];
  for (let i = 0; i < arr.length; i++) {
    const path = `mercenaries[${i}]`;
    const rec = expectRecord(issues, path, arr[i]);
    if (!rec) continue;
    const id = expectString(issues, `${path}.id`, rec.id);
    const name = expectString(issues, `${path}.name`, rec.name);
    const upgradeLine = expectString(issues, `${path}.upgrade_line`, rec.upgrade_line);
    const upgradesFrom = expectStringOrNull(issues, `${path}.upgrades_from`, rec.upgrades_from);
    const tier = expectInt(issues, `${path}.tier`, rec.tier);
    const line = expectString(issues, `${path}.line`, rec.line);
    const unlock = expectInt(issues, `${path}.unlock_age`, rec.unlock_age);
    const obsolete = expectInt(issues, `${path}.obsolete_age`, rec.obsolete_age);
    const costRaw = expectCost(issues, `${path}.cost`, rec.cost, resourceIds);
    const pop = expectInt(issues, `${path}.pop`, rec.pop);
    const train = expectNumber(issues, `${path}.train_time_s`, rec.train_time_s);
    const hardCap = expectInt(issues, `${path}.hard_cap`, rec.hard_cap);
    const hp = expectInt(issues, `${path}.hp`, rec.hp);
    const attack = expectInt(issues, `${path}.attack`, rec.attack);
    const cooldown = expectNumber(issues, `${path}.attack_cooldown_s`, rec.attack_cooldown_s);
    const range = expectNumber(issues, `${path}.range_tiles`, rec.range_tiles);
    const minRange = expectNumber(issues, `${path}.min_range_tiles`, rec.min_range_tiles);
    const speed = expectNumber(issues, `${path}.speed_tiles_s`, rec.speed_tiles_s);
    const armor = expectString(issues, `${path}.armor_class`, rec.armor_class);
    const damage = expectString(issues, `${path}.damage_class`, rec.damage_class);
    const vision = expectNumber(issues, `${path}.vision_tiles`, rec.vision_tiles);
    const stealth = expectString(issues, `${path}.stealth_mechanic`, rec.stealth_mechanic);
    const escape = expectString(issues, `${path}.escape_boost`, rec.escape_boost);
    const weaknesses = expectString(issues, `${path}.weaknesses`, rec.weaknesses);
    const counters = expectStringArray(issues, `${path}.counters`, rec.counters);
    const counteredBy = expectStringArray(issues, `${path}.countered_by`, rec.countered_by);
    if (
      !id ||
      !name ||
      !upgradeLine ||
      upgradesFrom === undefined ||
      tier === undefined ||
      !line ||
      unlock === undefined ||
      obsolete === undefined ||
      !costRaw ||
      pop === undefined ||
      train === undefined ||
      hardCap === undefined ||
      hp === undefined ||
      attack === undefined ||
      cooldown === undefined ||
      range === undefined ||
      minRange === undefined ||
      speed === undefined ||
      !armor ||
      !damage ||
      vision === undefined ||
      !stealth ||
      !escape ||
      !weaknesses ||
      !counters ||
      !counteredBy
    ) {
      continue;
    }
    if (!armorClasses.includes(armor)) {
      pushIssue(issues, `${path}.armor_class`, `unknown armor class '${armor}'`);
    }
    if (!damageClasses.includes(damage)) {
      pushIssue(issues, `${path}.damage_class`, `unknown damage class '${damage}'`);
    }
    if (minRange !== 0) pushIssue(issues, `${path}.min_range_tiles`, "min_range_tiles must be 0");
    if (hardCap !== 0) pushIssue(issues, `${path}.hard_cap`, "hard_cap must be 0");

    const merc: MercenaryDef = {
      id,
      name,
      upgrade_line: upgradeLine,
      upgrades_from: upgradesFrom,
      tier,
      line,
      unlock_age: unlock,
      obsolete_age: obsolete,
      cost: asCost(costRaw),
      pop,
      train_time_s: train,
      trainTimeFx: fxFromJsonNumber(train),
      hard_cap: hardCap,
      hp,
      attack,
      attack_cooldown_s: cooldown,
      attackCooldownFx: fxFromJsonNumber(cooldown),
      range_tiles: range,
      rangeTilesFx: fxFromJsonNumber(range),
      min_range_tiles: minRange,
      minRangeTilesFx: fxFromJsonNumber(minRange),
      speed_tiles_s: speed,
      speedTilesFx: fxFromJsonNumber(speed),
      armor_class: armor,
      damage_class: damage,
      vision_tiles: vision,
      visionTilesFx: fxFromJsonNumber(vision),
      stealth_mechanic: stealth,
      escape_boost: escape,
      weaknesses,
      counters,
      countered_by: counteredBy,
    };

    const hasAbility = optionalBool(issues, path, rec, "has_active_ability_button");
    if (hasAbility !== undefined) merc.has_active_ability_button = hasAbility;
    const restealth = optionalNumber(issues, path, rec, "restealth_ooc_seconds");
    if (restealth !== undefined) {
      merc.restealth_ooc_seconds = restealth;
      merc.restealthOocFx = fxFromJsonNumber(restealth);
    }
    const backstabArc = optionalNumber(issues, path, rec, "backstab_arc_deg");
    if (backstabArc !== undefined) merc.backstab_arc_deg = backstabArc;
    const backstabMul = optionalNumber(issues, path, rec, "backstab_multiplier");
    if (backstabMul !== undefined) {
      merc.backstab_multiplier = backstabMul;
      merc.backstabMultiplierFx = fxFromJsonNumber(backstabMul);
    }
    const escapePct = optionalNumber(issues, path, rec, "passive_escape_boost_pct");
    if (escapePct !== undefined) merc.passive_escape_boost_pct = escapePct;
    const escapeS = optionalNumber(issues, path, rec, "passive_escape_boost_s");
    if (escapeS !== undefined) {
      merc.passive_escape_boost_s = escapeS;
      merc.passiveEscapeBoostFx = fxFromJsonNumber(escapeS);
    }
    const carry = optionalString(issues, path, rec, "war_crucible_carryover");
    if (carry !== undefined) merc.war_crucible_carryover = carry;
    const poisonDur = optionalNumber(issues, path, rec, "poison_duration_s");
    if (poisonDur !== undefined) {
      merc.poison_duration_s = poisonDur;
      merc.poisonDurationFx = fxFromJsonNumber(poisonDur);
    }
    const poisonStacks = optionalInt(issues, path, rec, "poison_max_stacks");
    if (poisonStacks !== undefined) merc.poison_max_stacks = poisonStacks;
    const grace = optionalNumber(issues, path, rec, "stealth_grace_after_first_poison_s");
    if (grace !== undefined) {
      merc.stealth_grace_after_first_poison_s = grace;
      merc.stealthGraceAfterFirstPoisonFx = fxFromJsonNumber(grace);
    }
    const detCd = optionalNumber(issues, path, rec, "detonator_cooldown_s");
    if (detCd !== undefined) {
      merc.detonator_cooldown_s = detCd;
      merc.detonatorCooldownFx = fxFromJsonNumber(detCd);
    }
    const detDmg = optionalInt(issues, path, rec, "detonator_damage");
    if (detDmg !== undefined) merc.detonator_damage = detDmg;
    const detFuse = optionalNumber(issues, path, rec, "detonator_fuse_s");
    if (detFuse !== undefined) {
      merc.detonator_fuse_s = detFuse;
      merc.detonatorFuseFx = fxFromJsonNumber(detFuse);
    }
    const detPlant = optionalNumber(issues, path, rec, "detonator_plant_time_s");
    if (detPlant !== undefined) {
      merc.detonator_plant_time_s = detPlant;
      merc.detonatorPlantTimeFx = fxFromJsonNumber(detPlant);
    }
    out.push(merc);
  }
  uniqueIds(
    issues,
    "mercenaries",
    out.map((m) => m.id),
  );
  const ids = new Set(out.map((m) => m.id));
  for (const merc of out) {
    if (merc.upgrades_from !== null && !ids.has(merc.upgrades_from)) {
      pushIssue(issues, `mercenaries.${merc.id}.upgrades_from`, `unknown mercenary '${merc.upgrades_from}'`);
    }
  }
  return out;
}

function parseTechnologies(
  issues: string[],
  raw: unknown,
  resourceIds: readonly string[],
  buildingIds: ReadonlySet<string>,
): TechnologyDef[] {
  const arr = expectArray(issues, "technologies", raw);
  if (!arr) return [];
  const out: TechnologyDef[] = [];
  for (let i = 0; i < arr.length; i++) {
    const path = `technologies[${i}]`;
    const rec = expectRecord(issues, path, arr[i]);
    if (!rec) continue;
    const id = expectString(issues, `${path}.id`, rec.id);
    const name = expectString(issues, `${path}.name`, rec.name);
    const age = expectInt(issues, `${path}.age`, rec.age);
    const category = expectString(issues, `${path}.category`, rec.category);
    const buildingId = expectString(issues, `${path}.building_id`, rec.building_id);
    const costRaw = expectCost(issues, `${path}.cost`, rec.cost, resourceIds);
    const time = expectInt(issues, `${path}.research_time_s`, rec.research_time_s);
    const effect = expectString(issues, `${path}.effect`, rec.effect);
    if (!id || !name || age === undefined || !category || !buildingId || !costRaw || time === undefined || !effect) {
      continue;
    }
    if (!buildingIds.has(buildingId)) {
      pushIssue(issues, `${path}.building_id`, `unknown building '${buildingId}'`);
    }
    out.push({
      id,
      name,
      age,
      category,
      building_id: buildingId,
      cost: asCost(costRaw),
      research_time_s: time,
      researchTimeFx: fxFromJsonNumber(time),
      effect,
    });
  }
  uniqueIds(
    issues,
    "technologies",
    out.map((t) => t.id),
  );
  return out;
}

function parseControls(issues: string[], raw: unknown): ControlsDef | undefined {
  const rec = expectRecord(issues, "controls", raw);
  if (!rec) return undefined;
  requireFields(issues, "controls", rec, [
    "version",
    "primary_platform",
    "camera",
    "attack_move",
    "touch_controls",
    "pc_hotkeys",
    "hud_layouts",
    "persistent_orders",
    "settings",
  ]);
  expectString(issues, "controls.version", rec.version);
  expectString(issues, "controls.primary_platform", rec.primary_platform);
  const camera = expectRecord(issues, "controls.camera", rec.camera);
  if (camera) {
    expectNumber(issues, "controls.camera.pitch_deg", camera.pitch_deg);
    expectNumber(issues, "controls.camera.zoom_min_tiles", camera.zoom_min_tiles);
    expectNumber(issues, "controls.camera.zoom_default_tiles", camera.zoom_default_tiles);
    expectNumber(issues, "controls.camera.zoom_max_tiles", camera.zoom_max_tiles);
  }
  const attackMove = expectRecord(issues, "controls.attack_move", rec.attack_move);
  if (attackMove) {
    expectNumber(issues, "controls.attack_move.aggro_radius_tiles", attackMove.aggro_radius_tiles);
    expectNumber(issues, "controls.attack_move.chase_leash_tiles", attackMove.chase_leash_tiles);
    expectNumber(
      issues,
      "controls.attack_move.corridor_max_deviation_tiles",
      attackMove.corridor_max_deviation_tiles,
    );
  }
  expectRecord(issues, "controls.touch_controls", rec.touch_controls);
  expectRecord(issues, "controls.pc_hotkeys", rec.pc_hotkeys);
  expectRecord(issues, "controls.hud_layouts", rec.hud_layouts);
  expectRecord(issues, "controls.persistent_orders", rec.persistent_orders);
  expectRecord(issues, "controls.settings", rec.settings);
  return rec;
}

function parseCivBonusPool(issues: string[], raw: unknown): CivBonusPoolDef | undefined {
  const rec = expectRecord(issues, "civ_bonus_pool", raw);
  if (!rec) return undefined;
  const total = expectInt(issues, "civ_bonus_pool.total_civ_points", rec.total_civ_points);
  const maxUp = expectInt(
    issues,
    "civ_bonus_pool.max_in_game_unit_upgrades_per_stat",
    rec.max_in_game_unit_upgrades_per_stat,
  );
  const maxTiers = expectInt(issues, "civ_bonus_pool.max_combined_stat_tiers", rec.max_combined_stat_tiers);
  const rule = expectString(issues, "civ_bonus_pool.escalating_cost_rule", rec.escalating_cost_rule);
  const bonusesRaw = expectArray(issues, "civ_bonus_pool.bonuses", rec.bonuses);
  if (total === undefined || maxUp === undefined || maxTiers === undefined || !rule || !bonusesRaw) {
    return undefined;
  }
  const bonuses = [];
  for (let i = 0; i < bonusesRaw.length; i++) {
    const path = `civ_bonus_pool.bonuses[${i}]`;
    const b = expectRecord(issues, path, bonusesRaw[i]);
    if (!b) continue;
    const id = expectString(issues, `${path}.id`, b.id);
    const category = expectString(issues, `${path}.category`, b.category);
    const label = expectString(issues, `${path}.label`, b.label);
    const cost = expectInt(issues, `${path}.cost_pts`, b.cost_pts);
    const effectRec = expectRecord(issues, `${path}.effect`, b.effect);
    if (!id || !category || !label || cost === undefined || !effectRec) continue;
    const stat = expectString(issues, `${path}.effect.stat`, effectRec.stat);
    const pct = expectNumber(issues, `${path}.effect.pct`, effectRec.pct);
    if (!stat || pct === undefined) continue;
    const effect: { stat: string; pct: number; class?: string } = { stat, pct };
    if ("class" in effectRec) {
      const cls = expectString(issues, `${path}.effect.class`, effectRec.class);
      if (cls) effect.class = cls;
    }
    bonuses.push({ id, category, label, cost_pts: cost, effect });
  }
  uniqueIds(
    issues,
    "civ_bonus_pool.bonuses",
    bonuses.map((b) => b.id),
  );
  return {
    total_civ_points: total,
    max_in_game_unit_upgrades_per_stat: maxUp,
    max_combined_stat_tiers: maxTiers,
    escalating_cost_rule: rule,
    bonuses,
  };
}

function parseCivilizations(
  issues: string[],
  raw: unknown,
  bonusIds: ReadonlySet<string>,
  expectedPoints: number | undefined,
): CivilizationDef[] {
  const arr = expectArray(issues, "civilizations", raw);
  if (!arr) return [];
  const out: CivilizationDef[] = [];
  for (let i = 0; i < arr.length; i++) {
    const path = `civilizations[${i}]`;
    const rec = expectRecord(issues, path, arr[i]);
    if (!rec) continue;
    const id = expectString(issues, `${path}.id`, rec.id);
    const name = expectString(issues, `${path}.name`, rec.name);
    const region = expectString(issues, `${path}.region`, rec.region);
    const architecture = expectString(issues, `${path}.architecture_set`, rec.architecture_set);
    const emblem = expectString(issues, `${path}.emblem`, rec.emblem);
    const points = expectInt(issues, `${path}.points_spent`, rec.points_spent);
    const bonuses = expectStringArray(issues, `${path}.bonuses`, rec.bonuses);
    const perk = expectString(issues, `${path}.signature_perk`, rec.signature_perk);
    const playstyle = expectString(issues, `${path}.playstyle`, rec.playstyle);
    if (!id || !name || !region || !architecture || !emblem || points === undefined || !bonuses || !perk || !playstyle) {
      continue;
    }
    if (expectedPoints !== undefined && points !== expectedPoints) {
      pushIssue(issues, `${path}.points_spent`, `expected ${expectedPoints}, got ${points}`);
    }
    for (const bonusId of bonuses) {
      if (!bonusIds.has(bonusId)) {
        pushIssue(issues, `${path}.bonuses`, `unknown bonus '${bonusId}'`);
      }
    }
    out.push({
      id,
      name,
      region,
      architecture_set: architecture,
      emblem,
      points_spent: points,
      bonuses,
      signature_perk: perk,
      playstyle,
    });
  }
  uniqueIds(
    issues,
    "civilizations",
    out.map((c) => c.id),
  );
  return out;
}

function parseMaps(issues: string[], raw: unknown): MapsDef | undefined {
  const rec = expectRecord(issues, "maps", raw);
  if (!rec) return undefined;
  const sizesRaw = expectArray(issues, "maps.sizes", rec.sizes);
  const typesRaw = expectArray(issues, "maps.types", rec.types);
  if (!sizesRaw || !typesRaw) return undefined;
  const sizes = [];
  for (let i = 0; i < sizesRaw.length; i++) {
    const path = `maps.sizes[${i}]`;
    const s = expectRecord(issues, path, sizesRaw[i]);
    if (!s) continue;
    const id = expectString(issues, `${path}.id`, s.id);
    const name = expectString(issues, `${path}.name`, s.name);
    const w = expectInt(issues, `${path}.width_tiles`, s.width_tiles);
    const h = expectInt(issues, `${path}.height_tiles`, s.height_tiles);
    const recPlayers = expectString(issues, `${path}.recommended_players`, s.recommended_players);
    const maxPlayers = expectInt(issues, `${path}.max_players`, s.max_players);
    if (id && name && w !== undefined && h !== undefined && recPlayers && maxPlayers !== undefined) {
      sizes.push({
        id,
        name,
        width_tiles: w,
        height_tiles: h,
        recommended_players: recPlayers,
        max_players: maxPlayers,
      });
    }
  }
  const types = [];
  for (let i = 0; i < typesRaw.length; i++) {
    const path = `maps.types[${i}]`;
    const t = expectRecord(issues, path, typesRaw[i]);
    if (!t) continue;
    const id = expectString(issues, `${path}.id`, t.id);
    const name = expectString(issues, `${path}.name`, t.name);
    const water = expectInt(issues, `${path}.water_pct`, t.water_pct);
    const forest = expectInt(issues, `${path}.forest_pct`, t.forest_pct);
    const description = expectString(issues, `${path}.description`, t.description);
    if (id && name && water !== undefined && forest !== undefined && description) {
      types.push({ id, name, water_pct: water, forest_pct: forest, description });
    }
  }
  uniqueIds(
    issues,
    "maps.sizes",
    sizes.map((s) => s.id),
  );
  uniqueIds(
    issues,
    "maps.types",
    types.map((t) => t.id),
  );
  return { sizes, types };
}

function parseModes(issues: string[], raw: unknown, resourceIds: readonly string[]): ModesDef | undefined {
  const rec = expectRecord(issues, "modes", raw);
  if (!rec) return undefined;
  const popOptsRaw = expectArray(issues, "modes.population_per_player_options", rec.population_per_player_options);
  const popDefault = expectInt(issues, "modes.population_per_player_default", rec.population_per_player_default);
  const noCaps = expectBoolean(issues, "modes.no_other_hard_caps", rec.no_other_hard_caps);
  const modesRaw = expectArray(issues, "modes.game_modes", rec.game_modes);
  const lobby = expectRecord(issues, "modes.lobby_settings", rec.lobby_settings);
  const tools = expectRecord(issues, "modes.single_player_tools", rec.single_player_tools);
  if (!popOptsRaw || popDefault === undefined || noCaps === undefined || !modesRaw || !lobby || !tools) {
    return undefined;
  }
  const population_per_player_options: number[] = [];
  for (let i = 0; i < popOptsRaw.length; i++) {
    const n = expectInt(issues, `modes.population_per_player_options[${i}]`, popOptsRaw[i]);
    if (n !== undefined) population_per_player_options.push(n);
  }
  if (!population_per_player_options.includes(popDefault)) {
    pushIssue(issues, "modes.population_per_player_default", "default pop is not in options");
  }
  const game_modes = [];
  for (let i = 0; i < modesRaw.length; i++) {
    const path = `modes.game_modes[${i}]`;
    const m = expectRecord(issues, path, modesRaw[i]);
    if (!m) continue;
    const id = expectString(issues, `${path}.id`, m.id);
    const name = expectString(issues, `${path}.name`, m.name);
    const costRaw = expectCost(issues, `${path}.starting_resources`, m.starting_resources, resourceIds);
    const description = expectString(issues, `${path}.description`, m.description);
    if (id && name && costRaw && description) {
      game_modes.push({ id, name, starting_resources: asCost(costRaw), description });
    }
  }
  uniqueIds(
    issues,
    "modes.game_modes",
    game_modes.map((m) => m.id),
  );
  return {
    population_per_player_options,
    population_per_player_default: popDefault,
    no_other_hard_caps: noCaps,
    game_modes,
    lobby_settings: lobby,
    single_player_tools: tools,
  };
}

function parseCampaign(issues: string[], raw: unknown): CampaignDef | undefined {
  const rec = expectRecord(issues, "campaign", raw);
  if (!rec) return undefined;
  const tut = expectRecord(issues, "campaign.tutorial_campaign", rec.tutorial_campaign);
  const story = expectRecord(issues, "campaign.story_campaign", rec.story_campaign);
  const editor = expectRecord(issues, "campaign.scenario_editor", rec.scenario_editor);
  if (!tut || !story || !editor) return undefined;
  const tutTitle = expectString(issues, "campaign.tutorial_campaign.title", tut.title);
  const tutMissionsRaw = expectArray(issues, "campaign.tutorial_campaign.missions", tut.missions);
  const storyTitle = expectString(issues, "campaign.story_campaign.title", story.title);
  const storySetting = expectString(issues, "campaign.story_campaign.setting", story.setting);
  const storyMissionsRaw = expectArray(issues, "campaign.story_campaign.missions", story.missions);
  const milestone = expectString(issues, "campaign.scenario_editor.milestone", editor.milestone);
  const features = expectStringArray(issues, "campaign.scenario_editor.features", editor.features);
  if (
    !tutTitle ||
    !tutMissionsRaw ||
    !storyTitle ||
    !storySetting ||
    !storyMissionsRaw ||
    !milestone ||
    !features
  ) {
    return undefined;
  }
  const tutorialMissions = [];
  for (let i = 0; i < tutMissionsRaw.length; i++) {
    const path = `campaign.tutorial_campaign.missions[${i}]`;
    const m = expectRecord(issues, path, tutMissionsRaw[i]);
    if (!m) continue;
    const id = expectString(issues, `${path}.id`, m.id);
    const name = expectString(issues, `${path}.name`, m.name);
    const age = expectInt(issues, `${path}.age`, m.age);
    const teaches = expectString(issues, `${path}.teaches`, m.teaches);
    if (id && name && age !== undefined && teaches) tutorialMissions.push({ id, name, age, teaches });
  }
  const storyMissions = [];
  for (let i = 0; i < storyMissionsRaw.length; i++) {
    const path = `campaign.story_campaign.missions[${i}]`;
    const m = expectRecord(issues, path, storyMissionsRaw[i]);
    if (!m) continue;
    const id = expectString(issues, `${path}.id`, m.id);
    const name = expectString(issues, `${path}.name`, m.name);
    const ages = expectString(issues, `${path}.ages`, m.ages);
    const civ = expectString(issues, `${path}.civ`, m.civ);
    const hero = expectString(issues, `${path}.hero`, m.hero);
    const objective = expectString(issues, `${path}.objective`, m.objective);
    if (id && name && ages && civ && hero && objective) {
      storyMissions.push({ id, name, ages, civ, hero, objective });
    }
  }
  uniqueIds(
    issues,
    "campaign.tutorial_campaign.missions",
    tutorialMissions.map((m) => m.id),
  );
  uniqueIds(
    issues,
    "campaign.story_campaign.missions",
    storyMissions.map((m) => m.id),
  );
  return {
    tutorial_campaign: { title: tutTitle, missions: tutorialMissions },
    story_campaign: { title: storyTitle, setting: storySetting, missions: storyMissions },
    scenario_editor: { milestone, features },
  };
}

function indexById<T extends { id: string }>(items: readonly T[]): Map<string, T> {
  const map = new Map<string, T>();
  for (const item of items) map.set(item.id, item);
  return map;
}

/**
 * Immutable, validated catalog of every `/data/*.json` file.
 * Construct with {@link DataRegistry.fromBundle} or {@link DataRegistry.load}.
 */
export class DataRegistry {
  readonly ages: readonly AgeDef[];
  readonly resources: ResourcesDef;
  readonly armorDamageMatrix: ArmorDamageMatrixDef;
  readonly buildings: readonly BuildingDef[];
  readonly units: readonly UnitDef[];
  readonly mercenaries: readonly MercenaryDef[];
  readonly technologies: readonly TechnologyDef[];
  readonly controls: ControlsDef;
  readonly civBonusPool: CivBonusPoolDef;
  readonly civilizations: readonly CivilizationDef[];
  readonly maps: MapsDef;
  readonly modes: ModesDef;
  readonly campaign: CampaignDef;

  readonly agesById: ReadonlyMap<number, AgeDef>;
  readonly buildingsById: ReadonlyMap<string, BuildingDef>;
  readonly unitsById: ReadonlyMap<string, UnitDef>;
  readonly mercenariesById: ReadonlyMap<string, MercenaryDef>;
  readonly technologiesById: ReadonlyMap<string, TechnologyDef>;
  readonly civilizationsById: ReadonlyMap<string, CivilizationDef>;

  private constructor(init: {
    ages: AgeDef[];
    resources: ResourcesDef;
    armorDamageMatrix: ArmorDamageMatrixDef;
    buildings: BuildingDef[];
    units: UnitDef[];
    mercenaries: MercenaryDef[];
    technologies: TechnologyDef[];
    controls: ControlsDef;
    civBonusPool: CivBonusPoolDef;
    civilizations: CivilizationDef[];
    maps: MapsDef;
    modes: ModesDef;
    campaign: CampaignDef;
  }) {
    this.ages = init.ages;
    this.resources = init.resources;
    this.armorDamageMatrix = init.armorDamageMatrix;
    this.buildings = init.buildings;
    this.units = init.units;
    this.mercenaries = init.mercenaries;
    this.technologies = init.technologies;
    this.controls = init.controls;
    this.civBonusPool = init.civBonusPool;
    this.civilizations = init.civilizations;
    this.maps = init.maps;
    this.modes = init.modes;
    this.campaign = init.campaign;
    this.agesById = new Map(init.ages.map((a) => [a.id, a]));
    this.buildingsById = indexById(init.buildings);
    this.unitsById = indexById(init.units);
    this.mercenariesById = indexById(init.mercenaries);
    this.technologiesById = indexById(init.technologies);
    this.civilizationsById = indexById(init.civilizations);
  }

  /** Validate an already-parsed bundle. Throws {@link DataValidationError} on any issue. */
  static fromBundle(bundle: DataBundleInput): DataRegistry {
    const issues: string[] = [];
    for (const key of DATA_BUNDLE_KEYS) {
      if (bundle[key] === undefined) pushIssue(issues, key, "missing data file");
    }

    const resources = parseResources(issues, bundle.resources);
    const resourceIds = resources?.types.map((t) => t.id) ?? [...RESOURCE_COST_KEYS];
    if (resources) {
      for (const required of RESOURCE_COST_KEYS) {
        if (!resourceIds.includes(required)) {
          pushIssue(issues, "resources.types", `missing resource '${required}'`);
        }
      }
    }

    const ages = parseAges(issues, bundle.ages, resourceIds);
    const matrix = parseMatrix(issues, bundle.armor_damage_matrix);
    const armorClasses = matrix?.armor_classes ?? [];
    const damageClasses = matrix?.damage_classes ?? [];
    const buildings = parseBuildings(issues, bundle.buildings, resourceIds, armorClasses);
    const buildingIds = new Set(buildings.map((b) => b.id));
    const units = parseUnits(issues, bundle.units, resourceIds, armorClasses, damageClasses, buildingIds);
    const mercenaries = parseMercenaries(issues, bundle.mercenaries, resourceIds, armorClasses, damageClasses);
    const technologies = parseTechnologies(issues, bundle.technologies, resourceIds, buildingIds);
    const controls = parseControls(issues, bundle.controls);
    const civBonusPool = parseCivBonusPool(issues, bundle.civ_bonus_pool);
    const bonusIds = new Set(civBonusPool?.bonuses.map((b) => b.id) ?? []);
    const civilizations = parseCivilizations(
      issues,
      bundle.civilizations,
      bonusIds,
      civBonusPool?.total_civ_points,
    );
    const maps = parseMaps(issues, bundle.maps);
    const modes = parseModes(issues, bundle.modes, resourceIds);
    const campaign = parseCampaign(issues, bundle.campaign);

    if (maps && !maps.types.some((t) => t.id === "random")) {
      pushIssue(issues, "maps.types", "missing Random map type");
    }

    if (
      issues.length > 0 ||
      !resources ||
      !matrix ||
      !controls ||
      !civBonusPool ||
      !maps ||
      !modes ||
      !campaign
    ) {
      if (!resources) pushIssue(issues, "resources", "failed to parse");
      if (!matrix) pushIssue(issues, "armor_damage_matrix", "failed to parse");
      if (!controls) pushIssue(issues, "controls", "failed to parse");
      if (!civBonusPool) pushIssue(issues, "civ_bonus_pool", "failed to parse");
      if (!maps) pushIssue(issues, "maps", "failed to parse");
      if (!modes) pushIssue(issues, "modes", "failed to parse");
      if (!campaign) pushIssue(issues, "campaign", "failed to parse");
      throw new DataValidationError(issues);
    }

    return new DataRegistry({
      ages,
      resources,
      armorDamageMatrix: matrix,
      buildings,
      units,
      mercenaries,
      technologies,
      controls,
      civBonusPool,
      civilizations,
      maps,
      modes,
      campaign,
    });
  }

  /** Load every data file through `reader`, then validate. */
  static async load(reader: JsonReader): Promise<DataRegistry> {
    const partial: Partial<Record<DataBundleKey, unknown>> = {};
    for (const fileName of DATA_FILE_NAMES) {
      partial[fileNameToBundleKey(fileName)] = await reader(fileName);
    }
    const registry=DataRegistry.fromBundle(partial as DataBundleInput);
    // Keep an old cached age catalogue fully validated, including its
    // progression rules; only display the current build's approved labels.
    for(const age of registry.ages)age.name=ageDisplayName(age.id,age.name);
    return registry;
  }

  /** Lookup a damage multiplier as Fixed 16.16. */
  damageMultiplierFx(damageClass: string, armorClass: string): Fixed {
    const row = this.armorDamageMatrix.multipliersFx[damageClass];
    const value = row?.[armorClass];
    if (value === undefined) {
      throw new Error(`No multiplier for ${damageClass} vs ${armorClass}`);
    }
    return value;
  }

  warriorHeroes(): readonly UnitDef[] {
    return this.units.filter((u) => u.upgrade_line === "hero_warrior");
  }

  counts(): DataRegistryCounts {
    const mapTypesExcludingRandom = this.maps.types.filter((t) => t.id !== "random").length;
    return {
      ages: this.ages.length,
      resources: this.resources.types.length,
      buildings: this.buildings.length,
      units: this.units.length,
      warriorHeroes: this.warriorHeroes().length,
      mercenaries: this.mercenaries.length,
      technologies: this.technologies.length,
      civilizations: this.civilizations.length,
      mapTypes: this.maps.types.length,
      mapTypesExcludingRandom,
      mapSizes: this.maps.sizes.length,
      modes: this.modes.game_modes.length,
      tutorialMissions: this.campaign.tutorial_campaign.missions.length,
      storyMissions: this.campaign.story_campaign.missions.length,
    };
  }
}

export { DATA_FILE_NAMES, DATA_BUNDLE_KEYS, DataValidationError };
export type { DataBundleInput, DataFileName, DataBundleKey };

/** Type guard used by loaders that receive unknown JSON. */
export function isDataBundleInput(value: unknown): value is DataBundleInput {
  if (!isRecord(value)) return false;
  return DATA_BUNDLE_KEYS.every((k) => k in value);
}
