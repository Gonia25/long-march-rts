/** Hearth Age opening and sustained production. All spending goes through player commands. */
import { fxFromInt } from "../math/fixed";
import { openTile } from "../pathing/perimeter";
import { endAgeReached } from "../serialization/matchRules";
import { SIM_TICK_HZ } from "../world/clock";
import { farmsPerGranary, farmWorkersPerPlot, parseFootprint } from "../world/dataAccess";
import { OrderKind, SiteKind } from "../world/session";
import { Terrain } from "../world/tileMap";
import { getPlayerStock } from "../worldState";
import { canAfford } from "./content";
import { chooseCounterUnit } from "./counterCompDirector";
import { hearthPace, prioritizesMilitary } from "./hearthPace";
import type { DirectorContext } from "./types";

export function homeSlot(ctx: DirectorContext): number | undefined {
  return ctx.perception.ownBuildings.find(slot => buildingName(ctx, slot) === "home_base")
    ?? ctx.perception.ownBuildings[0];
}

function buildingName(ctx: DirectorContext, slot: number): string | undefined {
  return ctx.runtime.registry.buildings[ctx.world.buildings.typeIndex[slot] ?? 0]?.id;
}

function stock(ctx: DirectorContext, index: number): number {
  return getPlayerStock(ctx.world, ctx.playerId, index);
}

function siteLimit(ctx: DirectorContext, site: number): number {
  const kind = ctx.world.match.siteKind[site];
  if (kind === SiteKind.Farm) return farmWorkersPerPlot(ctx.runtime.registry);
  if (kind === SiteKind.Sheep || kind === SiteKind.Deer || kind === SiteKind.FlushedDeer) return 3;
  const type = ctx.world.resourceSites.resourceIndex[site] ?? 0;
  return ctx.runtime.registry.resources.types[type]?.max_civilians_per_site || Infinity;
}

/** Balance the workforce by jobs already assigned, including workers returning a load. */
export function staffHearth(ctx: DirectorContext): void {
  const { world, playerId, runtime, perception } = ctx;
  const { entities: e, resourceSites: sites, match: m, buildings: b, tick } = world;
  const home = homeSlot(ctx);
  const fog = runtime.fogByPlayer[playerId];
  if (home === undefined || !fog) return;
  const hx = (b.tileX[home] ?? 0) + 2, hy = (b.tileY[home] ?? 0) + 2;
  const jobs = [0, 0, 0, 0, 0, 0];
  const idle: number[] = [];
  for (const id of perception.civilians) {
    if (e.orderType[id] === OrderKind.Build || e.orderType[id] === OrderKind.Move) continue;
    const site = m.assignedSite[id] ?? -1;
    const r = sites.resourceIndex[site];
    if (r !== undefined && sites.alive[site] && (sites.remaining[site] ?? 0) > 0) jobs[r] = (jobs[r] ?? 0) + 1;
    else if (e.orderType[id] !== OrderKind.Dropoff) idle.push(id);
  }
  if (!idle.length && tick % (10 * SIM_TICK_HZ)) return;
  // Early growth uses mostly food + timber. After the first camp, move spare hands onto
  // water and stone for ranged troops, then metal for upgrades and healers.
  const n = perception.civilians.length;
  const weights = [
    stock(ctx, 0) < 140 ? 57 : stock(ctx, 0) > 400 ? 30 : 47,
    stock(ctx, 1) < 100 ? 26 : n < 8 ? 12 : 18,
    stock(ctx, 2) < 120 ? 35 : 21,
    stock(ctx, 3) < 120 ? 19 : n < 8 ? 7 : 12,
    perception.age > 1 && stock(ctx, 4) < 300 ? 10 : n >= 14 && stock(ctx, 4) < 120 ? 8 : 0,
    perception.age > 1 && stock(ctx, 5) < 350 ? 13 : n >= 12 && stock(ctx, 5) < 100 ? 8 : 0,
  ];
  if (!idle.length) {
    // At most one empty-handed worker switches every ten seconds. Harvesters
    // delivering cargo keep their jobs until after drop-off.
    let lowest = Infinity, donor = -1;
    for (const id of perception.civilians) {
      if (m.carryAmount[id] || e.orderType[id] !== OrderKind.Gather) continue;
      const r = sites.resourceIndex[m.assignedSite[id] ?? -1] ?? -1;
      if ((jobs[r] ?? 0) <= 1) continue;
      const ratio = Math.floor((weights[r] ?? 0) * 100 / (jobs[r] ?? 1));
      if (ratio < lowest) { lowest = ratio; donor = id; }
    }
    const demand = Math.max(...weights.map((w, r) => Math.floor(w * 100 / ((jobs[r] ?? 0) + 1))));
    if (donor < 0 || demand * 4 <= lowest * 5) return;
    idle.push(donor);
  }
  const reserved = new Map<number, number>();
  for (const id of idle) {
    const x = (e.posX[id] ?? 0) >> 16, y = (e.posY[id] ?? 0) >> 16;
    let choice = -1, priority = -1, bestDistance = Infinity;
    for (let site = 0; site < sites.count; site++) {
      if (!sites.alive[site] || (sites.remaining[site] ?? 0) <= 0) continue;
      const r = sites.resourceIndex[site] ?? 0;
      const weight = weights[r] ?? 0;
      if (!weight) continue;
      const score = Math.floor(weight * 100 / ((jobs[r] ?? 0) + 1));
      if (score < priority) continue;
      const sx = sites.tileX[site] ?? 0, sy = sites.tileY[site] ?? 0;
      if (fog.cells[sy * fog.width + sx] !== 2) continue;
      const kind = m.siteKind[site];
      if (kind === SiteKind.Aquifer) continue;
      if (kind === SiteKind.Farm) {
        const farm = m.siteOwnerFarm[site] ?? -1;
        if (b.owner[farm] !== playerId || !m.buildingComplete[farm]) continue;
      }
      const occupied = (sites.gatherers[site] ?? 0) + (reserved.get(site) ?? 0);
      if (occupied >= siteLimit(ctx, site)) continue;
      const haul = (sx - hx) ** 2 + (sy - hy) ** 2;
      if (haul > 24 ** 2) continue;
      const distance = 2 * haul + (sx - x) ** 2 + (sy - y) ** 2 + occupied * 12;
      if (score === priority && distance >= bestDistance) continue;
      choice = site;
      bestDistance = distance;
      priority = score;
    }
    if (choice < 0 || m.assignedSite[id] === choice) return;
    reserved.set(choice, (reserved.get(choice) ?? 0) + 1);
    const r = sites.resourceIndex[choice] ?? 0;
    jobs[r] = (jobs[r] ?? 0) + 1;
    ctx.commands.push({ type: "gather", entityIds: [id], siteId: choice, playerId, tick });
  }
}

/** A food hub needs arable land around the silo. Prefer ground with
 * four possible planting directions so the economy can keep replacing
 * losses once the herds are exhausted. */
function fieldPenalty(ctx: DirectorContext, x: number, y: number): number {
  const { world, playerId, runtime } = ctx;
  const fog = runtime.fogByPlayer[playerId];
  let blocked = 0;
  for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]] as const) {
    let clear = true;
    for (let j = y + dy; j < y + dy + 2; j++) {
      for (let i = x + dx; i < x + dx + 2; i++) {
        if (!fog?.cells[j * runtime.mapWidth + i] || !openTile(world, i, j)) clear = false;
      }
    }
    if (!clear) blocked++;
  }
  return blocked * 90;
}

/** Leave an access lane around each foundation, even when building a dense village. */
function findPad(
  ctx: DirectorContext, anchor: number | { x: number; y: number }, buildingId: string,
): { x: number; y: number } | undefined {
  const { world, runtime, playerId } = ctx;
  const { buildings: b, match: m } = world;
  const def = runtime.registry.buildingsById.get(buildingId);
  const fog = runtime.fogByPlayer[playerId];
  if (!def || !fog) return;
  const { w, h } = parseFootprint(def.footprint);
  const ax = typeof anchor === "number" ? b.tileX[anchor] ?? 0 : anchor.x;
  const ay = typeof anchor === "number" ? b.tileY[anchor] ?? 0 : anchor.y;
  const farm = buildingId === "farm_plot";
  const radius = runtime.registry.resources.dropoff_bonus_radius_tiles;
  const extent = farm ? radius : 13;
  const silos = farm ? [] : ctx.perception.ownBuildings.filter(i => buildingName(ctx, i) === "granary_silo");
  let best = Infinity, pad: {x: number; y: number} | undefined;
  for (let dy = -extent; dy <= extent; dy++) {
    for (let dx = -extent; dx <= extent; dx++) {
      if (farm && dx * dx + dy * dy > extent ** 2) continue;
      const x = ax + dx, y = ay + dy;
      const cost = (dx * 2 + w - 4) ** 2 + (dy * 2 + h - 4) ** 2;
      if (cost >= best || x < 1 || y < 1 || x + w >= m.mapWidth || y + h >= m.mapHeight) continue;
      let good = true, obstacles = 0;
      for (let j = y - 1; j <= y + h && good; j++) {
        for (let i = x - 1; i <= x + w; i++) {
          const index = j * m.mapWidth + i;
          if (!fog.cells[index] || !openTile(world, i, j) || m.tiles[index] === Terrain.Ford) {
            // Prefer a complete path around a building. Forest villages can
            // also use a site with a partial perimeter if the footprint fits.
            if (i >= x && i < x + w && j >= y && j < y + h || ++obstacles > 3) {
              good = false;
              break;
            }
          }
        }
      }
      if (!good || cost + 160 * obstacles >= best) continue;
      const fields = buildingId === "granary_silo" ? fieldPenalty(ctx, x, y) : 0;
      const nearSilo = silos.some(i => (x - (b.tileX[i] ?? 0)) ** 2 + (y - (b.tileY[i] ?? 0)) ** 2 <= radius ** 2);
      const score = cost + 160 * obstacles + fields + (nearSilo ? 120 : 0);
      if (score >= best) continue;
      best = score;
      pad = { x: fxFromInt(x), y: fxFromInt(y) };
    }
  }
  return pad;
}

export function buildHearth(ctx: DirectorContext): void {
  const { world, playerId, runtime, perception } = ctx;
  const { entities: e, buildings: b, match: m, players, tick } = world;
  const home = homeSlot(ctx);
  if (!perception.civilians.length) return;
  if (perception.civilians.some(id => e.orderType[id] === OrderKind.Build)) return;
  if (home === undefined) {
    // Nomad starts have no place to bank a load. Use only the workers'
    // explored ground and actual stock, including after losing a settlement.
    if (tick > 90 * SIM_TICK_HZ && (perception.civilians.length < 2 || perception.scoutedEnemies.length)) return;
    const crew = perception.civilians.slice(0, 6);
    const center = (coords: Int32Array) => Math.floor(
      crew.reduce((sum, id) => sum + (coords[id] ?? 0), 0) / (crew.length * fxFromInt(1))) - 2;
    const anchor = { x: center(e.posX), y: center(e.posY) };
    for (const buildingId of ["home_base", "supply_outpost"]) {
      const def = runtime.registry.buildingsById.get(buildingId);
      if (!def || !canAfford(world, runtime.registry, playerId, def.cost)) continue;
      const pad = findPad(ctx, anchor, buildingId);
      if (!pad) continue;
      ctx.commands.push({ type: "build", tick, playerId, entityIds: crew, buildingId, ...pad });
      return;
    }
    return;
  }
  const availableWorkers = perception.civilians.filter(id => e.orderType[id] !== OrderKind.Move);
  const builder = availableWorkers.find(id => e.orderType[id] === OrderKind.None)
    ?? availableWorkers.find(id => !m.carryAmount[id]) ?? availableWorkers[0];
  if (builder === undefined) return;
  const slots = perception.ownBuildings;
  const stalled = slots.find(i => !m.buildingComplete[i]);
  if (stalled !== undefined) {
    ctx.commands.push({ type: "repair", tick, playerId, buildingSlot: stalled, entityIds: [builder] });
    return;
  }

  const count = (id: string) => slots.filter(i => buildingName(ctx, i) === id).length;
  const silos = slots.filter(i => buildingName(ctx, i) === "granary_silo");
  const cap = players.popCap[playerId] ?? 0;
  const lowHousing = cap - (players.pop[playerId] ?? 0) <= 5 && cap < m.lobbyPopCap;
  const plans: string[] = [];
  if (!count("home_base")) plans.push("home_base");
  if (lowHousing) plans.push("dwelling");
  if (!count("war_camp")) plans.push("war_camp");
  if (perception.age > 1 || endAgeReached(world, playerId)) {
    const opening = perception.age === 1 && prioritizesMilitary(ctx.difficulty)
      ? ["sling_grounds", "granary_silo"] : ["granary_silo", "sling_grounds"];
    for (const id of opening) if (!count(id)) plans.push(id);
    const farms = count("farm_plot");
    if (silos.length && !farms) plans.push("farm_plot");
    if (perception.age === 2 && count("watchtower") < 2) plans.push("watchtower");
    if (perception.age === 3 && !count("corral_stables")) plans.push("corral_stables");
    if (perception.age === 3 && !count("timber_fort")) plans.push("timber_fort");
    if (!count("cartwright_pit")) plans.push("cartwright_pit");
    if (!count("timber_yard")) plans.push("timber_yard");
    if (!count("sanctuary")) plans.push("sanctuary");
    const desiredFarms = Math.min(6, Math.floor(perception.civilians.length / 3));
    if (silos.length && farms > 0 && farms < desiredFarms) plans.push("farm_plot");
  }
  for (const buildingId of plans) {
    const def = runtime.registry.buildingsById.get(buildingId);
    if (!def) continue;
    if (!canAfford(world, runtime.registry, playerId, def.cost)) {
      if (buildingId === "cartwright_pit" || buildingId === "dwelling") break;
      continue;
    }
    let pad: { x: number; y: number } | undefined;
    if (buildingId === "farm_plot") {
      for (const silo of silos) {
        if (slots.filter(id => m.farmSilo[id] === silo).length >= farmsPerGranary(runtime.registry)) continue;
        pad = findPad(ctx, silo, buildingId);
        if (pad) break;
      }
      // A cramped first granary may run out of legal sites. Opening a
      // second cluster costs the same resources as it does for a player.
      if (!pad && silos.length === 1 && count("farm_plot") < 4) plans.push("granary_silo");
    } else pad = findPad(ctx, home, buildingId);
    if (!pad) continue;
    ctx.commands.push({ type: "build", tick, playerId, entityIds: [builder], buildingId, ...pad });
    return;
  }
  // Patch badly damaged buildings between waves, never use a builder as a combat tank.
  if (!perception.scoutedEnemies.length) {
    const damaged = slots.find(i => (b.hp[i] ?? 0) * 4 < (b.hpMax[i] ?? 0) * 3);
    if (damaged !== undefined) ctx.commands.push({ type: "repair", tick, playerId, buildingSlot: damaged, entityIds: [builder] });
  }
}

export function trainHearth(ctx: DirectorContext): void {
  const { world, playerId, runtime, perception } = ctx;
  const { players, entities: e, buildings: b, tick } = world;
  const { registry } = runtime;
  const available = (id: string) => perception.ownBuildings.find(i =>
    buildingName(ctx, i) === id && world.match.buildingComplete[i] && !b.queueCount[i]);
  const home = available("home_base");
  const civs = perception.civilians.length;
  const army = perception.military;
  const count = (id: string) => army.filter(i => registry.units[e.typeIndex[i] ?? 0]?.id === id).length;
  const canAdvance = !endAgeReached(world, playerId);
  const next = registry.agesById.get(perception.age + 1);
  const ready = canAdvance && next && perception.ownBuildings.filter(i => world.match.buildingComplete[i] &&
    registry.buildings[b.typeIndex[i] ?? 0]?.age === perception.age).length >= next.req_buildings;
  if (ready && next && home !== undefined && (world.match.ageUpBuilding[playerId] ?? -1) < 0 &&
      canAfford(world, registry, playerId, { ...next.cost, food: next.cost.food + 80, wood: next.cost.wood + 50 })) {
    ctx.commands.push({ type: "ageUp", tick, playerId, buildingSlot: home });
    return;
  }
  const slotsLeft = (players.popCap[playerId] ?? 0) - (players.pop[playerId] ?? 0);
  const train = (unitId: string) => {
    const unit = registry.unitsById.get(unitId);
    if (!unit || unit.pop > slotsLeft || !canAfford(world, registry, playerId, unit.cost)) return false;
    const buildingSlot = available(unit.building_id);
    if (buildingSlot === undefined) return false;
    ctx.commands.push({ type: "train", tick, playerId, buildingSlot, unitId });
    return true;
  };
  const hub = homeSlot(ctx);
  const localRaid = hub !== undefined && perception.scoutedEnemies.some(enemy => enemy.typeId !== "civilian" &&
    ((enemy.x >> 16) - (b.tileX[hub] ?? 0) - 2) ** 2 + ((enemy.y >> 16) - (b.tileY[hub] ?? 0) - 2) ** 2 < 15 ** 2);
  // Harder opponents field a balanced escort before investing in siege.
  // They replenish those guards ahead of upgrades when an attack is visible.
  const earlyArmy = perception.age === 1 && prioritizesMilitary(ctx.difficulty);
  const staffingEscort = earlyArmy && !canAdvance && army.length < 8 && civs >= 8;
  if (staffingEscort || (earlyArmy && localRaid)) {
    const melee = count("clubman") <= count("rock_slinger");
    if (train(melee ? "clubman" : "rock_slinger") || train(melee ? "rock_slinger" : "clubman")) return;
  }
  if (canAdvance && perception.age === 1) {
    // Ensure an escort before banking the age cost. The next age needs an income, too.
    if (!army.length && civs >= 7 && train("clubman")) return;
    if (civs < 10) train("civilian");
    return;
  }

  if (ready && perception.age > 1 && civs >= 15 && !localRaid) {
    // Once the required defences are standing, bank the next advance.
    // The alarm below can still interrupt saving to counter an actual raid.
    return;
  }
  if (perception.age > 1 && perception.scoutedEnemies.length && (localRaid || !army.length || civs < 12)) {
    const counter = chooseCounterUnit(ctx);
    if (counter && train(counter.id)) return;
  }
  const seconds = Math.floor(tick / SIM_TICK_HZ);
  const has = (id: string) => perception.ownBuildings.some(i => buildingName(ctx, i) === id);
  const wood = stock(ctx, 2);
  const workers = ctx.difficulty === "easy" ? 17 : ctx.difficulty === "normal" ? 22 : 26;
  const budgetEscort = staffingEscort && seconds < 125 && stock(ctx, 0) < 120;
  if (!budgetEscort && civs < workers && (civs < 13 || !army.length || slotsLeft >= 3) && train("civilian")) return;
  if (army.length >= 3 && !has("cartwright_pit") && wood < 120 && seconds < 180) return;
  if (slotsLeft <= 5 && wood < 60 && !perception.scoutedEnemies.length) return;
  if (canAdvance && army.length >= 7 && !localRaid && civs >= 15) return;
  const researched = runtime.researchedTechs[playerId];
  for (const id of ["tech_a1_eco", "tech_timber_axes", "tech_a1_util", "tech_a1_mil"]) {
    if (researched?.has(id) || civs < (id === "tech_a1_eco" ? 9 : 13)) continue;
    const tech = registry.technologiesById.get(id);
    if (!tech || !canAfford(world, registry, playerId, tech.cost)) continue;
    const buildingSlot = available(tech.building_id);
    if (buildingSlot !== undefined) {
      ctx.commands.push({ type: "research", tick, playerId, buildingSlot, techId: id });
      return;
    }
  }

  const pace = hearthPace(ctx.difficulty, playerId, seconds);
  if (pace && army.length >= pace.armyLimit && !localRaid) return;
  const club = perception.age === 3 ? "copper_axeman" : perception.age === 2 ? "flint_spearman" : "clubman";
  const ranged = perception.age === 1 ? "rock_slinger" : "shortbowman";
  const siege = perception.age === 3 ? "copper_war_cart" : "spiked_ram_cart";
  if (perception.age === 1 && seconds > 210 && !count("hero_a1")) {
    if (train("hero_a1")) return;
    // A mature camp can occasionally bank its next harvest for a leader.
    // Never hold back reinforcements when a raid is already in sight.
    if (home !== undefined && slotsLeft >= 3 && army.length >= 8 && civs >= 18 &&
        seconds % 180 >= 95 && !perception.scoutedEnemies.length) return;
  }
  if (!count("trail_scout") && seconds < 180 && train("trail_scout")) return;
  if (army.length >= 3 && count(siege) * 5 < army.length && train(siege)) return;
  if (army.length >= 6 && count("hearth_shaman") * 9 < army.length && train("hearth_shaman")) return;
  if (count(ranged) <= count(club) && train(ranged)) return;
  if (!train(club)) train(ranged);
}
