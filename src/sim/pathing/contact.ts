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

export class ContactPoints {
  private fronts = new Map<number, Map<Fixed, Point[]>>();
  private cells = new Map<number, Point[]>();

  /** Each claim covers the few cells within one body width. Check only
   * these nearby claims even when hundreds of soldiers are engaged. */
  private reserve(p: Point): void {
    const x0 = (p.x - SPACING) >> 16, x1 = (p.x + SPACING) >> 16;
    const y0 = (p.y - SPACING) >> 16, y1 = (p.y + SPACING) >> 16;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const key = y * 65536 + x;
        const held = this.cells.get(key);
        if (held) held.push(p);
        else this.cells.set(key, [p]);
      }
    }
  }

  private available(x: Fixed, y: Fixed, spacing: Fixed): boolean {
    const held = this.cells.get((y >> 16) * 65536 + (x >> 16));
    if (held) for (const p of held) if ((p.x - x) ** 2 + (p.y - y) ** 2 < spacing ** 2) return false;
    return true;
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
    const spacing = Math.min(SPACING, range - Math.floor(UNIT / 20));
    const inReach = (x - tx) ** 2 + (y - ty) ** 2 <= range ** 2;
    if (inReach && this.available(x, y, spacing - (UNIT >> 4))) {
      this.reserve({ x, y });
      return;
    }
    const key = box ? -target - 1 : target;
    let rings = this.fronts.get(key);
    if (!rings) {
      rings = new Map();
      this.fronts.set(key, rings);
    }
    const owner = session.world.entities.owner[id] ?? 0;
    for (let row = 0; row < 5; row++) {
      const r = range - Math.floor(UNIT / 20) + row * (range > 2 * UNIT ? -1 : 1) * (SPACING + UNIT / 8);
      if (r <= 0) break;
      let candidates = rings.get(r);
      if (!candidates) {
        candidates = circle(tx, ty, r, box);
        rings.set(r, candidates);
      }
      let best: Point | undefined, cost = Infinity;
      for (const p of candidates) {
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d >= cost || !session.grid.isWalkable(p.x >> 16, p.y >> 16, owner) || !this.available(p.x, p.y, spacing)) continue;
        cost = d;
        best = p;
      }
      if (best) {
        this.reserve(best);
        // Waiting ranks have a little tolerance. The front must actually
        // close into attack range before it can plant its feet.
        if ((row > 0 || inReach) && cost < (UNIT / 16) ** 2) return;
        return best;
      }
    }
    return;
  }
}
