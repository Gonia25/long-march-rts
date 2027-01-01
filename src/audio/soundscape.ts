import { SHEEP_FOOD } from "../sim/world/herds";
import { OrderKind, SiteKind } from "../sim/world/session";
import { SCALE } from "../sim/math/fixed";
import type { RenderSnapshot } from "../render/types";
import type { ObserverCatalog, Point } from "./observer";

export interface Listener extends Point {
  zoom: number;
  yaw: number;
}

export interface Placement { gain: number; pan: number }

export function audibleRadius(camera: Listener): number {
  return camera.zoom * .79;
}

export function place(camera: Listener, point: Point, radius = audibleRadius(camera)): Placement {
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
  flock?: Point & { slot: number };
  reply?: Point & { slot: number };
  hearth?: Placement;
  burning?: boolean;
}

/** Keep a single loop per bed. A river or treeline spans multiple sites:
 * blend their directions by power so the pan doesn't jump at a midpoint. */
export function landscape(camera: Listener, view: RenderSnapshot, catalog: ObserverCatalog): Landscape {
  const near = 1 - (camera.zoom - 18) / 60;
  const result: Landscape = {
    fire: { gain: 0, pan: 0 },
    stream: { gain: 0, pan: 0 },
    birds: { gain: .08 + near * .06, pan: 0 },
    wind: { gain: .085 - near * .025, pan: 0 },
  };
  let sheepGain = .10, replyGain = .10;
  let foliage = 0, forestWeight = 0, waterWeight = 0;
  for (const site of view.resources) {
    if (site.remaining === 0) continue;
    const type = catalog.resourceIdByIndex[site.resourceIndex];
    const location = { x: site.tileX + .5, y: site.tileY + .5 };
    if (type === "wood") {
      const trees = place(camera, location, 17);
      foliage = Math.max(foliage, trees.gain);
      forestWeight += trees.gain ** 2;
      result.birds.pan += trees.pan * trees.gain ** 2;
    } else if (type === "water" && site.siteKind !== SiteKind.Aquifer && site.siteKind !== SiteKind.Well) {
      // Underground aquifers and man-made wells have no surface current.
      const next = place(camera, location, 21);
      result.stream.gain = Math.max(result.stream.gain, next.gain);
      waterWeight += next.gain ** 2;
      result.stream.pan += next.pan * next.gain ** 2;
    } else if (site.siteKind === SiteKind.Sheep && site.remaining >= SHEEP_FOOD) {
      const wool = place(camera, location, 18);
      if (wool.gain > sheepGain) {
        if (result.flock) {
          result.reply = result.flock;
          replyGain = sheepGain;
        }
        sheepGain = wool.gain;
        result.flock = { ...location, slot: site.slot };
      } else if (wool.gain > replyGain) {
        replyGain = wool.gain;
        result.reply = { ...location, slot: site.slot };
      }
    }
  }
  let pit: Point | undefined;
  for (const building of view.buildings) {
    if (building.buildProgress < SCALE || building.hp <= 0) continue;
    const home = catalog.buildingIdByTypeIndex?.[building.typeIndex] ?? (building.typeIndex === 0 ? "home_base" : "");
    // HearthFireLayer lights the rafters below half health. A visible
    // blaze can take the fire bed over from the quiet cooking pit.
    const burning = !!catalog.hearthCivilizations && building.hp * 2 < building.hpMax;
    // The home base is reskinned on age advance. A modern HQ must not
    // sound like an open cooking pit or a pot being unpacked.
    const hearth = home === "home_base" && (building.ownerAge ?? 1) <= 1;
    if (!hearth && !burning) continue;
    const size = catalog.buildings?.[building.typeIndex];
    const offset = burning ? 0 : 1.54;
    const point = {
      x: building.tileX + (size?.footprintW ?? 4) / 2 + offset,
      y: building.tileY + (size?.footprintH ?? 4) / 2 + offset,
    };
    const next = place(camera, point, burning ? 21 : 16);
    next.gain *= burning ? .39 : .08 + .16 * near;
    if (next.gain > result.fire.gain) {
      result.fire = next;
      result.burning = burning;
      pit = burning || !hearth ? undefined : point;
    }
  }
  if (pit && result.fire.gain > .065) {
    for (const unit of view.entities) {
      if (unit.orderType !== OrderKind.None || catalog.unitIdByTypeIndex[unit.typeIndex] !== "civilian") continue;
      const at = { x: unit.posX / SCALE, y: unit.posY / SCALE };
      if ((at.x - pit.x) ** 2 + (at.y - pit.y) ** 2 > 36) continue;
      const next = place(camera, at, 14);
      if (next.gain > (result.hearth?.gain ?? .22)) result.hearth = next;
    }
  }
  if (waterWeight) result.stream.pan /= waterWeight;
  result.birds.pan /= forestWeight + .08;
  result.wind.pan = result.birds.pan * .28;
  result.stream.gain *= .15 + .16 * near;
  result.wind.gain += .025 * foliage;
  result.birds.gain += .075 * foliage;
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

  /** A lone blow starts the pulse, sustained contact brings in the answering
   * phrase. The melody leaves before the final percussion dies away. */
  pressure(time: number): number {
    const age = Math.max(0, time - this.firstContact);
    const rest = Math.max(0, time - this.lastContact);
    return Math.min(1, age / 2.4) * Math.min(1, this.strength(time) / 5) *
      Math.max(0, Math.min(1, (7 - rest) / 4));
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
