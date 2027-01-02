import { ACTIONS, decodeAction } from "../data/actions";
/**
 * Compact command-log replay recorder and player.
 * Target: under 200 KB for a 60-minute match.
 */

import type { DataRegistry } from "../data/registry";
import { computeSimStateHash64, enqueueCommand, MAX_UNIT_SLOTS, type SimWorld } from "../worldState";
import {isHomeOrder,type EntityKind,type PlayerCommand,type UnitStance} from "../types";
import { SIM_TICK_HZ } from "../world/clock";
import { createDawnRuntime, stepDawnRuntime, type DawnRuntime } from "../simWorker";
import { issueAiCommands } from "../step";
import { ByteReader, ByteWriter } from "./bytes";
import { occupiedPlayerCount, type SkirmishLobbyConfig } from "./lobbySettings";
import { getLobbyMatch } from "./matchRules";

export const REPLAY_MAGIC = 0x4c4d5250; // 'LMRP'
export const REPLAY_VERSION = 9;
const STABLE_CROWD_REPLAY_VERSION=8;
const CROWD_NAVIGATION_REPLAY_VERSION=7;
const HOME_ORDERS_REPLAY_VERSION=6;
const GAMEPLAY_RULES_REPLAY_VERSION=5;
const NAVAL_BERTH_REPLAY_VERSION=4;
const MAP_LAYOUT_REPLAY_VERSION=3;
export const REPLAY_BUDGET_BYTES_PER_HOUR = 200 * 1024;

export const REPLAY_SPEEDS = [1, 2, 4, 8] as const;
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];

export interface ReplayHeader {
  seed: number;
  playerCount: number;
  mapTypeId: string;
  mapSizeId: string;
  popCap: number;
  durationTicks: number;
  /** Explicit map layout for recordings without lobby metadata. */
  mapLayoutVersion?: import("../world/maps/types").MapLayoutVersion;
  /** Required to reconstruct the same factions, objectives, starting units
   * and Hearth-only map crossings during command playback. */
  lobby?: SkirmishLobbyConfig;
}

export interface RecordedReplay {
  header: ReplayHeader;
  commands: PlayerCommand[];
}

const COMMAND_TYPES = [
  "move",
  "attack",
  "attackMove",
  "gather",
  "build",
  "repair",
  "populate",
  "stop",
  "holdPosition",
  "train",
  "research",
  "ageUp",
  "rally",
  "stance",
  "cancelLast",
  "deliver",
  "ability",
  "embark",
  "land",
  "patrol", // rules2 / v5+; never move earlier codes.
  "autoGather", // homeOrdersVersion1 / v6
  "clearRally",
  "releaseResidents",
] as const;

const STANCES: UnitStance[] = ["aggressive", "defensive", "standGround", "hold"];
const KINDS: EntityKind[] = ["unit", "building", "resourceSite"];

function typeIndex(type: PlayerCommand["type"]): number {
  const index = COMMAND_TYPES.indexOf(type);
  if (index < 0) throw new Error(`Unknown command type '${type}'`);
  return index;
}

function writeIds(writer: ByteWriter, ids: readonly number[], version: number): void {
  if (ids.length > MAX_UNIT_SLOTS) throw new Error("Too many units in replay selection");
  if (version === 1) writer.u8(ids.length);
  else writer.u16(ids.length);
  for (const id of ids) writer.u16(id);
}

function readIds(reader: ByteReader, version: number): number[] {
  const n = version === 1 ? reader.u8() : reader.u16();
  if (n > MAX_UNIT_SLOTS) throw new Error("Too many units in replay selection");
  const ids: number[] = [];
  for (let i = 0; i < n; i++) ids.push(reader.u16());
  return ids;
}

export function encodeReplay(replay: RecordedReplay): ArrayBuffer {
  const writer = new ByteWriter(1024);
  // Preserve the original wire format for logs that need neither lobby
  // metadata nor a selection wider than one byte.
  const layout = replay.header.mapLayoutVersion ?? replay.header.lobby?.mapLayoutVersion ?? 1;
  if (replay.header.mapLayoutVersion !== undefined && replay.header.lobby?.mapLayoutVersion !== undefined &&
      replay.header.mapLayoutVersion !== replay.header.lobby.mapLayoutVersion) throw new Error("Conflicting replay layout versions");
  // Old clients must reject changed geography rather than silently play
  // the command log against the wrong starting map. Legacy layouts keep
  // their original reader-compatible wire encoding.
  const berth=replay.header.lobby?.navalBerthVersion;
  if(berth!==undefined&&berth!==1&&berth!==2)throw new Error("Invalid naval berth version");
  // A version-2 berth can affect a constructed dock only in Age 2+.
  // Age 1-only archived duels keep v2/v3 bytes and old readers.
  // For a new naval recording, an unaware v1–3 reader must reject it
  // instead of silently reconstructing a ship on the wrong side of land.
  const usesNewBerth=berth===2 && (replay.header.lobby?.endAge??1)>=2;
  const rules=replay.header.lobby?.gameplayRulesVersion;
  if(rules!==undefined&&rules!==1&&rules!==2)throw new Error("Invalid gameplay rules version");
  if(rules!==2&&replay.commands.some(c=>c.type==="patrol"))throw new Error("Patrol requires corrected gameplay rules");
  const homeOrders=replay.header.lobby?.homeOrdersVersion;
  if(homeOrders!==undefined&&(homeOrders!==1||rules!==2))throw new Error("Invalid home orders version");
  if(homeOrders!==1&&replay.commands.some(isHomeOrder))throw new Error("Home orders require marked replay v6");
  const crowd=replay.header.lobby?.crowdNavigationVersion;
  if(crowd!==undefined&&((crowd!==1&&crowd!==2&&crowd!==3)||rules!==2||homeOrders!==1))throw new Error("Invalid crowd navigation version");
  const version = crowd===3 ? REPLAY_VERSION : crowd===2 ? STABLE_CROWD_REPLAY_VERSION : crowd===1 ? CROWD_NAVIGATION_REPLAY_VERSION : homeOrders===1 ? HOME_ORDERS_REPLAY_VERSION : rules===2 ? GAMEPLAY_RULES_REPLAY_VERSION : usesNewBerth ? NAVAL_BERTH_REPLAY_VERSION : layout === 2 ? MAP_LAYOUT_REPLAY_VERSION
    : replay.header.lobby || replay.commands.some(c => "entityIds" in c && c.entityIds.length > 255) ? 2 : 1;
  writer.u32(REPLAY_MAGIC);
  writer.u16(version);
  writer.u32(replay.header.seed);
  writer.u8(replay.header.playerCount);
  writer.utf8(replay.header.mapTypeId);
  writer.utf8(replay.header.mapSizeId);
  writer.u16(replay.header.popCap);
  writer.u32(replay.header.durationTicks);
  if (version >= 3) writer.u8(layout);
  if (version >= 2) writer.utf8(replay.header.lobby ? JSON.stringify(replay.header.lobby) : "");
  writer.u32(replay.commands.length);
  for (const command of replay.commands) {
    writer.u8(typeIndex(command.type));
    writer.u32(command.tick);
    writer.u8(command.playerId);
    switch (command.type) {
      case "move":
      case "attackMove":
      case "patrol":
        writeIds(writer, command.entityIds, version);
        writer.i32(command.x);
        writer.i32(command.y);
        break;
      case "attack":
        writeIds(writer, command.entityIds, version);
        writer.i32(command.targetId);
        writer.u8(Math.max(0, KINDS.indexOf(command.targetKind)));
        break;
      case "gather":
        writeIds(writer, command.entityIds, version);
        writer.i32(command.siteId);
        break;
      case "build":
        writeIds(writer, command.entityIds, version);
        writer.utf8(command.buildingId);
        writer.i32(command.x);
        writer.i32(command.y);
        break;
      case "deliver":
      case "repair":
      case "populate":
        writeIds(writer, command.entityIds, version);
        writer.i32(command.buildingSlot);
        break;
      case "stop":
      case "holdPosition":
        writeIds(writer, command.entityIds, version);
        break;
      case "train":
        writer.i32(command.buildingSlot);
        writer.utf8(command.unitId);
        break;
      case "research":
        writer.i32(command.buildingSlot);
        writer.utf8(command.techId);
        break;
      case "ageUp":
        writer.i32(command.buildingSlot);
        break;
      case "embark":
        writer.i32(command.transport);
        writeIds(writer, command.entityIds, version);
        break;
      case "land":
        writer.i32(command.transport);
        writer.i32(command.x);
        writer.i32(command.y);
        break;
      case "ability":
        writer.u8(ACTIONS.indexOf(command.action));
        writer.i32(command.source);
        writer.i32(command.x);
        writer.i32(command.y);
        break;
      case "rally":
        writer.i32(command.buildingSlot);
        writer.i32(command.x);
        writer.i32(command.y);
        break;
      case "autoGather":
        if(typeof command.enabled!=="boolean")throw new Error("Invalid auto-gather state");
        writer.i32(command.buildingSlot);
        writer.u8(command.enabled?1:0);
        break;
      case "clearRally":
      case "releaseResidents":
        writer.i32(command.buildingSlot);
        break;
      case "cancelLast":
        writer.i32(command.buildingSlot);
        writer.i32(command.expectedLength);
        break;
      case "stance":
        writeIds(writer, command.entityIds, version);
        writer.u8(Math.max(0, STANCES.indexOf(command.stance)));
        break;
      default: {
        const _exhaustive: never = command;
        return _exhaustive;
      }
    }
  }
  return writer.finish();
}

export function decodeReplay(buffer: ArrayBuffer): RecordedReplay {
  const reader = new ByteReader(buffer);
  const magic = reader.u32();
  if (magic !== REPLAY_MAGIC) throw new Error("Invalid replay magic");
  const version = reader.u16();
  if (version !== 1 && version !== 2 && version !== MAP_LAYOUT_REPLAY_VERSION && version !== NAVAL_BERTH_REPLAY_VERSION && version !== GAMEPLAY_RULES_REPLAY_VERSION && version !== HOME_ORDERS_REPLAY_VERSION && version !== CROWD_NAVIGATION_REPLAY_VERSION && version !== STABLE_CROWD_REPLAY_VERSION && version !== REPLAY_VERSION) throw new Error(`Unsupported replay version ${version}`);
  const header: ReplayHeader = {
    seed: reader.u32(),
    playerCount: reader.u8(),
    mapTypeId: reader.utf8(),
    mapSizeId: reader.utf8(),
    popCap: reader.u16(),
    durationTicks: reader.u32(),
  };
  if (version >= 3) {
    const layout = reader.u8();
    if (layout !== 1 && layout !== 2) throw new Error("Invalid replay layout version");
    header.mapLayoutVersion = layout;
  }
  if (version >= 2) {
    const setup = reader.utf8();
    if (setup) {
      const lobby = JSON.parse(setup) as SkirmishLobbyConfig;
      if (!Array.isArray(lobby?.slots) || occupiedPlayerCount(lobby) !== header.playerCount) {
        throw new Error("Invalid replay lobby");
      }
      if (lobby.mapLayoutVersion !== undefined && lobby.mapLayoutVersion !== 1 && lobby.mapLayoutVersion !== 2)
        throw new Error("Invalid replay layout version");
      if ((version===2&&lobby.mapLayoutVersion===2) ||
          (version>=3&&lobby.mapLayoutVersion!==undefined&&lobby.mapLayoutVersion!==header.mapLayoutVersion))
        throw new Error("Conflicting replay layout versions");
      if(lobby.navalBerthVersion!==undefined&&lobby.navalBerthVersion!==1&&lobby.navalBerthVersion!==2)
        throw new Error("Invalid naval berth version");
      if(lobby.navalBerthVersion===2&&lobby.endAge>=2&&version<4)
        throw new Error("Conflicting naval berth replay version");
      if(lobby.gameplayRulesVersion!==undefined&&lobby.gameplayRulesVersion!==1&&lobby.gameplayRulesVersion!==2)
        throw new Error("Invalid gameplay rules version");
      if(lobby.gameplayRulesVersion===2&&version<5)throw new Error("Conflicting gameplay rules replay version");
      if(lobby.homeOrdersVersion!==undefined&&(lobby.homeOrdersVersion!==1||lobby.gameplayRulesVersion!==2))
        throw new Error("Invalid home orders version");
      if(lobby.homeOrdersVersion===1&&version<6)throw new Error("Conflicting home orders replay version");
      if(lobby.crowdNavigationVersion!==undefined&&((lobby.crowdNavigationVersion!==1&&lobby.crowdNavigationVersion!==2&&lobby.crowdNavigationVersion!==3)||lobby.gameplayRulesVersion!==2||lobby.homeOrdersVersion!==1))
        throw new Error("Invalid crowd navigation version");
      if((lobby.crowdNavigationVersion===1&&version!==7)||(lobby.crowdNavigationVersion===2&&version!==8)||(lobby.crowdNavigationVersion===3&&version!==9))throw new Error("Conflicting crowd navigation replay version");
      header.lobby = lobby;
    }
  }
  if(version===4&&(header.lobby?.navalBerthVersion!==2||header.lobby.endAge<2))
    throw new Error("Missing versioned naval berth rules");
  if(version>=5&&header.lobby?.gameplayRulesVersion!==2)throw new Error("Missing versioned gameplay rules");
  if(version>=6&&header.lobby?.homeOrdersVersion!==1)throw new Error("Missing versioned home orders rules");
  if((version===7&&header.lobby?.crowdNavigationVersion!==1)||(version===8&&header.lobby?.crowdNavigationVersion!==2)||(version===9&&header.lobby?.crowdNavigationVersion!==3))throw new Error("Missing versioned crowd navigation rules");
  const count = reader.u32();
  const commands: PlayerCommand[] = [];
  for (let i = 0; i < count; i++) {
    const type = COMMAND_TYPES[reader.u8()];
    const tick = reader.u32();
    const playerId = reader.u8();
    if (type === undefined) throw new Error("Unknown replay command type");
    if(type==="patrol" && version<5)throw new Error("Patrol requires replay v5");
    if((type==="autoGather"||type==="clearRally"||type==="releaseResidents")&&version<6)
      throw new Error("Home orders require replay v6");
    switch (type) {
      case "move":
      case "attackMove":
      case "patrol":
        commands.push({ type, tick, playerId, entityIds: readIds(reader, version), x: reader.i32(), y: reader.i32() });
        break;
      case "attack": {
        const entityIds = readIds(reader, version);
        const targetId = reader.i32();
        const targetKind = KINDS[reader.u8()] ?? "unit";
        commands.push({ type, tick, playerId, entityIds, targetId, targetKind });
        break;
      }
      case "gather":
        commands.push({ type, tick, playerId, entityIds: readIds(reader, version), siteId: reader.i32() });
        break;
      case "build":
        commands.push({
          type,
          tick,
          playerId,
          entityIds: readIds(reader, version),
          buildingId: reader.utf8(),
          x: reader.i32(),
          y: reader.i32(),
        });
        break;
      case "deliver":
      case "repair":
      case "populate":
        commands.push({ type, tick, playerId, entityIds: readIds(reader, version), buildingSlot: reader.i32() });
        break;
      case "stop":
      case "holdPosition":
        commands.push({ type, tick, playerId, entityIds: readIds(reader, version) });
        break;
      case "train":
        commands.push({ type, tick, playerId, buildingSlot: reader.i32(), unitId: reader.utf8() });
        break;
      case "research":
        commands.push({ type, tick, playerId, buildingSlot: reader.i32(), techId: reader.utf8() });
        break;
      case "ageUp":
        commands.push({ type, tick, playerId, buildingSlot: reader.i32() });
        break;
      case "embark":
        commands.push({ type, tick, playerId, transport: reader.i32(), entityIds: readIds(reader, version) });
        break;
      case "land":
        commands.push({ type, tick, playerId, transport: reader.i32(), x: reader.i32(), y: reader.i32() });
        break;
      case "ability":
        commands.push({ type, tick, playerId, action: decodeAction(reader.u8()), source: reader.i32(), x: reader.i32(), y: reader.i32() });
        break;
      case "rally":
        commands.push({ type, tick, playerId, buildingSlot: reader.i32(), x: reader.i32(), y: reader.i32() });
        break;
      case "autoGather":{
        const buildingSlot=reader.i32(),enabled=reader.u8();
        if(enabled>1)throw new Error("Invalid auto-gather state");
        commands.push({type,tick,playerId,buildingSlot,enabled:enabled===1});
        break;
      }
      case "clearRally":
      case "releaseResidents":
        commands.push({type,tick,playerId,buildingSlot:reader.i32()});
        break;
      case "cancelLast":
        commands.push({ type, tick, playerId, buildingSlot: reader.i32(), expectedLength: reader.i32() });
        break;
      case "stance": {
        const entityIds = readIds(reader, version);
        const stance = STANCES[reader.u8()] ?? "aggressive";
        commands.push({ type, tick, playerId, entityIds, stance });
        break;
      }
      default: {
        const _exhaustive: never = type;
        return _exhaustive;
      }
    }
  }
  return { header, commands };
}

export class ReplayRecorder {
  readonly commands: PlayerCommand[] = [];
  constructor(readonly header: ReplayHeader) {}

  record(commands: readonly PlayerCommand[]): void {
    for (const command of commands) this.commands.push(command);
  }

  finish(durationTicks: number): RecordedReplay {
    return {
      header: { ...this.header, durationTicks },
      commands: this.commands.slice(),
    };
  }
}

export class ReplayPlayer {
  private index = 0;
  speed: ReplaySpeed = 1;
  fogPlayerId = 0;
  paused = false;

  constructor(readonly replay: RecordedReplay) {}

  setSpeed(speed: ReplaySpeed): void {
    this.speed = speed;
  }

  setFogPlayer(playerId: number): void {
    this.fogPlayerId = playerId;
  }

  commandsForTick(tick: number): PlayerCommand[] {
    const out: PlayerCommand[] = [];
    while (this.index < this.replay.commands.length) {
      const command = this.replay.commands[this.index];
      if (command === undefined) break;
      if (command.tick > tick) break;
      out.push(command);
      this.index += 1;
    }
    return out;
  }

  reset(): void {
    this.index = 0;
  }
}

export interface RecordedMatchResult {
  replay: RecordedReplay;
  bytes: ArrayBuffer;
  hash: bigint;
  ticks: number;
}

function headerFromRuntime(runtime: DawnRuntime, durationTicks: number): ReplayHeader {
  const lobby = getLobbyMatch(runtime.world)?.config;
  return {
    ...(runtime.economy.generated?.mapLayoutVersion === 2 ? {mapLayoutVersion: 2 as const} : {}),
    ...(lobby ? { lobby: {
      ...lobby,
      ...(lobby.startAge > 1 && /skirmish army/i.test(lobby.startingUnits)
        ? { startingArmyRosterVersion: lobby.startingArmyRosterVersion ?? 2 } : {}),
      slots: lobby.slots.map(slot => ({ ...slot })),
    } } : {}),
    seed: runtime.world.seed,
    playerCount: runtime.world.players.count,
    mapTypeId: runtime.world.match.mapTypeId,
    mapSizeId: runtime.world.match.mapSizeId,
    popCap: runtime.world.match.lobbyPopCap,
    durationTicks,
  };
}

/** Record a deterministic AI match as a compact command log. */
export function recordHeadlessMatch(
  registry: DataRegistry,
  seed: number,
  durationSeconds: number,
  setup: {
    playerCount?: number;
    mapSize?: string;
    mapType?: string;
    mapLayoutVersion?: import("../world/maps/types").MapLayoutVersion;
    popCap?: number;
    lobby?: Partial<SkirmishLobbyConfig>;
    difficulty?: string;
  } = {},
): RecordedMatchResult {
  const runtime = createDawnRuntime(registry, seed, setup.playerCount ?? 2, setup);
  const ticks = durationSeconds * SIM_TICK_HZ;
  const recorder = new ReplayRecorder(headerFromRuntime(runtime, ticks));
  for (let i = 0; i < ticks; i++) {
    const alreadyQueued = runtime.world.commandQueue.commands.length;
    issueAiCommands(runtime.world, "all", setup.difficulty ?? "normal");
    recorder.record(runtime.world.commandQueue.commands.slice(alreadyQueued));
    stepDawnRuntime(runtime, "none");
  }
  const replay = recorder.finish(ticks);
  return {
    replay,
    bytes: encodeReplay(replay),
    hash: computeSimStateHash64(runtime.world),
    ticks,
  };
}

/** Play a recorded command log back onto a fresh runtime. */
export function playReplay(
  registry: DataRegistry,
  replay: RecordedReplay,
): { hash: bigint; ticks: number; world: SimWorld } {
  const runtime = createDawnRuntime(registry, replay.header.seed, replay.header.playerCount, {
    mapSize: replay.header.mapSizeId,
    mapType: replay.header.mapTypeId,
    popCap: replay.header.popCap,
    mapLayoutVersion: replay.header.mapLayoutVersion ?? replay.header.lobby?.mapLayoutVersion ?? 1,
    ...(replay.header.lobby ? { lobby: {
      ...replay.header.lobby,
      // Unmarked pre-upgrade records encoded the old clubman start.
      startingArmyRosterVersion: replay.header.lobby.startingArmyRosterVersion ?? 1,
    } } : {}),
  });
  const player = new ReplayPlayer(replay);
  for (let i = 0; i < replay.header.durationTicks; i++) {
    const commands = player.commandsForTick(runtime.world.tick);
    for (const command of commands) enqueueCommand(runtime.world, command);
    stepDawnRuntime(runtime, "none");
  }
  return { hash: computeSimStateHash64(runtime.world), ticks: runtime.world.tick, world: runtime.world };
}

export function replayByteBudgetForSeconds(durationSeconds: number): number {
  return Math.ceil((REPLAY_BUDGET_BYTES_PER_HOUR * durationSeconds) / 3600);
}
