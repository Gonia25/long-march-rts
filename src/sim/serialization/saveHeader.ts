import { MAX_PLAYERS, SIM_WORLD_CAPACITY, unitCapacity } from "../world/capacity";

export const SAVE_MAGIC = 0x4c4d5331;
export const LARGE_SAVE_MAGIC = 0x4c4d5332;
export const SAVE_HEADER_BYTES = 13 * 4;

/** Cheap, allocation-free structural screen for browser save selection.
 * Full table and command validation still happens in deserializeSimWorld.
 */
export function hasReadableSaveHeader(buffer: ArrayBuffer, expectedTick: number): boolean {
  if (buffer.byteLength < SAVE_HEADER_BYTES || !Number.isInteger(expectedTick) || expectedTick < 0) return false;
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  if ((magic !== SAVE_MAGIC && magic !== LARGE_SAVE_MAGIC) || view.getInt32(4, true) !== expectedTick) return false;
  const units = view.getInt32(16, true), players = view.getInt32(28, true);
  const width = view.getInt32(32, true), height = view.getInt32(36, true);
  const cap = view.getInt32(40, true), winner = view.getInt32(44, true);
  if (players < 1 || players > MAX_PLAYERS || units < 0 || units > unitCapacity(players, cap) ||
      (units > SIM_WORLD_CAPACITY) !== (magic === LARGE_SAVE_MAGIC) ||
      view.getInt32(20, true) < 0 || view.getInt32(24, true) < 0 ||
      winner < -1 || winner >= players || width <= 0 || height <= 0) return false;
  // Terrain, wood counts and two fixed-capacity visibility planes are required.
  const minimumMapBytes = width * height * (5 + 2 * MAX_PLAYERS);
  return SAVE_HEADER_BYTES + view.getUint32(48, true) + minimumMapBytes + 4 <= buffer.byteLength;
}
