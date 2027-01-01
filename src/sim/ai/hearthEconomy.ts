/** Hearth Age opening and sustained production. All spending goes through player commands. */
import { essentialWaterProducer } from "./lateStrategy";
import { visibleDockSite } from "./dockSite";
import { waterFocusedMap } from "./strategicMap";
import { ageBuildingPrerequisiteAge } from "../data/agePrerequisite";
import { fxFromInt } from "../math/fixed";
import { hearthCiv, hearthTraining } from "../data/hearthBonuses";
import { workPoint } from "../systems/workPositions";
import { type Footprint, openTile } from "../pathing/perimeter";
import { endAgeReached, getLobbyMatch } from "../serialization/matchRules";
import { SIM_TICK_HZ } from "../world/clock";
import { farmsPerGranary, farmWorkersPerPlot, parseFootprint, wellCivilianCap } from "../world/dataAccess";
import { OrderKind, SiteKind } from "../world/session";
import { Terrain } from "../world/tileMap";
import { getPlayerStock } from "../worldState";
import { canAfford } from "./content";
import { chooseCounterUnit } from "./counterCompDirector";
import { openingPlan, preferredHearthUnit, prioritizesMilitary } from "./hearthPace";
import type { DirectorContext } from "./types";

export function homeSlot(ctx: DirectorContext): number | undefined {
  return ctx.perception.ownBuildings.find(slot => buildingName(ctx, slot) === "home_base")
    ?? ctx.perception.ownBuildings.find(slot => buildingName(ctx, slot) === "supply_outpost")
    ?? ctx.perception.ownBuildings[0];
}

function buildingName(ctx: DirectorContext, slot: number): string | undefined {
  return ctx.runtime.registry.buildings[ctx.world.buildings.typeIndex[slot] ?? 0]?.id;
}

function stock(ctx: DirectorContext, index: number): number {
  return getPlayerStock(ctx.world, ctx.playerId, index);
}

/** A timber yard can pay the last of the wood, but no mill can bank
 * stone or copper. Don't send the last villagers on impossible trips. */
export function canRebuild(ctx: DirectorContext): boolean {
  const has = (id: string) => ctx.perception.ownBuildings.some(i => buildingName(ctx, i) === id);
  if (has("home_base") || has("supply_outpost")) return true;
  const cost = ctx.runtime.registry.buildingsById.get("supply_outpost")!.cost;
  return stock(ctx, 3) >= cost.stone && stock(ctx, 5) >= cost.copper &&
    (stock(ctx, 2) >= cost.wood || has("timber_yard"));
}

function unsafe(ctx: DirectorContext, x: number, y: number, radius: number): boolean {
  return ctx.perception.scoutedEnemies.some(enemy => enemy.typeId !== "civilian" && enemy.typeId !== "hearth_shaman" &&
    ((enemy.x >> 16) - x) ** 2 + ((enemy.y >> 16) - y) ** 2 < radius ** 2);
}

function siteLimit(ctx: DirectorContext, site: number): number {
  const kind = ctx.world.match.siteKind[site];
  if (kind === SiteKind.Farm) return farmWorkersPerPlot(ctx.runtime.registry);
  if (kind === SiteKind.Well) {
    const steamPumps = ctx.runtime.researchedTechs[ctx.playerId]?.has("tech_a9_eco") ?? false;
    return wellCivilianCap(ctx.runtime.registry, steamPumps);
  }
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
  if (home === undefined || !fog || !canRebuild(ctx)) return;
  const hubs = perception.ownBuildings.filter(i => m.buildingComplete[i] &&
    ["home_base", "supply_outpost", "granary_silo", "timber_yard"].includes(buildingName(ctx, i)!));
  if (!hubs.length) return;
  const rebuilding = perception.age === 1 && buildingName(ctx, home) !== "home_base";
  const jobs = [0, 0, 0, 0, 0, 0];
  const idle: number[] = [];
  // A construction order collected this tick already commits its crew.
  // Don't count them as available gatherers before that order executes.
  const assignedBuilders=new Set<number>();
  for(const order of ctx.commands)if(order.type==="build"||order.type==="repair")
    for(const id of order.entityIds)assignedBuilders.add(id);
  for (const id of perception.civilians) {
    if (assignedBuilders.has(id) || e.orderType[id] === OrderKind.Build || e.orderType[id] === OrderKind.Move ||
        e.orderType[id] === OrderKind.Populate) continue;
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
    stock(ctx, 1) < 100 ? 26 : stock(ctx, 1) > 350 ? 6 : n < 8 ? 12 : 18,
    stock(ctx, 2) < 120 ? 35 : stock(ctx, 2) > 400 ? 7 : 21,
    stock(ctx, 3) < 120 ? 19 : n < 8 || stock(ctx, 3) > 350 ? 7 : 12,
    perception.age > 1 && stock(ctx, 4) < 300 ? 10 : n >= 14 && stock(ctx, 4) < 120 ? 8 : 0,
    perception.age > 1 && stock(ctx, 5) < 350 ? 13 : n >= 12 && stock(ctx, 5) < 100 ? 8 : 0,
  ];
  if(perception.age>=4 && !rebuilding){
    // Gather for the actual late tier rather than permanently stopping at
    // Hearth stock targets of 300 gold and 350 copper. Retain the base
    // food-and-building mix; boost only resources a planned purchase lacks.
    const next=!endAgeReached(world,playerId)?runtime.registry.agesById.get(perception.age+1):undefined;
    const needs=essentialWaterProducer(ctx)?.cost??next?.cost??runtime.registry.buildingsById.get(perception.age>=10?"airfield":"dockyard")?.cost;
    if(needs){
      const keys=["food","water","wood","stone","gold","copper"] as const;
      for(let r=0;r<keys.length;r++){
        const target=needs[keys[r]!]??0;
        if(target>0)weights[r]=(weights[r]??0)+Math.floor(32*Math.max(0,target-stock(ctx,r))/target);
      }
    }
    weights[4]=Math.max(8,weights[4]??0);weights[5]=Math.max(12,weights[5]??0);
    // A small Standard-mode land village needs food for its actual next
    // worker and defenders, not just distant advancement material. Boost
    // real gather assignments while the immediate reserve is depleted.
    // Preserve Easy, island logistics and other lobby modes.
    const food=stock(ctx,0);
    if(ctx.difficulty!=="easy" && getLobbyMatch(world)?.config.gameModeId==="standard" &&
      !waterFocusedMap(ctx) && n<18 && food<100)
      weights[0]=(weights[0]??0)+Math.floor(70*(100-food)/100);
  }
  if (rebuilding) {
    // A surviving supply outpost can restart the village, but only if
    // someone still mines copper even with a handful of civilians left.
    const target = hubs.some(i => buildingName(ctx, i) === "supply_outpost") ? "home_base" : "supply_outpost";
    const cost = runtime.registry.buildingsById.get(target)!.cost;
    weights.splice(0, 6, 0, 0, stock(ctx, 2) < cost.wood ? 40 : 4, stock(ctx, 3) < cost.stone ? 45 : 4,
      0, stock(ctx, 5) < cost.copper ? 24 : 0);
  }
  if (!idle.length) {
    // At most one empty-handed worker switches every ten seconds. Harvesters
    // delivering cargo keep their jobs until after drop-off.
    let lowest = Infinity, donor = -1;
    for (const id of perception.civilians) {
      if (assignedBuilders.has(id) || m.carryAmount[id] || e.orderType[id] !== OrderKind.Gather) continue;
      const r = sites.resourceIndex[m.assignedSite[id] ?? -1] ?? -1;
      if ((jobs[r] ?? 0) <= 1 && !rebuilding) continue;
      const ratio = Math.floor((weights[r] ?? 0) * 100 / (jobs[r] ?? 1));
      if (ratio < lowest) { lowest = ratio; donor = id; }
    }
    const demand = Math.max(...weights.map((w, r) => Math.floor(w * 100 / ((jobs[r] ?? 0) + 1))));
    if (donor < 0 || demand * 4 <= lowest * 5) return;
    idle.push(donor);
  }
  // Fog, enemies, completed hubs and site state are fixed for this call.
  // Commands are collected, not executed, until the director returns. Filter
  // once in slot order so equal scores and distances keep the first site.
  const candidates: {
    site: number; r: number; sx: number; sy: number; haul: number; occupied: number; limit: number;
  }[] = [];
  for (let site = 0; site < sites.count; site++) {
    if (!sites.alive[site] || (sites.remaining[site] ?? 0) <= 0) continue;
    const r = sites.resourceIndex[site] ?? 0;
    if (!weights[r]) continue;
    const sx = sites.tileX[site] ?? 0, sy = sites.tileY[site] ?? 0;
    if (fog.cells[sy * fog.width + sx] !== 2) continue;
    const kind = m.siteKind[site];
    if (kind === SiteKind.Aquifer) continue;
    // Wells are private buildings. Match the gather system's ownership and
    // construction checks before reserving a worker for one.
    if (kind === SiteKind.Well && !perception.ownBuildings.some(i =>
      m.buildingComplete[i] && buildingName(ctx, i) === "water_well" &&
      b.tileX[i] === sx && b.tileY[i] === sy)) continue;
    if (kind === SiteKind.Farm) {
      const farm = m.siteOwnerFarm[site] ?? -1;
      if (b.owner[farm] !== playerId || !m.buildingComplete[farm]) continue;
    }
    const occupied = sites.gatherers[site] ?? 0, limit = siteLimit(ctx, site);
    if (occupied >= limit) continue;
    let haul = Infinity;
    for (const hub of hubs) {
      const type = buildingName(ctx, hub);
      if ((type === "granary_silo" && r !== 0) || (type === "timber_yard" && r !== 2)) continue;
      const half = type === "home_base" ? 2 : 1;
      haul = Math.min(haul, (sx - (b.tileX[hub] ?? 0) - half) ** 2 + (sy - (b.tileY[hub] ?? 0) - half) ** 2);
    }
    // Reject distant sites before scanning the player's visible threats.
    if (haul > 40 ** 2 || unsafe(ctx, sx, sy, 5)) continue;
    candidates.push({ site, r, sx, sy, haul, occupied, limit });
  }
  if (!candidates.length) return;

  // Only reservations and the chosen resource's priority change between
  // workers. A donor keeping their current site consumes no new reservation.
  const priorityFor = (r: number) => Math.floor(weights[r]! * 100 / ((jobs[r] ?? 0) + 1));
  const scores = weights.map((_, r) => priorityFor(r));
  for (const id of idle) {
    // The real gather system must unload a full or different carried
    // resource before working again. If every owned accepting hub is
    // physically unreachable, another gather order just revokes itself.
    // Test only this already-idle loaded worker, using the same legal
    // approach as a player order, never undiscovered resource locations.
    const carried=m.carryAmount[id]??0, resource=m.carryResource[id]??-1;
    if(getLobbyMatch(world) && carried>0 && !hubs.some(hub=>{
      const type=buildingName(ctx,hub);
      if((type==="granary_silo"&&resource!==0)||(type==="timber_yard"&&resource!==2))return false;
      const {w,h}=parseFootprint(runtime.registry.buildings[b.typeIndex[hub]!]!.footprint);
      return !!workPoint(world,id,{x:b.tileX[hub]!,y:b.tileY[hub]!,w,h},false);
    }))continue;
    const x = (e.posX[id] ?? 0) >> 16, y = (e.posY[id] ?? 0) >> 16;
    let choice: typeof candidates[number] | undefined;
    let priority = -1, bestDistance = Infinity;
    for (const candidate of candidates) {
      const { r, sx, sy, haul, occupied, limit } = candidate;
      const score = scores[r]!;
      if (score < priority || occupied >= limit) continue;
      const distance = 2 * haul + (sx - x) ** 2 + (sy - y) ** 2 + occupied * 12;
      if (score === priority && distance >= bestDistance) continue;
      choice = candidate;
      bestDistance = distance;
      priority = score;
    }
    if (!choice || m.assignedSite[id] === choice.site) continue;
    choice.occupied++;
    const r = choice.r;
    jobs[r] = (jobs[r] ?? 0) + 1;
    scores[r] = priorityFor(r);
    ctx.commands.push({ type: "gather", entityIds: [id], siteId: choice.site, playerId, tick });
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
        if (fog?.cells[j * runtime.mapWidth + i] !== 2 || !openTile(world, i, j)) clear = false;
      }
    }
    if (!clear) blocked++;
  }
  return blocked * 90;
}

/** Leave an access lane around each foundation, even when building a dense village. */
export function findPad(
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
  const extent = farm ? radius : buildingId === "supply_outpost" ? 6 : 13;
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
          if (fog.cells[index] !== 2 || !openTile(world, i, j) || m.tiles[index] === Terrain.Ford) {
            // Prefer a complete path around a building. Forest villages can
            // also use a site with a partial perimeter if the footprint fits.
            if (i >= x && i < x + w && j >= y && j < y + h || ++obstacles > 3) {
              good = false;
              break;
            }
          }
        }
      }
      if (!good || cost + 160 * obstacles >= best || unsafe(ctx, x + (w >> 1), y + (h >> 1), 5)) continue;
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

/**
 * Expand where workers are already making the longest return trips.
 * Only consider sites in the player's sight and a safe construction pad.
 * Assigning a worker to the same deposit after a save leads to the same
 * investment without storing a second map of AI-specific expansion sites.
 */
function expansionSite(ctx: DirectorContext, home: number): { x: number; y: number } | undefined {
  const { world, perception, runtime, playerId } = ctx;
  const { resourceSites: sites, match: m, buildings: b } = world;
  const hx = (b.tileX[home] ?? 0) + 2, hy = (b.tileY[home] ?? 0) + 2;
  const fog = runtime.fogByPlayer[playerId];
  const camps = perception.ownBuildings.filter(i => buildingName(ctx, i) === "supply_outpost");
  let best = 0, location: { x: number; y: number } | undefined;
  for (const id of perception.civilians) {
    const site = m.assignedSite[id] ?? -1;
    if (!sites.alive[site] || m.siteKind[site] === SiteKind.Farm) continue;
    const x = sites.tileX[site]!, y = sites.tileY[site]!;
    if (fog?.cells[y * m.mapWidth + x] !== 2 || unsafe(ctx, x, y, 10)) continue;
    if (camps.some(i => (x - b.tileX[i]! - 1) ** 2 + (y - b.tileY[i]! - 1) ** 2 < 9 ** 2)) continue;
    const d = (x - hx) ** 2 + (y - hy) ** 2;
    if (d < 8 ** 2) continue;
    const score = Math.min(d, 24 ** 2) * Math.max(1, sites.gatherers[site]!);
    if (score <= best) continue;
    best = score;
    location = { x: x - 1, y: y - 1 };
  }
  return location;
}

/** Limit lost trips and respond quickly to a gap in the defences. */
function crewFor(ctx: DirectorContext, available: number[], x: number, y: number, size: number, existing?:Footprint): number[] {
  const e = ctx.world.entities;
  const score = (id: number) => ((e.posX[id]! >> 16) - x) ** 2 + ((e.posY[id]! >> 16) - y) ** 2 +
    (ctx.world.match.carryAmount[id] ? 80 : 0) + (e.orderType[id] === OrderKind.None ? 0 : 25);
  const ordered=available.slice().sort((a, b) => score(a) - score(b) || a - b);
  if(!existing || !getLobbyMatch(ctx.world))return ordered.slice(0,size);
  // Repair/restart an actual owned foundation with a civilian who can
  // reach its perimeter, rather than repeatedly ordering the closest
  // worker through a wall or across water.
  const selected:number[]=[];
  for(const id of ordered){
    if(workPoint(ctx.world,id,existing,false))selected.push(id);
    if(selected.length>=size)break;
  }
  return selected;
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
  const availableWorkers = perception.civilians.filter(id =>
    e.orderType[id] !== OrderKind.Move && e.orderType[id] !== OrderKind.Populate);
  if (!availableWorkers.length) return;
  const slots = perception.ownBuildings;
  const count = (id: string) => slots.filter(i => buildingName(ctx, i) === id).length;
  const repair = (slot: number, size = 1):boolean => {
    const x=b.tileX[slot]!,y=b.tileY[slot]!;
    const fp=parseFootprint(runtime.registry.buildings[b.typeIndex[slot]!]!.footprint);
    const entityIds = crewFor(ctx, availableWorkers, x,y,size,{x,y,...fp});
    if(!entityIds.length)return false;
    ctx.commands.push({ type: "repair", tick, playerId, buildingSlot: slot, entityIds });
    return true;
  };
  const safe = (i: number) => !unsafe(ctx, b.tileX[i]! + 1, b.tileY[i]! + 1, 7);
  for(const stalled of slots)if(!m.buildingComplete[stalled] && safe(stalled) &&
    repair(stalled,buildingName(ctx,stalled)==="home_base"?3:1))return;

  const hearth = count("home_base");
  const outposts = count("supply_outpost");
  const pressure = !safe(home);
  if(hearth)for(const crucial of slots)if(m.buildingComplete[crucial] &&
    (b.hp[crucial]??0)*2<(b.hpMax[crucial]??0) &&
    ["home_base","war_camp","sling_grounds"].includes(buildingName(ctx,crucial)!) &&
    safe(crucial)&&repair(crucial,2))return;
  const silos = slots.filter(i => buildingName(ctx, i) === "granary_silo");
  const cap = players.popCap[playerId] ?? 0;
  const lowHousing = cap - (players.pop[playerId] ?? 0) <= 5 && cap < m.lobbyPopCap;
  const plans: string[] = [];
  const singleAge = perception.age === 1 && endAgeReached(world, playerId);
  const { opening, earlySiege } = openingPlan(ctx);
  if (!hearth) {
    // After losing the Hearth a surviving house or army camp is not
    // enough to bank a load. Use a cheaper hub until the stock recovers.
    plans.push("home_base");
    if (!outposts) plans.push("supply_outpost");
  }
  if (hearth && lowHousing) plans.push("dwelling");
  if (hearth && singleAge && opening === "raiders" && !count("sling_grounds") && !count("war_camp")) plans.push("sling_grounds");
  if (hearth && !count("war_camp")) plans.push("war_camp");
  // Deathmatch supplies real late-era starting materials. On land, open a
  // current-era production line instead of spending the whole stockpile
  // on legacy camps. Island maps retain their dock/airfield plan.
  if (hearth && perception.age >= 14 && !waterFocusedMap(ctx) &&
      getLobbyMatch(world)?.config.gameModeId === "deathmatch" && !pressure &&
      !count("cyber_foundry")) plans.push("cyber_foundry");
  if (hearth && (perception.age > 1 || endAgeReached(world, playerId))) {
    const militaryFirst = perception.age === 1 && (prioritizesMilitary(ctx.difficulty) || opening === "vanguard");
    const production = earlySiege ? ["sling_grounds", "cartwright_pit", "granary_silo"] :
      militaryFirst ? ["sling_grounds", "granary_silo"] : ["granary_silo", "sling_grounds"];
    for (const id of production) if (!count(id)) plans.push(id);
    const farms = count("farm_plot");
    if (silos.length && !farms) plans.push("farm_plot");
    if (perception.age === 2 && count("watchtower") < 2) plans.push("watchtower");
    if (perception.age === 3 && !count("corral_stables")) plans.push("corral_stables");
    if (perception.age === 3 && !count("timber_fort")) plans.push("timber_fort");
    if(perception.age>=4 && waterFocusedMap(ctx) && silos.length && !pressure){
      if(perception.age>=10 && !count("airfield"))plans.push("airfield");
      if(!count("dockyard"))plans.push("dockyard");
    }
    // The opening tools also serve late starts. The old director never
    // requested the buildings it needed to progress beyond Alloy.
    if(perception.age>=4 && !endAgeReached(world,playerId)){
      const tier=ageBuildingPrerequisiteAge(runtime.registry,perception.age);
      const required=runtime.registry.agesById.get(perception.age+1)?.req_buildings??0;
      const built=slots.filter(i=>runtime.registry.buildings[b.typeIndex[i]!]!.age===tier).length;
      if(built<required){
        // Preserve the usual first-choice building, but don't deadlock the
        // age on an unaffordable or unplaceable type when another qualifying
        // building can legally satisfy the same requirement.
        const candidates=runtime.registry.buildings.filter(d=>d.age===tier && d.category!=="wonder" &&
          (d.max_per_player===0 || count(d.id)<d.max_per_player));
        const first=candidates.filter(d=>!count(d.id));
        const repetitions=candidates.filter(d=>count(d.id)>0);
        plans.push(...first.map(d=>d.id),...repetitions.map(d=>d.id));
      }
    }
    const expansionLimit = opening === "settlers" ? 2 : 1;
    const canExpand = singleAge && hearth && !pressure && outposts < expansionLimit && farms > 0 &&
      perception.civilians.length >= (opening === "settlers" ? 14 : 19);
    if (canExpand && opening === "settlers" && !outposts) plans.push("supply_outpost");
    if (!earlySiege && !count("cartwright_pit")) plans.push("cartwright_pit");
    if (canExpand && (opening !== "settlers" || outposts)) plans.push("supply_outpost");
    if (!count("timber_yard")) plans.push("timber_yard");
    if (!count("sanctuary")) plans.push("sanctuary");
    // Each field supports just one farmer. A camp with four farms can
    // starve after the last herd even when timber and stone are abundant.
    const desiredFarms = singleAge && tick >= 300 * SIM_TICK_HZ
      ? Math.min(ctx.difficulty === "easy" ? 7 : 11, Math.floor(perception.civilians.length / 2))
      : Math.min(6, Math.floor(perception.civilians.length / 3));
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
      if (!pad && silos.length < (singleAge ? 3 : 2)) plans.push("granary_silo");
    } else if (buildingId === "dockyard") {
      const dock=visibleDockSite(ctx,b.tileX[home]??0,b.tileY[home]??0);
      if(dock)pad={x:fxFromInt(dock.x),y:fxFromInt(dock.y)};
    } else if (buildingId === "supply_outpost" && hearth) {
      const area = expansionSite(ctx, home);
      if (area) pad = findPad(ctx, area, buildingId);
    } else pad = findPad(ctx, home, buildingId);
    if (!pad) continue;
    // Speed the first ram up by pulling a second worker off a paying job.
    const urgent = earlySiege && ["war_camp", "sling_grounds", "cartwright_pit"].includes(buildingId);
    const size = !hearth ? 3 : pressure || urgent || buildingId === "dwelling" ? 2 : 1;
    const entityIds = crewFor(ctx, availableWorkers, pad.x >> 16, pad.y >> 16, size);
    ctx.commands.push({ type: "build", tick, playerId, entityIds, buildingId, ...pad });
    return;
  }
  // Patch badly damaged buildings between waves, never use a builder as a combat tank.
  const damaged = slots.find(i => m.buildingComplete[i] && (b.hp[i] ?? 0) * 4 < (b.hpMax[i] ?? 0) * 3 && safe(i));
  if (damaged !== undefined) repair(damaged);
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
    if (!unit || unit.pop > slotsLeft) return false;
    const { cost } = hearthTraining(registry, hearthCiv(world, playerId), unit);
    if (!canAfford(world, registry, playerId, cost)) return false;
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
  const { opening, pace, earlySiege } = openingPlan(ctx);
  const earlyArmy = perception.age === 1 && prioritizesMilitary(ctx.difficulty);
  const preferred = preferredHearthUnit(ctx, opening, count("clubman"), count("rock_slinger"));
  if (earlySiege && army.length >= 3 && !count("spiked_ram_cart") && train("spiked_ram_cart")) return;
  const staffingEscort = earlyArmy && !canAdvance && army.length < 8 && civs >= 8;
  if (staffingEscort || (earlyArmy && localRaid)) {
    if (train(preferred) || train(preferred === "clubman" ? "rock_slinger" : "clubman")) return;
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
  // Reserve rebuilding materials once we have a surviving drop-off point.
  if (!has("home_base") && has("supply_outpost") && civs && !localRaid) return;
  const workers = (ctx.difficulty === "easy" ? 17 : ctx.difficulty === "normal" ? 22 : 26) +
    (opening === "settlers" ? 3 : 0);
  if (!canAdvance && perception.age === 1 && !army.length && civs >= 7 && opening === "raiders" &&
      train("trail_scout")) return;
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
  if (perception.age === 1) {
    if (!train(preferred)) train(preferred === "clubman" ? "rock_slinger" : "clubman");
    return;
  }
  if (count(ranged) <= count(club) && train(ranged)) return;
  if (!train(club)) train(ranged);
}
