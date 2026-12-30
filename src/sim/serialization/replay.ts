/**
 * Compact command-log replay recorder and player.
 * Target: under 200 KB for a 60-minute match.
 */

import type { DataRegistry } from "../data/registry";
import { computeSimStateHash64, enqueueCommand, type SimWorld } from "../worldState";
import type { EntityKind, PlayerCommand, UnitStance } from "../types";
import { SIM_TICK_HZ } from "../world/clock";
import { createDawnRuntime, stepDawnRuntime, type DawnRuntime } from "../simWorker";
import { issueAiCommands } from "../step";
import { ByteReader, ByteWriter } from "./bytes";

export const REPLAY_MAGIC = 0x4c4d5250; // 'LMRP'
export const REPLAY_VERSION = 1;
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
] as const;

const STANCES: UnitStance[] = ["aggressive", "defensive", "standGround", "hold"];
const KINDS: EntityKind[] = ["unit", "building", "resourceSite"];

function typeIndex(type: PlayerCommand["type"]): number {
  const index = COMMAND_TYPES.indexOf(type);
  if (index < 0) throw new Error(`Unknown command type '${type}'`);
  return index;
}

function writeIds(writer: ByteWriter, ids: readonly number[]): void {
  writer.u8(Math.min(255, ids.length));
  const n = Math.min(255, ids.length);
  for (let i = 0; i < n; i++) writer.u16(ids[i] ?? 0);
}

function readIds(reader: ByteReader): number[] {
  const n = reader.u8();
  const ids: number[] = [];
  for (let i = 0; i < n; i++) ids.push(reader.u16());
  return ids;
}

export function encodeReplay(replay: RecordedReplay): ArrayBuffer {
  const writer = new ByteWriter(1024);
  writer.u32(REPLAY_MAGIC);
  writer.u16(REPLAY_VERSION);
  writer.u32(replay.header.seed);
  writer.u8(replay.header.playerCount);
  writer.utf8(replay.header.mapTypeId);
  writer.utf8(replay.header.mapSizeId);
  writer.u16(replay.header.popCap);
  writer.u32(replay.header.durationTicks);
  writer.u32(replay.commands.length);
  for (const command of replay.commands) {
    writer.u8(typeIndex(command.type));
    writer.u32(command.tick);
    writer.u8(command.playerId);
    switch (command.type) {
      case "move":
      case "attackMove":
        writeIds(writer, command.entityIds);
        writer.i32(command.x);
        writer.i32(command.y);
        break;
      case "attack":
        writeIds(writer, command.entityIds);
        writer.i32(command.targetId);
        writer.u8(Math.max(0, KINDS.indexOf(command.targetKind)));
        break;
      case "gather":
        writeIds(writer, command.entityIds);
        writer.i32(command.siteId);
        break;
      case "build":
        writeIds(writer, command.entityIds);
        writer.utf8(command.buildingId);
        writer.i32(command.x);
        writer.i32(command.y);
        break;
      case "deliver":
      case "repair":
      case "populate":
        writeIds(writer, command.entityIds);
        writer.i32(command.buildingSlot);
        break;
      case "stop":
      case "holdPosition":
        writeIds(writer, command.entityIds);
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
      case "rally":
        writer.i32(command.buildingSlot);
        writer.i32(command.x);
        writer.i32(command.y);
        break;
      case "cancelLast":
        writer.i32(command.buildingSlot);
        writer.i32(command.expectedLength);
        break;
      case "stance":
        writeIds(writer, command.entityIds);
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
  if (version !== REPLAY_VERSION) throw new Error(`Unsupported replay version ${version}`);
  const header: ReplayHeader = {
    seed: reader.u32(),
    playerCount: reader.u8(),
    mapTypeId: reader.utf8(),
    mapSizeId: reader.utf8(),
    popCap: reader.u16(),
    durationTicks: reader.u32(),
  };
  const count = reader.u32();
  const commands: PlayerCommand[] = [];
  for (let i = 0; i < count; i++) {
    const type = COMMAND_TYPES[reader.u8()];
    const tick = reader.u32();
    const playerId = reader.u8();
    if (type === undefined) throw new Error("Unknown replay command type");
    switch (type) {
      case "move":
      case "attackMove":
        commands.push({ type, tick, playerId, entityIds: readIds(reader), x: reader.i32(), y: reader.i32() });
        break;
      case "attack": {
        const entityIds = readIds(reader);
        const targetId = reader.i32();
        const targetKind = KINDS[reader.u8()] ?? "unit";
        commands.push({ type, tick, playerId, entityIds, targetId, targetKind });
        break;
      }
      case "gather":
        commands.push({ type, tick, playerId, entityIds: readIds(reader), siteId: reader.i32() });
        break;
      case "build":
        commands.push({
          type,
          tick,
          playerId,
          entityIds: readIds(reader),
          buildingId: reader.utf8(),
          x: reader.i32(),
          y: reader.i32(),
        });
        break;
      case "deliver":
      case "repair":
      case "populate":
        commands.push({ type, tick, playerId, entityIds: readIds(reader), buildingSlot: reader.i32() });
        break;
      case "stop":
      case "holdPosition":
        commands.push({ type, tick, playerId, entityIds: readIds(reader) });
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
      case "rally":
        commands.push({ type, tick, playerId, buildingSlot: reader.i32(), x: reader.i32(), y: reader.i32() });
        break;
      case "cancelLast":
        commands.push({ type, tick, playerId, buildingSlot: reader.i32(), expectedLength: reader.i32() });
        break;
      case "stance": {
        const entityIds = readIds(reader);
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
  return {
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
  setup: { playerCount?: number; mapSize?: string; mapType?: string; popCap?: number } = {},
): RecordedMatchResult {
  const runtime = createDawnRuntime(registry, seed, setup.playerCount ?? 2, {
    ...(setup.mapSize !== undefined ? { mapSize: setup.mapSize } : {}),
    ...(setup.mapType !== undefined ? { mapType: setup.mapType } : {}),
    ...(setup.popCap !== undefined ? { popCap: setup.popCap } : {}),
  });
  const ticks = durationSeconds * SIM_TICK_HZ;
  const recorder = new ReplayRecorder(headerFromRuntime(runtime, ticks));
  for (let i = 0; i < ticks; i++) {
    const alreadyQueued = runtime.world.commandQueue.commands.length;
    issueAiCommands(runtime.world, "all", "normal");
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
