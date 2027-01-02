/** Deterministic landing places and march lanes for group orders. */
import { fxFromInt, type Fixed } from "../math/fixed";
import { indexUnits, tileCenter, tileOf } from "./avoidance";
import { arePlayersAllied, usesCorrectedGameplayRules, usesCrowdNavigationRules } from "../serialization/matchRules";
import { landingCell, regionAt } from "./regions";
import { clearRoute } from "./route";
import { isHistoricalRiverViewer } from "./historicalRiverReplay";
import { ORDER_NONE, ORDER_HOLD, ORDER_MOVE, ORDER_ATTACK_MOVE, ORDER_PATROL, ORDER_PERSIST_MOVE, STANCE_HOLD, STANCE_STAND_GROUND, type CombatPathingSession } from "./session";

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
    if(command.tick<=world.tick&&allies[command.playerId]&&(command.type==="move"||command.type==="attackMove"||command.type==="patrol")){
      for(const id of command.entityIds){
        if(!e.alive[id] || e.owner[id]!==command.playerId)continue;
        selected.add(id);
        pending.set(id,command);
      }
    }
  }
  const radius=fxFromInt(1)*.76, radiusSq=radius*radius;
  const corrected=usesCorrectedGameplayRules(world);
  for(let id=0;id<e.count;id++){
    if(!e.alive[id]||!allies[e.owner[id]!]||ownGroup.has(id))continue;
    const order=e.orderType[id]!,cell=match.formationCell[id]!,next=pending.get(id);
    // Previous commands have already claimed their landing cells. Later
    // friendly groups must use free cells, even while the first rank is
    // still in motion. Do not retain cells of units due to be redirected.
    if(cell>=0 && (order===ORDER_MOVE||order===ORDER_ATTACK_MOVE||order===ORDER_PATROL||order===ORDER_PERSIST_MOVE) &&
        (!next || (next.x===e.orderX[id] && next.y===e.orderY[id])))reserved.add(cell);
    if(selected.has(id))continue;
    if(order!==ORDER_NONE&&order!==ORDER_HOLD&&e.stance[id]!==STANCE_HOLD&&e.stance[id]!==STANCE_STAND_GROUND)continue;
    const armor=session.statsForSlot(id)?.armorClass;
    if(armor==="air_unit"||armor==="naval_hull")continue;
    const px=e.posX[id]!,py=e.posY[id]!;
    // A cross-river click can project a formation far away from its
    // original screen tap, and a large rank may extend beyond 24 cells.
    // The true reachable landings must avoid idle bodies there too.
    if(!corrected && (Math.abs(px-x)>fxFromInt(26)||Math.abs(py-y)>fxFromInt(26)))continue;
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
  const historicalRiver=isHistoricalRiverViewer(world);
  const tx = tileOf(x), ty = tileOf(y);
  const visit=(i:number,j:number)=>{
    if(!grid.isWalkable(i,j,owner))return;
    const index=grid.index(i,j);
    if(match.occupied[index] || (area && area.labels[index]!==area.tag))return;
    const u=tileCenter(i)-x,v=tileCenter(j)-y;
    const depth=u*ax+v*ay,side=v*ax-u*ay;
    (!historicalRiver&&reserved.has(index)?overflow:places).push({index,depth,side,cost:5*depth*depth+side*side});
  };
  // Visit only each square's perimeter, in exactly the original row-major
  // order. Large formations used to test every inner square repeatedly
  // and abandon all landings after radius 24. At a map edge 1200 units
  // could receive just 625–676 cells, all others marching to one point.
  const expanded=!!area && usesCorrectedGameplayRules(world);
  const edge=Math.max(tx,ty,grid.width-1-tx,grid.height-1-ty);
  const limit=expanded?Math.max(24,edge):24;
  for(let r=0;r<=limit;r++){
    for(let j=Math.max(0,ty-r);j<=Math.min(grid.height-1,ty+r);j++){
      if(j===ty-r || j===ty+r){
        for(let i=Math.max(0,tx-r);i<=Math.min(grid.width-1,tx+r);i++)visit(i,j);
      }else{
        visit(tx-r,j);visit(tx+r,j);
      }
    }
    // Preserve the old assignments exactly when its original search
    // provides enough vacant destinations. Extend only shortfalls, and
    // still give a large rank the same two-fold search choice when possible.
    if(places.length>=group.length*2 || (r===24 && places.length>=group.length))break;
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

/**
 * A single marching unit has no rank reservation. When its requested
 * landing is occupied by a planted friendly, give it a free adjacent cell
 * instead of letting the last-stride completion overlap the stationary
 * body. Resolve only on approach using the existing pathing spatial index:
 * distant orders have no extra scan, and the saved formation cell remains
 * deterministic even if the soldier or ally later moves.
 */
export function clearOccupiedSoloLanding(
  session: CombatPathingSession, id: number, nearby: ReturnType<typeof indexUnits>,
): void {
  const {world,grid}=session, {entities:e,match}=world;
  const order=e.orderType[id]!;
  if(match.formationCell[id]!>=0 ||
    (order!==ORDER_MOVE && ((order!==ORDER_ATTACK_MOVE&&order!==ORDER_PATROL) || e.orderTarget[id]!>=0)))return;
  const x=e.orderX[id]!,y=e.orderY[id]!,px=e.posX[id]!,py=e.posY[id]!;
  const approach=fxFromInt(3);
  if(Math.abs(x-px)>approach || Math.abs(y-py)>approach)return;
  // No hidden enemy information enters a player movement choice.
  const owner=e.owner[id]!, radius=fxFromInt(1)*.76, radiusSq=radius*radius;
  const friendly=(other:number)=>other!==id && e.alive[other]===1 &&
    arePlayersAllied(world,owner,e.owner[other]!) &&
    session.statsForSlot(other)?.armorClass!=="air_unit" &&
    session.statsForSlot(other)?.armorClass!=="naval_hull";
  const count=nearby?.collect(x,y,fxFromInt(1))??e.count;
  let blocked=false;
  for(let i=0;i<count;i++){
    const other=nearby?.candidates[i]??i;
    if((e.posX[other]!-x)**2+(e.posY[other]!-y)**2>=radiusSq || !friendly(other))continue;
    const intent=e.orderType[other]!;
    if(intent===ORDER_NONE||intent===ORDER_HOLD||
       e.stance[other]===STANCE_HOLD||e.stance[other]===STANCE_STAND_GROUND||
       (intent>=10 && (e.posX[other]!-e.orderX[other]!)**2+(e.posY[other]!-e.orderY[other]!)**2<(fxFromInt(1)/3)**2)){
      blocked=true;break;
    }
  }
  if(!blocked)return;
  const area=regionAt(grid,owner,tileOf(px),tileOf(py));if(!area)return;
  const reach=4,n=nearby?.collect(x,y,fxFromInt(reach+2))??e.count;
  const bodies:number[]=[], reserved=new Set<number>();
  for(let i=0;i<n;i++){
    const other=nearby?.candidates[i]??i;if(!friendly(other))continue;
    bodies.push(other);const c=match.formationCell[other]!;if(c>=0)reserved.add(c);
  }
  const tx=tileOf(x),ty=tileOf(y);
  let best=-1,bestCost=Infinity;
  for(let j=ty-reach;j<=ty+reach;j++)for(let i=tx-reach;i<=tx+reach;i++){
    if(!grid.inBounds(i,j))continue;
    const cell=grid.index(i,j);
    if(area.labels[cell]!==area.tag || match.occupied[cell] || reserved.has(cell))continue;
    const gx=tileCenter(i),gy=tileCenter(j),cost=(gx-x)**2+(gy-y)**2;
    if(cost>=bestCost || bodies.some(other=>(e.posX[other]!-gx)**2+(e.posY[other]!-gy)**2<radiusSq))continue;
    best=cell;bestCost=cost;
  }
  if(best>=0)match.formationCell[id]=best;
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
    // Ordinary selected ground groups retain their reserved destination
    // through terrain detours, instead of funneling every lane into the
    // same intermediate click. routeStep checks the clear line once and
    // uses the existing bounded route cache when a detour is necessary.
    const crowdMove=e.orderType[id]===ORDER_MOVE && usesCrowdNavigationRules(session.world);
    if(crowdMove&&e.count<=320)return {x:landingX,y:landingY};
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
