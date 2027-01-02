/**
 * JSON and binary Save/Load of SimWorld at the exact tick.
 * Binary payload reuses serializeSimWorld so match tables stay complete.
 */

import {
  computeSimStateHash64,
  createSimWorld,
  deserializeSimWorld,
  serializeSimWorld,
  type SimWorld,
} from "../worldState";
import { formatSimStateHash64 } from "../math/hash";
import type { DataRegistry } from "../data/registry";
import { base64ToBytes, bytesToBase64 } from "./bytes";

export const SAVE_JSON_FORMAT = "long-march-save";
export const SAVE_JSON_VERSION = 1;

export interface JsonSaveGame {
  format: typeof SAVE_JSON_FORMAT;
  version: number;
  tick: number;
  seed: number;
  playerCount: number;
  hash: string;
  binaryBase64: string;
}

export function saveWorldBinary(world: SimWorld): ArrayBuffer {
  return serializeSimWorld(world);
}

export function loadWorldBinary(buffer: ArrayBuffer, world: SimWorld, registry?: DataRegistry,allowHomeResidents=false): void {
  deserializeSimWorld(buffer, world, registry,allowHomeResidents);
}

export function saveWorldJson(world: SimWorld): string {
  const binary = serializeSimWorld(world);
  const payload: JsonSaveGame = {
    format: SAVE_JSON_FORMAT,
    version: SAVE_JSON_VERSION,
    tick: world.tick,
    seed: world.seed,
    playerCount: world.players.count,
    hash: formatSimStateHash64(computeSimStateHash64(world)),
    binaryBase64: bytesToBase64(binary),
  };
  return JSON.stringify(payload);
}

export function parseJsonSave(text: string): JsonSaveGame {
  const raw = JSON.parse(text) as Partial<JsonSaveGame>;
  if (raw.format !== SAVE_JSON_FORMAT) throw new Error("Not an 18,000 JSON save");
  if (raw.version !== SAVE_JSON_VERSION) throw new Error(`Unsupported save version ${String(raw.version)}`);
  if (typeof raw.binaryBase64 !== "string") throw new Error("Save is missing binary payload");
  return {
    format: SAVE_JSON_FORMAT,
    version: SAVE_JSON_VERSION,
    tick: raw.tick ?? 0,
    seed: raw.seed ?? 0,
    playerCount: raw.playerCount ?? 1,
    hash: raw.hash ?? "",
    binaryBase64: raw.binaryBase64,
  };
}

export function loadWorldJson(text: string, world: SimWorld, registry?: DataRegistry): void {
  const save = parseJsonSave(text);
  deserializeSimWorld(base64ToBytes(save.binaryBase64), world, registry);
}

export function restoreWorldFromBinary(
  buffer: ArrayBuffer,
  registry: DataRegistry,
  playerCount: number,
  seed: number,
): SimWorld {
  const world = createSimWorld({ seed, playerCount, registry });
  deserializeSimWorld(buffer, world, registry);
  return world;
}

export function restoreWorldFromJson(text: string, registry: DataRegistry): SimWorld {
  const save = parseJsonSave(text);
  const world = createSimWorld({ seed: save.seed, playerCount: save.playerCount, registry });
  deserializeSimWorld(base64ToBytes(save.binaryBase64), world, registry);
  return world;
}
