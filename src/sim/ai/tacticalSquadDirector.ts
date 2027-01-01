import { commandFerry, ferrySlot } from "./amphibious";
import { getLobbyMatch } from "../serialization/matchRules";
import { waterFocusedMap } from "./strategicMap";
import { Terrain } from "../world/tileMap";
import { knownWaterRoute } from "./reconRoute";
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

/** Once a land force has spent a long match searching the opening
 * settlement, stop circling that same handful of locations. Up to four small
 * patrols cover a deterministic serpentine map grid. The only terrain
 * cells consulted are ones the player has already explored; never look
 * up hidden enemy positions or change the real conquest requirements. */
function searchProlongedConquest(ctx: DirectorContext,military:readonly number[]):boolean {
  const lobby=getLobbyMatch(ctx.world)?.config;
  // Only validated two-seat land layouts. Desert Oases concentrates
  // scarce water in central pockets; a split patrol worsened a completed
  // contested match even after the quiet-front check. Team and other
  // layout search behavior remains unchanged until separately validated.
  const map=ctx.world.match.mapTypeId;
  if(!lobby||lobby.gameModeId!=="standard"||ctx.world.players.count!==2||
    !["river_valley","highlands","great_plains","deep_timberlands","tournament"].includes(map)||
    ctx.world.tick<600*SIM_TICK_HZ||military.length<3)return false;
  // A briefly unseen opponent at an active front is not an exhausted
  // search. Recent actual combat on any surviving own unit (including
  // workers) keeps the existing full formation. This is serialized
  // player-local history, not a hidden enemy position or mutable AI timer.
  const quietBefore=ctx.world.tick-120*SIM_TICK_HZ;
  if([...ctx.perception.civilians,...ctx.perception.military].some(i=>ctx.world.match.lastCombatTick[i]!>=quietBefore))return false;
  const fog=ctx.runtime.fogByPlayer[ctx.playerId];if(!fog)return false;
  const cells:{x:number;y:number}[]=[];
  const w=fog.width,h=fog.height;
  for(let y=6,row=0;y<h-2;y+=12,row++){
    const line:{x:number;y:number}[]=[];
    for(let x=6;x<w-2;x+=12)line.push({x,y});
    if(row%2)line.reverse();cells.push(...line);
  }
  if(cells.length<4)return false;
  const phase=Math.floor(ctx.world.tick/(30*SIM_TICK_HZ));
  const groups=Math.min(4,Math.max(1,Math.floor(military.length/2)));
  // Easy retains its existing one-command limit. Rotate which patrol
  // receives that command rather than permanently starving groups 1–3.
  const first=ctx.difficulty==="easy"?Math.floor(ctx.world.tick/(5*SIM_TICK_HZ))%groups:0;
  const issued=ctx.difficulty==="easy"?1:groups;
  for(let g=0;g<issued;g++){
    const group=(first+g)%groups;
    const ids=military.filter((_,i)=>i%groups===group);
    if(!ids.length)continue;
    const index=(phase+Math.floor(group*cells.length/groups))%cells.length;
    let target:typeof cells[number]|undefined;
    for(let offset=0;offset<cells.length;offset++){
      const p=cells[(index+offset)%cells.length]!;
      const i=p.y*w+p.x;
      if(fog.cells[i]!==0&&ctx.world.match.tiles[i]===Terrain.Water)continue;
      target=p;break;
    }
    if(target)pushCommand(ctx,{type:"attackMove",tick:cmdTick(ctx),playerId:ctx.playerId,entityIds:ids,x:fxFromInt(target.x),y:fxFromInt(target.y)});
  }
  return true;
}

export function runTacticalSquadDirector(ctx: DirectorContext): void {
  const live=!!getLobbyMatch(ctx.world)&&ctx.perception.age>=4;
  if(live&&ctx.world.tick%SIM_TICK_HZ!==3)return;
  if(live)commandFerry(ctx);
  const army=ctx.perception.military;
  if(army.length===0)return;
  const home=homeTile(ctx);
  const airborneScouts=live?army.filter(i=>{const u=ctx.runtime.registry.units[ctx.world.entities.typeIndex[i]??-1];return u?.upgrade_line==="scout_detector"&&u.armor_class==="air_unit";}):[];
  const navy=live&&waterFocusedMap(ctx)?army.filter(i=>ctx.runtime.registry.units[ctx.world.entities.typeIndex[i]??-1]?.armor_class==="naval_hull"):[];
  const military=army.filter(i=>!airborneScouts.includes(i)&&!navy.includes(i));
  const known=ctx.perception.visibleEnemyBuildings[0]??ctx.perception.scoutedEnemies[0];
  if(live&&ctx.world.tick%(5*SIM_TICK_HZ)===3){
    const search=scoutZone(ctx,home.x,home.y,Math.floor(ctx.world.tick/SIM_TICK_HZ));
    if(airborneScouts.length&&!known)pushCommand(ctx,{type:"move",tick:cmdTick(ctx),playerId:ctx.playerId,entityIds:airborneScouts,...search});
    for(const slot of navy){
      if(slot===ferrySlot(ctx))continue;
      const target=known?{x:known.x,y:known.y}:search;
      const p=knownWaterRoute(ctx,slot,target);
      if(p)pushCommand(ctx,{type:"attackMove",tick:cmdTick(ctx),playerId:ctx.playerId,entityIds:[slot],...p});
    }
  }
  if(military.length===0)return;

  const controls = attackMoveControls(ctx);
  const leashTiles = controls.chase_leash_tiles;
  const visible = ctx.perception.scoutedEnemies;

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
      if(!live)pushCommand(ctx, {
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
    if(live&&searchProlongedConquest(ctx,military))return;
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
