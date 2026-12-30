/** Scouting, local defence and staggered pushes. Only perceived targets get attack orders. */
import { fxFromInt } from "../math/fixed";
import { buildingBox, perimeterPoint } from "../pathing/perimeter";
import { ORDER_ATTACK, ORDER_ATTACK_MOVE, ORDER_HOLD, ORDER_MOVE, ORDER_NONE, STANCE_HOLD, TARGET_BUILDING } from "../pathing/session";
import { getLobbyMatch } from "../serialization/matchRules";
import { parseFootprint } from "../world/dataAccess";
import { SIM_TICK_HZ } from "../world/clock";
import { homeSlot } from "./hearthEconomy";
import { firstRaid, hearthPace, prioritizesMilitary } from "./hearthPace";
import type { DirectorContext, ScoutedEnemy } from "./types";

const waveSize = { easy: 6, normal: 5, hard: 4, brutal: 3 };

function distanceSq(x: number, y: number, enemy: ScoutedEnemy): number {
  return (x - enemy.x) ** 2 + (y - enemy.y) ** 2;
}

/** Search likely settlement regions, not the coordinates of unseen units.
 * Two-player starts are opposed. Larger matches can have additional starts
 * on either bank, or spaced around the outside of an open land map. */
function scoutZone(ctx: DirectorContext, hx: number, hy: number, seconds: number): { x: number; y: number } {
  const { world, runtime, difficulty } = ctx;
  const { mapWidth: width, mapHeight: height } = runtime;
  const count = world.players.count;
  const mirror = { x: width - hx, y: height - hy };
  const zones: { x: number; y: number }[] = [];
  if (count > 2) {
    const paired = world.match.mapTypeId === "river_valley" || world.match.mapTypeId === "tournament";
    const bands = Math.ceil(count / 2);
    const edge = Math.min(12, Math.floor(width / 8));
    for (let i = 0; i < count; i++) {
      if (paired) {
        zones.push({
          x: i % 2 ? mirror.x : hx,
          y: Math.floor((Math.floor(i / 2) + 1) * height / (bands + 1)),
        });
      } else {
        const side = Math.floor(i * 4 / count), along = (i * 4) % count;
        const u = edge + Math.floor((width - edge * 2) * along / count);
        const v = edge + Math.floor((height - edge * 2) * along / count);
        zones.push({
          x: [u, width - edge, width - u, edge][side] ?? edge,
          y: [edge, v, height - edge, height - v][side] ?? edge,
        });
      }
    }
  }
  const away = zones.filter(p => (p.x - hx) ** 2 + (p.y - hy) ** 2 > 16 ** 2);
  const duration = Math.max(40, Math.floor(Math.max(width, height) / 2));
  const phase = Math.max(0, Math.floor((seconds - firstRaid[difficulty]) / duration));
  const zone = away.length ? away[(ctx.playerId + phase) % away.length] ?? mirror : mirror;
  const sweep = [[0, 0], [8, 0], [-8, 0], [0, -9], [0, 9], [8, 8], [-8, -8]];
  const offset = sweep[Math.floor(phase / Math.max(1, away.length)) % sweep.length] ?? [];
  const bound = (v: number, extent: number) => fxFromInt(Math.max(2, Math.min(v, extent - 3)));
  return { x: bound(zone.x + (offset[0] ?? 0), width), y: bound(zone.y + (offset[1] ?? 0), height) };
}

/**
 * A Sovereign is the loss condition. Give the ruler a real hold order so
 * both the director and local alarms leave the post intact. An old sortie
 * restored from a save, or a displacement, sends the ruler back to a
 * walkable point on the settlement perimeter.
 */
function guardSovereign(ctx: DirectorContext, id: number, home: number | undefined): void {
  const { world, playerId, runtime } = ctx;
  const { buildings: b, entities: e, tick } = world;
  if (home !== undefined) {
    const def = runtime.registry.buildings[b.typeIndex[home] ?? 0];
    const { w, h } = parseFootprint(def?.footprint ?? "4x4");
    const box = buildingBox(world, home, w, h);
    const x = e.posX[id] ?? 0, y = e.posY[id] ?? 0;
    const dx = x - fxFromInt(box.x) - (fxFromInt(w) >> 1);
    const dy = y - fxFromInt(box.y) - (fxFromInt(h) >> 1);
    if (dx * dx + dy * dy > fxFromInt(5) ** 2) {
      const post = perimeterPoint(world, box, x, y);
      if (post) {
        if (e.orderType[id] !== ORDER_MOVE || e.orderX[id] !== post.x || e.orderY[id] !== post.y) {
          ctx.commands.push({ type: "move", tick, playerId, entityIds: [id], ...post });
        }
        return;
      }
    }
  }
  if (e.orderType[id] !== ORDER_HOLD || e.stance[id] !== STANCE_HOLD) {
    ctx.commands.push({ type: "holdPosition", tick, playerId, entityIds: [id] });
  }
}

export function leadHearth(ctx: DirectorContext): void {
  const { world, playerId, runtime, perception, difficulty } = ctx;
  const { buildings: b, entities: e, match, tick } = world;
  const home = homeSlot(ctx);
  const regicide = getLobbyMatch(world)?.config.gameModeId === "sovereign_hero";
  const mobile: number[] = [];
  for (const id of perception.military) {
    if (regicide && runtime.registry.units[e.typeIndex[id] ?? 0]?.upgrade_line === "hero_warrior" &&
        (home !== undefined || perception.civilians.length)) {
      guardSovereign(ctx, id, home);
    } else mobile.push(id);
  }
  // A displaced army periodically regroups in the middle. If several
  // settlements fall in the same raid, the survivors can still meet.
  const fighters = home === undefined
    ? mobile.concat(perception.civilians) : mobile;
  if (!fighters.length && !perception.scoutedEnemies.length) return;
  const x = home === undefined ? 0 : fxFromInt((b.tileX[home] ?? 0) + 2);
  const y = home === undefined ? 0 : fxFromInt((b.tileY[home] ?? 0) + 2);
  const seconds = Math.floor(tick / SIM_TICK_HZ);
  const threats = perception.scoutedEnemies.filter(enemy => distanceSq(x, y, enemy) < fxFromInt(17) ** 2);
  threats.sort((a, b) => distanceSq(x, y, a) - distanceSq(x, y, b));
  const threat = threats[0];
  if (threat && home !== undefined) {
    // Pull only recently hit workers to the sheltered side of the settlement.
    // Once there the economy director will put each survivor back to work.
    const wounded = perception.civilians.filter(id => e.orderType[id] !== ORDER_MOVE &&
      (e.hp[id] ?? 0) < (e.hpMax[id] ?? 0) &&
      (match.lastCombatTick[id] ?? -1) >= tick - 2 * SIM_TICK_HZ);
    if (wounded.length) ctx.commands.push({
      type: "move", tick, playerId, entityIds: wounded,
      x: x + fxFromInt(threat.x > x ? -4 : 4),
      y: y + fxFromInt(threat.y > y ? -3 : 3),
    });
  }
  if (!fighters.length) return;
  const known = perception.visibleEnemyBuildings;
  const stronghold = known.find(enemy => enemy.typeId === "home_base") ?? known[0];
  const contact = stronghold ?? perception.scoutedEnemies[0];
  const unitId = (i: number) => runtime.registry.units[e.typeIndex[i] ?? 0]?.id;
  const garrison = fighters.filter(i =>
    ((e.posX[i] ?? 0) - x) ** 2 + ((e.posY[i] ?? 0) - y) ** 2 <= fxFromInt(16) ** 2);
  const pace = hearthPace(difficulty, playerId, seconds);
  // Retain three defenders against early counterattacks. Count only idle
  // guards so that a departing wave cannot trigger another launch.
  const reserve = home !== undefined && perception.age === 1 && seconds < 300 && prioritizesMilitary(difficulty);
  let ready = reserve
    ? garrison.filter(i => e.orderType[i] === ORDER_NONE || e.orderType[i] === ORDER_HOLD).length - 3
    : garrison.length;
  const launch = !pace && seconds >= firstRaid[difficulty] && (ready >= waveSize[difficulty] ||
    (seconds > 420 && ready >= 2));

  const regroup = home === undefined && Math.floor(seconds / 90) % 3 === 0;
  const objective = contact ?? (regroup
    ? { x: fxFromInt(runtime.mapWidth >> 1), y: fxFromInt(runtime.mapHeight >> 1) }
    : scoutZone(ctx, x >> 16, y >> 16, seconds));
  const advance: number[] = [];
  const defend: number[] = [];
  const siege: number[] = [];
  const recall: number[] = [];
  let sent = 0;
  for (const id of fighters) {
    const order = e.orderType[id];
    const px = e.posX[id] ?? 0, py = e.posY[id] ?? 0;
    const atHome = garrison.includes(id);
    const role = unitId(id);
    if (threat && (atHome || distanceSq(px, py, threat) < fxFromInt(20) ** 2)) {
      if ((e.orderTarget[id] ?? -1) < 0 && (order !== ORDER_ATTACK_MOVE ||
          distanceSq(e.orderX[id] ?? 0, e.orderY[id] ?? 0, threat) > fxFromInt(4) ** 2)) defend.push(id);
      continue;
    }
    if (pace && home !== undefined && !atHome && seconds < firstRaid[difficulty]) {
      if (order === ORDER_NONE || order === ORDER_HOLD) recall.push(id);
      continue;
    }
    if (!atHome && stronghold && (role === "spiked_ram_cart" || role === "copper_war_cart")) {
      if (order !== ORDER_ATTACK || match.targetKind[id] !== TARGET_BUILDING || e.orderTarget[id] !== stronghold.slot) siege.push(id);
      continue;
    }
    if (order !== ORDER_NONE && order !== ORDER_HOLD) continue;
    if (pace && atHome && home !== undefined) {
      if (sent >= pace.strength) continue;
      if (!pace.siege && (role === "spiked_ram_cart" || role === "copper_war_cart")) continue;
      if (!pace.leader && (role === "hero_a1" || role === "hearth_shaman")) continue;
      sent++;
      advance.push(id);
    } else if ((launch && ready > 0) || (role === "trail_scout" && seconds >= 75) || !atHome || home === undefined) {
      if (atHome) ready--;
      advance.push(id);
    }
  }

  if (recall.length) ctx.commands.push({
    type: "move", playerId, tick, entityIds: recall, x: x + fxFromInt(4), y,
  });
  if (defend.length && threat) ctx.commands.push({
    type: "attackMove", playerId, tick, entityIds: defend, x: threat.x, y: threat.y,
  });
  if (siege.length && stronghold) ctx.commands.push({
    type: "attack", playerId, tick, entityIds: siege, targetKind: "building", targetId: stronghold.slot,
  });
  if (advance.length) ctx.commands.push({
    type: "attackMove", playerId, tick, entityIds: advance, x: objective.x, y: objective.y,
  });
}
