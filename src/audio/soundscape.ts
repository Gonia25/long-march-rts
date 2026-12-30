import { SHEEP_FOOD } from "../sim/world/herds";
import { SiteKind } from "../sim/world/session";
import { SCALE } from "../sim/math/fixed";
import type { RenderSnapshot } from "../render/types";
import type { ObserverCatalog, Point } from "./observer";

export interface Listener extends Point {
  zoom: number;
  yaw: number;
}

export interface Placement { gain: number; pan: number }

export function place(camera: Listener, point: Point, radius = camera.zoom * .79): Placement {
  const x = point.x - camera.x;
  const y = point.y - camera.y;
  const d = Math.hypot(x, y) / radius;
  const rad = camera.yaw * Math.PI / 180;
  const right = x * Math.cos(rad) - y * Math.sin(rad);
  return {
    gain: d >= 1 ? 0 : (1 - d) ** 1.45,
    pan: Math.max(-.84, Math.min(.84, 1.8 * right / camera.zoom)),
  };
}

export interface Landscape {
  fire: Placement;
  stream: Placement;
  birds: Placement;
  wind: Placement;
  flock?: Point;
}

/** One bed per material. The closest visible source controls its stereo position. */
export function landscape(camera: Listener, view: RenderSnapshot, catalog: ObserverCatalog): Landscape {
  const near = 1 - (camera.zoom - 18) / 60;
  const result: Landscape = {
    fire: { gain: 0, pan: 0 },
    stream: { gain: 0, pan: 0 },
    birds: { gain: .08 + near * .06, pan: 0 },
    wind: { gain: .085 - near * .025, pan: 0 },
  };
  let sheepGain = .10;
  let foliage = 0;
  for (const site of view.resources) {
    if (site.remaining === 0) continue;
    const type = catalog.resourceIdByIndex[site.resourceIndex];
    const location = { x: site.tileX + .5, y: site.tileY + .5 };
    if (type === "wood") {
      foliage = Math.max(foliage, place(camera, location, 14).gain);
    } else if (type === "water" && site.siteKind !== SiteKind.Aquifer && site.siteKind !== SiteKind.Well) {
      // Underground aquifers and man-made wells have no surface current.
      const next = place(camera, location, 21);
      if (next.gain > result.stream.gain) result.stream = next;
    } else if (site.siteKind === SiteKind.Sheep && site.remaining >= SHEEP_FOOD) {
      const wool = place(camera, location, 18);
      if (wool.gain > sheepGain) {
        sheepGain = wool.gain;
        result.flock = location;
      }
    }
  }
  for (const building of view.buildings) {
    const home = catalog.buildingIdByTypeIndex?.[building.typeIndex] ?? (building.typeIndex === 0 ? "home_base" : "");
    if (home !== "home_base" || building.buildProgress < SCALE) continue;
    // The four-tile lodge has a fire just outside the southeast doorway.
    const next = place(camera, { x: building.tileX + 3.54, y: building.tileY + 3.54 }, 16);
    if (next.gain > result.fire.gain) result.fire = next;
  }
  result.fire.gain *= .07 + .15 * near;
  result.stream.gain *= .15 + .16 * near;
  result.wind.gain += .025 * foliage;
  result.birds.gain += .045 * foliage;
  return result;
}

/** A local strike starts percussion immediately. Repeated attacks renew the
 * phrase and intensify it. Lulls don't restart the track or the warning horn. */
export class BattleState {
  private lastContact = -Infinity;
  private firstContact = -Infinity;
  private lastAlarm = -Infinity;
  private intensity = 0;

  observe(time: number, contacts: number, threat: boolean): boolean {
    if (contacts > 0) {
      if (!this.inCombat(time)) this.firstContact = time;
      this.intensity = Math.min(7, this.strength(time) + contacts);
      this.lastContact = time;
    }
    if (!threat || time - this.lastAlarm < 16) return false;
    this.lastAlarm = time;
    return true;
  }

  private strength(time: number): number {
    return Math.max(0, this.intensity - (time - this.lastContact) * .65);
  }

  inCombat(time: number): boolean {
    return time - this.lastContact < 12;
  }

  volume(time: number): number {
    if (!this.inCombat(time)) return 0;
    const tail = Math.min(1, (12 - (time - this.lastContact)) / 5);
    return (.65 + this.strength(time) * .052) * (.44 + .56 * tail);
  }

  /** Let the attack land on the downbeat even when the file arrives late. */
  offset(time: number): number {
    const elapsed = time - this.firstContact;
    return elapsed < 4 ? 0 : 4 + ((Math.floor(elapsed / 2) * 2 - 4) % 32);
  }
}
