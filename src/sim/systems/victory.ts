/**
 * Conquest victory: a player is defeated when they have no remaining units or buildings.
 * The last undefeated player wins.
 */

import type { EconomySession } from "../world/session";

function playerHasForces(session: EconomySession, playerId: number): boolean {
  const e = session.world.entities;
  for (let i = 0; i < e.count; i++) {
    if (e.alive[i] === 1 && (e.owner[i] ?? 0) === playerId) return true;
    if ((e.stateFlags[i] ?? 0) !== 0 && (e.owner[i] ?? 0) === playerId && e.alive[i] === 0) {
      // garrisoned civilians are stored as not-alive; still count populated buildings below
    }
  }
  const b = session.world.buildings;
  for (let i = 0; i < b.count; i++) {
    if (b.alive[i] === 1 && (b.owner[i] ?? 0) === playerId) return true;
  }
  return false;
}

export function stepVictory(session: EconomySession): number {
  if (session.winner >= 0) return session.winner;
  let alivePlayers = 0;
  let lastAlive = -1;
  for (let p = 0; p < session.world.players.count; p++) {
    if ((session.world.players.defeated[p] ?? 0) === 1) continue;
    if (!playerHasForces(session, p)) {
      session.world.players.defeated[p] = 1;
      continue;
    }
    alivePlayers += 1;
    lastAlive = p;
  }
  if (alivePlayers === 1 && session.world.players.count > 1) {
    session.winner = lastAlive;
  }
  return session.winner;
}
