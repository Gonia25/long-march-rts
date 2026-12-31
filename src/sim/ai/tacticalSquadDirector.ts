import { scoutZone } from "./hearthTactics";
import { SIM_TICK_HZ } from "../world/clock";
/**
 * TacticalSquadDirector: attack-move waves using leash values from
 * `/data/controls.json`, integer flanking offsets, and HP-based retreat.
 * Targets only Fog-of-War visible, detector-revealed enemies.
 */

import { fxFromInt } from "../math/fixed";
import { cmdTick, pushCommand } from "./commands";
import type { DirectorContext } from "./types";

interface AttackMoveControls {
  aggro_radius_tiles: number;
  chase_leash_tiles: number;
  corridor_max_deviation_tiles: number;
}

function attackMoveControls(ctx: DirectorContext): AttackMoveControls {
  const raw = ctx.runtime.registry.controls.attack_move;
  if (raw === null || typeof raw !== "object") {
    throw new Error("controls.json missing attack_move");
  }
  const rec = raw as Record<string, unknown>;
  const aggro = rec.aggro_radius_tiles;
  const leash = rec.chase_leash_tiles;
  const corridor = rec.corridor_max_deviation_tiles;
  if (typeof aggro !== "number" || typeof leash !== "number" || typeof corridor !== "number") {
    throw new Error("controls.json attack_move is missing leash fields");
  }
  return {
    aggro_radius_tiles: aggro,
    chase_leash_tiles: leash,
    corridor_max_deviation_tiles: corridor,
  };
}

function squadHpRatioPct(ctx: DirectorContext, slots: readonly number[]): number {
  let hp = 0;
  let hpMax = 0;
  for (const slot of slots) {
    hp += ctx.world.entities.hp[slot] ?? 0;
    hpMax += ctx.world.entities.hpMax[slot] ?? 0;
  }
  if (hpMax <= 0) return 0;
  return Math.trunc((hp * 100) / hpMax);
}

function homeTile(ctx: DirectorContext): { x: number; y: number } {
  for (const slot of ctx.perception.ownBuildings) {
    const def = ctx.runtime.registry.buildings[ctx.world.buildings.typeIndex[slot] ?? 0];
    if (def?.id === "home_base") {
      return {
        x: ctx.world.buildings.tileX[slot] ?? 0,
        y: ctx.world.buildings.tileY[slot] ?? 0,
      };
    }
  }
  return { x: 0, y: 0 };
}

function flankOffset(dx: number, dy: number, tiles: number): { x: number; y: number } {
  // 90-degree integer rotate of the approach vector; no trig.
  if (dx === 0 && dy === 0) return { x: tiles, y: 0 };
  const ax = dx < 0 ? -dx : dx;
  const ay = dy < 0 ? -dy : dy;
  if (ax >= ay) {
    return { x: 0, y: dy >= 0 ? tiles : -tiles };
  }
  return { x: dx >= 0 ? tiles : -tiles, y: 0 };
}

export function runTacticalSquadDirector(ctx: DirectorContext): void {
  const military = ctx.perception.military;
  if (military.length === 0) return;

  const controls = attackMoveControls(ctx);
  const leashTiles = controls.chase_leash_tiles;
  const visible = ctx.perception.scoutedEnemies;
  const home = homeTile(ctx);

  const hpPct = squadHpRatioPct(ctx, military);
  const retreatPct = 100 - Math.trunc(controls.aggro_radius_tiles * controls.chase_leash_tiles);
  if (visible.length > 0 && hpPct > 0 && hpPct < retreatPct && military.length <= visible.length) {
    pushCommand(ctx, {
      type: "move",
      tick: cmdTick(ctx),
      playerId: ctx.playerId,
      entityIds: military.slice(),
      x: fxFromInt(home.x),
      y: fxFromInt(home.y),
    });
    return;
  }

  const waveSize = Math.max(1, Math.trunc(military.length / 2));
  if (military.length < waveSize) return;

  let targetX = fxFromInt(home.x);
  let targetY = fxFromInt(home.y);
  if (visible.length > 0) {
    const focus = visible[0];
    if (focus !== undefined) {
      targetX = focus.x;
      targetY = focus.y;
      const origin = military[0];
      if (origin !== undefined) {
        const dx = (focus.x >> 16) - ((ctx.world.entities.posX[origin] ?? 0) >> 16);
        const dy = (focus.y >> 16) - ((ctx.world.entities.posY[origin] ?? 0) >> 16);
        const flank = flankOffset(dx, dy, leashTiles);
        targetX = fxFromInt((focus.x >> 16) + flank.x);
        targetY = fxFromInt((focus.y >> 16) + flank.y);
      }
      pushCommand(ctx, {
        type: "attack",
        tick: cmdTick(ctx),
        playerId: ctx.playerId,
        entityIds: military.slice(),
        targetId: focus.slot,
        targetKind: "unit",
      });
    }
  } else if (ctx.perception.visibleEnemyBuildings.length > 0) {
    const building = ctx.perception.visibleEnemyBuildings[0];
    if (building !== undefined) {
      targetX = building.x;
      targetY = building.y;
    }
  } else {
    // A late start has no previously scouted contact. Reuse the original
    // terrain-only search route, without looking up any opponent positions.
    if(ctx.perception.age<4 || military.length<3 || ctx.world.tick%(5*SIM_TICK_HZ)!==3)return;
    const zone=scoutZone(ctx,home.x,home.y,Math.floor(ctx.world.tick/SIM_TICK_HZ));
    targetX=zone.x;
    targetY=zone.y;
  }

  pushCommand(ctx, {
    type: "attackMove",
    tick: cmdTick(ctx),
    playerId: ctx.playerId,
    entityIds: military.slice(),
    x: targetX,
    y: targetY,
  });
}
