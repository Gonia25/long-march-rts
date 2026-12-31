/** Distribute attackers along the front of a structure or around a unit.
 * Rebuild reservations in slot order each tick, so there is no hidden state
 * to synchronize between replays or when a formation changes targets. */
import { FX_HALF, fxFromInt, type Fixed } from "../math/fixed";
import type { Footprint } from "./perimeter";
import type { CombatPathingSession } from "./session";

type Point = { x: Fixed; y: Fixed };
const UNIT = fxFromInt(1);
const SPACING = Math.floor(UNIT * 0.80);
// Integer points on a circle. Angles are quantized the same on every engine.
const sector = [[1000, 0], [981, 195], [924, 383], [831, 556], [707, 707],
  [556, 831], [383, 924], [195, 981]] as const;

function circle(x: Fixed, y: Fixed, radius: Fixed, box?: Footprint): Point[] {
  const ring: Point[] = [];
  if (!box) {
    for (const [a, b] of sector) {
      const dx = Math.floor(a * radius / 1000), dy = Math.floor(b * radius / 1000);
      ring.push({ x: x + dx, y: y + dy }, { x: x - dy, y: y + dx },
        { x: x - dx, y: y - dy }, { x: x + dy, y: y - dx });
    }
  } else {
    const x0 = fxFromInt(box.x), x1 = fxFromInt(box.x + box.w);
    const y0 = fxFromInt(box.y), y1 = fxFromInt(box.y + box.h);
    for (let i = x0; i <= x1; i += FX_HALF) {
      ring.push({ x: i, y: y0 - radius }, { x: i, y: y1 + radius });
    }
    for (let j = y0; j <= y1; j += FX_HALF) {
      ring.push({ x: x0 - radius, y: j }, { x: x1 + radius, y: j });
    }
    for (const [a, b] of sector) {
      if (!b) continue;
      const dx = Math.floor(a * radius / 1000), dy = Math.floor(b * radius / 1000);
      ring.push({ x: x0 - dx, y: y0 - dy }, { x: x0 - dx, y: y1 + dy },
        { x: x1 + dx, y: y0 - dy }, { x: x1 + dx, y: y1 + dy });
    }
  }
  return ring;
}

interface Ring {
  x:Fixed; y:Fixed;
  offsets: Int32Array;
}

const fronts = new WeakMap<CombatPathingSession, ContactPoints>();

/** Each attacker makes at most one claim in up to nine cells. Reuse
 * scratch links, never claims. The first call of a tick always starts
 * empty, even when loading an earlier save into an existing session. */
export class ContactPoints {
  private rings = new Map<number, Ring>();
  private offsets = new Map<number, Int32Array>();
  private heads = new Int32Array(0);
  private links = new Int32Array(0);
  private xs = new Int32Array(0);
  private ys = new Int32Array(0);
  private stride = 0;
  private count = 0;

  static begin(session:CombatPathingSession):ContactPoints {
    let field=fronts.get(session);
    if(!field)fronts.set(session,field=new ContactPoints());
    if(field.count)field.heads.fill(0);
    field.rings.clear();
    field.count=0;
    return field;
  }

  private prepare(session:CombatPathingSession):void {
    const {width,height}=session.grid;
    const n=session.world.entities.count;
    if(this.stride!==width+2 || this.heads.length!==(width+2)*(height+2)){
      this.stride=width+2;
      this.heads=new Int32Array(this.stride*(height+2));
    }
    if(this.xs.length<n){
      const capacity=Math.max(32,n,Math.min(session.world.entities.capacity,2*this.xs.length));
      this.xs=new Int32Array(capacity);
      this.ys=new Int32Array(capacity);
      this.links=new Int32Array(capacity*9+1);
    }
  }

  private reserve(px:Fixed,py:Fixed):void {
    const id=this.count++;
    this.xs[id]=px;
    this.ys[id]=py;
    let link=id*9;
    const x0=(px-SPACING)>>16,x1=(px+SPACING)>>16;
    const y0=(py-SPACING)>>16,y1=(py+SPACING)>>16;
    for(let y=y0;y<=y1;y++){
      let cell=(y+1)*this.stride+x0+1;
      for(let x=x0;x<=x1;x++,cell++){
        this.links[++link]=this.heads[cell]!;
        this.heads[cell]=link;
      }
    }
  }

  private available(x:Fixed,y:Fixed,spacing:Fixed):boolean {
    const cell=((y>>16)+1)*this.stride+(x>>16)+1;
    for(let i=this.heads[cell]!;i;i=this.links[i]!){
      const id=((i-1)/9)|0;
      const dx=this.xs[id]!-x,dy=this.ys[id]!-y;
      if(dx*dx+dy*dy<spacing*spacing)return false;
    }
    return true;
  }

  private ring(key:number,r:Fixed,tx:Fixed,ty:Fixed,box?:Footprint):Ring {
    // Preserve the target's position at first contact for this radius.
    // Later slots may see a moving target after its own movement step.
    const index=key*0x100000000+r;
    const existing=this.rings.get(index);
    if(existing)return existing;
    let offsets=box?undefined:this.offsets.get(r);
    if(!offsets){
      const points=circle(0,0,r,box);
      offsets=new Int32Array(points.length*2);
      for(let i=0;i<points.length;i++){
        offsets[2*i]=points[i]!.x;
        offsets[2*i+1]=points[i]!.y;
      }
      if(!box && this.offsets.size<256)this.offsets.set(r,offsets);
    }
    const ring={x:box?0:tx,y:box?0:ty,offsets};
    this.rings.set(index,ring);
    return ring;
  }

  /**
   * Only resolve the last few tiles. Allow attackers already in reach to
   * keep their feet planted. If the front is full, wait behind it rather
   * than squeezing a whole army onto a single opponent's position.
   */
  approach(
    session: CombatPathingSession, id: number, target: number,
    x: Fixed, y: Fixed, tx: Fixed, ty: Fixed, range: Fixed, box?: Footprint,
  ): Point | undefined {
    if(!this.count)this.prepare(session);
    const spacing = Math.min(SPACING, range - Math.floor(UNIT / 20));
    const inReach = (x - tx) ** 2 + (y - ty) ** 2 <= range ** 2;
    if (inReach && this.available(x, y, spacing - (UNIT >> 4))) {
      this.reserve(x,y);
      return;
    }
    const key = box ? -target - 1 : target;
    const owner = session.world.entities.owner[id] ?? 0;
    for (let row = 0; row < 5; row++) {
      const r = range - Math.floor(UNIT / 20) + row * (range > 2 * UNIT ? -1 : 1) * (SPACING + UNIT / 8);
      if (r <= 0) break;
      const {offsets,x:cx,y:cy}=this.ring(key,r,tx,ty,box);
      let bx=0,by=0,cost=Infinity;
      for(let j=0;j<offsets.length;j+=2){
        const px=cx+offsets[j]!,py=cy+offsets[j+1]!;
        const dx=px-x,dy=py-y,d=dx*dx+dy*dy;
        if(d>=cost || !session.grid.isWalkable(px>>16,py>>16,owner) || !this.available(px,py,spacing))continue;
        cost=d;
        bx=px;
        by=py;
      }
      if(cost<Infinity){
        this.reserve(bx,by);
        // Waiting ranks have a little tolerance. The front must actually
        // close into attack range before it can plant its feet.
        if ((row > 0 || inReach) && cost < (UNIT / 16) ** 2) return;
        return {x:bx,y:by};
      }
    }
    return;
  }
}
