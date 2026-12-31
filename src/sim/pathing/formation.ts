/** Deterministic landing places and march lanes for group orders. */
import { fxFromInt, type Fixed } from "../math/fixed";
import { tileCenter, tileOf } from "./avoidance";
import { arePlayersAllied } from "../serialization/matchRules";
import { landingCell, regionAt } from "./regions";
import { clearRoute } from "./route";
import { ORDER_NONE, ORDER_HOLD, ORDER_MOVE, ORDER_ATTACK_MOVE, ORDER_PERSIST_MOVE, STANCE_HOLD, STANCE_STAND_GROUND, type CombatPathingSession } from "./session";

type Member = { id: number; rank: number; side: number; depth: number };

export function formRanks(
  session: CombatPathingSession, ids: readonly number[], owner: number, x: Fixed, y: Fixed,
): void {
  const { grid, world } = session;
  const { entities: e, match } = world;
  const groups = new Map<ReturnType<typeof regionAt>, Member[]>();
  for (const id of ids) {
    match.formationCell[id] = -1;
    const stats = session.statsForSlot(id);
    if (!stats || stats.armorClass === "air_unit" || stats.armorClass === "naval_hull") continue;
    if (ids.length < 2) continue;
    const area = regionAt(grid, owner, tileOf(e.posX[id]!), tileOf(e.posY[id]!));
    let group = groups.get(area);
    if (!group) groups.set(area, group = []);
    group.push({ id, rank: stats.attack === 0 ? 2 : stats.rangeFx > fxFromInt(2) ? 1 : 0, side: 0, depth: 0 });
  }
  if(!groups.size)return;
  // Idle friendly bodies at the requested destination cannot yield to
  // incoming formations. Allocate vacant cells around them instead of
  // assigning a landing point that is permanently occupied. The selected
  // group itself is excluded, so regrouping remains possible in place.
  const ownGroup=new Set(ids),selected=new Set(ids),reserved=new Set<number>();
  const pending=new Map<number,{x:Fixed;y:Fixed}>();
  const allies=Array.from({length:world.players.count},(_,player)=>arePlayersAllied(world,owner,player));
  // Commands scheduled for this exact tick are applied sequentially. A
  // second troop group already ordered away is not an immobile obstacle
  // merely because its command has not yet been consumed.
  for(const command of world.commandQueue.commands){
    if(command.tick<=world.tick&&allies[command.playerId]&&(command.type==="move"||command.type==="attackMove")){
      for(const id of command.entityIds){
        if(!e.alive[id] || e.owner[id]!==command.playerId)continue;
        selected.add(id);
        pending.set(id,command);
      }
    }
  }
  const radius=fxFromInt(1)*.76, radiusSq=radius*radius;
  for(let id=0;id<e.count;id++){
    if(!e.alive[id]||!allies[e.owner[id]!]||ownGroup.has(id))continue;
    const order=e.orderType[id]!,cell=match.formationCell[id]!,next=pending.get(id);
    // Previous commands have already claimed their landing cells. Later
    // friendly groups must use free cells, even while the first rank is
    // still in motion. Do not retain cells of units due to be redirected.
    if(cell>=0 && (order===ORDER_MOVE||order===ORDER_ATTACK_MOVE||order===ORDER_PERSIST_MOVE) &&
        (!next || (next.x===e.orderX[id] && next.y===e.orderY[id])))reserved.add(cell);
    if(selected.has(id))continue;
    if(order!==ORDER_NONE&&order!==ORDER_HOLD&&e.stance[id]!==STANCE_HOLD&&e.stance[id]!==STANCE_STAND_GROUND)continue;
    const armor=session.statsForSlot(id)?.armorClass;
    if(armor==="air_unit"||armor==="naval_hull")continue;
    const px=e.posX[id]!,py=e.posY[id]!;
    if(Math.abs(px-x)>fxFromInt(26)||Math.abs(py-y)>fxFromInt(26))continue;
    for(let j=tileOf(py-radius);j<=tileOf(py+radius);j++)for(let i=tileOf(px-radius);i<=tileOf(px+radius);i++){
      if(grid.inBounds(i,j)&&(tileCenter(i)-px)**2+(tileCenter(j)-py)**2<radiusSq)reserved.add(grid.index(i,j));
    }
  }
  for (const [area, group] of groups) {
    const cell = area && landingCell(grid, area, tileOf(x), tileOf(y));
    if (cell !== undefined && cell !== grid.index(tileOf(x), tileOf(y))) {
      layout(session, owner, group, tileCenter(cell % grid.width), tileCenter(Math.floor(cell / grid.width)), area,reserved);
    } else layout(session, owner, group, x, y, area,reserved);
  }
}

function layout(
  session: CombatPathingSession, owner: number, group: Member[], x: Fixed, y: Fixed, area: ReturnType<typeof regionAt>,reserved:ReadonlySet<number>,
): void {
  const { grid, world } = session;
  const { entities: e, match } = world;
  let sx = 0, sy = 0;
  for (const { id } of group) {
    sx += e.posX[id] ?? 0;
    sy += e.posY[id] ?? 0;
  }

  // Arrange across the march axis. Preserve lateral order within each rank
  // so two columns of infantry do not cross through each other on arrival.
  const dx = x - Math.floor(sx / group.length), dy = y - Math.floor(sy / group.length);
  const ax = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? -1 : 1) : 0;
  const ay = ax === 0 ? (dy < 0 ? -1 : 1) : 0;
  const cx = Math.floor(sx / group.length), cy = Math.floor(sy / group.length);
  for (const unit of group) {
    const u = (e.posX[unit.id] ?? 0) - cx, v = (e.posY[unit.id] ?? 0) - cy;
    unit.side = v * ax - u * ay;
    unit.depth = u * ax + v * ay;
  }
  group.sort((a, b) => a.rank - b.rank || a.side - b.side || b.depth - a.depth || a.id - b.id);

  const places: { index: number; depth: number; side: number; cost: number }[] = [];
  const overflow: typeof places=[];
  const tx = tileOf(x), ty = tileOf(y);
  for (let r = 0; r <= 24; r++) {
    for (let j = ty - r; j <= ty + r; j++) {
      for (let i = tx - r; i <= tx + r; i++) {
        if (Math.max(Math.abs(j - ty), Math.abs(i - tx)) !== r || !grid.isWalkable(i, j, owner)) continue;
        const index = grid.index(i, j);
        if (match.occupied[index] || (area && area.labels[index] !== area.tag)) continue;
        const u = tileCenter(i) - x, v = tileCenter(j) - y;
        const depth = u * ax + v * ay, side = v * ax - u * ay;
        (reserved.has(index)?overflow:places).push({ index, depth, side, cost: 5 * depth * depth + side * side });
      }
    }
    if (places.length >= group.length * 2) break;
  }
  places.sort((a, b) => a.cost - b.cost || a.index - b.index);
  if(places.length<group.length){
    overflow.sort((a,b)=>a.cost-b.cost||a.index-b.index);
    places.push(...overflow.slice(0,group.length-places.length));
  }
  if (places.length > group.length) places.length = group.length;
  places.sort((a, b) => b.depth - a.depth || a.side - b.side);
  for (let i = 0; i < places.length;) {
    let end = i + 1;
    while (end < places.length && group[end]!.rank === group[i]!.rank) end++;
    const rank = places.slice(i, end).sort((a, b) => a.side - b.side || b.depth - a.depth);
    for (let j = 0; j < rank.length; j++) match.formationCell[group[i + j]!.id] = rank[j]!.index;
    i = end;
  }
}

export function marchGoal(session: CombatPathingSession, id: number): { x: Fixed; y: Fixed; direct?: boolean } {
  const { entities: e, match } = session.world;
  const x = e.orderX[id] ?? 0, y = e.orderY[id] ?? 0;
  const index = match.formationCell[id] ?? -1;
  if (index >= 0) {
    const landingX = tileCenter(index % session.grid.width);
    const landingY = tileCenter(Math.floor(index / session.grid.width));
    const radius = fxFromInt(4) + Math.max(Math.abs(landingX - x), Math.abs(landingY - y));
    const px = e.posX[id] ?? 0, py = e.posY[id] ?? 0;
    // Keep distinct lanes on open ground. Only converge on the shared
    // flow field when a terrain obstacle interrupts a long march.
    if (Math.abs(px - x) <= radius && Math.abs(py - y) <= radius) {
      return { x: landingX, y: landingY };
    }
    if (clearRoute(session.grid, e.owner[id] ?? 0, px, py, landingX, landingY)) {
      return { x: landingX, y: landingY, direct: true };
    }
  }
  return { x, y };
}


/** Fan the rear of a marching column into its assigned left and right
 * files on contact, before closing the final distance to the opponent. */
export function flankGoal(
  session: CombatPathingSession, id: number, x: Fixed, y: Fixed, tx: Fixed, ty: Fixed,
): { x: Fixed; y: Fixed } | undefined {
  const { entities: e, match } = session.world;
  const cell = match.formationCell[id] ?? -1;
  if (cell < 0 || e.cooldown[id]) return;
  const sx = session.corridorX[id] ?? 0, sy = session.corridorY[id] ?? 0;
  const dx = (e.orderX[id] ?? 0) - sx, dy = (e.orderY[id] ?? 0) - sy;
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const ahead = horizontal ? tx - x : ty - y;
  const travel = horizontal ? dx : dy;
  if (ahead * travel <= 0 || Math.abs(ahead) < fxFromInt(2)) return;
  const offset = horizontal ? tileCenter(Math.floor(cell / session.grid.width)) - (e.orderY[id] ?? 0)
    : tileCenter(cell % session.grid.width) - (e.orderX[id] ?? 0);
  const side = (horizontal ? sy : sx) + Math.max(-fxFromInt(6), Math.min(fxFromInt(6), offset + (offset >> 1)));
  if (Math.abs(side - (horizontal ? y : x)) < fxFromInt(1)) return;
  const step = ahead > 0 ? fxFromInt(2) : -fxFromInt(2);
  const gx = horizontal ? x + step : side, gy = horizontal ? side : y + step;
  if (clearRoute(session.grid, e.owner[id] ?? 0, x, y, gx, gy)) return { x: gx, y: gy };
}
