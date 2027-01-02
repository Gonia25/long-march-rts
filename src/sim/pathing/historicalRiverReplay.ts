import type { SimWorld } from "../worldState";

// A viewer-local compatibility lane for the immutable packaged River Valley
// recording. It is intentionally not a lobby/save/replay wire rule and never
// marks an ordinary live or player-recorded match.
const originalRiverViewers = new WeakSet<SimWorld>();
export function markHistoricalRiverViewer(world: SimWorld): void {
  originalRiverViewers.add(world);
}
export function isHistoricalRiverViewer(world: SimWorld): boolean {
  return originalRiverViewers.has(world);
}
