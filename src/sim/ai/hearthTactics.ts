/** Scouting, local defence and staggered pushes. Only perceived targets get attack orders. */
import { fxFromInt } from "../math/fixed";
import { buildingBox, perimeterPoint } from "../pathing/perimeter";
import { ORDER_ATTACK, ORDER_ATTACK_MOVE, ORDER_HOLD, ORDER_MOVE, ORDER_NONE, STANCE_HOLD, TARGET_BUILDING, TARGET_UNIT } from "../pathing/session";
import { getLobbyMatch } from "../serialization/matchRules";
import { parseFootprint } from "../world/dataAccess";
import { SIM_TICK_HZ } from "../world/clock";
import { inControlZone, type HearthObjective } from "../world/hearthObjectives";
import { canRebuild, homeSlot } from "./hearthEconomy";
import { openingPlan, prioritizesMilitary } from "./hearthPace";
import type { DirectorContext, ScoutedEnemy } from "./types";

const waveSize = { easy: 6, normal: 5, hard: 4, brutal: 3 };

function distanceSq(x: number, y: number, enemy: Point): number {
  return (x - enemy.x) ** 2 + (y - enemy.y) ** 2;
}

/** Search likely settlement regions, not the coordinates of unseen units.
 * Two-player starts are opposed. Larger matches can have additional starts
 * on either bank, or spaced around the outside of an open land map. */
export function scoutZone(ctx: DirectorContext, hx: number, hy: number, elapsed: number): Point {
  const { world, runtime } = ctx;
  const { mapWidth: width, mapHeight: height } = runtime;
  const count = world.players.count;
  const map = world.match.mapTypeId;
  const paired = map === "river_valley" || map === "tournament" || map === "twin_continents";
  // A horizontal sea may place both opponents along the same shore.
  // Search across first, then try the opposite shore and the central belt.
  const mirror = { x: width - hx, y: paired ? hy : height - hy };
  const zones: { x: number; y: number }[] = [];
  if (count > 2) {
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
  if (count === 2 && map === "twin_continents") {
    const across = hx > width / 2 ? Math.floor(width / 5) : Math.floor(4 * width / 5);
    zones.push({ x: across, y: hy }, { x: across, y: height - hy }, { x: across, y: height >> 1 });
  }
  const away = zones.filter(p => (p.x - hx) ** 2 + (p.y - hy) ** 2 > 16 ** 2);
  const duration = Math.max(40, Math.floor(Math.max(width, height) / 2));
  const phase = Math.max(0, Math.floor(elapsed / duration));
  const zone = away.length ? away[((count > 2 ? ctx.playerId : 0) + phase) % away.length] ?? mirror : mirror;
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

type Point = { x: number; y: number };

/** A scout uses Move, not Attack-Move, so sighting a villager cannot
 * accidentally turn the opening grace period into an economic attack. */
function reconnaissance(ctx: DirectorContext, id: number, from: Point, zone: Point, seconds: number): void {
  const { world, perception, playerId, runtime } = ctx;
  const { entities: e, tick } = world;
  const x = e.posX[id]!, y = e.posY[id]!;
  const danger = perception.scoutedEnemies.some(t => distanceSq(x, y, t) < fxFromInt(t.typeId === "civilian" ? 4 : 8) ** 2);
  const dest = { x: Math.floor((zone.x + 3 * from.x) / 4), y: Math.floor((zone.y + 3 * from.y) / 4) };
  // Finish a withdrawal before the next scouting run. Losing sight of
  // the enemy for one second shouldn't flip the scout back into pursuit.
  if (e.orderType[id] === ORDER_MOVE && e.orderX[id] === dest.x && e.orderY[id] === dest.y) return;
  if (!danger && (seconds % 38) < 27 && e.hp[id]! * 2 > e.hpMax[id]!) {
    // Look down alternating approach lanes, staying out of the plaza.
    const flip = Math.floor(seconds / 38 + playerId) % 2 ? 1 : -1;
    const dx = zone.x - from.x, dy = zone.y - from.y;
    const scale = Math.max(Math.abs(dx), Math.abs(dy), 1);
    dest.x = zone.x - Math.trunc((dx * 8 + dy * flip * 5) * fxFromInt(1) / scale);
    dest.y = zone.y - Math.trunc((dy * 8 - dx * flip * 5) * fxFromInt(1) / scale);
  }
  dest.x = Math.min(fxFromInt(runtime.mapWidth - 2), Math.max(fxFromInt(2), dest.x));
  dest.y = Math.min(fxFromInt(runtime.mapHeight - 2), Math.max(fxFromInt(2), dest.y));
  if (e.orderType[id] === ORDER_MOVE && e.orderX[id] === dest.x && e.orderY[id] === dest.y) return;
  if ((x - dest.x) ** 2 + (y - dest.y) ** 2 <= fxFromInt(1) ** 2) {
    if (e.orderType[id] !== ORDER_HOLD) ctx.commands.push({ type: "holdPosition", tick, playerId, entityIds: [id] });
  } else ctx.commands.push({ type: "move", tick, playerId, entityIds: [id], ...dest });
}

/** An unescorted worker is a valuable target. Never read a hidden worker's
 * position or job assignment. Use exactly the contacts in this fog pass. */
function exposedWorker(ctx: DirectorContext, home: Point, guards: ScoutedEnemy[]): ScoutedEnemy | undefined {
  let choice: ScoutedEnemy | undefined, nearest = Infinity;
  for (const worker of ctx.perception.scoutedEnemies) {
    if (worker.typeId !== "civilian") continue;
    const d = distanceSq(home.x, home.y, worker);
    if (d >= nearest || guards.some(g => distanceSq(worker.x, worker.y, g) < fxFromInt(6) ** 2)) continue;
    nearest = d;
    choice = worker;
  }
  return choice;
}

/** Dispatch a small relief force to a raided outer worksite. Between
 * patrols, veterans can also follow up a successful defence against
 * visible, retreating attackers. A lone scout cannot empty the village. */
function sortieFor(
  ctx: DirectorContext, home: Point, guards: ScoutedEnemy[], resting: number[], canPursue: boolean,
): { target: ScoutedEnemy; ids: number[] } | undefined {
  const { world, playerId, runtime, perception } = ctx;
  const { entities: e, match, tick } = world;
  if (!guards.length || perception.age !== 1 || ctx.difficulty === "easy") return;
  const recentlyHit = perception.civilians.filter(i => e.orderType[i] !== ORDER_MOVE &&
    e.hp[i]! < e.hpMax[i]! && match.lastCombatTick[i]! >= Math.max(0, tick - 3 * SIM_TICK_HZ));
  const raid = guards.find(g => recentlyHit.some(i => distanceSq(e.posX[i]!, e.posY[i]!, g) <= fxFromInt(7) ** 2));
  if (raid) {
    const workers = recentlyHit.filter(i => distanceSq(e.posX[i]!, e.posY[i]!, raid) <= fxFromInt(7) ** 2);
    ctx.commands.push({ type: "move", tick, playerId, entityIds: workers,
      x: home.x + fxFromInt(raid.x > home.x ? -4 : 4), y: home.y });
  }
  if (resting.length < 4 || (!raid && !canPursue)) return;
  const target = raid ?? guards.find(g => g.typeId !== "trail_scout" && distanceSq(home.x, home.y, g) < fxFromInt(28) ** 2);
  if (!target) return;
  // Don't reissue a march or send another detachment every director tick.
  if (perception.military.some(i => e.orderType[i] === ORDER_ATTACK_MOVE &&
      distanceSq(e.orderX[i]!, e.orderY[i]!, target) < fxFromInt(6) ** 2)) return;
  const candidates = resting.filter(i => {
    const role = runtime.registry.units[e.typeIndex[i]!]?.id;
    if (role !== "clubman" && role !== "rock_slinger" && role !== "trail_scout") return false;
    if (e.hp[i]! * 3 < e.hpMax[i]! * 2) return false;
    return raid !== undefined || match.lastCombatTick[i]! >= Math.max(0, tick - 9 * SIM_TICK_HZ);
  });
  const distance = (i: number) => distanceSq(e.posX[i]!, e.posY[i]!, target);
  candidates.sort((a, b) => distance(a) - distance(b) || a - b);
  const ids = candidates.slice(0, Math.min(3, resting.length - 2));
  if (ids.length < 2) return;
  const opposition = guards.filter(g => distanceSq(g.x, g.y, target) < fxFromInt(8) ** 2);
  if (opposition.length > ids.length) return;
  return { target, ids };
}

/** Only the same public flags shown to the player are known. Split a
 * patrol across open hubs, avoiding a long march to a site already being
 * reinforced. When an opponent's clock is running, interrupt it first. */
function contestRiver(ctx: DirectorContext, field: HearthObjective, squad: number[]): void {
  const { world, playerId, perception } = ctx;
  const { entities: e, tick } = world;
  const fronts = field.targets.filter(t => t.owner !== playerId).map(target => {
    const incoming = perception.military.filter(i => e.orderType[i] === ORDER_ATTACK_MOVE &&
      e.orderX[i] === fxFromInt(target.x) && e.orderY[i] === fxFromInt(target.y)).length;
    return { target, incoming };
  });
  if (!fronts.length) return;
  for (let i = 0; i < squad.length;) {
    const id = squad[i]!, px = e.posX[id]! >> 16, py = e.posY[id]! >> 16;
    let best = fronts[0]!, score = Infinity;
    for (const front of fronts) {
      const { target, incoming } = front;
      const priority = target.owner === undefined ? 0 : target.owner === field.leader ? -1 : 1;
      const distance = (px - target.x) ** 2 + (py - target.y) ** 2;
      const cost = distance + priority * 40 ** 2 + incoming * 30 ** 2;
      if (cost < score) { best = front; score = cost; }
    }
    const entityIds = squad.slice(i, i + (squad.length - i <= 4 ? 4 : 3));
    ctx.commands.push({ type: "attackMove", playerId, tick, entityIds,
      x: fxFromInt(best.target.x), y: fxFromInt(best.target.y) });
    best.incoming += entityIds.length;
    i += entityIds.length;
  }
}

export function leadHearth(ctx: DirectorContext): void {
  const { world, playerId, runtime, perception, difficulty } = ctx;
  const { buildings: b, entities: e, match, tick } = world;
  const home = homeSlot(ctx);
  const lobby = getLobbyMatch(world);
  const mode = lobby?.config.gameModeId;
  const field = lobby?.objective;
  const hill = field?.mode === "king_of_the_hill" ? field.targets[0] : undefined;
  const river = field?.mode === "territory_river" ? field : undefined;
  const prolonged = field && tick >= 2 * field.neededTicks;
  const regicide = mode === "sovereign_hero";
  const desperate = tick > 90 * SIM_TICK_HZ && !canRebuild(ctx);
  const mobile: number[] = [];
  for (const id of perception.military) {
    if (regicide && runtime.registry.units[e.typeIndex[id] ?? 0]?.upgrade_line === "hero_warrior" &&
        (home !== undefined || perception.civilians.length)) {
      guardSovereign(ctx, id, home);
    } else mobile.push(id);
  }
  // With no town, move survivors to the centre periodically, so there is
  // a rendezvous even if both settlements fall on the same tick.
  const fighters = desperate ? mobile.concat(perception.civilians) : mobile;
  if (!fighters.length && !perception.scoutedEnemies.length) return;
  const x = home === undefined ? 0 : fxFromInt((b.tileX[home] ?? 0) + 2);
  const y = home === undefined ? 0 : fxFromInt((b.tileY[home] ?? 0) + 2);
  const seconds = Math.floor(tick / SIM_TICK_HZ);
  const guards = perception.scoutedEnemies.filter(enemy => enemy.typeId !== "civilian" && enemy.typeId !== "hearth_shaman");
  const threats = guards.filter(enemy => distanceSq(x, y, enemy) < fxFromInt(17) ** 2);
  threats.sort((a, b) => distanceSq(x, y, a) - distanceSq(x, y, b));
  const threat = threats[0];
  const move = (entityIds: number[], dest: Point) => {
    if (entityIds.length) ctx.commands.push({ type: "move", playerId, tick, entityIds, x: dest.x, y: dest.y });
  };
  if (threat && home !== undefined && !desperate) {
    // Leave the safe half of the village working. Pull threatened workers
    // around the Hearth, and let the economy director reassign them.
    const wounded = perception.civilians.filter(id => e.orderType[id] !== ORDER_MOVE &&
      (((e.hp[id] ?? 0) < (e.hpMax[id] ?? 0) && (match.lastCombatTick[id] ?? -1) >= tick - 2 * SIM_TICK_HZ) ||
      threats.some(t => distanceSq(e.posX[id]!, e.posY[id]!, t) < fxFromInt(3) ** 2)));
    move(wounded, { x: x + fxFromInt(threat.x > x ? -4 : 4), y: y + fxFromInt(threat.y > y ? -3 : 3) });
  }
  const known = perception.visibleEnemyBuildings;
  const stronghold = known.find(enemy => enemy.typeId === "home_base")
    ?? known.find(enemy => enemy.typeId === "war_camp" || enemy.typeId === "sling_grounds") ?? known[0];
  const { opening, start, wave, pace, earlySiege } = openingPlan(ctx);
  const raiding = opening === "raiders" || (opening === "vanguard" && wave % 2 === 1);
  const victim = raiding && seconds >= start ? exposedWorker(ctx, { x, y }, guards) : undefined;
  const unitId = (i: number) => runtime.registry.units[e.typeIndex[i] ?? 0]?.id;
  const inside = (i: number) => home !== undefined && ((e.posX[i] ?? 0) - x) ** 2 + ((e.posY[i] ?? 0) - y) ** 2 <= fxFromInt(16) ** 2;
  const idle = (i: number) => e.orderType[i] === ORDER_NONE || e.orderType[i] === ORDER_HOLD;
  const reserve = home !== undefined && perception.age === 1 && seconds < 300 && prioritizesMilitary(difficulty)
    ? earlySiege ? 2 : 3 : 0;
  // Guards on a nearby marker are already committed. Counting them in
  // the next wave would send reinforcements out one recruit at a time.
  const resting = fighters.filter(i => inside(i) && idle(i) && !(field && e.orderType[i] === ORDER_HOLD));
  const sortie = !threat && !desperate && home !== undefined
    ? sortieFor(ctx, { x, y }, guards, resting, seconds >= start && !pace?.strength)
    : undefined;
  if (!fighters.length) return;
  let ready = resting.length - reserve;
  // A ram and two soldiers are too easy to pick apart while approaching.
  const minimum = earlySiege ? 5 : waveSize[difficulty];
  const urgent = field && field.leader !== undefined && field.leader !== playerId &&
    field.progressTicks >= field.neededTicks / 4;
  const crowded = world.players.pop[playerId]! + 2 >= world.players.popCap[playerId]!;
  const smallPatrol = (!field || urgent || crowded) && seconds > 420 && ready >= 2;
  const launch = !sortie && !pace && seconds >= start && (ready >= minimum || smallPatrol);

  const regroup = home === undefined && Math.floor(seconds / 90) % 3 === 0;
  const zone = scoutZone(ctx, x >> 16, y >> 16, seconds - start);
  const centre = { x: fxFromInt(hill?.x ?? (runtime.mapWidth >> 1)), y: fxFromInt(hill?.y ?? (runtime.mapHeight >> 1)) };
  const onHill = (id: number) => mode === "king_of_the_hill" &&
    ((e.posX[id]! >> 16) - (centre.x >> 16)) ** 2 + ((e.posY[id]! >> 16) - (centre.y >> 16)) ** 2 <=
      runtime.registry.resources.dropoff_bonus_radius_tiles ** 2;
  const secure = mode === "king_of_the_hill" && (fighters.filter(onHill).length < 5 || (hill && hill.owner !== playerId));
  const objective = secure ? centre : victim ?? stronghold ?? perception.scoutedEnemies[0] ?? (regroup ? centre : zone);
  const advance: number[] = [], defend: number[] = [], siege: number[] = [], escape: number[] = [];
  const scouts: number[] = [], raiders: number[] = [], support: number[] = [], waiting: number[] = [];
  const healers = fighters.filter(i => unitId(i) === "hearth_shaman");
  const inField = fighters.filter(i => !inside(i));
  const sentries: number[] = [];
  const posts = field?.targets.map(() => 0);
  for (const id of fighters) {
    if (sortie?.ids.includes(id)) continue;
    const order = e.orderType[id];
    const px = e.posX[id]!, py = e.posY[id]!;
    const atHome = inside(id), role = unitId(id);
    const ram = role === "spiked_ram_cart" || role === "copper_war_cart";
    if (desperate && role === "civilian" && order !== ORDER_ATTACK_MOVE && order !== ORDER_ATTACK) {
      (threat ? defend : advance).push(id);
      continue;
    }
    if (threat && (atHome || distanceSq(px, py, threat) < fxFromInt(20) ** 2)) {
      if ((e.orderTarget[id] ?? -1) < 0 && (order !== ORDER_ATTACK_MOVE ||
          distanceSq(e.orderX[id] ?? 0, e.orderY[id] ?? 0, threat) > fxFromInt(4) ** 2)) defend.push(id);
      continue;
    }
    if (home !== undefined && seconds < start && !desperate) {
      if (role === "trail_scout" && seconds >= 75 && difficulty !== "easy") scouts.push(id);
      else if (!atHome && idle(id)) escape.push(id);
      continue;
    }
    if (field && posts && !desperate && !ram && role !== "hearth_shaman") {
      // Guard the hill as soon as the first ranks enter it. At a river
      // hub the more aggressive commanders press on to the deposit, so
      // their sentries can protect workers on the bank.
      const coverApproach = hill || !prioritizesMilitary(difficulty);
      const post = field.targets.findIndex(t => t.owner === playerId &&
        inControlZone(t, px >> 16, py >> 16, field.radius) &&
        (idle(id) || (coverApproach && order === ORDER_ATTACK_MOVE && e.orderTarget[id]! < 0 &&
          e.orderX[id] === fxFromInt(t.x) && e.orderY[id] === fxFromInt(t.y))));
      if (post >= 0 && posts[post]! < (hill ? 3 : 2)) {
        posts[post]!++;
        if (order !== ORDER_HOLD) sentries.push(id);
        continue;
      }
    }
    if (onHill(id) && idle(id)) continue;

    if (!atHome && home !== undefined) {
      if (prolonged && order === ORDER_MOVE && stronghold?.typeId === "home_base" &&
          role !== "hearth_shaman" && distanceSq(px, py, stronghold) <= fxFromInt(12) ** 2 &&
          distanceSq(x, y, { x: e.orderX[id]!, y: e.orderY[id]! }) > fxFromInt(20) ** 2) {
        // The scouting waypoint may be on the far side of the village.
        // Once the Hearth comes into sight, focus the raid on that target.
        siege.push(id);
        continue;
      }
      if (order === ORDER_MOVE) continue; // Finish the fallback, even if a target comes into view.
      // Let the healthy screen keep fighting. Break off badly wounded
      // units towards a healer or home, only on the wrong side of the odds.
      if (!ram && e.hp[id]! * 3 < e.hpMax[id]! && difficulty !== "easy" && guards.length) {
        const close = guards.filter(g => distanceSq(px, py, g) < fxFromInt(9) ** 2).length;
        const friends = inField.filter(i => (e.posX[i]! - px) ** 2 + (e.posY[i]! - py) ** 2 < fxFromInt(9) ** 2).length;
        if (close > friends || (close && role === "hearth_shaman")) {
          escape.push(id);
          continue;
        }
      }
      if (stronghold && ram) {
        if (order !== ORDER_ATTACK || match.targetKind[id] !== TARGET_BUILDING || e.orderTarget[id] !== stronghold.slot) siege.push(id);
        continue;
      }
      if (victim && raiders.length < 2 && (role === "trail_scout" || role === "rock_slinger") &&
          distanceSq(px, py, victim) < fxFromInt(9) ** 2) {
        if (order !== ORDER_ATTACK || e.orderTarget[id] !== victim.slot || match.targetKind[id] !== TARGET_UNIT) raiders.push(id);
        continue;
      }
    }
    if (!idle(id)) continue;
    if (!atHome) {
      if (role === "hearth_shaman") support.push(id);
      else advance.push(id);
    } else if (!sortie && pace && pace.strength && (pace.siege || !ram) &&
        (pace.leader || (role !== "hero_a1" && role !== "hearth_shaman"))) waiting.push(id);
    else if (!pace && launch && ready > 0) { ready--; advance.push(id); }
  }
  // Alternate a screen of clubmen with ranged support even if the first
  // soldiers all trained in the same camp.
  if (pace && waiting.length) {
    const escort = waiting.filter(i => unitId(i) === "rock_slinger" || unitId(i) === "trail_scout");
    const ranks = waiting.filter(i => !escort.includes(i));
    for (let k = 0; k < pace.strength && (escort.length || ranks.length); k++) {
      const row = k % 2 ? escort : ranks;
      advance.push((row.shift() ?? escort.shift() ?? ranks.shift())!);
    }
  }
  const medic = healers.find(i => !escape.includes(i) && inside(i));
  move(escape, medic === undefined ? { x: x + fxFromInt(4), y } : { x: e.posX[medic]!, y: e.posY[medic]! });
  const march = (entityIds: number[], dest: Point) => {
    if (entityIds.length) ctx.commands.push({ type: "attackMove", playerId, tick, entityIds, x: dest.x, y: dest.y });
  };
  if (threat) march(defend, threat);
  if (sortie) march(sortie.ids, sortie.target);
  if (siege.length && stronghold) ctx.commands.push({
    type: "attack", playerId, tick, entityIds: siege, targetKind: "building", targetId: stronghold.slot,
  });
  if (raiders.length && victim) ctx.commands.push({
    type: "attack", playerId, tick, entityIds: raiders, targetKind: "unit", targetId: victim.slot,
  });
  if (sentries.length) ctx.commands.push({ type: "holdPosition", entityIds: sentries, playerId, tick });
  if (field && home !== undefined && !threat && !desperate && advance.length >= minimum) {
    // Break a long stalemate by sending a fresh wave to the opposing
    // economy. Keep the patrols in the field and the sentries on duty.
    // An advancing enemy victory clock takes priority over this sortie.
    const elapsed = seconds - start - field.neededTicks / (2 * SIM_TICK_HZ);
    if (elapsed >= 0 && elapsed % 180 < 90 && !urgent && (prolonged || field.leader !== playerId)) {
      const fresh = advance.filter(inside);
      if (fresh.length >= minimum) {
        // Move past the contested hubs without being diverted by a
        // passing scout. Units engage normally on reaching the village.
        const destination = stronghold ?? scoutZone(ctx, x >> 16, y >> 16, elapsed);
        move(fresh, destination);
        for (let i = advance.length - 1; i >= 0; i--) if (inside(advance[i]!)) advance.splice(i, 1);
      }
    }
  }
  if (advance.length && river && !desperate && river.leader !== playerId) {
    contestRiver(ctx, river, advance.concat(support));
  } else if (advance.length) march(advance.concat(support), objective);
  else if (support.length) {
    // A lone healer tails a surviving escort, never charges a town.
    const escort = inField.find(i => unitId(i) !== "hearth_shaman" && !escape.includes(i));
    if (escort !== undefined) {
      const distant = support.filter(i => (e.posX[escort]! - e.posX[i]!) ** 2 + (e.posY[escort]! - e.posY[i]!) ** 2 > fxFromInt(4) ** 2);
      march(distant, { x: e.posX[escort]!, y: e.posY[escort]! });
    } else if (home !== undefined) move(support, { x: x + fxFromInt(4), y });
  }
  for (const id of scouts) reconnaissance(ctx, id, { x, y }, zone, seconds);
}
