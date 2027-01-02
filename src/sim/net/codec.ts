import { ACTIONS, decodeAction } from "../data/actions";
/**
 * Compact binary codec for PlayerCommand batches and lockstep control packets.
 */

import type {
  EntityKind,
  PlayerCommand,
  UnitStance,
} from "../types";
import { ByteReader, ByteWriter } from "./bytes";
import {
  CommandTypeCode,
  EntityKindCode,
  NET_MAGIC,
  NET_PROTOCOL_VERSION,
  PacketKind,
  StanceCode,
  type PacketKindId,
} from "./protocol";

export interface HelloPacket {
  kind: typeof PacketKind.Hello;
  playerId: number;
  playerCount: number;
  seed: number;
  delayTicks: number;
  hashInterval: number;
}

export interface TurnPacket {
  kind: typeof PacketKind.Turn;
  executeTick: number;
  playerId: number;
  commands: PlayerCommand[];
}

export interface HashPacket {
  kind: typeof PacketKind.Hash;
  tick: number;
  playerId: number;
  hash: bigint;
}

export interface PausePacket {
  kind: typeof PacketKind.Pause;
  playerId: number;
  reason: number;
}

export interface ResumePacket {
  kind: typeof PacketKind.Resume;
  playerId: number;
}

export interface ReconnectRequestPacket {
  kind: typeof PacketKind.ReconnectRequest;
  playerId: number;
  lastConfirmedTick: number;
}

export interface ReconnectStatePacket {
  kind: typeof PacketKind.ReconnectState;
  playerId: number;
  lastConfirmedTick: number;
  turns: TurnPacket[];
}

export interface DesyncPacket {
  kind: typeof PacketKind.Desync;
  tick: number;
  playerId: number;
  localHash: bigint;
  remoteHash: bigint;
}

export interface HeartbeatPacket {
  kind: typeof PacketKind.Heartbeat;
  playerId: number;
  tick: number;
}

export type NetPacket =
  | HelloPacket
  | TurnPacket
  | HashPacket
  | PausePacket
  | ResumePacket
  | ReconnectRequestPacket
  | ReconnectStatePacket
  | DesyncPacket
  | HeartbeatPacket;

type Protocol1Command = Extract<PlayerCommand, {type:keyof typeof CommandTypeCode}>;

/** Protocol 1 deliberately cannot carry future solo-only orders. Reject
 * before queuing or writing bytes instead of stalling an older peer. */
export function requireProtocol1Command(command:PlayerCommand): asserts command is Protocol1Command {
  if(!Object.hasOwn(CommandTypeCode,command.type))throw new Error(
    `Order ${command.type} is unavailable in online protocol 1`);
}

const TYPE_BY_CODE: Record<number, Protocol1Command["type"]> = {
  1: "move",
  2: "attack",
  3: "attackMove",
  4: "gather",
  5: "build",
  6: "repair",
  7: "populate",
  8: "stop",
  9: "holdPosition",
  10: "train",
  11: "research",
  12: "ageUp",
  13: "rally",
  14: "stance",
  15: "cancelLast",
  16: "deliver",
  17: "ability",
  18: "embark",
  19: "land",
};

const KIND_BY_CODE: Record<number, EntityKind> = {
  1: "unit",
  2: "building",
  3: "resourceSite",
};

const STANCE_BY_CODE: Record<number, UnitStance> = {
  1: "aggressive",
  2: "defensive",
  3: "standGround",
  4: "hold",
};

function writeHeader(writer: ByteWriter, kind: PacketKindId): void {
  writer.u16(NET_MAGIC);
  writer.u8(NET_PROTOCOL_VERSION);
  writer.u8(kind);
}

function writeEntityIds(writer: ByteWriter, ids: readonly number[]): void {
  if (ids.length > 65535) throw new RangeError("too many entity ids");
  writer.u16(ids.length);
  for (const id of ids) writer.u16(id & 0xffff);
}

function readEntityIds(reader: ByteReader): number[] {
  const count = reader.u16();
  const ids: number[] = [];
  for (let i = 0; i < count; i++) ids.push(reader.u16());
  return ids;
}

export function encodeCommand(writer: ByteWriter, command: PlayerCommand): void {
  requireProtocol1Command(command);
  const code = CommandTypeCode[command.type];
  writer.u8(code);
  writer.u32(command.tick >>> 0);
  writer.u8(command.playerId & 0xff);
  switch (command.type) {
    case "move":
    case "attackMove":
      writeEntityIds(writer, command.entityIds);
      writer.i32(command.x);
      writer.i32(command.y);
      break;
    case "attack":
      writeEntityIds(writer, command.entityIds);
      writer.i32(command.targetId);
      writer.u8(EntityKindCode[command.targetKind]);
      break;
    case "gather":
      writeEntityIds(writer, command.entityIds);
      writer.i32(command.siteId);
      break;
    case "build":
      writeEntityIds(writer, command.entityIds);
      writer.utf8(command.buildingId);
      writer.i32(command.x);
      writer.i32(command.y);
      break;
    case "deliver":
    case "repair":
    case "populate":
      writeEntityIds(writer, command.entityIds);
      writer.i32(command.buildingSlot);
      break;
    case "stop":
    case "holdPosition":
      writeEntityIds(writer, command.entityIds);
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
      writeEntityIds(writer, command.entityIds);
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
    case "cancelLast":
      writer.i32(command.buildingSlot);
      writer.i32(command.expectedLength);
      break;
    case "stance":
      writeEntityIds(writer, command.entityIds);
      writer.u8(StanceCode[command.stance]);
      break;
    default: {
      const _exhaustive: never = command;
      throw new Error(`unknown command ${String(_exhaustive)}`);
    }
  }
}

export function decodeCommand(reader: ByteReader): PlayerCommand {
  const type = TYPE_BY_CODE[reader.u8()];
  if (type === undefined) throw new Error("unknown command type");
  const tick = reader.u32();
  const playerId = reader.u8();
  switch (type) {
    case "move":
    case "attackMove":
      return { type, tick, playerId, entityIds: readEntityIds(reader), x: reader.i32(), y: reader.i32() };
    case "attack": {
      const entityIds = readEntityIds(reader);
      const targetId = reader.i32();
      const targetKind = KIND_BY_CODE[reader.u8()];
      if (targetKind === undefined) throw new Error("unknown entity kind");
      return { type, tick, playerId, entityIds, targetId, targetKind };
    }
    case "gather":
      return { type, tick, playerId, entityIds: readEntityIds(reader), siteId: reader.i32() };
    case "build": {
      const entityIds = readEntityIds(reader);
      const buildingId = reader.utf8();
      return { type, tick, playerId, entityIds, buildingId, x: reader.i32(), y: reader.i32() };
    }
    case "deliver":
    case "repair":
    case "populate":
      return {
        type,
        tick,
        playerId,
        entityIds: readEntityIds(reader),
        buildingSlot: reader.i32(),
      };
    case "stop":
    case "holdPosition":
      return { type, tick, playerId, entityIds: readEntityIds(reader) };
    case "train":
      return { type, tick, playerId, buildingSlot: reader.i32(), unitId: reader.utf8() };
    case "research":
      return { type, tick, playerId, buildingSlot: reader.i32(), techId: reader.utf8() };
    case "ageUp":
      return { type, tick, playerId, buildingSlot: reader.i32() };
    case "embark":
      return { type, tick, playerId, transport: reader.i32(), entityIds: readEntityIds(reader) };
    case "land":
      return { type, tick, playerId, transport: reader.i32(), x: reader.i32(), y: reader.i32() };
    case "ability":
      return { type, tick, playerId, action: decodeAction(reader.u8()), source: reader.i32(), x: reader.i32(), y: reader.i32() };
    case "rally":
      return {
        type,
        tick,
        playerId,
        buildingSlot: reader.i32(),
        x: reader.i32(),
        y: reader.i32(),
      };
    case "cancelLast":
      return { type, tick, playerId, buildingSlot: reader.i32(), expectedLength: reader.i32() };
    case "stance": {
      const entityIds = readEntityIds(reader);
      const stance = STANCE_BY_CODE[reader.u8()];
      if (stance === undefined) throw new Error("unknown stance");
      return { type, tick, playerId, entityIds, stance };
    }
    default: {
      const _exhaustive: never = type;
      throw new Error(`unknown command ${String(_exhaustive)}`);
    }
  }
}

function writeTurnBody(writer: ByteWriter, packet: TurnPacket): void {
  writer.u32(packet.executeTick >>> 0);
  writer.u8(packet.playerId & 0xff);
  writer.u16(packet.commands.length);
  for (const command of packet.commands) encodeCommand(writer, command);
}

function readTurnBody(reader: ByteReader): TurnPacket {
  const executeTick = reader.u32();
  const playerId = reader.u8();
  const count = reader.u16();
  const commands: PlayerCommand[] = [];
  for (let i = 0; i < count; i++) commands.push(decodeCommand(reader));
  return { kind: PacketKind.Turn, executeTick, playerId, commands };
}

export function encodePacket(packet: NetPacket): Uint8Array {
  const writer = new ByteWriter(128);
  writeHeader(writer, packet.kind);
  switch (packet.kind) {
    case PacketKind.Hello:
      writer.u8(packet.playerId);
      writer.u8(packet.playerCount);
      writer.u32(packet.seed >>> 0);
      writer.u8(packet.delayTicks);
      writer.u8(packet.hashInterval);
      break;
    case PacketKind.Turn:
      writeTurnBody(writer, packet);
      break;
    case PacketKind.Hash:
      writer.u32(packet.tick >>> 0);
      writer.u8(packet.playerId);
      writer.u64(packet.hash);
      break;
    case PacketKind.Pause:
      writer.u8(packet.playerId);
      writer.u8(packet.reason);
      break;
    case PacketKind.Resume:
      writer.u8(packet.playerId);
      break;
    case PacketKind.ReconnectRequest:
      writer.u8(packet.playerId);
      writer.u32(packet.lastConfirmedTick >>> 0);
      break;
    case PacketKind.ReconnectState:
      writer.u8(packet.playerId);
      writer.u32(packet.lastConfirmedTick >>> 0);
      writer.u16(packet.turns.length);
      for (const turn of packet.turns) writeTurnBody(writer, turn);
      break;
    case PacketKind.Desync:
      writer.u32(packet.tick >>> 0);
      writer.u8(packet.playerId);
      writer.u64(packet.localHash);
      writer.u64(packet.remoteHash);
      break;
    case PacketKind.Heartbeat:
      writer.u8(packet.playerId);
      writer.u32(packet.tick >>> 0);
      break;
    default: {
      const _exhaustive: never = packet;
      throw new Error(`unknown packet ${String(_exhaustive)}`);
    }
  }
  return writer.finish();
}

export function decodePacket(bytes: Uint8Array): NetPacket {
  const reader = new ByteReader(bytes);
  const magic = reader.u16();
  if (magic !== NET_MAGIC) throw new Error("bad lockstep packet magic");
  const version = reader.u8();
  if (version !== NET_PROTOCOL_VERSION) throw new Error("unsupported lockstep protocol");
  const kind = reader.u8();
  switch (kind) {
    case PacketKind.Hello:
      return {
        kind,
        playerId: reader.u8(),
        playerCount: reader.u8(),
        seed: reader.u32(),
        delayTicks: reader.u8(),
        hashInterval: reader.u8(),
      };
    case PacketKind.Turn:
      return readTurnBody(reader);
    case PacketKind.Hash:
      return {
        kind,
        tick: reader.u32(),
        playerId: reader.u8(),
        hash: reader.u64(),
      };
    case PacketKind.Pause:
      return { kind, playerId: reader.u8(), reason: reader.u8() };
    case PacketKind.Resume:
      return { kind, playerId: reader.u8() };
    case PacketKind.ReconnectRequest:
      return { kind, playerId: reader.u8(), lastConfirmedTick: reader.u32() };
    case PacketKind.ReconnectState: {
      const playerId = reader.u8();
      const lastConfirmedTick = reader.u32();
      const count = reader.u16();
      const turns: TurnPacket[] = [];
      for (let i = 0; i < count; i++) turns.push(readTurnBody(reader));
      return { kind, playerId, lastConfirmedTick, turns };
    }
    case PacketKind.Desync:
      return {
        kind,
        tick: reader.u32(),
        playerId: reader.u8(),
        localHash: reader.u64(),
        remoteHash: reader.u64(),
      };
    case PacketKind.Heartbeat:
      return { kind, playerId: reader.u8(), tick: reader.u32() };
    default:
      throw new Error(`unknown packet kind ${kind}`);
  }
}

export function encodeCommandBatch(commands: readonly PlayerCommand[]): Uint8Array {
  const writer = new ByteWriter(64);
  writer.u16(commands.length);
  for (const command of commands) encodeCommand(writer, command);
  return writer.finish();
}

export function decodeCommandBatch(bytes: Uint8Array): PlayerCommand[] {
  const reader = new ByteReader(bytes);
  const count = reader.u16();
  const commands: PlayerCommand[] = [];
  for (let i = 0; i < count; i++) commands.push(decodeCommand(reader));
  return commands;
}
