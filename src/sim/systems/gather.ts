/**
 * Gathering, drop-off bonuses, site caps, populate, and Persistent Gather Orders.
 */

import { recordBuildingDeposit,recordFarmWork,recordWellWork } from "../world/buildingActivity";
import { enterHomeResident } from "./homeResidents";
import { usesHomeOrdersRules, usesCorrectedGameplayRules } from "../serialization/matchRules";
import { fortOrder, enterFort } from "./forts";
import { wonderGatherBonusPct } from "./wonders";
import { value } from "../data/advances";
import { hearthCiv, hearthPct } from "../data/hearthBonuses";
import {
  FX_HALF,
  FX_ONE,
  fxAdd,
  fxAtan2,
  fxDistSq,
  fxDistSqLessOrEqual,
  fxDiv,
  fxFloorToInt,
  fxFromInt,
  fxMul,
  type Fixed,
} from "../math/fixed";
import { EntityFlag } from "../worldState";
import type { PlayerCommand } from "../types";
import { SIM_TICK_HZ } from "../world/clock";
import {
  farmWorkersPerPlot,
  homeBaseBonusPctPerCivilian,
  homeBasePopulateCap,
  parsePercentBonusFx,
  parseFootprint,
  persistentGatherRadiusFx,
  resourceTypeAt,
  unitDefAt,
  wellCivilianCap,
} from "../world/dataAccess";
import { nearestFootprintTile } from "../world/placement";
import {
  OrderKind,
  SiteKind,
  addStock,
  isCivilian,
  playerHasTech,
  type EconomySession,
} from "../world/session";
import { tryGetCombatPathing } from "../pathing/session";
import { clampToSpeed } from "../pathing/avoidance";
import { buildingBox, openTile, type Footprint } from "../pathing/perimeter";
import { lastKnownSpot, workPoint } from "./workPositions";
import { Terrain } from "../world/tileMap";
import { DEER_FOOD, flushDeer } from "../world/herds";
import { isHerdSite } from "../world/siteDisplay";

export interface AssignResult {
  ok: boolean;
  reason?: string;
}

function ticksPerSecondFx(): Fixed {
  return fxFromInt(SIM_TICK_HZ);
}

function civilianSpeedFx(session: EconomySession, entitySlot: number): Fixed {
  const def = unitDefAt(session.registry, session.world.entities.typeIndex[entitySlot] ?? 0);
  return def.speedTilesFx;
}

function hold(session: EconomySession, slot: number): void {
  const e = session.world.entities;
  e.orderX[slot] = e.posX[slot]!;
  e.orderY[slot] = e.posY[slot]!;
}

function moveToward(session: EconomySession, slot: number, x: Fixed, y: Fixed): boolean {
  const e = session.world.entities;
  const dx = x - e.posX[slot]!, dy = y - e.posY[slot]!;
  if (dx * dx + dy * dy <= Math.floor(FX_ONE / 3) ** 2) {
    hold(session, slot);
    return true;
  }
  e.orderX[slot] = x;
  e.orderY[slot] = y;
  if (!tryGetCombatPathing(session.world)) {
    // Economy-only simulations have no pathing tick. Still respect speed.
    const delta = clampToSpeed(dx, dy, fxDiv(civilianSpeedFx(session, slot), ticksPerSecondFx()));
    e.posX[slot] = e.posX[slot]! + delta.x;
    e.posY[slot] = e.posY[slot]! + delta.y;
  }
  return false;
}

function structure(session: EconomySession, slot: number): Footprint {
  const def = session.registry.buildings[session.world.buildings.typeIndex[slot]!]!;
  const { w, h } = parseFootprint(def.footprint);
  return buildingBox(session.world, slot, w, h);
}

export function siteCivilianCap(session: EconomySession, siteSlot: number): number {
  const kind = session.siteKind[siteSlot] ?? SiteKind.Generic;
  const resourceIndex = session.world.resourceSites.resourceIndex[siteSlot] ?? 0;
  const type = resourceTypeAt(session.registry, resourceIndex);
  if (isHerdSite(kind)) return 3;
  if (kind === SiteKind.Farm) return farmWorkersPerPlot(session.registry);
  if (kind === SiteKind.Well) {
    const ownerWell = findWellOwner(session, siteSlot);
    const steam = ownerWell >= 0 && playerHasTech(session, session.world.buildings.owner[ownerWell] ?? 0, "tech_a9_eco");
    return wellCivilianCap(session.registry, steam);
  }
  if (type.max_civilians_per_site === 0) return Number.POSITIVE_INFINITY;
  return type.max_civilians_per_site;
}

function findWellOwner(session: EconomySession, siteSlot: number): number {
  const sx = session.world.resourceSites.tileX[siteSlot] ?? 0;
  const sy = session.world.resourceSites.tileY[siteSlot] ?? 0;
  const b = session.world.buildings;
  for (let i = 0; i < b.count; i++) {
    if (b.alive[i] !== 1) continue;
    const def = session.registry.buildings[b.typeIndex[i] ?? 0];
    if (def?.id !== "water_well") continue;
    if ((b.tileX[i] ?? 0) === sx && (b.tileY[i] ?? 0) === sy) return i;
  }
  return -1;
}

function siteIsFull(session: EconomySession, siteSlot: number): boolean {
  const cap = siteCivilianCap(session, siteSlot);
  if (!Number.isFinite(cap)) return false;
  return (session.world.resourceSites.gatherers[siteSlot] ?? 0) >= cap;
}

export function releaseSite(session: EconomySession, entitySlot: number): void {
  const site = session.assignedSite[entitySlot] ?? -1;
  if (site < 0) return;
  const gatherers = session.world.resourceSites.gatherers[site] ?? 0;
  if (gatherers > 0) session.world.resourceSites.gatherers[site] = gatherers - 1;
  session.assignedSite[entitySlot] = -1;
}

export function availableSite(session: EconomySession, site: number, owner: number): (Footprint & {sourceBuilding?:number}) | undefined {
  const { buildings: b, resourceSites: sites } = session.world;
  if (!sites.alive[site] || sites.remaining[site]! <= 0) return undefined;
  const kind = session.siteKind[site];
  if (kind === SiteKind.Farm || kind === SiteKind.Well) {
    const building = kind === SiteKind.Farm ? session.siteOwnerFarm[site]! : findWellOwner(session, site);
    if (!b.alive[building] || b.owner[building] !== owner || !session.buildingComplete[building]) return undefined;
    const box=structure(session,building) as Footprint & {sourceBuilding?:number};
    if(kind===SiteKind.Well)box.sourceBuilding=building;
    return box;
  }
  return { x: sites.tileX[site]!, y: sites.tileY[site]!, w: 1, h: 1 };
}

function stopWorking(session: EconomySession, slot: number): void {
  releaseSite(session, slot);
  session.dropoffSlot[slot] = -1;
  const e = session.world.entities;
  e.orderType[slot] = OrderKind.None;
  e.orderTarget[slot] = -1;
  e.stateFlags[slot] = e.stateFlags[slot]! | EntityFlag.Idle;
  hold(session, slot);
}

function finishSite(session: EconomySession, slot: number): void {
  releaseSite(session, slot);
  session.world.entities.orderType[slot] = session.carryAmount[slot]! > 0 ? OrderKind.Dropoff : OrderKind.SeekLast;
  hold(session, slot);
}

function rememberSource(session:EconomySession,slot:number,site:number):void{
  const sites=session.world.resourceSites;
  session.lastSiteX[slot]=fxFromInt(sites.tileX[site]!);
  session.lastSiteY[slot]=fxFromInt(sites.tileY[site]!);
  session.lastResource[slot]=sites.resourceIndex[site]!;
}

/** A real tap can arrive after another worker has depleted or filled the
 * source. Preserve the existing persistent gather contract: travel to
 * its last location, then select nearby same-type work. If a partial old
 * cart exists, bank it under its original source/bonus before redirecting. */
function continueUnavailableGather(session:EconomySession,slot:number,site:number):void{
  const {world}=session;
  const {entities:e,resourceSites:sites,match:m}=world;
  if(site<0 || site>=sites.count || !session.registry.resources.types[sites.resourceIndex[site]!])return;
  // Do not turn a rejected foreign/incomplete farm or well into an order.
  if(sites.alive[site] && sites.remaining[site]!>0 && !availableSite(session,site,e.owner[slot]!))return;
  releaseSite(session,slot);
  session.dropoffSlot[slot]=session.buildTarget[slot]=-1;
  session.gatherProgressFx[slot]=0;
  e.orderTarget[slot]=site;
  e.stance[slot]=0;
  e.stateFlags[slot]=e.stateFlags[slot]! & ~EntityFlag.Idle;
  m.targetKind[slot]=0;
  m.formationCell[slot]=-1;
  m.persistHold[slot]=0;
  if(session.carryAmount[slot]!>0){
    // Leave lastSite intact until the current cart is actually delivered.
    e.orderType[slot]=OrderKind.Dropoff;
  }else{
    rememberSource(session,slot,site);
    e.orderType[slot]=OrderKind.SeekLast;
  }
  hold(session,slot);
}

export function assignGather(session: EconomySession, entitySlot: number, siteSlot: number): AssignResult {
  const { entities: e, resourceSites: sites } = session.world;
  if (e.alive[entitySlot] !== 1) return { ok: false, reason: "dead unit" };
  if (session.world.players.defeated[e.owner[entitySlot]!]) return {ok:false,reason:"defeated"};
  if (!isCivilian(session, entitySlot)) return { ok: false, reason: "not a civilian" };
  if (siteSlot < 0 || sites.alive[siteSlot] !== 1) return { ok: false, reason: "missing site" };
  if ((sites.remaining[siteSlot] ?? 0) <= 0) return { ok: false, reason: "depleted" };
  const changed = session.assignedSite[entitySlot] !== siteSlot;
  if (changed && siteIsFull(session, siteSlot)) return { ok: false, reason: "site cap" };
  const owner = e.owner[entitySlot]!;
  const box = availableSite(session, siteSlot, owner);
  if (!box) return { ok: false, reason: "unavailable site" };
  const approach = workPoint(session.world, entitySlot, box, false);
  if (!approach) return { ok: false, reason: "no approach" };
  if (changed) {
    releaseSite(session, entitySlot);
    sites.gatherers[siteSlot] = sites.gatherers[siteSlot]! + 1;
    session.assignedSite[entitySlot] = siteSlot;
    session.gatherProgressFx[entitySlot] = 0;
  }
  const resource = sites.resourceIndex[siteSlot]!;
  const load = session.carryAmount[entitySlot]!;
  // Do not reattribute an existing cart to a newly selected source. A
  // same-resource redirect can otherwise erase or create the old source's
  // drop-off bonus before the worker harvests even a single new unit.
  const sourceChanged = usesCorrectedGameplayRules(session.world) && changed && (session.lastSiteX[entitySlot] !== fxFromInt(box.x) ||
    session.lastSiteY[entitySlot] !== fxFromInt(box.y));
  const unload = load > 0 && (sourceChanged || session.carryResource[entitySlot] !== resource ||
    load >= carryCapacity(session, owner, resource));
  e.orderTarget[entitySlot] = siteSlot;
  e.stance[entitySlot] = 0;
  e.stateFlags[entitySlot] = e.stateFlags[entitySlot]! & ~EntityFlag.Idle;
  session.dropoffSlot[entitySlot] = -1;
  if (unload) {
    // Deliver an old load under its own resource and bonus before switching.
    e.orderType[entitySlot] = OrderKind.Dropoff;
    hold(session, entitySlot);
  } else {
    session.lastSiteX[entitySlot] = fxFromInt(box.x);
    session.lastSiteY[entitySlot] = fxFromInt(box.y);
    session.lastResource[entitySlot] = resource;
    e.orderType[entitySlot] = OrderKind.Gather;
    e.orderX[entitySlot] = approach.x;
    e.orderY[entitySlot] = approach.y;
  }
  return { ok: true };
}

export function dropoffAccepts(session: EconomySession, buildingSlot: number, resourceIndex: number): boolean {
  if (session.buildingComplete[buildingSlot] !== 1) return false;
  const def = session.registry.buildings[session.world.buildings.typeIndex[buildingSlot] ?? 0];
  if (def === undefined) return false;
  const resourceId = resourceTypeAt(session.registry, resourceIndex).id;
  if (def.id === "home_base" || def.id === "supply_outpost") return true;
  if (def.id === "granary_silo") return resourceId === "food";
  if (def.id === "timber_yard") return resourceId === "wood";
  return false;
}

function populateCapFor(session: EconomySession, buildingSlot: number): number {
  const def = session.registry.buildings[session.world.buildings.typeIndex[buildingSlot] ?? 0];
  if (def === undefined) return 0;
  if (def.id === "home_base") return homeBasePopulateCap(session.registry);
  if (def.id === "supply_outpost") {
    const hub = session.registry.resources.dropoff_tiers.find((t) => t.structure === "Regional Hub");
    return hub?.populated_civilians ?? def.pop_provide;
  }
  if (def.id === "granary_silo") {
    const tier = session.registry.resources.dropoff_tiers.find((t) => t.structure.startsWith("Granary Silo"));
    return tier?.populated_civilians ?? 0;
  }
  if (def.id === "timber_yard") {
    const tier = session.registry.resources.dropoff_tiers.find((t) => t.structure.startsWith("Timber Yard"));
    return tier?.populated_civilians ?? 0;
  }
  return 0;
}

export function populateCap(session: EconomySession, buildingSlot: number): number {
  return populateCapFor(session, buildingSlot);
}

export function dropoffBonusPct(session: EconomySession, buildingSlot: number): number {
  const populated = session.populated[buildingSlot] ?? 0;
  const def = session.registry.buildings[session.world.buildings.typeIndex[buildingSlot] ?? 0];
  if (def === undefined) return 0;
  if (def.id === "home_base") {
    const per = homeBaseBonusPctPerCivilian(session.registry);
    const maxTier = session.registry.resources.dropoff_tiers.find((t) => t.structure.startsWith("Grand Home Base"));
    const maxPct = maxTier?.bonus_pct ?? per * homeBasePopulateCap(session.registry);
    const pct = populated * per;
    return pct > maxPct ? maxPct : pct;
  }
  if (def.id === "supply_outpost") {
    const hub = session.registry.resources.dropoff_tiers.find((t) => t.structure === "Regional Hub");
    if (hub !== undefined && populated >= hub.populated_civilians) return hub.bonus_pct;
    return 0;
  }
  if (def.id === "granary_silo") {
    const tier = session.registry.resources.dropoff_tiers.find((t) => t.structure.startsWith("Granary Silo"));
    if (tier !== undefined && populated >= tier.populated_civilians) return tier.bonus_pct;
    return 0;
  }
  if (def.id === "timber_yard") {
    const tier = session.registry.resources.dropoff_tiers.find((t) => t.structure.startsWith("Timber Yard"));
    if (tier !== undefined && populated >= tier.populated_civilians) return tier.bonus_pct;
    return 0;
  }
  return 0;
}

function siteWithinBonusRadius(session: EconomySession, buildingSlot: number, siteX: number, siteY: number): boolean {
  const nearest = nearestFootprintTile(session, buildingSlot, siteX, siteY);
  const radius = session.registry.resources.dropoffBonusRadiusTilesFx;
  return fxDistSqLessOrEqual(
    fxDistSq(fxFromInt(nearest.x), fxFromInt(nearest.y), fxFromInt(siteX), fxFromInt(siteY)),
    radius,
  );
}

/** Delivered load for a drop-off. Bonus applies only inside the data radius. */
export function computeDeliveredLoad(
  session: EconomySession,
  buildingSlot: number,
  siteX: number,
  siteY: number,
  carried: number,
): number {
  const base = session.registry.resources.carry_load_base;
  const load = carried > 0 ? carried : base;
  const owner=session.world.buildings.owner[buildingSlot]??0;
  const global=playerHasTech(session,owner,"tech_a18_eco")?value(session.registry,"tech_a18_eco",1):0;
  const bonus = global+(siteWithinBonusRadius(session, buildingSlot, siteX, siteY)?dropoffBonusPct(session, buildingSlot):0);
  return Math.floor((load * (100 + bonus) + 50) / 100);
}

function carryCapacity(session: EconomySession, playerId: number, resourceIndex: number): number {
  let load = session.registry.resources.carry_load_base;
  const resourceId = resourceTypeAt(session.registry, resourceIndex).id;
  if (resourceId === "water" && playerHasTech(session, playerId, "tech_a1_util")) {
    const tech = session.registry.technologiesById.get("tech_a1_util");
    if (tech !== undefined) {
      const extra = /\+(\d+) carry/.exec(tech.effect);
      if (extra?.[1] !== undefined) load += Number(extra[1]);
    }
  }
  if (resourceId === "wood" && playerHasTech(session, playerId, "tech_timber_axes")) {
    const tech = session.registry.technologiesById.get("tech_timber_axes");
    if (tech !== undefined) {
      const extra = /\+(\d+) Wood carry/.exec(tech.effect);
      if (extra?.[1] !== undefined) load += Number(extra[1]);
    }
  }
  return load;
}

const harvest:Record<string,readonly string[]>={
  food:["tech_a11_eco","tech_a13_eco"],
  water:["tech_a5_eco","tech_a9_eco","tech_a14_eco"],
  stone:["tech_a6_eco","tech_a12_eco"],
  gold:["tech_a6_eco","tech_a12_eco","tech_a15_eco"],
  copper:["tech_a6_eco","tech_a7_eco","tech_a9_eco","tech_a12_eco","tech_a15_eco"],
  wood:["tech_timber_biopolymer"],
};
export function gatherRateFx(session: EconomySession, playerId: number, resourceIndex: number, siteKind: number): Fixed {
  const type = resourceTypeAt(session.registry, resourceIndex);
  let rate = type.baseGatherRatePerSecFx;
  const apply = (techId: string, match: (effect: string) => boolean): void => {
    if (!playerHasTech(session, playerId, techId)) return;
    const tech = session.registry.technologiesById.get(techId);
    if (tech === undefined || !match(tech.effect)) return;
    const bonus = parsePercentBonusFx(tech.effect);
    rate = fxAdd(rate, fxMul(type.baseGatherRatePerSecFx, bonus));
  };
  if (type.id === "food") {
    // Pursuing a buck pays a little more than tending the nearby sheep.
    if (isHerdSite(siteKind)) {
      rate = fxAdd(rate, fxDiv(rate, fxFromInt(siteKind === SiteKind.Sheep ? 10 : 4)));
    }
    apply("tech_a1_eco", (e) => e.includes("Food"));
    if (siteKind === SiteKind.Farm) apply("tech_a4_eco", (e) => e.includes("Farm"));
  }
  if (type.id === "water") apply("tech_a1_util", (e) => e.includes("Water"));
  if (type.id === "stone") apply("tech_a2_eco", (e) => e.includes("Stone"));
  if (type.id === "gold" || type.id === "copper") apply("tech_a3_eco", (e) => e.includes("Gold") || e.includes("Copper"));
  if (type.id === "wood") apply("tech_timber_axes", (e) => e.includes("Wood"));
  if((session.world.players.age[playerId]??1)>4) {
    const known=session.researched[playerId];
    let extra=(type.id==="food"||type.id==="water")?wonderGatherBonusPct(session,playerId,type.id):0;
    for(const tech of harvest[type.id]??[])if(known?.has(tech))extra+=value(session.registry,tech);
    if(type.id==="food" && siteKind===SiteKind.Farm && known?.has("tech_a8_eco"))extra+=value(session.registry,"tech_a8_eco");
    // Matter Compilers specifies the five original resources. Composite
    // timber has its own parallel Bio-Polymer technology.
    if(type.id!=="wood" && known?.has("tech_a17_eco"))extra+=value(session.registry,"tech_a17_eco");
    rate+=Math.floor(type.baseGatherRatePerSecFx*extra/100);
  }
  const bonus = hearthPct(session.registry, hearthCiv(session.world, playerId), "gather_" + type.id);
  return bonus ? Math.round(rate * (100 + bonus) / 100) : rate;
}

function findDropoff(session: EconomySession, entitySlot: number, resourceIndex: number): number {
  const owner = session.world.entities.owner[entitySlot] ?? 0;
  const x = session.world.entities.posX[entitySlot] ?? 0;
  const y = session.world.entities.posY[entitySlot] ?? 0;
  let best = -1;
  let bestDist = -1n;
  const b = session.world.buildings;
  for (let i = 0; i < b.count; i++) {
    if (b.alive[i] !== 1) continue;
    if ((b.owner[i] ?? 0) !== owner) continue;
    if (!dropoffAccepts(session, i, resourceIndex)) continue;
    const nearest = nearestFootprintTile(session, i, fxFloorToInt(x), fxFloorToInt(y));
    const dist = fxDistSq(x, y, fxFromInt(nearest.x), fxFromInt(nearest.y));
    if (best >= 0 && dist >= bestDist) continue;
    if (!workPoint(session.world, entitySlot, structure(session, i), false)) continue;
    best = i;
    bestDist = dist;
  }
  return best;
}

/** When a tree or an animal runs out, keep the same resource order and
 * prefer the same kind of food within the data-defined search radius. */
function findNearestSameType(
  session: EconomySession, entity: number, source: number, group = false,
): number {
  const { resourceSites: sites, entities: e } = session.world;
  const resource = group ? sites.resourceIndex[source]! : session.lastResource[entity]!;
  const x = group ? fxFromInt(sites.tileX[source]!) : session.lastSiteX[entity]!;
  const y = group ? fxFromInt(sites.tileY[source]!) : session.lastSiteY[entity]!;
  const radius = group ? fxFromInt(7) : persistentGatherRadiusFx(session.registry);
  const family = (kind: number) => kind === SiteKind.FlushedDeer ? SiteKind.Deer : kind;
  const preferred = family(session.siteKind[source] ?? SiteKind.Generic);
  const candidates: Array<{ site: number; score: number }> = [];
  for (let i = 0; i < sites.count; i++) {
    if (i === source || !sites.alive[i] || sites.resourceIndex[i] !== resource || siteIsFull(session, i)) continue;
    const dx = fxFromInt(sites.tileX[i]!) - x, dy = fxFromInt(sites.tileY[i]!) - y;
    const dist = dx * dx + dy * dy;
    const same = family(session.siteKind[i]!) === preferred;
    if (dist > radius * radius || (group && !same)) continue;
    const crowd = group && sites.gatherers[i]! >= 3 ? fxFromInt(8) ** 2 : 0;
    candidates.push({ site: i, score: dist + crowd + (same ? 0 : radius * radius) });
  }
  candidates.sort((a, b) => a.score - b.score);
  for (const { site } of candidates) {
    const box = availableSite(session, site, e.owner[entity]!);
    if (box && workPoint(session.world, entity, box, false)) return site;
  }
  return -1;
}

/** A train rally is an explicit site choice. If that source is already
 * saturated, reuse the normal nearby same-family group allocation rather
 * than dispatching a fresh worker to an occupied resource tile. */
export function assignRallyGather(session:EconomySession,entity:number,site:number):boolean {
  const result=assignGather(session,entity,site);
  if(result.ok)return true;
  if(!usesCorrectedGameplayRules(session.world))return false;
  const kind=session.siteKind[site];
  if(result.reason!=="site cap" && !(kind===SiteKind.Wood&&result.reason==="no approach"))return false;
  if(!availableSite(session,site,session.world.entities.owner[entity]!))return false;
  const nearby=findNearestSameType(session,entity,site,true);
  return nearby>=0&&assignGather(session,entity,nearby).ok;
}

function takeOne(session: EconomySession, site: number): void {
  const { resourceSites: sites, match: m } = session.world;
  const kind = session.siteKind[site];
  if (kind === SiteKind.Farm || kind === SiteKind.Well) return;
  const resource = resourceTypeAt(session.registry, sites.resourceIndex[site]!).id;
  // Springs, riverbanks and mineral veins remain productive indefinitely.
  if (resource !== "food" && resource !== "wood") return;
  const x = sites.tileX[site]!, y = sites.tileY[site]!;
  const i = y * m.mapWidth + x;
  sites.remaining[site] = Math.max(0, sites.remaining[site]! - 1);
  if (kind === SiteKind.Wood) {
    // The current tree, rather than a hidden corner of the 4x4 cluster,
    // is the one chopped. Only its tile is freed when the last log leaves.
    m.woodRemaining[i] = Math.max(0, m.woodRemaining[i]! - 1);
    if (!m.woodRemaining[i]) {
      m.tiles[i] = Terrain.Grass;
      m.occupied[i] = 0;
      if (sites.remaining[site]) nextTree(session, site, x, y);
    }
  }
  if (sites.remaining[site] === 0) {
    sites.alive[site] = 0;
    m.occupied[i] = 0;
  }
}

function nextTree(session: EconomySession, site: number, x: number, y: number): void {
  const { resourceSites: sites, match: m } = session.world;
  const left = x & ~3, top = y & ~3;
  let best = Infinity;
  for (let ty = top; ty < Math.min(top + 4, m.mapHeight); ty++) {
    for (let tx = left; tx < Math.min(left + 4, m.mapWidth); tx++) {
      if (!m.woodRemaining[ty * m.mapWidth + tx]) continue;
      const exposed = openTile(session.world, tx - 1, ty) || openTile(session.world, tx + 1, ty) ||
        openTile(session.world, tx, ty - 1) || openTile(session.world, tx, ty + 1);
      const cost = (tx - x) ** 2 + (ty - y) ** 2 + (exposed ? 0 : 20);
      if (cost >= best) continue;
      sites.tileX[site] = tx;
      sites.tileY[site] = ty;
      best = cost;
    }
  }
}

// Drop-off orders normally keep their source in orderTarget. An explicit
// trip uses this marker instead, with any existing site reservation retained
// in assignedSite. Both fields and dropoffSlot survive save/load and replay.
const MANUAL_DELIVERY = -2;

function assignDelivery(session: EconomySession, id: number, owner: number, building: number): void {
  const { entities: e, buildings: b } = session.world;
  if (!e.alive[id] || e.owner[id] !== owner || !isCivilian(session, id)) return;
  const amount = session.carryAmount[id]!;
  const resource = session.carryResource[id]!;
  if (amount <= 0 || !session.registry.resources.types[resource] ||
      amount > carryCapacity(session, owner, resource)) return;
  if (!b.alive[building] || b.owner[building] !== owner || !dropoffAccepts(session, building, resource)) return;
  const point = workPoint(session.world, id, structure(session, building), false);
  if (!point) return;
  // A full cart may already be on the way home. Redirect that trip without
  // reserving the site twice or changing the origin used for bonuses.
  session.dropoffSlot[id] = building;
  session.buildTarget[id] = -1;
  // An exhausted resource already released its reservation. Keep that
  // automatic return trip's source for the usual nearby-site search.
  const depleted = e.orderType[id] === OrderKind.Dropoff && session.assignedSite[id]! < 0 && e.orderTarget[id]! >= 0;
  e.orderType[id] = OrderKind.Dropoff;
  if (!depleted) e.orderTarget[id] = MANUAL_DELIVERY;
  e.stance[id] = 0;
  e.stateFlags[id] = e.stateFlags[id]! & ~EntityFlag.Idle;
  e.orderX[id] = point.x;
  e.orderY[id] = point.y;
}

export function applyGatherOrders(session: EconomySession, commands: readonly PlayerCommand[], deferred?:ReadonlySet<PlayerCommand>): PlayerCommand[] {
  const kept: PlayerCommand[] = [];
  for (const command of commands) {
    if (deferred?.has(command) || command.tick > session.world.tick) {
      kept.push(command);
      continue;
    }
    if (command.type === "deliver") {
      // Allow normal worker/UI latency, but never redirect a later harvest
      // based on a snapshot more than a second old.
      if (command.tick >= 0 && session.world.tick - command.tick <= SIM_TICK_HZ) {
        for (const id of new Set(command.entityIds)) {
          assignDelivery(session, id, command.playerId, command.buildingSlot);
        }
      }
      continue;
    }
    if (command.type === "gather") {
      const site = command.siteId;
      const { entities: e, resourceSites: sites } = session.world;
      for (const id of command.entityIds) {
        if (e.owner[id] !== command.playerId || !e.alive[id] || !isCivilian(session, id)) continue;
        const kind = session.siteKind[site]!;
        const group = command.entityIds.length > 1 && (kind === SiteKind.Wood || isHerdSite(kind));
        if (group && sites.alive[site] && sites.remaining[site]!>0 && sites.gatherers[site]! >= 3 && session.assignedSite[id] !== site) {
          const neighbor = findNearestSameType(session, id, site, true);
          if (neighbor >= 0 && assignGather(session, id, neighbor).ok) continue;
        }
        const result = assignGather(session, id, site);
        // A click in the heart of a dense forest starts at its nearest edge.
        if (kind === SiteKind.Wood && result.reason === "no approach") {
          const edge = findNearestSameType(session, id, site, true);
          if (edge >= 0) assignGather(session, id, edge);
        } else if(result.reason==="missing site" || result.reason==="depleted" || result.reason==="site cap"){
          continueUnavailableGather(session,id,site);
        }
      }
      continue;
    }
    if (command.type === "populate") {
      if(fortOrder(session,command))continue;
      const corrected=usesCorrectedGameplayRules(session.world);
      let available=Infinity;
      if(corrected){
        const {entities:e,buildings:b,players}=session.world;
        const target=command.buildingSlot;
        if(players.defeated[command.playerId]||!b.alive[target]||b.owner[target]!==command.playerId||
          !session.buildingComplete[target])continue;
        // Pending civilians reserve their eventual space. A failed or
        // excessive group command must not silently abandon existing jobs.
        available=populateCapFor(session,target)-(session.populated[target]??0);
        for(let i=0;i<e.count&&available>0;i++)
          if(e.alive[i]&&e.owner[i]===command.playerId&&e.orderType[i]===OrderKind.Populate&&
            e.orderTarget[i]===target&&isCivilian(session,i))available--;
      }
      for (const id of command.entityIds) {
        const { entities: e, buildings: b } = session.world;
        const building = command.buildingSlot;
        if (e.owner[id] !== command.playerId || !e.alive[id] || !isCivilian(session, id) ||
            b.owner[building] !== command.playerId || !b.alive[building] || !session.buildingComplete[building]) continue;
        if(corrected){
          // Repeating a pending settlement neither resets nor reserves it twice.
          if(e.orderType[id]===OrderKind.Populate&&e.orderTarget[id]===building)continue;
          if(available<=0||!workPoint(session.world,id,structure(session,building),false))continue;
          available--;
        }
        releaseSite(session, id);
        hold(session, id);
        e.stance[id] = 0;
        session.world.entities.orderType[id] = OrderKind.Populate;
        session.world.entities.orderTarget[id] = command.buildingSlot;
      }
      continue;
    }
    kept.push(command);
  }
  return kept;
}

function unload(session: EconomySession, slot: number): void {
  const { entities: e, buildings: b, resourceSites: sites } = session.world;
  const carried = session.carryAmount[slot]!;
  const resource = session.carryResource[slot]!;
  const manual = e.orderTarget[slot] === MANUAL_DELIVERY;
  if (carried <= 0 || !session.registry.resources.types[resource]) { stopWorking(session, slot); return; }
  let drop = session.dropoffSlot[slot]!;
  if (!b.alive[drop] || b.owner[drop] !== e.owner[slot] || !dropoffAccepts(session, drop, resource)) {
    // A destroyed or captured destination cancels the exact order. The
    // worker keeps its load. Automatic full carts can find another hub.
    if (manual) { stopWorking(session, slot); return; }
    drop = findDropoff(session, slot, resource);
    session.dropoffSlot[slot] = drop;
  }
  if (drop < 0) { stopWorking(session, slot); return; }
  const point = workPoint(session.world, slot, structure(session, drop));
  if (!point) {
    session.dropoffSlot[slot] = -1;
    if (manual) stopWorking(session, slot);
    else hold(session, slot);
    return;
  }
  if (!moveToward(session, slot, point.x, point.y)) return;
  const x = fxFloorToInt(session.lastSiteX[slot]!);
  const y = fxFloorToInt(session.lastSiteY[slot]!);
  const delivered=computeDeliveredLoad(session, drop, x, y, carried);
  addStock(session, e.owner[slot]!, resource, delivered, drop);
  recordBuildingDeposit(session.world,drop,resource,delivered);
  session.carryAmount[slot] = 0;
  session.carryResource[slot] = -1;
  session.dropoffSlot[slot] = -1;
  const resume = session.assignedSite[slot]!;
  if (manual && resume < 0) {
    stopWorking(session, slot);
    return;
  }
  if(resume>=0)e.orderTarget[slot]=resume;
  const source=e.orderTarget[slot]!;
  if(source>=0 && source<sites.count)rememberSource(session,slot,source);
  if (resume >= 0 && sites.alive[resume]) e.orderType[slot] = OrderKind.Gather;
  else finishSite(session, slot);
}

/** Per-yard output after the last natural source is exhausted. Use the
 * match clock for the remainder so there is nothing to lose on a save. */
function synthesizeTimber(session:EconomySession){
  const {world,registry}=session;
  if(!world.tick || world.tick%SIM_TICK_HZ || !session.researched.some(known=>known.has("tech_timber_biopolymer")))return;
  const wood=registry.resources.types.findIndex(r=>r.id==="wood");
  if(wood<0)return;
  const sites=world.resourceSites;
  for(let i=0;i<sites.count;i++){
    if(sites.alive[i] && sites.resourceIndex[i]===wood && sites.remaining[i]!>0)return;
  }
  const perMinute=value(registry,"tech_timber_biopolymer",1);
  const t=world.tick/SIM_TICK_HZ;
  const gain=Math.floor(t*perMinute/60)-Math.floor((t-1)*perMinute/60);
  if(!gain)return;
  const b=world.buildings;
  for(let i=0;i<b.count;i++){
    const owner=b.owner[i]!;
    if(b.alive[i] && session.buildingComplete[i] && session.researched[owner]?.has("tech_timber_biopolymer")
        && registry.buildings[b.typeIndex[i]!]?.id==="timber_yard") addStock(session,owner,wood,gain,i);
  }
}

/** Release work claims immediately when an ordered actor changes jobs. */
export function releaseInactiveGather(session: EconomySession, i: number): void {
  const e = session.world.entities, order = e.orderType[i]!;
  if (e.alive[i] && order === OrderKind.Dropoff) return;
  if (session.dropoffSlot[i]! >= 0) session.dropoffSlot[i] = -1;
  if (session.assignedSite[i]! >= 0 && (!e.alive[i] || order !== OrderKind.Gather)) releaseSite(session, i);
}

export function stepGather(session: EconomySession, deferredCommands?:ReadonlySet<PlayerCommand>, deferredActors?:ReadonlySet<number>): void {
  synthesizeTimber(session);
  const { entities: e, resourceSites: sites, buildings: b } = session.world;
  // Release stale reservations before evaluating this tick's site caps.
  for (let i = 0; i < e.count; i++) releaseInactiveGather(session, i);
  const kept = applyGatherOrders(session, session.world.commandQueue.commands, deferredCommands);
  session.world.commandQueue.commands = kept;
  session.world.commandQueue.count = kept.length;
  for (let i = 0; i < e.count; i++) {
    const order = e.orderType[i]!;
    if(deferredActors?.has(i) || !e.alive[i] || order<OrderKind.Gather)continue;
    if(!isCivilian(session,i)){
      if(order===OrderKind.Populate)enterFort(session,i);
      continue;
    }
    if (order === OrderKind.Populate) {
      const building = e.orderTarget[i]!;
      const preserveHome=usesHomeOrdersRules(session.world) && session.registry.buildings[b.typeIndex[building]!]?.id==="home_base";
      if(preserveHome && !session.buildingComplete[building]){stopWorking(session,i);continue;}
      const point = b.alive[building] && b.owner[building] === e.owner[i] &&
          workPoint(session.world, i, structure(session, building));
      if (!point) { stopWorking(session, i); continue; }
      if (!moveToward(session, i, point.x, point.y)) continue;
      if (session.populated[building]! < populateCapFor(session, building)) {
        session.populated[building] = session.populated[building]! + 1;
        if(preserveHome){
          releaseSite(session,i);
          enterHomeResident(session,i,building);
          continue;
        }
        e.stateFlags[i] = e.stateFlags[i]! | EntityFlag.Garrisoned;
        e.alive[i] = 0;
      }
      stopWorking(session, i);
      continue;
    }
    if (order === OrderKind.Dropoff) {
      unload(session, i);
      continue;
    }
    if (order === OrderKind.SeekLast) {
      const point = lastKnownSpot(session.world, i, fxFloorToInt(session.lastSiteX[i]!), fxFloorToInt(session.lastSiteY[i]!));
      if (point && !moveToward(session, i, point.x, point.y)) continue;
      const source=e.orderTarget[i]!;
      // A full source may have released a place while the worker walked.
      // Keep that original choice if it is now available.
      if(sites.alive[source] && assignGather(session,i,source).ok)continue;
      const next = findNearestSameType(session, i, source);
      if (next < 0 || !assignGather(session, i, next).ok) stopWorking(session, i);
      continue;
    }
    if (order !== OrderKind.Gather) continue;

    const site = e.orderTarget[i]!;
    const owner = e.owner[i]!;
    const box = availableSite(session, site, owner);
    if (!box || session.assignedSite[i] !== site) { finishSite(session, i); continue; }
    if (session.siteKind[site] === SiteKind.Deer && sites.remaining[site] === DEER_FOOD) {
      const dx = fxFromInt(box.x) + FX_HALF - e.posX[i]!;
      const dy = fxFromInt(box.y) + FX_HALF - e.posY[i]!;
      if (dx * dx + dy * dy <= (fxFromInt(2) + FX_HALF) ** 2) {
        flushDeer(session.world, site, i);
        session.siteKind[site] = SiteKind.FlushedDeer;
        box.x = sites.tileX[site]!;
        box.y = sites.tileY[site]!;
      }
    }
    session.lastSiteX[i] = fxFromInt(box.x);
    session.lastSiteY[i] = fxFromInt(box.y);
    const resource = sites.resourceIndex[site]!;
    session.lastResource[i] = resource;
    const point = workPoint(session.world, i, box);
    if (!point) { finishSite(session, i); continue; }
    const arriving = point.x !== e.posX[i] || point.y !== e.posY[i] ||
      !session.gatherProgressFx[i] || session.carryResource[i] !== resource;
    if (!moveToward(session, i, point.x, point.y)) continue;

    // Face the work once on arrival, not the final bend in the path.
    if (arriving) {
      const dx = fxFromInt(box.x) + box.w * FX_HALF - e.posX[i]!;
      const dy = fxFromInt(box.y) + box.h * FX_HALF - e.posY[i]!;
      e.facing[i] = fxAtan2(dy, dx);
    }
    const rate = gatherRateFx(session, owner, resource, session.siteKind[site]!);
    session.gatherProgressFx[i] = fxAdd(session.gatherProgressFx[i]!, fxDiv(rate, ticksPerSecondFx()));
    while (session.gatherProgressFx[i]! >= FX_ONE) {
      session.gatherProgressFx[i] = session.gatherProgressFx[i]! - FX_ONE;
      session.carryResource[i] = resource;
      session.carryAmount[i] = session.carryAmount[i]! + 1;
      if(session.siteKind[site]===SiteKind.Farm)recordFarmWork(session.world,session.siteOwnerFarm[site]!);
      else if(session.siteKind[site]===SiteKind.Well&&box.sourceBuilding!==undefined)recordWellWork(session.world,box.sourceBuilding);
      takeOne(session, site);
      if (!sites.alive[site]) { finishSite(session, i); break; }
      if (session.carryAmount[i]! >= carryCapacity(session, owner, resource)) {
        e.orderType[i] = OrderKind.Dropoff;
        break;
      }
    }
  }
}

export function setBuildingPopulated(session: EconomySession, buildingSlot: number, count: number): void {
  session.populated[buildingSlot] = count;
}

/** Test helper: force a civilian to drop off immediately at a building. */
export function forceDropoff(
  session: EconomySession,
  entitySlot: number,
  buildingSlot: number,
  siteX: number,
  siteY: number,
  carried: number,
  resourceIndex: number,
): number {
  session.lastSiteX[entitySlot] = fxFromInt(siteX);
  session.lastSiteY[entitySlot] = fxFromInt(siteY);
  const delivered = computeDeliveredLoad(session, buildingSlot, siteX, siteY, carried);
  addStock(session, session.world.entities.owner[entitySlot] ?? 0, resourceIndex, delivered, buildingSlot);
  return delivered;
}
