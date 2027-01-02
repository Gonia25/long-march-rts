/**
 * In-match application of lobby win conditions, diplomacy, tribute, and start options.
 * Durations and percents are parsed from /data/*.json text — never hardcoded here.
 */

import type { DataRegistry } from "../data/registry";
import { hearthBuildingStats, hearthCiv, hearthUnitStats, setHearthMode } from "../data/hearthBonuses";
import {
  costAmount,
  firstInt,
  intsInText,
  parseFootprint,
  resourceIndexOf,
  startingCivilianCount,
  unitTypeIndex,
} from "../world/dataAccess";
import { refreshHutBlockers } from "../world/hutBlockers";
import { openingArmy } from "../world/maps/approaches";
import { markOccupiedRect } from "../world/tileMap";
import { embarked,fortTarget } from "../world/navalOrders";
import { SIM_TICK_HZ } from "../world/clock";
import { riverTargets, updateHearthObjective, type HearthObjective, type LaterObjectiveStatus, type HearthTarget } from "../world/hearthObjectives";
import { HEARTH_PROLOGUE } from "../world/hearthPrologue";
import { FX_HALF, fxFloorToInt, fxFromInt } from "../math/fixed";
import {
  RESOURCE_CHANNEL_COUNT,
  EntityFlag,
  despawnEntity,
  getPlayerStock,
  setPlayerStock,
  spawnEntity,
  type SimWorld,
} from "../worldState";
import type { EconomySession } from "../world/session";
import { FOG_SHROUD, FOG_UNEXPLORED, FOG_VISIBLE, getCombatPathing, tryGetCombatPathing } from "../pathing/session";
import {
  defaultSkirmishLobbyConfig,
  occupiedPlayerCount,
  parseLobbySettings,
  type SkirmishLobbyConfig,
} from "./lobbySettings";
import type { ScenarioTrigger } from "./scenario";

export interface LobbyMatchState {
  config: SkirmishLobbyConfig;
  holdTicks: Int32Array;
  objective?: HearthObjective;
  /** Derived presentation only; never saved or read by a victory rule. */
  laterHubCounts?: {tick:number;total:number;owned:Int32Array};
  tributeTaxPct: number;
  triggers: ScenarioTrigger[];
  firedTriggers: Set<string>;
}

const states = new WeakMap<SimWorld, LobbyMatchState>();

export function getLobbyMatch(world: SimWorld): LobbyMatchState | undefined {
  return states.get(world);
}

export function usesCorrectedGameplayRules(world: SimWorld): boolean {
  return states.get(world)?.config.gameplayRulesVersion === 2;
}

export function usesCrowdNavigationRules(world: SimWorld): boolean {
  const config=states.get(world)?.config;
  return config?.gameplayRulesVersion===2 && config.homeOrdersVersion===1 && (config.crowdNavigationVersion===1||config.crowdNavigationVersion===2||config.crowdNavigationVersion===3);
}

/** Fresh versioned generic locomotion fixes; prior crowd-v1 remains exact. */
export function usesStableCrowdNavigationRules(world: SimWorld): boolean {
  const config=states.get(world)?.config;
  return config?.gameplayRulesVersion===2 && config.homeOrdersVersion===1 && (config.crowdNavigationVersion===2||config.crowdNavigationVersion===3);
}

/** Bounded generic local crowd recovery for new v3 games only. */
export function usesCrowdRecoveryRules(world: SimWorld): boolean {
  const config=states.get(world)?.config;
  return config?.gameplayRulesVersion===2 && config.homeOrdersVersion===1 && config.crowdNavigationVersion===3;
}

export function usesHomeOrdersRules(world: SimWorld): boolean {
  const config=states.get(world)?.config;
  return config?.gameplayRulesVersion===2 && config.homeOrdersVersion===1;
}

export function bindLobbyMatch(world: SimWorld, config: SkirmishLobbyConfig): LobbyMatchState {
  setHearthMode(world, config.endAge === 1);
  const state: LobbyMatchState = {
    config,
    holdTicks: new Int32Array(Math.max(1, world.players.count)),
    tributeTaxPct: config.tributeTaxPct,
    triggers: [],
    firedTriggers: new Set<string>(),
  };
  states.set(world, state);
  refreshFriendlyGates(world);
  return state;
}

export function stanceBetween(world: SimWorld, a: number, b: number): string {
  if (a === b) return "Ally";
  const state = states.get(world);
  if (state === undefined) return "Enemy";
  const slotA = state.config.slots[a];
  const slotB = state.config.slots[b];
  if (slotA === undefined || slotB === undefined) return "Enemy";
  // A locked team is authoritative, regardless of optional diplomacy or
  // a preselected seat stance. Players can disable diplomacy for fixed 2v2.
  if (state.config.lockTeams) return slotA.team === slotB.team ? "Ally" : "Enemy";
  if (state.config.diplomacy !== true) return "Enemy";
  if (slotA.stance === "Ally" && slotB.stance === "Ally" && slotA.team === slotB.team) return "Ally";
  if (slotA.stance === "Neutral" || slotB.stance === "Neutral") return "Neutral";
  return slotA.stance === "Enemy" || slotB.stance === "Enemy" ? "Enemy" : slotA.stance;
}

export function arePlayersHostile(world: SimWorld, a: number, b: number): boolean {
  if (a === b) return false;
  return stanceBetween(world, a, b) === "Enemy";
}

export function arePlayersAllied(world: SimWorld, a: number, b: number): boolean {
  if (a === b) return true;
  return stanceBetween(world, a, b) === "Ally";
}

/** Refresh derived land navigation permissions whenever match diplomacy
 * is bound or changed, including a restored save. */
export function refreshFriendlyGates(world: SimWorld): void {
  tryGetCombatPathing(world)?.grid.setGateAlliances(world.players.count,(a,b)=>arePlayersAllied(world,a,b));
}

function minutesInText(text: string): number {
  const match = /(\d+)\s*(?:continuous\s+)?min/i.exec(text);
  if (match === null || match[1] === undefined) {
    throw new Error(`No minute duration found in data text: ${text}`);
  }
  return Number(match[1]);
}

function modeMinutes(registry: DataRegistry, modeId: string): number {
  const mode = registry.modes.game_modes.find((entry) => entry.id === modeId);
  if (mode === undefined) throw new Error(`Missing game mode '${modeId}'`);
  return minutesInText(mode.description);
}

function modePercent(registry: DataRegistry, modeId: string): number {
  const mode = registry.modes.game_modes.find((entry) => entry.id === modeId);
  if (mode === undefined) throw new Error(`Missing game mode '${modeId}'`);
  const match = /(\d+)\s*%/.exec(mode.description);
  if (match === null || match[1] === undefined) return firstInt(mode.description);
  return Number(match[1]);
}

function minutesToTicks(minutes: number): number {
  return minutes * 60 * SIM_TICK_HZ;
}

/** Call once after the map and its walkable crossings are in place. */
export function prepareHearthObjective(session: EconomySession, hill?: { x: number; y: number }): void {
  const state = getLobbyMatch(session.world);
  if (!state || state.config.endAge !== 1) return;
  const mode = state.config.gameModeId;
  if (mode !== "king_of_the_hill" && mode !== "territory_river") return;
  const targets: HearthTarget[] = mode === "territory_river"
    ? riverTargets(session, getCombatPathing(session.world).grid)
    : [{ kind: "hill", x: hill?.x ?? (session.map.width >> 1), y: hill?.y ?? (session.map.height >> 1) }];
  if (!targets.length) return;
  const required = mode === "king_of_the_hill" ? 1 :
    Math.floor(targets.length * modePercent(session.registry, mode) / 100) + 1;
  state.objective = {
    mode, targets, required, progressTicks: 0,
    radius: session.registry.resources.dropoff_bonus_radius_tiles,
    neededTicks: minutesToTicks(modeMinutes(session.registry, mode)),
  };
  updateHearthObjective(session, state.objective, state.holdTicks, false);
}

function parseSpeedMultiplier(label: string): { numer: number; denom: number } {
  const match = /(\d+)(?:\.(\d+))?x/i.exec(label);
  if (match === null || match[1] === undefined) return { numer: 1, denom: 1 };
  const whole = Number(match[1]);
  const frac = match[2] ?? "";
  if (frac.length === 0) return { numer: whole, denom: 1 };
  const denom = 10 ** frac.length;
  return { numer: whole * denom + Number(frac), denom };
}

export function lobbyTickIntervalMs(config: SkirmishLobbyConfig, baseMs: number): number {
  const speed = parseSpeedMultiplier(config.gameSpeed);
  return Math.max(1, Math.round((baseMs * speed.denom) / Math.max(1, speed.numer)));
}

function startingUnitsSpec(registry: DataRegistry, label: string): { homeBase: boolean; civilians: number; soldiers: number } {
  const values = intsInText(label);
  const civilians = values[0] ?? startingCivilianCount(registry);
  const soldiers = values[1] ?? 0;
  const nomad = /nomad/i.test(label);
  return { homeBase: !nomad, civilians, soldiers };
}

function soldierUnitId(registry: DataRegistry, age: number, version?: 1 | 2): string {
  // Historically the first matching unit was always the Hearth clubman.
  // Keep old command-log replay openings reproducible, but start new
  // Skirmish Army matches with the latest unlocked member of the same line.
  const available = registry.units.filter(unit => unit.upgrade_line === "shock_infantry" && unit.age <= age);
  const shock = version === 1 ? available[0] : available.reduce<(typeof available)[number] | undefined>(
    (current, unit) => !current || unit.age > current.age ? unit : current, undefined,
  );
  return shock?.id ?? registry.units.find((unit) => unit.id === "clubman")?.id ?? "clubman";
}

export function applyLobbyMatchSetup(session: EconomySession, config: SkirmishLobbyConfig): void {
  const registry = session.registry;
  const world = session.world;
  bindLobbyMatch(world, config);
  if (config.gameModeId === HEARTH_PROLOGUE && config.endAge === 1) {
    session.prologue = { bands: [], walls: 0, ram: false };
  }
  const stockMode = session.prologue ? "standard" : config.gameModeId;
  const mode = registry.modes.game_modes.find((entry) => entry.id === stockMode) ?? registry.modes.game_modes[0];
  if (mode === undefined) throw new Error("No game modes in modes.json");
  const start = startingUnitsSpec(registry, config.startingUnits);
  // A handicapped Nomad still needs to afford a first drop-off point.
  const foundation = start.homeBase ? undefined : registry.buildingsById.get("home_base")?.cost;
  const handicapDenom = parseLobbySettings(registry).handicap.default;

  for (let p = 0; p < world.players.count; p++) {
    const slot = config.slots[p];
    const civId = slot?.civId;
    const civIndex = civId === undefined ? 0 : Math.max(0, registry.civilizations.findIndex((civ) => civ.id === civId));
    world.players.civIndex[p] = civIndex;
    world.players.age[p] = config.startAge;
    const handicap = slot?.handicapPct ?? handicapDenom;
    for (let r = 0; r < RESOURCE_CHANNEL_COUNT; r++) {
      const id = registry.resources.types[r]?.id;
      if (id === undefined) continue;
      const base = costAmount(mode.starting_resources, id);
      const minimum = foundation ? costAmount(foundation, id) : 0;
      setPlayerStock(world, p, r, Math.max(minimum, Math.floor((base * handicap) / Math.max(1, handicapDenom))));
    }
  }

  // The standard opening placed the homes before the lobby civilizations
  // were selected. Apply their maximum HP once, before the first snapshot.
  if (start.homeBase && config.endAge === 1) {
    const b = world.buildings;
    for (let i = 0; i < b.count; i++) {
      const def = registry.buildings[b.typeIndex[i] ?? -1];
      if (!b.alive[i] || def?.id !== "home_base") continue;
      const { hp } = hearthBuildingStats(registry, hearthCiv(world, b.owner[i]!), def);
      b.hpMax[i] = b.hp[i] = hp;
    }
  }
  if (!start.homeBase) {
    const homeIndex = registry.buildings.findIndex((b) => b.id === "home_base");
    for (let i = 0; i < world.buildings.count; i++) {
      if (world.buildings.alive[i] === 1 && (world.buildings.typeIndex[i] ?? 0) === homeIndex) {
        const owner = world.buildings.owner[i]!;
        world.buildings.alive[i] = 0;
        session.buildingComplete[i] = 0;
        world.players.popCap[owner] = 0;
        const fp = parseFootprint(registry.buildings[homeIndex]!.footprint);
        markOccupiedRect(session.map, world.buildings.tileX[i]!, world.buildings.tileY[i]!, fp.w, fp.h, 0);
      }
    }
    refreshHutBlockers(world, registry);
  }

  const generated = session.generated;
  if (!generated || (!start.soldiers && config.gameModeId !== "sovereign_hero")) return;
  const soldier = registry.unitsById.get(soldierUnitId(registry, config.startAge, config.startingArmyRosterVersion));
  const hero = config.gameModeId === "sovereign_hero"
    ? registry.unitsById.get(`hero_a${config.startAge}`) ?? registry.units.find(u => u.upgrade_line === "hero_warrior")
    : undefined;
  const count = soldier ? start.soldiers : 0;
  const e = world.entities;
  for (let p = 0; p < world.players.count; p++) {
    const origin = generated.starts[p];
    if (!origin) continue;
    const occupied = [];
    for (let i = 0; i < e.count; i++) {
      if (e.alive[i] && e.owner[i] === p) {
        occupied.push({ x: fxFloorToInt(e.posX[i]!), y: fxFloorToInt(e.posY[i]!) });
      }
    }
    const center = { x: origin.tileX + 2, y: origin.tileY + 2 };
    const mirror = generated.typeId === "tournament" && p % 2 === 1;
    const army = openingArmy(session.map, center, count, mirror, occupied, !!hero);
    for (const [i, point] of army.entries()) {
      const unit = i < count ? soldier : hero;
      if (!unit) continue;
      const slot = spawnEntity(world, {
        owner: p,
        typeIndex: unitTypeIndex(registry, unit.id),
        kind: 0,
        x: fxFromInt(point.x) + FX_HALF,
        y: fxFromInt(point.y) + FX_HALF,
        facing: 0,
        hp: hearthUnitStats(registry, hearthCiv(world, p), unit).hp,
      });
      if (slot >= 0) world.players.pop[p] = (world.players.pop[p] ?? 0) + unit.pop;
    }
  }
}

export function setPlayerStance(world: SimWorld, playerId: number, stance: string): boolean {
  const state = states.get(world);
  if (state === undefined || state.config.diplomacy !== true) return false;
  if (state.config.lockTeams) return false;
  const slot = state.config.slots[playerId];
  if (slot === undefined) return false;
  if (!state.config.slots.some((entry) => entry.stance === stance) && !["Ally", "Neutral", "Enemy"].includes(stance)) {
    return false;
  }
  slot.stance = stance;
  refreshFriendlyGates(world);
  return true;
}

export function calamitiesEnabled(world: SimWorld): boolean {
  const state = states.get(world);
  if (state === undefined) return true;
  return state.config.calamities !== false;
}

export function wondersAllowed(world: SimWorld): boolean {
  const state = states.get(world);
  if (state === undefined) return true;
  return state.config.wonders !== false;
}

export function applyTribute(
  world: SimWorld,
  fromPlayer: number,
  toPlayer: number,
  resourceIndex: number,
  amount: number,
): boolean {
  const state = states.get(world);
  if (state === undefined || state.config.tribute !== true) return false;
  if (!Number.isInteger(fromPlayer) || !Number.isInteger(toPlayer) ||
      fromPlayer === toPlayer || fromPlayer < 0 || fromPlayer >= world.players.count ||
      toPlayer < 0 || toPlayer >= world.players.count ||
      world.players.defeated[fromPlayer] || world.players.defeated[toPlayer] ||
      !Number.isInteger(resourceIndex) || resourceIndex < 0 || resourceIndex >= RESOURCE_CHANNEL_COUNT ||
      !Number.isSafeInteger(amount) || amount <= 0 ||
      !Number.isFinite(state.tributeTaxPct) || state.tributeTaxPct < 0 || state.tributeTaxPct > 100) return false;
  if (!arePlayersAllied(world, fromPlayer, toPlayer) && stanceBetween(world, fromPlayer, toPlayer) !== "Neutral") {
    return false;
  }
  const stock = getPlayerStock(world, fromPlayer, resourceIndex);
  const send = Math.min(stock, amount);
  if (send <= 0) return false;
  const taxPct = state.tributeTaxPct;
  const received = Math.floor((send * (100 - taxPct)) / 100);
  const destinationStock = getPlayerStock(world, toPlayer, resourceIndex);
  if (destinationStock + received > 0x7fffffff) return false;
  setPlayerStock(world, fromPlayer, resourceIndex, stock - send);
  setPlayerStock(world, toPlayer, resourceIndex, destinationStock + received);
  return true;
}

function playerHasHero(session: EconomySession, playerId: number): boolean {
  const e = session.world.entities;
  for (let i = 0; i < e.count; i++) {
    if ((!e.alive[i] && !embarked(e, i)) || (e.owner[i] ?? 0) !== playerId) continue;
    const def = session.registry.units[e.typeIndex[i] ?? 0];
    if (def?.upgrade_line === "hero_warrior") return true;
  }
  return false;
}

/** Later-age river control keeps its established completed-structure
 * ownership model, but requires real local presence. Use the same authored
 * hub radius as the Hearth objective instead of awarding the whole map to
 * whichever starting base happens to be closer. Tied owners do not control. */
function countHubs(session: EconomySession, resourceId: string): { total: number; owned: Int32Array } {
  const owned = new Int32Array(session.world.players.count);
  let total = 0;
  const index = resourceIndexOf(session.registry, resourceId);
  const sites = session.world.resourceSites;
  const b = session.world.buildings;
  const radius = session.registry.resources.dropoff_bonus_radius_tiles;
  const radiusSq = radius * radius;
  for (let i = 0; i < sites.count; i++) {
    if (sites.alive[i] !== 1 || sites.resourceIndex[i] !== index) continue;
    total++;
    const tx = sites.tileX[i]!, ty = sites.tileY[i]!;
    let bestOwner = -1;
    let bestDist = radiusSq + 1;
    let contested = false;
    for (let slot = 0; slot < b.count; slot++) {
      const owner = b.owner[slot]!;
      if (!b.alive[slot] || !session.buildingComplete[slot] || session.world.players.defeated[owner]) continue;
      const dx = b.tileX[slot]! - tx, dy = b.tileY[slot]! - ty;
      const dist = dx * dx + dy * dy;
      if (dist > radiusSq || dist > bestDist) continue;
      if (dist < bestDist) {
        bestDist = dist;
        bestOwner = owner;
        contested = false;
      } else if (owner !== bestOwner) contested = true;
    }
    if (!contested && bestOwner >= 0 && bestOwner < owned.length) owned[bestOwner]!++;
  }
  return { total, owned };
}

function hillController(session: EconomySession): number {
  const cx = Math.floor(session.map.width / 2);
  const cy = Math.floor(session.map.height / 2);
  const radius = session.registry.resources.dropoff_bonus_radius_tiles;
  const radiusSq = radius * radius;
  const counts = new Int32Array(session.world.players.count);
  for (let i = 0; i < session.world.entities.count; i++) {
    if (session.world.entities.alive[i] !== 1 ||
        session.world.players.defeated[session.world.entities.owner[i]!]) continue;
    const tx = (session.world.entities.posX[i] ?? 0) >> 16;
    const ty = (session.world.entities.posY[i] ?? 0) >> 16;
    const dist = (tx - cx) * (tx - cx) + (ty - cy) * (ty - cy);
    if (dist > radiusSq) continue;
    const owner = session.world.entities.owner[i] ?? 0;
    if (owner >= 0 && owner < counts.length) counts[owner] = (counts[owner] ?? 0) + 1;
  }
  let best = -1;
  let bestCount = 0;
  let contested = false;
  for (let p = 0; p < counts.length; p++) {
    const count = counts[p] ?? 0;
    if (count > bestCount) {
      best = p;
      bestCount = count;
      contested = false;
    } else if (count > 0 && count === bestCount) {
      contested = true;
    }
  }
  return contested ? -1 : best;
}

/** The exact native later-age timer already lives in holdTicks. Reuse it for
 * the public clock. No hypothetical timer or hidden enemy/resource positions. */
export function clearLaterObjectiveReport(world:SimWorld):void {
  const state=getLobbyMatch(world);
  if(state)delete state.laterHubCounts;
}

export function laterObjectiveReport(session:EconomySession,player:number):LaterObjectiveStatus|undefined {
  const state=getLobbyMatch(session.world);
  if(!state || state.config.endAge===1 || state.objective)return;
  const mode=state.config.gameModeId;
  if(mode!=="king_of_the_hill"&&mode!=="territory_river")return;
  const neededTicks=minutesToTicks(modeMinutes(session.registry,mode));
  let leader:number|undefined,progressTicks=0;
  for(let p=0;p<state.holdTicks.length;p++){
    if(state.holdTicks[p]!>progressTicks){leader=p;progressTicks=state.holdTicks[p]!;}
  }
  if(mode==="king_of_the_hill"){
    const target:HearthTarget={kind:"hill",x:session.map.width>>1,y:session.map.height>>1,
      ...(leader===undefined?{}:{owner:leader})};
    return {mode,control:{mode,targets:[target],radius:session.registry.resources.dropoff_bonus_radius_tiles,
      required:1,neededTicks,progressTicks,...(leader===undefined?{}:{leader})}};
  }
  let summary=state.laterHubCounts;
  if(!summary||summary.tick!==session.world.tick){
    const water=countHubs(session,"water"),gold=countHubs(session,"gold");
    const owned=Int32Array.from(water.owned,(count,p)=>count+(gold.owned[p]??0));
    summary={tick:session.world.tick,total:water.total+gold.total,owned};
    state.laterHubCounts=summary;
  }
  return {mode,held:summary.owned[player]??0,total:summary.total,
    required:Math.floor(summary.total*modePercent(session.registry,mode)/100)+1,
    progressTicks,neededTicks,...(leader===undefined?{}:{leader})};
}

function livingTeams(session: EconomySession): number[] {
  const teams: number[] = [];
  for (let p = 0; p < session.world.players.count; p++) {
    if ((session.world.players.defeated[p] ?? 0) === 1) continue;
    teams.push(p);
  }
  return teams;
}

function declareWinner(session: EconomySession, playerId: number): void {
  if (session.winner>=0 || !Number.isInteger(playerId) || playerId<0 ||
      playerId>=session.world.players.count || session.world.players.defeated[playerId]) return;
  session.winner = playerId;
  for (let p = 0; p < session.world.players.count; p++) {
    if (p === playerId || arePlayersAllied(session.world, p, playerId)) continue;
    session.world.players.defeated[p] = 1;
  }
}

export function applyRevealMap(world: SimWorld): void {
  const state = states.get(world);
  if (state === undefined) return;
  const reveal = state.config.revealMap.toLowerCase();
  if (reveal.includes("normal")) return;
  let session;
  try {
    session = getCombatPathing(world);
  } catch {
    return;
  }
  const tiles = session.grid.width * session.grid.height;
  const allVisible = reveal.includes("all visible");
  for (let p = 0; p < world.players.count; p++) {
    const fog = session.fog[p];
    if (fog === undefined) continue;
    revealFogPlane(fog, tiles, allVisible);
  }
}

/** Same reveal operation as the scalar loop, including arbitrary old-save
 * bytes. All-visible is a bounded typed-array fill. Otherwise add exactly
 * one to zero-value bytes; no other fog state may change. */
export function revealFogPlane(fog: Uint8Array, tiles: number, allVisible: boolean): void {
  if (allVisible) {
    fog.fill(FOG_VISIBLE, 0, tiles);
    return;
  }
  if ((fog.byteOffset | tiles) & 3 || fog.length < tiles) {
    for (let i = 0; i < tiles; i++) if ((fog[i] ?? FOG_UNEXPLORED) === FOG_UNEXPLORED) fog[i] = FOG_SHROUD;
    return;
  }
  const words = new Uint32Array(fog.buffer, fog.byteOffset, tiles >>> 2);
  for (let i = 0; i < words.length; i++) {
    const value = words[i]!;
    // Adding 127 to low-seven-bit lanes cannot carry across bytes.
    const zero = ~(((value & 0x7f7f7f7f) + 0x7f7f7f7f) | value) & 0x80808080;
    if (zero) words[i] = value | (zero >>> 7);
  }
}

/** Byte-wise unsigned max, without allocating per-tile objects. The
 * high bits of the original lanes decide their order first; subtraction
 * of low seven bits is independent inside each lane (1..255). This also
 * preserves exact behavior for unexpected byte values in older saves. */
export function mergeFogPlane(dest: Uint8Array, src: Uint8Array, tiles: number): void {
  if ((dest.byteOffset | src.byteOffset | tiles) & 3 || dest.length < tiles || src.length < tiles) {
    for (let i = 0; i < tiles; i++) if ((src[i] ?? 0) > (dest[i] ?? 0)) dest[i] = src[i] ?? 0;
    return;
  }
  const a = new Uint32Array(dest.buffer, dest.byteOffset, tiles >>> 2);
  const b = new Uint32Array(src.buffer, src.byteOffset, tiles >>> 2);
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!, y = b[i]!;
    const differingHigh = (x ^ y) & 0x80808080;
    const lowCompare = (x & 0x7f7f7f7f) + 0x80808080 - (y & 0x7f7f7f7f);
    const chooseX = ((lowCompare & ~differingHigh) | (x & differingHigh)) & 0x80808080;
    const mask = (chooseX >>> 7) * 255;
    a[i] = (x & mask) | (y & ~mask);
  }
}

export function applySharedVision(world: SimWorld): void {
  const state = states.get(world);
  if (state === undefined || state.config.sharedVision !== true) return;
  let session;
  try {
    session = getCombatPathing(world);
  } catch {
    return;
  }
  const tiles = session.grid.width * session.grid.height;
  if (state.config.lockTeams && state.config.slots.length >= world.players.count) {
    // Locked-team alliance is an equivalence relation. Union a team's
    // planes once then copy that exact maximum to each teammate instead
    // of repeatedly visiting every ordered same-team pair.
    const groups = new Map<number, Uint8Array[]>();
    for (let p = 0; p < world.players.count; p++) {
      const fog = session.fog[p];
      const team = state.config.slots[p]?.team;
      if (!fog || team === undefined) continue;
      const group = groups.get(team);
      if (group) group.push(fog); else groups.set(team, [fog]);
    }
    for (const group of groups.values()) {
      const union = group[0]!;
      for (let i = 1; i < group.length; i++) mergeFogPlane(union, group[i]!, tiles);
      for (let i = 1; i < group.length; i++) group[i]!.set(union);
    }
    return;
  }
  // Retain original pair order for unlocked or custom diplomacy.
  for (let a = 0; a < world.players.count; a++) {
    const fogA = session.fog[a];
    if (fogA === undefined) continue;
    for (let b = 0; b < world.players.count; b++) {
      if (a === b || !arePlayersAllied(world, a, b)) continue;
      const fogB = session.fog[b];
      if (fogB === undefined) continue;
      mergeFogPlane(fogA, fogB, tiles);
    }
  }
}

export function stepLobbyMatchRules(session: EconomySession): void {
  const state = states.get(session.world);
  if (state === undefined) return;
  if (session.winner >= 0) return;
  const registry = session.registry;
  const modeId = state.config.gameModeId;

  if (modeId === "sovereign_hero") {
    for (let p = 0; p < session.world.players.count; p++) {
      if ((session.world.players.defeated[p] ?? 0) === 1) continue;
      if (!playerHasHero(session, p)) session.world.players.defeated[p] = 1;
    }
  }

  if (state.objective) {
    const winner = updateHearthObjective(session, state.objective, state.holdTicks, true);
    if (winner !== undefined) declareWinner(session, winner);
  } else if (modeId === "king_of_the_hill") {
    const need = minutesToTicks(modeMinutes(registry, modeId));
    const holder = hillController(session);
    for (let p = 0; p < session.world.players.count; p++) {
      state.holdTicks[p] = holder === p ? (state.holdTicks[p] ?? 0) + 1 : 0;
      if ((state.holdTicks[p] ?? 0) >= need) declareWinner(session, p);
    }
  }

  // The Wonder system owns the single countdown per completed structure.
  // A duplicate player timer would carry old progress onto a rebuilt Wonder
  // (and used an incompatible parser for the catalogue's "10-min" text).
  // Legacy saves may still have the unused match-rule counter; it must not win.
  if (modeId === "wonder_race") state.holdTicks.fill(0);

  if (!state.objective && modeId === "territory_river") {
    const need = minutesToTicks(modeMinutes(registry, modeId));
    const pct = modePercent(registry, modeId);
    const water = countHubs(session, "water");
    const gold = countHubs(session, "gold");
    const total = water.total + gold.total;
    // Keep the already-calculated totals for the next snapshot. This cache
    // does not participate in the timer, victory, serialization or AI.
    state.laterHubCounts={tick:session.world.tick+1,total,
      owned:Int32Array.from(water.owned,(count,p)=>count+(gold.owned[p]??0))};
    for (let p = 0; p < session.world.players.count; p++) {
      const owned = (water.owned[p] ?? 0) + (gold.owned[p] ?? 0);
      const controlling = !session.world.players.defeated[p] && total > 0 && owned * 100 > pct * total;
      state.holdTicks[p] = controlling ? (state.holdTicks[p] ?? 0) + 1 : 0;
      if ((state.holdTicks[p] ?? 0) >= need) declareWinner(session, p);
    }
  }

  // Do not overwrite an objective winner with the first surviving ally.
  if (session.winner >= 0) return;
  const alive = livingTeams(session);
  if (alive.length === 1 && session.world.players.count > 1) {
    const last = alive[0];
    if (last !== undefined) declareWinner(session, last);
  } else if (alive.length > 1 && alive.length < session.world.players.count) {
    // Switching the sole opponent to Ally is a truce, not a conquest.
    const first = alive[0];
    if (first !== undefined && alive.every((p) => arePlayersAllied(session.world, p, first))) {
      declareWinner(session, first);
    }
  }

  applySharedVision(session.world);
  applyRevealMap(session.world);
  stepScenarioTriggers(session);
}

export function bindScenarioTriggers(world: SimWorld, triggers: ScenarioTrigger[]): void {
  const state = states.get(world);
  if (state === undefined) return;
  state.triggers = triggers.map((trigger) => ({ ...trigger }));
  state.firedTriggers = new Set<string>();
}

function stepScenarioTriggers(session: EconomySession): void {
  const state = states.get(session.world);
  if (state === undefined || state.triggers.length === 0) return;
  for (const trigger of state.triggers) {
    if (state.firedTriggers.has(trigger.id)) continue;
    if (!triggerReady(session, trigger)) continue;
    state.firedTriggers.add(trigger.id);
    if (trigger.then === "victory") declareWinner(session, trigger.playerId ?? 0);
    if (trigger.then === "defeat") {
      const playerId = trigger.playerId ?? 0;
      session.world.players.defeated[playerId] = 1;
    }
  }
}

function triggerReady(session: EconomySession, trigger: ScenarioTrigger): boolean {
  const playerId = trigger.playerId ?? 0;
  if (trigger.when === "timer") return session.world.tick >= (trigger.tick ?? 0);
  if (trigger.when === "ageReached") return (session.world.players.age[playerId] ?? 1) >= (trigger.age ?? 1);
  if (trigger.when === "buildingDestroyed") {
    for (let i = 0; i < session.world.buildings.count; i++) {
      if (session.world.buildings.alive[i] === 1 && (session.world.buildings.owner[i] ?? 0) === playerId) return false;
    }
    return session.world.tick > 0;
  }
  if (trigger.when === "unitEntersArea") {
    const tx = trigger.tileX ?? Math.floor(session.map.width / 2);
    const ty = trigger.tileY ?? Math.floor(session.map.height / 2);
    const radius = trigger.radius ?? session.registry.resources.dropoff_bonus_radius_tiles;
    const radiusSq = radius * radius;
    for (let i = 0; i < session.world.entities.count; i++) {
      if (session.world.entities.alive[i] !== 1) continue;
      if ((session.world.entities.owner[i] ?? 0) !== playerId) continue;
      const ux = (session.world.entities.posX[i] ?? 0) >> 16;
      const uy = (session.world.entities.posY[i] ?? 0) >> 16;
      const dist = (ux - tx) * (ux - tx) + (uy - ty) * (uy - ty);
      if (dist <= radiusSq) return true;
    }
  }
  return false;
}

export function lobbyConfigFromSetup(
  registry: DataRegistry,
  setup: Partial<SkirmishLobbyConfig> | undefined,
): SkirmishLobbyConfig {
  const base = defaultSkirmishLobbyConfig(registry, setup?.seed ?? 1);
  if (setup === undefined) return base;
  if(setup.navalBerthVersion!==undefined&&setup.navalBerthVersion!==1&&setup.navalBerthVersion!==2)
    throw new Error("Unsupported naval berth version");
  if(setup.gameplayRulesVersion!==undefined&&setup.gameplayRulesVersion!==1&&setup.gameplayRulesVersion!==2)
    throw new Error("Unsupported gameplay rules version");
  if(setup.homeOrdersVersion!==undefined&&(setup.homeOrdersVersion!==1||setup.gameplayRulesVersion!==2))
    throw new Error("Unsupported home orders version");
  if(setup.crowdNavigationVersion!==undefined&&((setup.crowdNavigationVersion!==1&&setup.crowdNavigationVersion!==2&&setup.crowdNavigationVersion!==3)||setup.gameplayRulesVersion!==2||setup.homeOrdersVersion!==1))
    throw new Error("Unsupported crowd navigation version");
  const config={...base,...setup,slots:setup.slots??base.slots};
  // A saved/recorded lobby absent this marker is always a legacy session,
  // even after a later release makes new-match defaults version 2.
  if(setup.navalBerthVersion===undefined)delete config.navalBerthVersion;
  if(setup.gameplayRulesVersion===undefined)delete config.gameplayRulesVersion;
  if(setup.homeOrdersVersion===undefined)delete config.homeOrdersVersion;
  if(setup.crowdNavigationVersion===undefined)delete config.crowdNavigationVersion;
  return config;
}

export function playerCountFromLobby(config: SkirmishLobbyConfig): number {
  return Math.max(1, occupiedPlayerCount(config));
}

export function endAgeReached(world: SimWorld, playerId: number): boolean {
  const state = states.get(world);
  if (state === undefined) return false;
  return (world.players.age[playerId] ?? 1) >= state.config.endAge;
}

export function processTributeCommands(session: EconomySession): void {
  const kept = [];
  for (const command of session.world.commandQueue.commands) {
    if ((command as { type?: string }).type !== "tribute") {
      kept.push(command);
      continue;
    }
    const tribute = command as unknown as {
      playerId: number;
      targetPlayer: number;
      resourceIndex: number;
      amount: number;
    };
    applyTribute(session.world, tribute.playerId, tribute.targetPlayer, tribute.resourceIndex, tribute.amount);
  }
  session.world.commandQueue.commands = kept;
  session.world.commandQueue.count = kept.length;
}

export function despawnOwnedUnits(world: SimWorld, playerId: number): void {
  for (let i = 0; i < world.entities.count; i++) {
    if (world.entities.owner[i] !== playerId) continue;
    if (embarked(world.entities, i)) {
      if((world.entities.stateFlags[i]!&EntityFlag.HomeResident)!==0&&world.entities.orderTarget[i]!< -1){
        const home=fortTarget(world.entities.orderTarget[i]!);
        if(home<world.buildings.count&&world.buildings.owner[home]===playerId&&world.match.populated[home]!>0)
          world.match.populated[home]!--;
      }
      world.entities.orderType[i] = 0;
      world.entities.orderTarget[i] = -1;
    } else if (!world.entities.alive[i]) continue;
    despawnEntity(world, i);
  }
}
