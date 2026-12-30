import type { SimWorld } from "../worldState";

/** Measure assigned living workers once per snapshot, without changing simulation counters. */
export function countSiteWorkers(world: SimWorld): Uint16Array {
  const count = new Uint16Array(world.resourceSites.count);
  for (let i = 0; i < world.entities.count; i++) {
    if (!world.entities.alive[i]) continue;
    const slot = world.match.assignedSite[i] ?? -1;
    if (slot >= 0 && slot < count.length) count[slot] = (count[slot] ?? 0) + 1;
  }
  return count;
}

export function isHerdSite(kind = 0): boolean {
  return kind === 10 || kind === 11 || kind === 13;
}

/** Replicate only changes the player could have seen. Do not send a remote
 * opponent's building footprint through the placement-preview channel. */
export class ObservedTiles {
  private readonly terrain: Uint8Array;
  private readonly occupancy: Uint8Array;
  constructor(map:{tiles: Uint8Array; occupied: Uint8Array}) {
    this.terrain=map.tiles.slice();
    this.occupancy=map.occupied.slice();
  }
  snapshot(): { tiles: Uint8Array; occupied: Uint8Array } {
    return { tiles: this.terrain.slice(), occupied: this.occupancy.slice() };
  }

  changes(map:{tiles: Uint8Array; occupied: Uint8Array}, fog:Uint8Array): number[] {
    const out:number[]=[];
    for (let i=0;i<fog.length;i++) {
      if (fog[i]!==2) continue;
      if (this.terrain[i]===map.tiles[i] && this.occupancy[i]===map.occupied[i]) continue;
      this.terrain[i]=map.tiles[i]!;
      this.occupancy[i]=map.occupied[i]!;
      out.push(i,this.terrain[i]!,this.occupancy[i]!);
    }
    return out;
  }
}
