import { isHerdSite } from "../../../sim/world/siteDisplay";
import { SCALE } from "../../../sim/math/fixed";
import type { RenderCatalog, RenderSnapshot, SnapshotEntity, SnapshotResource } from "../../types";
import { Age1Clip, clipInfo } from "./clips";
import type { HearthFrames } from "./hearth";
import { ORDER_GATHER } from "./selectAnim";

export const SLING_RELEASE = 9 / 16; // First visibly empty pouch in the 17-sample throw.
// A brief pose crossfade preserves animation purpose while removing the
// hard shoulders/feet switch at a locomotion or work transition.
const TRANSITION = .145;

interface Pose {
  at: number;
  start: number;
  facing: number;
  clip: Age1Clip;
  phase: number;
  row: number;
  rowStart: number;
  from: number;
  weight: number;
}

export function isWork(clip: Age1Clip): boolean {
  return clip === Age1Clip.Chop || clip === Age1Clip.Mine || clip === Age1Clip.Build ||
    clip === Age1Clip.Gather || clip === Age1Clip.Water || clip === Age1Clip.Hunt;
}

export function settleWeight(elapsed: number): number {
  const t = Math.min(1, Math.max(0, elapsed / TRANSITION));
  return 1 - t * t * (3 - 2 * t);
}

/** Ease around the short side of the -π / +π seam. */
export function turnTowards(current: number, target: number, dt: number): number {
  const difference = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  // Shared human-scale turn response: immediately acknowledges a new native
  // heading, but doesn't whirl an entire rig through it in a single frame.
  const step = Math.min(8.5 * dt, Math.abs(difference) * -Math.expm1(-dt * 17));
  return current + Math.sign(difference) * step;
}

/**
 * Store one prior sampled row, not another animation texture. During the
 * transition the shader blends that pose into the moving destination clip.
 * A confirmed strike bypasses the blend so its contact is never softened.
 */
export class PoseBlend {
  private readonly slots = new Map<number, Pose>();

  get(slot: number): Pose | undefined {
    return this.slots.get(slot);
  }

  clear(): void { this.slots.clear(); }

  forget(slot: number): void {
    this.slots.delete(slot);
  }

  sample(slot: number, now: number, clip: Age1Clip, phase: number | undefined, facing: number, frames: Pick<HearthFrames, "clips">, rowStart?: number): Pose {
    const old = this.slots.get(slot);
    if (old && old.at === now) return old;
    const valid = old && old.at < now && now - old.at < .35;
    const changed = !valid || old.clip !== clip;
    const start = changed ? now : old.start;
    const impact = (clip === Age1Clip.AttackMelee && phase === .5) ||
      (clip === Age1Clip.AttackThrow && phase === SLING_RELEASE);
    const info = clipInfo(clip);
    if (phase === undefined) {
      // Always start a job at its first pose. Small, deterministic differences
      // in cycle duration keep a group of workers from chopping in unison.
      const speed = 1 + .055 * Math.sin(slot * 2.4);
      const cycle = clip === Age1Clip.Idle
        ? now * speed / 3.72 + (slot * .618034 % 1) : (now - start) * speed / info.durationSec;
      phase = info.loop ? cycle % 1 : Math.min(1, cycle);
    }
    const range = frames.clips[clip]!;
    rowStart ??= range.start;
    const row = rowStart + phase * (range.frames - 1);
    // An interrupted crossfade may still be mostly the previous source
    // pose. Restart from its dominant visible row, rather than snapping to
    // the scarcely visible destination. This uses the existing two-sample
    // shader path (no extra texture fetch or pose state).
    const from = !valid || impact ? -1 : changed ?
      (old.from >= 0 && old.weight > .5 ? old.from : old.row) : old.from;
    const pose: Pose = {
      at: now, start, clip, phase, row, rowStart, from,
      facing: !valid || impact ? facing : turnTowards(old.facing, facing, now - old.at),
      weight: from < 0 ? 0 : settleWeight(now - start),
    };
    this.slots.set(slot, pose);
    return pose;
  }
}

const WORK_RANGE = 2.25;
const CELL = 5;

/** Once several workers need a target, index the visible sites for this
 * frame. A worker can reach at most four cells. The linked lists and the
 * short list of candidate indices are reused on subsequent frames. */
export class WorkSites {
  private readonly heads = new Map<number, number>();
  private next = new Int32Array(0);
  private readonly candidates: number[] = [];
  private queries = 0;
  private beginRows:readonly SnapshotResource[]|undefined;
  private indexedRows:readonly SnapshotResource[]|undefined;

  /** Native visible resource arrays are immutable during subframes.
   * Standalone callers and playback reset retain the old invalidation. */
  begin(rows?:readonly SnapshotResource[]): void {
    this.queries=0;this.beginRows=rows;
    if(rows===undefined)this.indexedRows=undefined;
  }

  near(sites: readonly SnapshotResource[], x: number, z: number): readonly number[] | undefined {
    if (sites.length < 64 || ++this.queries < 5) return;
    if (this.queries === 5 && !(sites===this.beginRows&&sites===this.indexedRows)) {
      this.heads.clear();
      if (this.next.length < sites.length) this.next = new Int32Array(sites.length * 2);
      for (let i=sites.length-1; i>=0; --i) {
        const site = sites[i]!;
        if (site.remaining <= 0) continue;
        const key = Math.floor((site.tileX+.5)/CELL) * 65536 + Math.floor((site.tileY+.5)/CELL);
        this.next[i] = this.heads.get(key) ?? -1;
        this.heads.set(key, i);
      }
      this.indexedRows=sites===this.beginRows?sites:undefined;
    }
    const hits = this.candidates;
    hits.length = 0;
    const right = Math.floor((x+WORK_RANGE)/CELL), top = Math.floor((z+WORK_RANGE)/CELL);
    for (let ix = Math.floor((x-WORK_RANGE)/CELL); ix<=right; ix++) {
      for (let iz = Math.floor((z-WORK_RANGE)/CELL); iz<=top; iz++) {
        const first = this.heads.get(ix * 65536 + iz) ?? -1;
        for (let i=first; i>=0; i=this.next[i]!) hits.push(i);
      }
    }
    return hits;
  }
}

/** Use native heading for assigned construction/repair and gather work. For
 * unassigned work poses, retain the matching visible site fallback. */
export function workDirection(snapshot: RenderSnapshot, _catalog: RenderCatalog, e: SnapshotEntity, clip: Age1Clip,
  index?: WorkSites): number | undefined {
  // Native production faces the actual wall, and gather faces the actual
  // assigned site on arrival. The nearest matching visible object may be
  // a different job (even behind the worker), or a multi-tile footprint.
  if (clip === Age1Clip.Build || e.orderType === ORDER_GATHER) return e.facing / SCALE;
  const x = e.posX / SCALE, z = e.posY / SCALE;
  let best = WORK_RANGE ** 2, heading: number | undefined;
  const sites = snapshot.resources;
  const hits = index?.near(sites,x,z);
  const count = hits?.length ?? sites.length;
  let winner = -1;
  for (let n=0; n<count; n++) {
    const i = hits ? hits[n]! : n;
    const site = sites[i]!;
    if (site.resourceIndex !== e.carryResource || site.remaining <= 0) continue;
    if (clip === Age1Clip.Hunt && !isHerdSite(site.siteKind)) continue;
    if (clip === Age1Clip.Gather && isHerdSite(site.siteKind)) continue;
    const dx = site.tileX + .5 - x, dz = site.tileY + .5 - z;
    const sq = dx * dx + dz * dz;
    // Preserve snapshot order on ties, even across a cell boundary.
    if (sq > .01 && (sq < best || (sq === best && i < winner))) {
      best = sq;
      winner = i;
    }
  }
  if (winner >= 0) {
    const target = sites[winner]!;
    heading = Math.atan2(target.tileY+.5-z, target.tileX+.5-x);
  }
  return heading;
}

const PATIENTS = new Set(["clubman", "civilian", "rock_slinger", "hero_a1", "trail_scout", "hearth_shaman"]);

export function shamanRange(civId: string | undefined): number {
  return civId === "civ_solari" || civId === "civ_kemet" ? 7.5 : 6;
}

function supportMaskFor(snapshot:RenderSnapshot,owner:number):number {
  return snapshot.friendlySupportMasks?.[owner] ?? (1<<owner);
}

/** Mirror the simulation's nearest-patient rule on the visible snapshot.
 * Use fixed-point positions so that a patient at the range limit is included.
 * Resolve ties by slot even if an interpolated snapshot was reordered. */
export function healingDirection(snapshot: RenderSnapshot, catalog: RenderCatalog, e: SnapshotEntity,
  reach = 6, claimed?: Set<number>, candidates = snapshot.entities): number | undefined {
  let best = (reach * SCALE) ** 2;
  let patient: SnapshotEntity | undefined;
  const friendly=supportMaskFor(snapshot,e.owner);
  for (const ally of candidates) {
    if (ally.slot === e.slot || !(friendly&(1<<ally.owner)) || ally.hp >= ally.hpMax || ally.hp <= 0) continue;
    if (claimed?.has(ally.slot)) continue;
    const dx = ally.posX - e.posX, dz = ally.posY - e.posY;
    const sq = dx * dx + dz * dz;
    if (sq > best || (sq === best && patient && ally.slot > patient.slot)) continue;
    const id = catalog.unitIdByTypeIndex[ally.typeIndex];
    if (!id || !PATIENTS.has(id)) continue;
    best = sq;
    patient = ally;
  }
  if (!patient) return;
  claimed?.add(patient.slot);
  return Math.atan2(patient.posY - e.posY, patient.posX - e.posX);
}

/** Moving or off-camera healers still reserve patients. Only stationary
 * healers play the tending animation. No additional hit points are inferred. */
export class HearthTriage {
  private readonly healers: SnapshotEntity[] = [];
  private readonly wounded: SnapshotEntity[] = [];
  private readonly claimed = new Set<number>();
  private readonly headings = new Map<number, number>();
  private readonly patientCells = new Map<number, SnapshotEntity[]>();
  private readonly nearPatients: SnapshotEntity[] = [];
  private readonly patientOrder = new Map<SnapshotEntity, number>();

  clear(): void {
    this.healers.length = this.wounded.length = 0;
    this.claimed.clear();
    this.headings.clear();
    this.patientCells.clear();
    this.nearPatients.length = 0;
    this.patientOrder.clear();
  }

  prepare(snapshot: RenderSnapshot, catalog: RenderCatalog, civilizations: readonly (string | undefined)[],
    actors:readonly SnapshotEntity[]=snapshot.entities): void {
    this.clear();
    for (const e of actors) {
      if (e.hp <= 0) continue;
      if (e.hp < e.hpMax) this.wounded.push(e);
      if (catalog.unitIdByTypeIndex[e.typeIndex] === "hearth_shaman") this.healers.push(e);
    }
    if (!this.healers.length || !this.wounded.length) return;
    this.healers.sort((a, b) => a.slot - b.slot);
    // Dense armies can have hundreds of healers and thousands of casualties.
    // Buckets only limit candidates; the existing nearest-patient/slot order
    // and claimed patient rule still decide every heading.
    const indexed = this.healers.length >= 8 && this.wounded.length >= 64 &&
      this.healers.length * this.wounded.length >= 20000;
    const cell = 8 * SCALE;
    const key = (owner:number, x:number, y:number) => owner * 4294967296 + (x + 32768) * 65536 + (y + 32768);
    let ordered = true;
    if (indexed) {
      for (let i=1; i<this.wounded.length; ++i) {
        if (!(this.wounded[i]!.slot > this.wounded[i-1]!.slot)) { ordered=false; break; }
      }
      for (let i=0; i<this.wounded.length; ++i) {
        const patient=this.wounded[i]!;
        if (!PATIENTS.has(catalog.unitIdByTypeIndex[patient.typeIndex] ?? "")) continue;
        if (!ordered) this.patientOrder.set(patient,i);
        const k=key(patient.owner,Math.floor(patient.posX/cell),Math.floor(patient.posY/cell));
        const bucket=this.patientCells.get(k);
        if (bucket) bucket.push(patient);
        else this.patientCells.set(k,[patient]);
      }
    }
    for (const e of this.healers) {
      const reach=shamanRange(civilizations[e.owner]);
      let candidates=this.wounded;
      if (indexed) {
        candidates=this.nearPatients;
        candidates.length=0;
        const x0=Math.floor((e.posX-reach*SCALE)/cell), x1=Math.floor((e.posX+reach*SCALE)/cell);
        const y0=Math.floor((e.posY-reach*SCALE)/cell), y1=Math.floor((e.posY+reach*SCALE)/cell);
        // Preserve the exact owner-indexed spatial pruning, but look in
        // every owner bucket actually allowed by this tick's native mask.
        for(let owner=0,mask=supportMaskFor(snapshot,e.owner)>>>0;mask;owner++,mask>>>=1){
          if(!(mask&1))continue;
          for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++) {
            const bucket=this.patientCells.get(key(owner,x,y));
            if(bucket)for(const patient of bucket)candidates.push(patient);
          }
        }
        // Real snapshots have unique slots. Stable source row order also
        // preserves legacy semantics for hand-built frames with repeated IDs.
        if (!ordered) candidates.sort((a,b)=>this.patientOrder.get(a)!-this.patientOrder.get(b)!);
      }
      const heading = healingDirection(snapshot, catalog, e, reach, this.claimed, candidates);
      if (heading !== undefined) this.headings.set(e.slot, heading);
    }
  }

  direction(slot: number): number | undefined {
    return this.headings.get(slot);
  }
}
