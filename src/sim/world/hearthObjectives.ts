/** Public markers in the two single-age control modes. Only ownership
 * crosses the fog boundary. The defender count and identities stay private. */
import { regionAt } from "../pathing/regions";
import type { NavGrid } from "../pathing/navgrid";
import { SiteKind, type EconomySession } from "./session";

export interface HearthTarget {
  x: number;
  y: number;
  kind: "hill" | "water" | "gold";
  owner?: number;
}

export interface HearthObjective {
  mode: "king_of_the_hill" | "territory_river";
  targets: HearthTarget[];
  radius: number;
  required: number;
  neededTicks: number;
  progressTicks: number;
  leader?: number;
}

/** Presentation of the established multi-age control rules, not a second
 * objective or a new victory condition. River reports only aggregate counts;
 * it never exposes undiscovered deposit coordinates. */
export type LaterObjectiveStatus =
  | {mode:"king_of_the_hill";control:HearthObjective}
  | {mode:"territory_river";held:number;total:number;required:number;
      progressTicks:number;neededTicks:number;leader?:number};

export function inControlZone(target: HearthTarget, x: number, y: number, radius: number): boolean {
  return (x - target.x) ** 2 + (y - target.y) ** 2 <= radius * radius;
}

/** Select the same objectives on a fresh game and before loading a save.
 * A later wall, loss of a town or felled tree must never move a marker. */
export function riverTargets(session: EconomySession, grid: NavGrid): HearthTarget[] {
  const { entities: e, resourceSites: sites } = session.world;
  const { width, height } = grid;
  const cx = width >> 1, cy = height >> 1;
  const region = regionAt(grid, e.owner[0]!, e.posX[0]! >> 16, e.posY[0]! >> 16);
  if (!region) return [];
  const radius = session.registry.resources.dropoff_bonus_radius_tiles;
  // A long river can have dozens of water taps. Mark a spread of up to
  // seven permanent hubs with a reachable approach, alternating water
  // and gold. Adjacent taps don't count as two separate victories.
  const deposits: HearthTarget[] = [];
  for (let i = 0; i < sites.count; i++) {
    if (!sites.alive[i]) continue;
    const kind = session.siteKind[i];
    if (kind !== SiteKind.Gold && kind !== SiteKind.Spring && kind !== SiteKind.RiverbankWater) continue;
    const x = sites.tileX[i]!, y = sites.tileY[i]!;
    if (![1, -1, width, -width].some(d => {
      const j = y * width + x + d;
      return Math.abs((j % width) - x) <= 1 && region.labels[j] === region.tag;
    })) continue;
    deposits.push({ x, y, kind: kind === SiteKind.Gold ? "gold" : "water" });
  }
  const picked: HearthTarget[] = [];
  const span = width * width + height * height;
  while (picked.length < 7) {
    const wanted = picked.length % 2 ? "gold" : "water";
    let best: HearthTarget | undefined;
    let score = -Infinity;
    for (const point of deposits) {
      const { x, y } = point;
      const gap = picked.length ? Math.min(...picked.map(p => (p.x - x) ** 2 + (p.y - y) ** 2))
        : span - (cx - x) ** 2 - (cy - y) ** 2;
      if (gap <= (2 * radius) ** 2) continue;
      const value = gap + (wanted === point.kind ? span : 0);
      if (value > score) { best = point; score = value; }
    }
    if (!best) break;
    picked.push(best);
  }
  return picked;
}

/** One vote per living unit. A completed Supply Outpost also counts at
 * river hubs. Distant buildings, unfinished walls and tied zones never
 * provide control. Rebuild public ownership without consuming time on load. */
export function updateHearthObjective(
  session: EconomySession, objective: HearthObjective, holdTicks: Int32Array, advance: boolean,
): number | undefined {
  const { entities: e, buildings: b, players } = session.world;
  const { radius, targets, mode } = objective;
  const votes = new Int32Array(players.count);
  const controlled = new Int32Array(players.count);
  for (const target of targets) {
    votes.fill(0);
    for (let i = 0; i < e.count; i++) {
      if (!e.alive[i] || !inControlZone(target, e.posX[i]! >> 16, e.posY[i]! >> 16, radius)) continue;
      votes[e.owner[i]!]!++;
    }
    if (mode === "territory_river") {
      for (let i = 0; i < b.count; i++) {
        if (!b.alive[i] || !session.buildingComplete[i] ||
            session.registry.buildings[b.typeIndex[i]!]?.id !== "supply_outpost") continue;
        // The outpost is a 2×2 building.
        if (inControlZone(target, b.tileX[i]! + 1, b.tileY[i]! + 1, radius)) votes[b.owner[i]!]!++;
      }
    }
    let most = 0;
    delete target.owner;
    for (let p = 0; p < players.count; p++) {
      if (players.defeated[p] || votes[p]! < most) continue;
      if (votes[p] === most) delete target.owner;
      else { most = votes[p]!; target.owner = p; }
    }
    if (target.owner !== undefined) controlled[target.owner]!++;
  }
  delete objective.leader;
  objective.progressTicks = 0;
  for (let p = 0; p < players.count; p++) {
    if (controlled[p]! < objective.required) {
      if (advance) holdTicks[p] = 0;
      continue;
    }
    if (advance) holdTicks[p]!++;
    if (holdTicks[p]! <= 0) continue;
    objective.leader = p;
    objective.progressTicks = holdTicks[p]!;
  }
  return objective.progressTicks >= objective.neededTicks ? objective.leader : undefined;
}
