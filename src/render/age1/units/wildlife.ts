import { LocalCandidates } from "./candidates";
import { TerrainId, type TerrainMapView } from "../../terrain/types";
import type { RenderSnapshot, RenderCatalog } from "../../types";
import { villageHutsForHomes } from "../villageLayout";
import { Age1Clip, clipInfo } from "./clips";
import { DEER_FOOD, SHEEP_FOOD } from "../../../sim/world/herds";
import { SiteKind } from "../../../sim/world/session";
import { isHerdSite } from "../../../sim/world/siteDisplay";

interface Point { x:number; z:number }
interface Exclusion extends Point { r:number }

/** Keep visual motion out of huts, buildings, water and solid timber. */
export class Pasture {
  private readonly exclusion = new LocalCandidates<Exclusion>();
  private lodges: Point[] = [];
  private view?:TerrainMapView;
  private buildings: string | undefined;

  setTerrain(view: TerrainMapView) {
    this.view = view;
    this.buildings = undefined;
  }

  update(snapshot:RenderSnapshot,catalog:RenderCatalog): boolean {
    const key=snapshot.buildings.map(b=>[b.typeIndex,b.tileX,b.tileY].join("/")).join(",");
    if (key===this.buildings) return false;
    this.buildings=key;
    const buildings=snapshot.buildings.map(b=>{
      const id=catalog.buildingIdByTypeIndex[b.typeIndex]??catalog.buildings[b.typeIndex]?.id??"";
      const def=catalog.buildings.find(d=>d.id===id);
      return {id,tileX:b.tileX,tileY:b.tileY,footprintW:def?.footprintW??1,footprintH:def?.footprintH??1};
    });
    this.lodges=[];
    this.exclusion.clear();
    for (const b of buildings) {
      const x=b.tileX+b.footprintW/2,z=b.tileY+b.footprintH/2;
      if (b.id==="home_base") this.lodges.push({x,z});
      const r=Math.max(b.footprintW,b.footprintH)*.6+.53;
      this.exclusion.add({x,z,r},r);
    }
    for(const hut of villageHutsForHomes(buildings,this.view??null))
      this.exclusion.add({x:hut.tileX+1,z:hut.tileY+1,r:1.75},1.75);
    return true;
  }

  open(x:number,z:number) {
    const view=this.view;
    if (view) {
      if(x<.6||z<.6||x>=view.width-.6||z>=view.height-.6)return false;
      const tile=view.tiles[Math.floor(z)*view.width+Math.floor(x)];
      if(tile===TerrainId.Water||tile===TerrainId.Ford||tile===TerrainId.Forest)return false;
    }
    return !this.exclusion.at(x,z).some(b=>(b.x-x)**2+(b.z-z)**2<b.r*b.r);
  }

  clearPath(x: number, z: number, tx: number, tz: number): boolean {
    const n = Math.max(1, Math.ceil(Math.hypot(tx - x, tz - z) / .32));
    for (let i = 1; i <= n; i++) {
      if (!this.open(x + (tx - x) * i / n, z + (tz - z) * i / n)) return false;
    }
    return true;
  }

  wild(x: number, z: number): boolean {
    return this.open(x, z) && this.lodges.every(b => (b.x - x) ** 2 + (b.z - z) ** 2 > 18 ** 2);
  }

  locate(x:number,z:number,i:number,herd:readonly Point[]):Point|undefined {
    const home=this.lodges.find(b=>(b.x-x)**2+(b.z-z)**2<12);
    if(home){
      // A meadow on the side of the courtyard, clear of the main approach.
      const offset=[[-6.73,2.45],[-3.72,7.36],[-1.15,9.56],[-3.67,9.42]][i%4]!;
      x=home.x+offset[0]!;
      z=home.z+offset[1]!;
    }
    for(let n=0;n<=12;n++){
      const a=n*2.39996+i,r=.81*Math.sqrt(n);
      const tx=x+r*Math.sin(a),tz=z+r*Math.cos(a);
      if(this.open(tx,tz)&&!herd.some(b=>(b.x-tx)**2+(b.z-tz)**2<2.1)) return {x:tx,z:tz};
    }
    return;
  }
}

export interface WildlifeActor extends Point {
  /** Non-negative IDs are the actual tappable food site. */
  slot: number;
  kind: "sheep" | "deer" | "wolf" | "boar";
  homeX: number;
  homeZ: number;
  facing: number;
  phase: number;
  stride: number;
  patchX: number;
  patchZ: number;
  nextStep: number;
  alertUntil: number;
  watchX: number;
  watchZ: number;
  evadeAt: number;
  scale: number;
  fleeing: boolean;
  fall: number;
  clip: Age1Clip;
  drawnClip: Age1Clip;
  lastRow: number;
  fromRow: number;
  changedAt: number;
  seen: number;
}

const AMBIENT_CAP = 18;

function createActor(
  kind: WildlifeActor["kind"], slot: number, x: number, z: number, seed: number, dead: boolean, time: number,
): WildlifeActor {
  const size = kind === "deer" ? 1.12 : kind === "sheep" ? 1.24 : 1.04;
  // Ewes graze mostly broadside with an occasional front-on look. The
  // silhouette stays legible at the default three-quarter camera angle.
  const facing = kind === "sheep" ? (seed & 1 ? 2.3 : -.75) + ((seed >>> 5) % 137 - 68) / 100
    : ((seed >>> 4) % 628) / 100;
  return { kind, slot, x, z, homeX: x, homeZ: z,
    facing, phase: ((seed >>> 12) % 997) / 73,
    stride: (seed >>> 11) % 13 / 13, patchX: x, patchZ: z,
    nextStep: time + 1.1 + ((seed >>> 8) % 97) / 31,
    alertUntil: -Infinity, watchX: x, watchZ: z, evadeAt: -Infinity,
    scale: size * (.93 + ((seed >>> 17) % 15) / 100),
    fleeing: false, fall: dead ? 1 : -1, clip: Age1Clip.Gather, seen: -1,
    drawnClip: Age1Clip.Gather, lastRow: -1, fromRow: 0, changedAt: -Infinity };
}

/** Lift a muzzle from the last drawn grazing pose before looking up or
 * sprinting. Dead animals loaded from a save start at their resting pose. */
export function wildlifeBlend(actor: WildlifeActor, time: number, row: number): number {
  if (actor.lastRow >= 0 && actor.drawnClip !== actor.clip) {
    actor.fromRow = actor.lastRow;
    actor.changedAt = time;
  }
  actor.drawnClip = actor.clip;
  actor.lastRow = row;
  const duration = actor.clip === Age1Clip.Run ? .10 : actor.clip === Age1Clip.Death ? .17 : .28;
  const t = Math.min(1, Math.max(0, (time - actor.changedAt) / duration));
  return 1 - t * t * (3 - 2 * t);
}

function turn(actor: WildlifeActor, dx: number, dz: number, dt: number, speed: number): number {
  if (dx * dx + dz * dz < .0001) return 0;
  const delta = Math.atan2(dx, dz) - actor.facing;
  const remaining = Math.atan2(Math.sin(delta), Math.cos(delta));
  const rotation = Math.sign(remaining) * Math.min(speed * dt, Math.abs(remaining) * (1 - Math.exp(-speed * dt)));
  actor.facing += rotation;
  return remaining - rotation;
}

const bearings = [0, .61, -.61, 1.22, -1.22];

/** Ambient wildlife can choose a clear escape heading when their first
 * choice runs into a river or wall. A hunted deer always uses its sim tile. */
function escape(actor: WildlifeActor, pasture: Pasture, dx: number, dz: number): void {
  const away = Math.atan2(dx, dz);
  const preference = (actor.slot & 1) ? 1 : -1;
  for (const range of [2.45, 1.5, .76]) {
    for (const offset of bearings) {
      const bearing = away + preference * offset;
      const x = actor.homeX + range * Math.sin(bearing);
      const z = actor.homeZ + range * Math.cos(bearing);
      if (!pasture.clearPath(actor.x, actor.z, x, z)) continue;
      actor.patchX = x;
      actor.patchZ = z;
      return;
    }
  }
  actor.patchX = actor.x;
  actor.patchZ = actor.z;
}

// One stride (two diagonal contacts) in local model units. Feet advance on
// distance travelled, never on a global timer while the animal stands still.
const gait = {
  sheep: { walk: .56, run: .93, radius: .26, pace: .49, pause: 4.1 },
  deer:  { walk: .97, run: 1.77, radius: .32, pace: .76, pause: 5.2 },
  boar:  { walk: .81, run: 2.16, radius: .83, pace: .59, pause: 3.8 },
  wolf:  { walk: .78, run: 1.49, radius: 1.53, pace: .89, pause: 2.8 },
};

export function wildlifePhase(actor: WildlifeActor, time: number): number {
  if (actor.fall >= 0) return actor.fall;
  if (actor.clip === Age1Clip.Walk || actor.clip === Age1Clip.Run) return actor.stride;
  const speed = actor.clip === Age1Clip.Gather ? .48 - .078 * Math.sin(actor.phase) : .74;
  return ((actor.phase + time * speed) / clipInfo(actor.clip).durationSec) % 1;
}

const ambientRadius=3.8, alertMargin=.35;

/** The animal's site is authoritative. Sub-tile grazing and the visible
 * stride between a deer's old and new tile are purely presentation. */
function animate(
  actor: WildlifeActor, pasture: Pasture, threats: Iterable<Point>, time: number, dt: number,
): void {
  if (actor.fall >= 0) {
    actor.fall = Math.min(1, actor.fall + dt / clipInfo(Age1Clip.Death).durationSec);
    actor.clip = Age1Clip.Death;
    return;
  }
  const game = actor.slot >= 0;
  const animal = gait[actor.kind];
  const radius = (actor.kind === "sheep" ? 1.52 : game ? 3.2 : ambientRadius) + (actor.alertUntil > time ? alertMargin : 0);
  let nearest = radius * radius, awayX = 0, awayZ = 0, alert = false;
  if (!actor.fleeing) {
    for (const other of threats) {
      const dx = actor.homeX - other.x, dz = actor.homeZ - other.z;
      const d = dx * dx + dz * dz;
      if (d >= nearest) continue;
      nearest = d;
      awayX = dx;
      awayZ = dz;
      alert = true;
    }
  }

  if (alert) {
    // A sheep looks up. A deer takes one nervous step. Only the authoritative
    // change of site triggers the full sprint and pursuit.
    const d = Math.max(.001, Math.sqrt(nearest));
    if (game) {
      const range = actor.kind === "sheep" ? .105 : .35;
      actor.patchX = actor.homeX + awayX * range / d;
      actor.patchZ = actor.homeZ + awayZ * range / d;
    } else if (time >= actor.evadeAt) {
      escape(actor, pasture, awayX, awayZ);
      actor.evadeAt = time + .31;
    }
    // Hold a raised head after the last hoofbeat. A hunter crossing the
    // edge of the alert radius shouldn't trigger a rapid idle/graze switch.
    actor.watchX = actor.homeX - awayX;
    actor.watchZ = actor.homeZ - awayZ;
    actor.alertUntil = time + (actor.kind === "sheep" ? .76 : 1.35);
    actor.nextStep = time + 1.7;
  } else if (!actor.fleeing && time >= actor.nextStep) {
    // Visit one patch at a time. Moving continuously toward a tiny orbit
    // either pins the animal in place or chatters between walk and graze.
    const bearing = 2.4 * Math.floor((actor.nextStep + actor.phase) / animal.pause);
    actor.patchX = actor.homeX + Math.sin(bearing) * animal.radius;
    actor.patchZ = actor.homeZ + Math.cos(bearing) * animal.radius;
    actor.nextStep = time + animal.pause + .44 * Math.sin(bearing);
    if (!game && !pasture.clearPath(actor.x, actor.z, actor.patchX, actor.patchZ)) {
      actor.patchX = actor.homeX;
      actor.patchZ = actor.homeZ;
    }
  }
  if (!actor.fleeing && !pasture.open(actor.patchX, actor.patchZ)) {
    actor.patchX = actor.homeX;
    actor.patchZ = actor.homeZ;
  }

  const dx = actor.patchX - actor.x, dz = actor.patchZ - actor.z;
  const distance = Math.hypot(dx, dz);
  const watching = time < actor.alertUntil;
  const run = actor.fleeing || (watching && !game);
  const speed = actor.fleeing ? 4.65 : watching ? (game ? .97 : 3.18) : animal.pace;
  let moving = distance > (run ? .025 : watching ? .095 : .035);
  if (moving && dt > 0) {
    // At a grazing pace turn toward the new patch before taking the
    // first step. Avoid the sideways glide from a sudden change in heading.
    const delta = turn(actor, dx, dz, dt, run ? 18 : 8);
    const step = Math.min(distance, speed * dt * (run ? 1 : Math.max(.06, Math.cos(delta))));
    const nx = actor.x + dx * step / distance, nz = actor.z + dz * step / distance;
    if (actor.fleeing || pasture.open(nx, nz)) {
      actor.x = nx;
      actor.z = nz;
      actor.stride = (actor.stride + step / (actor.scale * (run ? animal.run : animal.walk))) % 1;
    } else {
      actor.patchX = actor.x;
      actor.patchZ = actor.z;
      moving = false;
    }
  } else if (watching && !actor.fleeing) {
    turn(actor, actor.watchX - actor.x, actor.watchZ - actor.z, dt, 4.6);
  }
  if (actor.fleeing && distance < .09) actor.fleeing = false;
  const cycle = time + actor.phase * 3.4;
  const lookout = actor.kind === "deer" ? cycle % 8.6 < 2.7
    : actor.kind === "wolf" ? cycle % 9.4 > 2.3
    : actor.kind === "boar" ? cycle % 12.9 < 1.9
    : time > 1.5 && cycle % 13.7 < 1.58;
  actor.clip = moving ? (run ? Age1Clip.Run : Age1Clip.Walk)
    : watching || lookout ? Age1Clip.Idle : Age1Clip.Gather;
}

/** Never synthesize animals on top of berry patches or farms. Hold live
 * actors by resource slot so changes to other resources do not respawn
 * the herd or restart an animation. */
export class Herds {
  private readonly nearby = new LocalCandidates<Point>();
  private readonly actors = new Map<number, WildlifeActor>();
  private serial = 0;
  private previous = 0;
  private lastTick = -1;

  clear(): void {
    this.actors.clear();
    this.nearby.clear();
    this.serial = this.previous = 0;
    this.lastTick = -1;
  }

  update(snapshot: RenderSnapshot, pasture: Pasture, threats: ReadonlyMap<number, Point>, time: number) {
    const dt = Math.max(0, Math.min(.11, time - this.previous));
    this.previous = time;
    if (snapshot.tick < this.lastTick) this.actors.clear();
    this.lastTick = snapshot.tick;
    const seen = ++this.serial;
    // Use the widest possible alert radius. Insertion in Map order keeps
    // the original nearest-threat tie break even across cell boundaries.
    const indexed=threats.size>=96;
    this.nearby.clear();
    if (indexed) for (const p of threats.values()) this.nearby.add(p,ambientRadius+alertMargin);
    let ambient = 0;
    for (const site of snapshot.resources) {
      if (site.remaining <= 0) continue;
      const real = isHerdSite(site.siteKind);
      if (!real && (site.resourceIndex !== 2 || ambient >= AMBIENT_CAP)) continue;
      const seed = (Math.imul(site.tileX, 73856093) ^ Math.imul(site.tileY, 19349663) ^
        Math.imul(site.slot, 83492791)) >>> 0;
      const slot = real ? site.slot : -site.slot - 1;
      let x = site.tileX + .5, z = site.tileY + .5;
      if (!real) {
        if (seed % 13 !== 0) continue;
        x += ((seed >>> 4) % 7 - 3) * .63;
        z += ((seed >>> 9) % 7 - 3) * .63;
        if (!pasture.wild(x, z)) continue;
        ambient++;
      }
      const kind = real ? (site.siteKind === SiteKind.Sheep ? "sheep" : "deer")
        : (seed & 1) === 0 ? "boar" : "wolf";
      const dead = real && site.remaining < (kind === "sheep" ? SHEEP_FOOD : DEER_FOOD);
      let actor = this.actors.get(slot);
      if (!actor || actor.kind !== kind || (!dead && actor.fall >= 0) ||
          (x - actor.homeX) ** 2 + (z - actor.homeZ) ** 2 > 16) {
        actor = createActor(kind, slot, x, z, seed, dead, time);
        this.actors.set(slot, actor);
      }
      if (x !== actor.homeX || z !== actor.homeZ) {
        actor.homeX = x;
        actor.homeZ = z;
        actor.fleeing = real;
        actor.alertUntil = -Infinity;
        actor.patchX = x;
        actor.patchZ = z;
        actor.nextStep = time + 2.4;
      }
      if (dead && actor.fall < 0) {
        // A tab may have skipped the last stride during a slow frame.
        // Settle at the real landing site instead of leaving meat behind.
        if (actor.fleeing) { actor.x = actor.homeX; actor.z = actor.homeZ; }
        actor.fall = 0;
      }
      actor.seen = seen;
      animate(actor, pasture, indexed ? this.nearby.at(x,z) : threats.values(), time, dt);
    }
    for (const [slot, actor] of this.actors) if (actor.seen !== seen) this.actors.delete(slot);
    return this.actors.values();
  }
}
