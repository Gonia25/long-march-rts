/**
 * The last player with a surviving force wins a conquest match.
 * Standard Hearth games end when an abandoned village cannot field a unit.
 */

import { getLobbyMatch } from "../serialization/matchRules";
import type { EconomySession } from "../world/session";

function playerHasForces(session: EconomySession, playerId: number): boolean {
  const e = session.world.entities;
  for (let i = 0; i < e.count; i++) {
    if (e.alive[i] === 1 && (e.owner[i] ?? 0) === playerId) return true;
  }
  const lobby = getLobbyMatch(session.world)?.config;
  const hearthConquest = lobby?.gameModeId === "standard" && lobby.endAge === 1;
  const b = session.world.buildings;
  const cap = session.world.players.popCap[playerId] ?? 0;
  for (let i = 0; i < b.count; i++) {
    if (!b.alive[i] || b.owner[i] !== playerId) continue;
    if (!hearthConquest || session.populated[i]) return true;
    // Keep a viable training camp in play, including one awaiting tribute.
    // A lone farm, wall or workshop without housing can never rebuild.
    if (!cap || !session.buildingComplete[i]) continue;
    const id = session.registry.buildings[b.typeIndex[i] ?? 0]?.id;
    if (session.registry.units.some(unit => unit.age === 1 && unit.building_id === id && unit.pop <= cap)) return true;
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
