/**
 * Wide 3-tile auto-opening friendly gates.
 * A friendly unit on or beside a gate tile opens it; otherwise it closes.
 */

import { fxFloorToInt } from "../math/fixed";
import type { CombatPathingSession } from "./session";
import { chebyshevTiles } from "./fxUtil";

export function stepGates(session: CombatPathingSession): void {
  const world = session.world;
  const e = world.entities;
  for (const gate of session.grid.gates) {
    let open = false;
    for (let slot = 0; slot < e.count; slot++) {
      if (e.alive[slot] !== 1) continue;
      if (!session.grid.canPassGate(e.owner[slot] ?? 0,gate.owner)) continue;
      const tx = fxFloorToInt(e.posX[slot] ?? 0);
      const ty = fxFloorToInt(e.posY[slot] ?? 0);
      for (const idx of gate.tiles) {
        const gx = idx % session.grid.width;
        const gy = (idx / session.grid.width) | 0;
        if (chebyshevTiles(tx, ty, gx, gy) <= 1) {
          open = true;
          break;
        }
      }
      if (open) break;
    }
    session.grid.setGateOpen(gate.slot, open);
  }
}
