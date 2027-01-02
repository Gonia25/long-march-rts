/**
 * Per-world combat/pathing/fog session.
 * Kept off Wave 0 SimWorld so parallel slices stay additive.
 */

import type { DataRegistry } from "../data/registry";
import { hearthBuildingStats, hearthCiv, hearthUnitStats } from "../data/hearthBonuses";
import { fxFromInt, fxFromJsonNumber, type Fixed } from "../math/fixed";
import {
  EntityFlag,
  spawnBuilding,
  spawnEntity,
  type SimWorld,
} from "../worldState";
import { FlowFieldCache } from "./flowField";
import { NavGrid } from "./navgrid";
import { arePlayersAllied } from "../serialization/matchRules";
import {
  loadCombatPathingRules,
  lookupStats,
  type CombatPathingRules,
  type ContentCombatStats,
} from "./rules";

export const ORDER_NONE = 0;
export const ORDER_MOVE = 1;
export const ORDER_ATTACK = 2;
export const ORDER_ATTACK_MOVE = 3;
export const ORDER_HOLD = 4;
export const ORDER_PERSIST_MOVE = 5;
export const ORDER_PATROL = 6;

/** Patrol uses the attack-move awareness and leash, but reverses rather
 * than ending its order on a reached waypoint. */
export function isAttackMarch(order:number):boolean{
  return order===ORDER_ATTACK_MOVE || order===ORDER_PATROL;
}

export const STANCE_AGGRESSIVE = 0;
export const STANCE_DEFENSIVE = 1;
export const STANCE_STAND_GROUND = 2;
export const STANCE_HOLD = 3;

export const FOG_UNEXPLORED = 0;
export const FOG_SHROUD = 1;
export const FOG_VISIBLE = 2;

export const TARGET_NONE = 0;
export const TARGET_UNIT = 1;
export const TARGET_BUILDING = 2;

/** Reverse a completed patrol without introducing a timer, queue or
 * save column. Keep the actual intended endpoint (not the last fractional
 * stride), so repeated trips do not shrink. A zero-length or blocked leg
 * that made no progress becomes a stationary guard instead of spinning. */
export function reversePatrol(world:SimWorld,slot:number,endX:Fixed,endY:Fixed,stranded=false):void{
  const {entities:e,match:m}=world;
  const backX=m.corridorX[slot]!,backY=m.corridorY[slot]!;
  m.formationCell[slot]=-1;m.targetKind[slot]=TARGET_NONE;m.persistHold[slot]=0;
  e.orderTarget[slot]=-1;
  if(stranded || (endX-backX)**2+(endY-backY)**2<(fxFromInt(1)/2)**2){
    e.orderType[slot]=ORDER_HOLD;e.stance[slot]=STANCE_HOLD;
    e.orderX[slot]=e.posX[slot]!;e.orderY[slot]=e.posY[slot]!;
    e.stateFlags[slot]=e.stateFlags[slot]!|EntityFlag.Idle;
    return;
  }
  e.orderX[slot]=backX;e.orderY[slot]=backY;
  m.corridorX[slot]=endX;m.corridorY[slot]=endY;
}

/** Never mutate the shared catalogue. Movement, range checks, shaman
 * healing and acquisition all use the same faction-specific reach.
 * Attack is applied as a fixed multiplier at damage resolution. */
const factionStats = new WeakMap<DataRegistry, Map<string, ContentCombatStats>[]>();

function ownerStats(session: CombatPathingSession, owner: number, id: string): ContentCombatStats {
  const { world, registry } = session;
  const civ = hearthCiv(world, owner);
  if (civ < 0) return session.advances[owner]?.get(id) ?? lookupStats(registry, id);
  let all = factionStats.get(registry);
  if (!all) factionStats.set(registry, all = []);
  const cache = all[civ] ??= new Map();
  const hit = cache.get(id);
  if (hit) return hit;
  const base = lookupStats(registry, id);
  const unit = registry.unitsById.get(id);
  const building = registry.buildingsById.get(id);
  let adjusted = base;
  if (unit) {
    const { hp, range } = hearthUnitStats(registry, civ, unit);
    adjusted = { ...base, hp, rangeFx: fxFromJsonNumber(range) };
  } else if (building) adjusted = { ...base, hp: hearthBuildingStats(registry, civ, building).hp };
  cache.set(id, adjusted);
  return adjusted;
}

export interface CombatPathingDocs {
  gameDesignDocument: string;
  buildPlan: string;
}

export interface AttachCombatPathingOptions {
  width: number;
  height: number;
  docs: CombatPathingDocs;
}

export class CombatPathingSession {
  readonly advances:Map<string,ContentCombatStats>[]=[];
  readonly combinedArms=new Int16Array(8);
  readonly compositeArmor=new Int16Array(8);
  onLoss?: (owner: number, building: boolean) => void;
  /** Optional presentation hook. Pending impacts remain authoritative in match tables. */
  onSlingRelease?: (from: number, target: number, building: boolean, due: number) => void;
  readonly world: SimWorld;
  readonly registry: DataRegistry;
  readonly rules: CombatPathingRules;
  readonly grid: NavGrid;
  readonly flowCache = new FlowFieldCache();
  readonly entityContentId: string[];
  readonly buildingContentId: string[];
  readonly lastCombatTick: Int32Array;
  readonly oocTicks: Int32Array;
  readonly escapeTicks: Int32Array;
  readonly stunTicks: Int32Array;
  readonly firstHitReady: Uint8Array;
  readonly revealed: Uint8Array;
  readonly engageX: Int32Array;
  readonly engageY: Int32Array;
  readonly corridorX: Int32Array;
  readonly corridorY: Int32Array;
  readonly lastTargetX: Int32Array;
  readonly lastTargetY: Int32Array;
  readonly targetKind: Uint8Array;
  readonly persistHold: Uint8Array;
  readonly movedThisTick: Uint8Array;
  readonly twinStrike: Uint8Array;
  readonly fog: Uint8Array[];
  readonly detectors: Uint8Array[];
  keenWatch = false;

  constructor(world: SimWorld, registry: DataRegistry, options: AttachCombatPathingOptions) {
    this.world = world;
    this.registry = registry;
    this.rules = loadCombatPathingRules(registry, options.docs);
    this.grid = new NavGrid(options.width, options.height);
    this.grid.setGateAlliances(world.players.count,(a,b)=>arePlayersAllied(world,a,b));
    this.entityContentId = new Array<string>(world.entities.capacity).fill("");
    this.buildingContentId = new Array<string>(world.buildings.capacity).fill("");
    const match = world.match;
    this.lastCombatTick = match.lastCombatTick;
    this.oocTicks = match.oocTicks;
    this.escapeTicks = match.escapeTicks;
    this.stunTicks = match.stunTicks;
    this.firstHitReady = match.firstHitReady;
    this.revealed = match.revealed;
    this.engageX = match.engageX;
    this.engageY = match.engageY;
    this.corridorX = match.corridorX;
    this.corridorY = match.corridorY;
    this.lastTargetX = match.lastTargetX;
    this.lastTargetY = match.lastTargetY;
    this.targetKind = match.targetKind;
    this.persistHold = match.persistHold;
    this.movedThisTick = match.movedThisTick;
    this.twinStrike = match.twinStrike;
    this.fog = [];
    this.detectors = [];
    const tiles = options.width * options.height;
    for (let p = 0; p < world.players.capacity; p++) {
      this.fog.push(match.fog.subarray(p * tiles, p * tiles + tiles));
      this.detectors.push(match.detectors.subarray(p * tiles, p * tiles + tiles));
    }
    this.grid.syncFromTileMap({
      width: world.match.mapWidth,
      height: world.match.mapHeight,
      tiles: world.match.tiles,
      elevation: world.match.elevation,
      occupied: world.match.occupied,
    });
  }

  statsForSlot(slot: number): ContentCombatStats | undefined {
    let id = this.entityContentId[slot];
    if (id === undefined || id.length === 0) {
      const typeIndex = this.world.entities.typeIndex[slot] ?? 0;
      const unit = this.registry.units[typeIndex];
      const merc = unit === undefined ? this.registry.mercenaries[typeIndex - this.registry.units.length] : undefined;
      id = unit?.id ?? merc?.id ?? "";
      if (id.length > 0) this.entityContentId[slot] = id;
    }
    if (id.length === 0) return undefined;
    return ownerStats(this, this.world.entities.owner[slot] ?? 0, id);
  }

  buildingStats(slot: number): ContentCombatStats | undefined {
    let id = this.buildingContentId[slot];
    if (id === undefined || id.length === 0) {
      const typeIndex = this.world.buildings.typeIndex[slot] ?? 0;
      id = this.registry.buildings[typeIndex]?.id ?? "";
      if (id.length > 0) this.buildingContentId[slot] = id;
    }
    if (id.length === 0) return undefined;
    return ownerStats(this, this.world.buildings.owner[slot] ?? 0, id);
  }
}

const sessions = new WeakMap<SimWorld, CombatPathingSession>();

export function attachCombatPathing(
  world: SimWorld,
  registry: DataRegistry,
  options: AttachCombatPathingOptions,
): CombatPathingSession {
  if (world.match.mapWidth !== options.width || world.match.mapHeight !== options.height) {
    const tiles = options.width * options.height;
    world.match.mapWidth = options.width;
    world.match.mapHeight = options.height;
    world.match.tiles = new Uint8Array(tiles);
    world.match.elevation = new Uint8Array(tiles);
    world.match.occupied = new Uint8Array(tiles);
    world.match.woodRemaining = new Uint16Array(tiles);
    world.match.fog = new Uint8Array(world.players.capacity * tiles);
    world.match.detectors = new Uint8Array(world.players.capacity * tiles);
  }
  const session = new CombatPathingSession(world, registry, options);
  sessions.set(world, session);
  (world as SimWorld & { combatSession?: CombatPathingSession }).combatSession = session;
  return session;
}

export function getCombatPathing(world: SimWorld): CombatPathingSession {
  const attached = (world as SimWorld & { combatSession?: CombatPathingSession }).combatSession;
  const session = attached ?? sessions.get(world);
  if (session === undefined) {
    throw new Error("CombatPathingSession is not attached to this SimWorld");
  }
  return session;
}

export function tryGetCombatPathing(world: SimWorld): CombatPathingSession | undefined {
  return (world as SimWorld & { combatSession?: CombatPathingSession }).combatSession ?? sessions.get(world);
}

export function spawnCatalogUnit(
  session: CombatPathingSession,
  params: { owner: number; contentId: string; x: Fixed; y: Fixed; facing?: Fixed },
): number {
  const stats = ownerStats(session, params.owner, params.contentId);
  const slot = spawnEntity(session.world, {
    owner: params.owner,
    typeIndex: 0,
    kind: stats.isMercenary ? 1 : 0,
    x: params.x,
    y: params.y,
    facing: params.facing ?? 0,
    hp: stats.hp,
  });
  if (slot < 0) return -1;
  session.entityContentId[slot] = params.contentId;
  const unitIndex = session.registry.units.findIndex((u) => u.id === params.contentId);
  const mercIndex = session.registry.mercenaries.findIndex((m) => m.id === params.contentId);
  session.world.entities.typeIndex[slot] =
    unitIndex >= 0 ? unitIndex : mercIndex >= 0 ? session.registry.units.length + mercIndex : 0;
  session.firstHitReady[slot] = stats.ramCharge ? 1 : 0;
  session.world.entities.stance[slot] = STANCE_AGGRESSIVE;
  if (stats.stealthCapable) {
    session.world.entities.stateFlags[slot] =
      (session.world.entities.stateFlags[slot] ?? 0) | EntityFlag.Stealthed;
  }
  return slot;
}

export function spawnCatalogBuilding(
  session: CombatPathingSession,
  params: { owner: number; contentId: string; tileX: number; tileY: number },
): number {
  const stats = ownerStats(session, params.owner, params.contentId);
  const slot = spawnBuilding(session.world, {
    owner: params.owner,
    typeIndex: 0,
    tileX: params.tileX,
    tileY: params.tileY,
    hp: stats.hp,
  });
  if (slot < 0) return -1;
  session.buildingContentId[slot] = params.contentId;
  const buildingIndex = session.registry.buildings.findIndex((b) => b.id === params.contentId);
  if (buildingIndex >= 0) session.world.buildings.typeIndex[slot] = buildingIndex;
  if (params.contentId === "wall_gate") {
    const building = session.registry.buildingsById.get("wall_gate");
    session.grid.addGate(slot, params.owner, params.tileX, params.tileY, building?.footprint ?? "3x1");
  } else {
    session.grid.blockRect(params.tileX, params.tileY, stats.footprintW, stats.footprintH);
  }
  return slot;
}

export function stanceFromName(stance: string): number {
  switch (stance) {
    case "aggressive":
      return STANCE_AGGRESSIVE;
    case "defensive":
      return STANCE_DEFENSIVE;
    case "standGround":
      return STANCE_STAND_GROUND;
    case "hold":
      return STANCE_HOLD;
    default:
      return STANCE_AGGRESSIVE;
  }
}

export function playerAge(session: CombatPathingSession, owner: number): number {
  return session.world.players.age[owner] ?? 1;
}

export function isStealthed(session: CombatPathingSession, slot: number): boolean {
  const flags = session.world.entities.stateFlags[slot] ?? 0;
  return (flags & EntityFlag.Stealthed) !== 0;
}

export function setStealthed(session: CombatPathingSession, slot: number, stealthed: boolean): void {
  const flags = session.world.entities.stateFlags[slot] ?? 0;
  session.world.entities.stateFlags[slot] = stealthed
    ? flags | EntityFlag.Stealthed
    : flags & ~EntityFlag.Stealthed;
}

export function markCombat(session: CombatPathingSession, slot: number): void {
  session.lastCombatTick[slot] = session.world.tick;
  session.oocTicks[slot] = 0;
}

export function tileIndex(session: CombatPathingSession, tx: number, ty: number): number {
  return session.grid.index(tx, ty);
}

export function fogAt(session: CombatPathingSession, playerId: number, tx: number, ty: number): number {
  if (!session.grid.inBounds(tx, ty)) return FOG_UNEXPLORED;
  return session.fog[playerId]?.[session.grid.index(tx, ty)] ?? FOG_UNEXPLORED;
}

export function isDetected(session: CombatPathingSession, playerId: number, tx: number, ty: number): boolean {
  if (!session.grid.inBounds(tx, ty)) return false;
  return (session.detectors[playerId]?.[session.grid.index(tx, ty)] ?? 0) !== 0;
}

export { fxFromInt };
