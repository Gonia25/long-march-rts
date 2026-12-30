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
  private exclusion: Exclusion[] = [];
  private lodges: Point[] = [];
  private view?:TerrainMapView;
  private buildings = "";

  setTerrain(view: TerrainMapView) {
    this.view = view;
    this.buildings = "";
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
    this.exclusion=buildings.map(b=>{
      const x=b.tileX+b.footprintW/2,z=b.tileY+b.footprintH/2;
      if (b.id==="home_base") this.lodges.push({x,z});
      return {x,z,r:Math.max(b.footprintW,b.footprintH)*.6+.53};
    });
    for(const hut of villageHutsForHomes(buildings,this.view??null))
      this.exclusion.push({x:hut.tileX+1,z:hut.tileY+1,r:1.75});
    return true;
  }

  open(x:number,z:number) {
    const view=this.view;
    if (view) {
      if(x<.6||z<.6||x>=view.width-.6||z>=view.height-.6)return false;
      const tile=view.tiles[Math.floor(z)*view.width+Math.floor(x)];
      if(tile===TerrainId.Water||tile===TerrainId.Ford||tile===TerrainId.Forest)return false;
    }
    return !this.exclusion.some(b=>(b.x-x)**2+(b.z-z)**2<b.r*b.r);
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
  kind: WildlifeActor["kind"], slot: number, x: number, z: number, seed: number, dead: boolean,
): WildlifeActor {
  const size = kind === "deer" ? 1.12 : kind === "sheep" ? 1.24 : 1.04;
  // Ewes graze mostly broadside with an occasional front-on look. The
  // silhouette stays legible at the default three-quarter camera angle.
  const facing = kind === "sheep" ? (seed & 1 ? 2.3 : -.75) + ((seed >>> 5) % 137 - 68) / 100
    : ((seed >>> 4) % 628) / 100;
  return { kind, slot, x, z, homeX: x, homeZ: z,
    facing, phase: ((seed >>> 12) % 997) / 73,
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

function turn(actor: WildlifeActor, dx: number, dz: number, dt: number): void {
  const delta = Math.atan2(dx, dz) - actor.facing;
  actor.facing += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-13 * dt));
}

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
  let x = actor.homeX, z = actor.homeZ;
  const phase = actor.phase + time;
  const game = actor.slot >= 0;
  let speed = .58;
  let run = actor.fleeing;
  let alert = false;
  if (actor.fleeing) {
    // Chase a moved resource, never the gatherer. This also keeps clicks
    // valid during the flight and lets hunters catch up on a slow device.
    speed = 4.65;
  } else {
    const radius = actor.kind === "sheep" ? 1.52 : game ? 3.2 : 3.8;
    let nearest = radius * radius, awayX = 0, awayZ = 0;
    for (const other of threats) {
      const dx = x - other.x, dz = z - other.z;
      const d = dx * dx + dz * dz;
      if (d >= nearest) continue;
      nearest = d;
      awayX = dx;
      awayZ = dz;
      alert = true;
    }
    if (alert) {
      const d = Math.max(.001, Math.sqrt(nearest));
      const range = game ? (actor.kind === "sheep" ? .19 : .38) : 2.45;
      x += awayX * range / d;
      z += awayZ * range / d;
      speed = game ? .97 : 3.18;
      run = !game;
    } else {
      const r = game ? .14 : .49;
      x += r * Math.cos(phase * .49);
      z += r * Math.sin(phase * .61);
    }
    if (!pasture.open(x, z)) { x = actor.homeX; z = actor.homeZ; }
  }
  const dx = x - actor.x, dz = z - actor.z;
  const distance = Math.hypot(dx, dz);
  const moving = distance > (run ? .025 : game ? .18 : .23);
  if (moving && dt > 0) {
    const ratio = Math.min(distance, speed * dt) / distance;
    const nx = actor.x + dx * ratio, nz = actor.z + dz * ratio;
    if (actor.fleeing || pasture.open(nx, nz)) {
      actor.x = nx;
      actor.z = nz;
      if (run || alert || !game) turn(actor, dx, dz, dt);
    }
  }
  if (actor.fleeing && distance < .09) actor.fleeing = false;
  const lookout = actor.kind === "deer" && (time + actor.phase * 3.4) % 8.6 < 2.7;
  actor.clip = moving ? (run ? Age1Clip.Run : Age1Clip.Walk)
    : alert || lookout || actor.kind === "wolf" || actor.kind === "boar" ? Age1Clip.Idle : Age1Clip.Gather;
}

/** Never synthesize animals on top of berry patches or farms. Hold live
 * actors by resource slot so changes to other resources do not respawn
 * the herd or restart an animation. */
export class Herds {
  private readonly actors = new Map<number, WildlifeActor>();
  private serial = 0;
  private previous = 0;
  private lastTick = -1;

  update(snapshot: RenderSnapshot, pasture: Pasture, threats: ReadonlyMap<number, Point>, time: number) {
    const dt = Math.max(0, Math.min(.11, time - this.previous));
    this.previous = time;
    if (snapshot.tick < this.lastTick) this.actors.clear();
    this.lastTick = snapshot.tick;
    const seen = ++this.serial;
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
        actor = createActor(kind, slot, x, z, seed, dead);
        this.actors.set(slot, actor);
      }
      if (x !== actor.homeX || z !== actor.homeZ) {
        actor.homeX = x;
        actor.homeZ = z;
        actor.fleeing = real;
      }
      if (dead && actor.fall < 0) {
        // A tab may have skipped the last stride during a slow frame.
        // Settle at the real landing site instead of leaving meat behind.
        if (actor.fleeing) { actor.x = actor.homeX; actor.z = actor.homeZ; }
        actor.fall = 0;
      }
      actor.seen = seen;
      animate(actor, pasture, threats.values(), time, dt);
    }
    for (const [slot, actor] of this.actors) if (actor.seen !== seen) this.actors.delete(slot);
    return this.actors.values();
  }
}
