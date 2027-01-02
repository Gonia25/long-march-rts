/**
 * Deterministic integer local avoidance.
 * Pairwise separation uses slot order so lockstep peers stay bit-identical.
 */

import { FX_HALF, fxAdd, fxDiv, fxFromInt, fxMul, type Fixed } from "../math/fixed";
import { ORDER_ATTACK, ORDER_ATTACK_MOVE, ORDER_PATROL, ORDER_MOVE, ORDER_PERSIST_MOVE } from "./session";
import type { SimWorld } from "../worldState";
import { fxLen } from "./fxUtil";

const SEPARATION_FX: Fixed = FX_HALF;

/** Linked buckets are rebuilt once per tick, then updated as each actor
 * steps. This preserves the same sequential positions as a full scan.
 * Bucket indices use zero for empty, and slot + 1 for an occupant. */
class NearbyUnits {
  readonly heads: Int32Array;
  readonly next: Int32Array;
  readonly candidates: Int32Array;
  constructor(readonly width: number, readonly height: number, capacity: number) {
    this.heads = new Int32Array(width * height);
    this.next = new Int32Array(capacity);
    this.candidates = new Int32Array(capacity);
  }

  add(slot: number, cell: number): void {
    this.next[slot] = this.heads[cell] ?? 0;
    this.heads[cell] = slot + 1;
  }

  moved(slot: number, x: Fixed, y: Fixed, nx: Fixed, ny: Fixed): void {
    const before = tileOf(y) * this.width + tileOf(x);
    const after = tileOf(ny) * this.width + tileOf(nx);
    if (before === after) return;
    let head = this.heads[before] ?? 0;
    if (head === slot + 1) this.heads[before] = this.next[slot] ?? 0;
    else {
      while (head && this.next[head - 1] !== slot + 1) head = this.next[head - 1] ?? 0;
      if (head) this.next[head - 1] = this.next[slot] ?? 0;
    }
    this.add(slot, after);
  }

  collect(x: Fixed, y: Fixed, radius = SEPARATION_FX): number {
    let count = 0;
    const minX = Math.max(0, tileOf(x - radius)), maxX = Math.min(this.width - 1, tileOf(x + radius));
    const minY = Math.max(0, tileOf(y - radius)), maxY = Math.min(this.height - 1, tileOf(y + radius));
    for (let j = minY; j <= maxY; j++) {
      for (let i = minX; i <= maxX; i++) {
        let head = this.heads[j * this.width + i] ?? 0;
        while (head) {
          this.candidates[count++] = head - 1;
          head = this.next[head - 1] ?? 0;
        }
      }
    }
    return count;
  }
}

const buckets = new WeakMap<SimWorld, NearbyUnits>();
const groundBuckets = new WeakMap<SimWorld, NearbyUnits>();

export function indexUnits(world: SimWorld, collisionBody?: (id:number)=>boolean): NearbyUnits | undefined {
  const { entities: e, match } = world;
  if (e.count < 64) return;
  // Ground collision and general combat target indexes are intentionally
  // separate: an overhead actor cannot steer a marching ground rank,
  // but must remain visible to combat and support scans.
  const indexes=collisionBody?groundBuckets:buckets;
  let index = indexes.get(world);
  if (!index || index.width !== match.mapWidth || index.height !== match.mapHeight) {
    index = new NearbyUnits(match.mapWidth, match.mapHeight, e.capacity);
    indexes.set(world, index);
  } else index.heads.fill(0);
  for (let i = 0; i < e.count; i++) {
    if (e.alive[i] && (!collisionBody || collisionBody(i))) index.add(i, tileOf(e.posY[i] ?? 0) * match.mapWidth + tileOf(e.posX[i] ?? 0));
  }
  return index;
}

const BODY = Math.floor(fxFromInt(1) * 0.82);
const COS_30 = 56756; // sqrt(3)/2 in 16.16

/** When closing for combat, choose a short sidestep or yield to a soldier
 * already in front. Do not let a second row march straight through them. */
function steerBattle(
  world: SimWorld, slot: number, vx: Fixed, vy: Fixed, body: Fixed, nearby?: NearbyUnits,
  heading?: { dx: number; dy: number }, marching = false,
  allowStep?: (x:Fixed,y:Fixed)=>boolean, collisionBody?: (id:number)=>boolean, stable=false,recovery=false,
): { x: Fixed; y: Fixed } {
  const e = world.entities;
  const x = e.posX[slot] ?? 0, y = e.posY[slot] ?? 0;
  const radius = body + Math.abs(vx) + Math.abs(vy);
  const count = nearby?.collect(x, y, radius) ?? e.count;
  const offsets: number[] = [];
  let front = false;
  for (let i = 0; i < count; i++) {
    const other = nearby?.candidates[i] ?? i;
    if (other === slot || !e.alive[other] || (!nearby && collisionBody && !collisionBody(other))) continue;
    const dx = (e.posX[other] ?? 0) - x, dy = (e.posY[other] ?? 0) - y;
    if (dx * dx + dy * dy >= radius * radius) continue;
    offsets.push(dx, dy);
    if (e.cooldown[other] || world.match.targetKind[other]) front = true;
  }
  if (!offsets.length) return { x: vx, y: vy };
  if (front && (e.orderType[slot] === ORDER_ATTACK_MOVE || e.orderType[slot]===ORDER_PATROL)) marching = false;
  const bodySq = body * body, coreSq = bodySq * 9 / 16;
  let best = Infinity, dx = allowStep ? 0 : vx, dy = allowStep ? 0 : vy;
  function consider(sx: Fixed, sy: Fixed, stopped = false): void {
    if(allowStep && !allowStep(sx,sy))return;
    let cost = (vx - sx) ** 2 + (vy - sy) ** 2;
    if (stopped) cost *= heading ? 1.8 : 1.02;
    if (heading) {
      const reverse = -heading.dx * sx - heading.dy * sy;
      if (reverse > 0) cost += reverse * reverse * 4;
    }
    // A clear candidate must still beat the incumbent.
    if(stable && cost>=best)return;
    for (let j = 0; j < offsets.length; j += 2) {
      const px = offsets[j]! - sx, py = offsets[j + 1]! - sy;
      const d = px * px + py * py;
      if (d >= bodySq) continue;
      // Resist deep overlaps more strongly than a shoulder brush. Never
      // squeeze through a planted front rank to reach a distant target.
      if (!marching && d < coreSq && d < offsets[j]! ** 2 + offsets[j + 1]! ** 2) return;
      const depth = bodySq - d;
      cost += depth * (depth / bodySq * 2 + 0.125);
      if (cost >= best) return;
    }
    if(stable && cost>=best)return;
    best = cost;
    dx = sx;
    dy = sy;
  }
  consider(vx, vy);
  if (best) {
    const u = fxMul(vx, COS_30), v = fxMul(vy, COS_30);
    const hx = vx >> 1, hy = vy >> 1;
    consider(u - hy, v + hx);
    consider(u + hy, v - hx);
    consider(hx, hy);
    if(allowStep){
      const step=fxLen(vx,vy);
      consider(vx,0);consider(0,vy);
      consider(vx<0?-step:step,0);consider(0,vy<0?-step:step);
      consider(vx>>1,0);consider(0,vy>>1);
    }
    consider(hx - v, hy + u);
    consider(hx + v, hy - u);
    if (marching) {
      // Always allow some forward progress in a bottleneck. A stationary
      // neighbour can't permanently pin the next file against a corner.
      consider((hx >> 1) - hy, (hy >> 1) + hx);
      consider((hx >> 1) + hy, (hy >> 1) - hx);
      consider(hx >> 1, hy >> 1);
    } else {
      consider(-hy, hx);
      consider(hy, -hx);
      consider(0, 0, true);
      consider(-vy, vx);
      consider(vy, -vx);
      // A settled walker may need smaller forward sidesteps through a
      // narrow body aperture; retain the same existing collision checks.
      if(recovery&&!dx&&!dy){
        consider((vx>>2)-(vy>>2),(vy>>2)+(vx>>2));
        consider((vx>>2)+(vy>>2),(vy>>2)-(vx>>2));
        consider((vx>>1)-(vy>>2),(vy>>1)+(vx>>2));
        consider((vx>>1)+(vy>>2),(vy>>1)-(vx>>2));
        consider(vx>>2,vy>>2);
      }
    }
  }
  return { x: dx, y: dy };
}

export function applyLocalAvoidance(
  world: SimWorld, slot: number, desiredX: Fixed, desiredY: Fixed, nearby?: NearbyUnits, reach?: Fixed,
  heading?: { dx: number; dy: number }, allowStep?: (x:Fixed,y:Fixed)=>boolean, collisionBody?: (id:number)=>boolean, stable=false,recovery=false,
): {
  x: Fixed;
  y: Fixed;
} {
  const e = world.entities;
  if ((e.orderType[slot] === ORDER_ATTACK || e.orderType[slot] === ORDER_ATTACK_MOVE || e.orderType[slot]===ORDER_PATROL) &&
      (e.orderTarget[slot] ?? -1) >= 0) {
    // Even the short reach of an armed worker must remain attainable.
    const body = reach ? Math.min(BODY, reach - (fxFromInt(1) >> 4)) : BODY;
    return steerBattle(world, slot, desiredX, desiredY, body, nearby, heading,false,allowStep,collisionBody,stable,recovery);
  }
  const order = e.orderType[slot];
  if ((order === ORDER_MOVE || order === ORDER_ATTACK_MOVE || order===ORDER_PATROL || order === ORDER_PERSIST_MOVE) &&
      (world.match.formationCell[slot] ?? -1) >= 0) {
    return steerBattle(world, slot, desiredX, desiredY, BODY, nearby, heading, true, stable?allowStep:undefined, collisionBody,stable,recovery);
  }
  if(stable&&allowStep)return steerBattle(world,slot,desiredX,desiredY,BODY,nearby,heading,false,allowStep,collisionBody,true,recovery);
  let pushX = 0;
  let pushY = 0;
  const ax = e.posX[slot] ?? 0;
  const ay = e.posY[slot] ?? 0;
  const sepSq = SEPARATION_FX * SEPARATION_FX;

  const count = nearby?.collect(ax, ay) ?? e.count;
  for (let i = 0; i < count; i++) {
    const other = nearby?.candidates[i] ?? i;
    if (other === slot || e.alive[other] !== 1 || (!nearby && collisionBody && !collisionBody(other))) continue;
    const bx = e.posX[other] ?? 0;
    const by = e.posY[other] ?? 0;
    const dx = ax - bx;
    const dy = ay - by;
    if (dx > SEPARATION_FX || dx < -SEPARATION_FX || dy > SEPARATION_FX || dy < -SEPARATION_FX) continue;
    if (dx * dx + dy * dy > sepSq) continue;
    const len = fxLen(dx, dy);
    if (len <= 0) {
      // Identical positions: lower slot pushes +X, higher slot pushes -X.
      if (slot < other) pushX = fxAdd(pushX, SEPARATION_FX);
      else pushX = fxAdd(pushX, -SEPARATION_FX);
      continue;
    }
    const overlap = SEPARATION_FX - len;
    pushX = fxAdd(pushX, fxDiv(fxMul(dx, overlap), len));
    pushY = fxAdd(pushY, fxDiv(fxMul(dy, overlap), len));
  }

  if (pushX === 0 && pushY === 0) return { x: desiredX, y: desiredY };
  // Separation may bend a route but it may never reverse it, even where
  // several workers are queued at the same narrow drop-off point.
  const limit = Math.max(Math.abs(desiredX), Math.abs(desiredY)) >> 1;
  const push = clampToSpeed(pushX, pushY, limit);
  return { x: fxAdd(desiredX, push.x), y: fxAdd(desiredY, push.y) };
}

export function clampToSpeed(dx: Fixed, dy: Fixed, maxStep: Fixed): { x: Fixed; y: Fixed } {
  const len = fxLen(dx, dy);
  if (len <= maxStep || len === 0) return { x: dx, y: dy };
  return {
    x: fxDiv(fxMul(dx, maxStep), len),
    y: fxDiv(fxMul(dy, maxStep), len),
  };
}

export function tileOf(pos: Fixed): number {
  return pos >> 16;
}

export function tileCenter(tile: number): Fixed {
  return fxFromInt(tile) + FX_HALF;
}

/** Search a small forward pocket around a blocked corner only when ordinary
 * steering cannot take a useful step. Recompute from the current lockstep
 * state rather than keeping unsaved path memory. Terrain and bodies both
 * constrain every edge; the route never pushes through a stopped rank. */
export function cornerDetour(world:SimWorld, slot:number, step:Fixed,
  goalX:Fixed, goalY:Fixed, walkEdge:(x:Fixed,y:Fixed,nx:Fixed,ny:Fixed)=>boolean,
  nearby?:NearbyUnits,collisionBody?: (id:number)=>boolean,largePocket=false,firstStep?: (dx:Fixed,dy:Fixed)=>boolean,pocketDepth?:number,endPoint?: (x:Fixed,y:Fixed)=>boolean):{x:Fixed;y:Fixed}|undefined {
  const e=world.entities, x=e.posX[slot]!,y=e.posY[slot]!;
  // New ordinary locomotion recovery can see around a nearby body, not
  // just the next half-step. It is still bounded and every edge is checked.
  const resolution=largePocket?Math.max(step,fxFromInt(1)>>3):Math.max(1,step>>1),depth=pocketDepth??(largePocket?7:8),radius=depth*resolution+BODY;
  const count=nearby?.collect(x,y,radius)??e.count;
  const neighbors:{x:Fixed;y:Fixed;clearance:number}[]=[];
  const core=BODY*BODY*9/16;
  for(let i=0;i<count;i++){
    const id=nearby?.candidates[i]??i;
    if(id===slot||!e.alive[id]||(!nearby && collisionBody && !collisionBody(id)))continue;
    const tx=e.posX[id]!,ty=e.posY[id]!;
    const d=(tx-x)**2+(ty-y)**2;
    if(d>radius*radius)continue;
    neighbors.push({x:tx,y:ty,clearance:Math.min(core,d)});
  }
  if(!neighbors.length)return;
  const width=depth*2+1, seen=new Uint8Array(width*width);
  const queue:{x:number;y:number;d:number;firstX:number;firstY:number}[]=[{x:0,y:0,d:0,firstX:0,firstY:0}];
  seen[depth*width+depth]=1;
  const dirs=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]] as const;
  let best=0,bx=0,by=0;
  const start=(goalX-x)**2+(goalY-y)**2;
  for(let i=0;i<queue.length;i++){
    const p=queue[i]!;
    if(p.d>=depth)continue;
    const px=x+p.x*resolution,py=y+p.y*resolution;
    for(const [dx,dy] of dirs){
      if(p.d===0&&firstStep&&!firstStep(dx*resolution,dy*resolution))continue;
      const ux=p.x+dx,uy=p.y+dy;
      if(Math.abs(ux)>depth||Math.abs(uy)>depth)continue;
      const k=(uy+depth)*width+ux+depth;
      if(seen[k])continue;
      const nx=x+ux*resolution,ny=y+uy*resolution;
      if(!walkEdge(px,py,nx,ny))continue;
      // Do not increase an existing close overlap. Every new overlap of
      // the body core is rejected, including diagonals past a neighbour.
      if(largePocket){
        // Test the swept edge in a tight loop. Its direction/length are
        // invariant for every nearby body; avoid closure and duplicate work.
        const ex=nx-px,ey=ny-py,den=ex*ex+ey*ey;
        let blocked=false;
        for(const a of neighbors){
          const ox=a.x-px,oy=a.y-py;
          const t=Math.max(0,Math.min(1,(ox*ex+oy*ey)/den));
          if((ox-ex*t)**2+(oy-ey*t)**2<a.clearance){blocked=true;break;}
        }
        if(blocked)continue;
      }else if(neighbors.some(a=>(a.x-nx)**2+(a.y-ny)**2<a.clearance || (a.x-(px+nx)/2)**2+(a.y-(py+ny)/2)**2<a.clearance))continue;
      seen[k]=1;
      const firstX=p.d?p.firstX:dx,firstY=p.d?p.firstY:dy;
      const d=p.d+1;
      queue.push({x:ux,y:uy,d,firstX,firstY});
      const progress=start-((goalX-nx)**2+(goalY-ny)**2);
      // Progress belongs to the reachable route endpoint, allowing a
      // short sideways step before going around the edge of a tree.
      const score=progress - d*resolution*resolution*2;
      if(score>best&&(!endPoint||endPoint(nx,ny))){best=score;bx=firstX*resolution;by=firstY*resolution;}
    }
  }
  return best>resolution*resolution?{x:bx,y:by}:undefined;
}
