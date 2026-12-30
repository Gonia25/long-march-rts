/**
 * Age 1 battlefield VFX: fire/smoke, walk dust, projectiles, hit puffs, death fade,
 * construction scaffolds, team-color selection rings, health bars, and order markers.
 * Reads render snapshots and client selection; never mutates simulation state.
 */

import * as THREE from "three";
import { SCALE } from "../../sim/math/fixed";
import { teamColorRgb } from "../teamColors";
import type { RenderCatalog, RenderSnapshot, SnapshotEntity } from "../types";
import {
  buildingCenter,
  detectDeaths,
  detectHits,
  detectSlingShots,
  slingOrigin,
  detectWalkDust,
  entityTile,
  isConstructing,
  projectileArc,
} from "./detect";
import { Age1Clip } from "../age1/units/clips";
import { ParticlePool } from "./particles";
import { isAge1RenderedUnit } from "../age1/units/meshes";
import { age1IdleSpread } from "../age1/units/spread";

const MAX_RINGS = 512;
const MAX_BARS = 512;
const MAX_MARKERS = 24;
const MAX_SCAFFOLD = 256;
const MAX_SHOTS = 64;
const MAX_GHOSTS = 48;

export interface VfxSelection {
  units: readonly number[];
  buildings: readonly number[];
}

export interface OrderMarker {
  x: number;
  z: number;
  kind: "move" | "attack";
}

interface Shot {
  alive: boolean;
  t: number;
  duration: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  stone: boolean;
  sling: boolean;
  releaseSlot: number | undefined;
}

interface Ghost {
  alive: boolean;
  x: number;
  z: number;
  life: number;
  r: number;
  g: number;
  b: number;
}

function ringGeometry(): THREE.BufferGeometry {
  const geo = new THREE.RingGeometry(0.42, 0.58, 24);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export class VfxLayer {
  readonly group = new THREE.Group();
  private readonly particles: ParticlePool;
  private readonly rings: THREE.InstancedMesh;
  private readonly bars: THREE.InstancedMesh;
  private readonly barFill: THREE.InstancedMesh;
  private readonly markers: THREE.InstancedMesh;
  private readonly scaffold: THREE.InstancedMesh;
  private readonly shots: THREE.InstancedMesh;
  private readonly ghosts: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private prev: RenderSnapshot | null = null;
  private previousTick: RenderSnapshot | null = null;
  private readonly strides = new Map<number, number>();
  private selection: VfxSelection = { units: [], buildings: [] };
  private pendingMarkers: OrderMarker[] = [];
  private liveMarkers: Array<OrderMarker & { life: number }> = [];
  private readonly shotPool: Shot[];
  private readonly ghostPool: Ghost[];
  private fireAcc = 0;
  private catalog: RenderCatalog | null = null;
  private unitRanges: number[] = [];
  private readonly lowQuality: boolean;
  private slingerIndex = -1;

  constructor(qualityLow: boolean) {
    this.lowQuality = qualityLow;
    this.particles = new ParticlePool(qualityLow ? 384 : 1024);
    this.group.add(this.particles.mesh);

    this.rings = new THREE.InstancedMesh(
      ringGeometry(),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide }),
      MAX_RINGS,
    );
    this.rings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RINGS * 3), 3);
    this.rings.frustumCulled = false;
    this.rings.count = 0;
    this.rings.renderOrder = 2;

    const barGeo = new THREE.PlaneGeometry(0.9, 0.1);
    this.bars = new THREE.InstancedMesh(
      barGeo,
      new THREE.MeshBasicMaterial({ color: 0x1a120c, depthWrite: false, side: THREE.DoubleSide }),
      MAX_BARS,
    );
    this.barFill = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.86, 0.07),
      new THREE.MeshBasicMaterial({ color: 0xffffff, depthWrite: false, side: THREE.DoubleSide }),
      MAX_BARS,
    );
    this.barFill.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BARS * 3), 3);
    this.bars.frustumCulled = false;
    this.barFill.frustumCulled = false;
    this.bars.count = 0;
    this.barFill.count = 0;
    this.bars.renderOrder = 5;
    this.barFill.renderOrder = 6;

    this.markers = new THREE.InstancedMesh(
      ringGeometry(),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }),
      MAX_MARKERS,
    );
    this.markers.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_MARKERS * 3), 3);
    this.markers.frustumCulled = false;
    this.markers.count = 0;

    this.scaffold = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.08, 1.1, 0.08),
      new THREE.MeshLambertMaterial({ color: 0x8a5a32 }),
      MAX_SCAFFOLD,
    );
    this.scaffold.frustumCulled = false;
    this.scaffold.count = 0;

    this.shots = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.12, 6, 5),
      new THREE.MeshLambertMaterial({ color: 0xcbb998, flatShading: true }),
      MAX_SHOTS,
    );
    this.shots.frustumCulled = false;
    this.shots.count = 0;

    this.ghosts = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.22, 0.28, 0.7, 6),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }),
      MAX_GHOSTS,
    );
    this.ghosts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_GHOSTS * 3), 3);
    this.ghosts.frustumCulled = false;
    this.ghosts.count = 0;

    this.group.add(this.rings, this.bars, this.barFill, this.markers, this.scaffold, this.shots, this.ghosts);

    this.shotPool = Array.from({ length: MAX_SHOTS }, () => ({
      alive: false,
      t: 0,
      duration: 0.45,
      fromX: 0,
      fromZ: 0,
      toX: 0,
      toZ: 0,
      stone: false,
      sling: false,
      releaseSlot: undefined,
    }));
    this.ghostPool = Array.from({ length: MAX_GHOSTS }, () => ({
      alive: false,
      x: 0,
      z: 0,
      life: 0,
      r: 1,
      g: 1,
      b: 1,
    }));
  }

  setCatalog(catalog: RenderCatalog): void {
    this.catalog = catalog;
    this.slingerIndex = catalog.unitIdByTypeIndex.indexOf("rock_slinger");
  }

  setUnitRanges(ranges: readonly number[]): void {
    this.unitRanges = [...ranges];
  }

  setSelection(selection: VfxSelection): void {
    this.selection = selection;
  }

  pushMarker(marker: OrderMarker): void {
    this.pendingMarkers.push(marker);
  }

  ingest(snapshot: RenderSnapshot): void {
    const catalog = this.catalog;
    const ranges =
      this.unitRanges.length > 0
        ? this.unitRanges
        : catalog === null
          ? []
          : catalog.units.map((unit) => (/sling|bow|shaman|caller|galley/i.test(unit.id) ? 5.5 : 1));

    const tickChanged = this.prev === null || this.prev.tick !== snapshot.tick;
    if (tickChanged) {
      const slingTargets = new Set<number>();
      const offset = (e: SnapshotEntity) => age1IdleSpread(catalog?.unitIdByTypeIndex[e.typeIndex] ?? "",
        e.slot, e.orderType ?? 0, e.animBits ?? 0);
      for (const shot of detectSlingShots(this.previousTick, snapshot, this.slingerIndex)) {
        const shift = offset(shot.from);
        const destination = shot.victim ? offset(shot.victim) : undefined;
        const origin = slingOrigin(shot.from.posX / SCALE + shift.dx,
          shot.from.posY / SCALE + shift.dz, shot.from.facing / SCALE);
        this.spawnShot(origin.x, origin.z, shot.x + (destination?.dx ?? 0), shot.z + (destination?.dz ?? 0), true, shot.from.slot);
        if (shot.victim) slingTargets.add(shot.victim.slot);
      }
      for (const hit of detectHits(this.previousTick, snapshot, ranges)) {
        if (slingTargets.has(hit.target.slot)) continue;
        const shift = offset(hit.target);
        const x = hit.x + shift.dx, z = hit.z + shift.dz;
        this.particles.spawn("spark", x, 0.7, z, this.lowQuality ? 2 : 4, 0.3);
        this.particles.spawn("blood", x, 0.55, z, this.lowQuality ? 1 : 2, 0.22);
        this.particles.spawn("dust", x, 0.1, z, 1, 0.35);
        // Keep the generic ranged fallback for later ages. A nearby shaman
        // or unfired sling is not evidence that a stone was launched.
        if (hit.ranged && hit.sourceType !== this.slingerIndex &&
          catalog?.unitIdByTypeIndex[hit.sourceType] !== "hearth_shaman") this.spawnShot(hit.fromX, hit.fromZ, x, z, true);
      }
      for (const death of detectDeaths(this.prev, snapshot)) {
        this.particles.spawn("dust", death.x, 0.15, death.z, 3, 0.45);
        this.particles.spawn("blood", death.x, 0.4, death.z, 2, 0.3);
        // The animated unit layer already plays death and fades the body.
        const id = catalog?.unitIdByTypeIndex[death.typeIndex] ?? catalog?.units[death.typeIndex]?.id;
        if (!id || !isAge1RenderedUnit(id)) this.spawnGhost(death.x, death.z, death.owner);
      }
      // Compare worker poses only, never the interpolated subframes between them.
      const dust = detectWalkDust(this.previousTick, snapshot, this.strides, this.lowQuality ? 1.55 : 0.775);
      for (const step of dust) this.particles.spawn("dust", step.x, 0.11, step.z, 1, 0.12);
      this.previousTick = snapshot;
    }

    this.prev = snapshot;
    this.rebuildOverlays(snapshot);
  }

  update(dtMs: number, camera: THREE.Camera): void {
    const dt = dtMs / 1000;
    this.fireAcc += dt;
    const snap = this.prev;
    if (snap !== null && this.fireAcc >= (this.lowQuality ? 0.12 : 0.06)) {
      this.fireAcc = 0;
      this.emitAmbient(snap);
    }
    this.stepShots(dt);
    this.particles.step(dt);
    this.stepGhosts(dt);
    this.stepMarkers(dt);
    this.faceBars(camera);
  }

  dispose(): void {
    this.particles.dispose();
    for (const mesh of [this.rings, this.bars, this.barFill, this.markers, this.scaffold, this.shots, this.ghosts]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  }

  liveParticleCount(): number {
    return this.particles.liveCount();
  }

  private emitAmbient(snapshot: RenderSnapshot): void {
    const catalog = this.catalog;
    for (const building of snapshot.buildings) {
      const id = catalog?.buildingIdByTypeIndex[building.typeIndex] ?? catalog?.buildings[building.typeIndex]?.id;
      const def = catalog?.buildings.find((b) => b.id === id);
      const pose = buildingCenter(building, def?.footprintW ?? 2, def?.footprintH ?? 2);
      if (id === "home_base") {
        this.particles.spawn("fire", pose.x, 0.85, pose.z, this.lowQuality ? 4 : 7, 0.32);
        this.particles.spawn("ember", pose.x, 1.05, pose.z, 2, 0.18);
        this.particles.spawn("smoke", pose.x, 1.7, pose.z, this.lowQuality ? 2 : 4, 0.24);
      }
      const ratio = building.hpMax <= 0 ? 1 : building.hp / building.hpMax;
      if (ratio < 0.45) {
        this.particles.spawn("fire", pose.x, 0.8, pose.z, 2, 0.5);
        this.particles.spawn("smoke", pose.x, 1.4, pose.z, 2, 0.35);
      }
      if (isConstructing(building)) {
        this.particles.spawn("dust", pose.x, 0.2, pose.z, 2, 0.7);
      }
    }
  }

  private rebuildOverlays(snapshot: RenderSnapshot): void {
    const selectedUnits = new Set(this.selection.units);
    const selectedBuildings = new Set(this.selection.buildings);
    let ringN = 0;
    let barN = 0;
    const catalog = this.catalog;

    for (const entity of snapshot.entities) {
      const pose = entityTile(entity);
      const unitId = catalog?.unitIdByTypeIndex[entity.typeIndex] ?? catalog?.units[entity.typeIndex]?.id ?? "";
      const spread = age1IdleSpread(unitId, entity.slot, entity.orderType ?? 0, entity.animBits ?? 0);
      const selected = selectedUnits.has(entity.slot);
      if (selected && ringN < MAX_RINGS) {
        this.dummy.position.set(pose.x + spread.dx, 0.04, pose.z + spread.dz);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        this.rings.setMatrixAt(ringN, this.dummy.matrix);
        const rgb = teamColorRgb(entity.owner);
        this.color.setRGB(rgb.r, rgb.g, rgb.b);
        this.rings.setColorAt(ringN, this.color);
        ringN += 1;
      }
      if ((selected || entity.hp < entity.hpMax) && barN < MAX_BARS) {
        const height = unitId === "spiked_ram_cart" ? 1.5 : isAge1RenderedUnit(unitId) ? 1.96 : 1.15;
        this.writeBar(barN, pose.x + spread.dx, height, pose.z + spread.dz, entity.hp, entity.hpMax);
        barN += 1;
      }
    }

    let scaffoldN = 0;
    for (const building of snapshot.buildings) {
      const id = catalog?.buildingIdByTypeIndex[building.typeIndex] ?? catalog?.buildings[building.typeIndex]?.id;
      const def = catalog?.buildings.find((b) => b.id === id);
      const fw = def?.footprintW ?? 2;
      const fh = def?.footprintH ?? 2;
      const pose = buildingCenter(building, fw, fh);
      const selected = selectedBuildings.has(building.slot);
      if (selected && ringN < MAX_RINGS) {
        this.dummy.position.set(pose.x, 0.05, pose.z);
        this.dummy.scale.set(Math.max(fw, fh) * 0.85, 1, Math.max(fw, fh) * 0.85);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.rings.setMatrixAt(ringN, this.dummy.matrix);
        const rgb = teamColorRgb(building.owner);
        this.color.setRGB(rgb.r, rgb.g, rgb.b);
        this.rings.setColorAt(ringN, this.color);
        ringN += 1;
      }
      if ((selected || building.hp < building.hpMax) && barN < MAX_BARS) {
        this.writeBar(barN, pose.x, 1.8, pose.z, building.hp, building.hpMax);
        barN += 1;
      }
      if (isConstructing(building) && scaffoldN + 4 <= MAX_SCAFFOLD) {
        const posts = [
          [building.tileX + 0.15, building.tileY + 0.15],
          [building.tileX + fw - 0.15, building.tileY + 0.15],
          [building.tileX + 0.15, building.tileY + fh - 0.15],
          [building.tileX + fw - 0.15, building.tileY + fh - 0.15],
        ] as const;
        const rise = 0.35 + 0.65 * Math.min(1, building.buildProgress / SCALE);
        for (const post of posts) {
          this.dummy.position.set(post[0], rise * 0.55, post[1]);
          this.dummy.scale.set(1, rise, 1);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.updateMatrix();
          this.scaffold.setMatrixAt(scaffoldN, this.dummy.matrix);
          scaffoldN += 1;
        }
      }
    }

    this.rings.count = ringN;
    this.rings.visible = ringN > 0;
    this.rings.instanceMatrix.needsUpdate = true;
    if (this.rings.instanceColor !== null) this.rings.instanceColor.needsUpdate = true;
    this.bars.count = barN;
    this.barFill.count = barN;
    this.bars.visible = barN > 0;
    this.barFill.visible = barN > 0;
    this.bars.instanceMatrix.needsUpdate = true;
    this.barFill.instanceMatrix.needsUpdate = true;
    if (this.barFill.instanceColor !== null) this.barFill.instanceColor.needsUpdate = true;
    this.scaffold.count = scaffoldN;
    this.scaffold.visible = scaffoldN > 0;
    this.scaffold.instanceMatrix.needsUpdate = true;
  }

  private writeBar(index: number, x: number, y: number, z: number, hp: number, hpMax: number): void {
    const ratio = hpMax <= 0 ? 0 : Math.max(0, Math.min(1, hp / hpMax));
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    this.bars.setMatrixAt(index, this.dummy.matrix);
    this.dummy.position.set(x - 0.43 * (1 - ratio), y, z + 0.01);
    this.dummy.scale.set(Math.max(0.04, ratio), 1, 1);
    this.dummy.updateMatrix();
    this.barFill.setMatrixAt(index, this.dummy.matrix);
    if (ratio > 0.55) this.color.setRGB(0.35, 0.78, 0.32);
    else if (ratio > 0.28) this.color.setRGB(0.9, 0.72, 0.22);
    else this.color.setRGB(0.82, 0.22, 0.18);
    this.barFill.setColorAt(index, this.color);
  }

  private faceBars(camera: THREE.Camera): void {
    // Local right must remain parallel to the screen, even during map yaw.
    for (let i = 0; i < this.bars.count; i++) {
      this.barFill.getMatrixAt(i, this.dummy.matrix);
      const ratio = Math.hypot(this.dummy.matrix.elements[0]!, this.dummy.matrix.elements[1]!, this.dummy.matrix.elements[2]!);
      this.bars.getMatrixAt(i, this.dummy.matrix);
      this.dummy.position.setFromMatrixPosition(this.dummy.matrix);
      this.dummy.quaternion.copy(camera.quaternion);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.bars.setMatrixAt(i, this.dummy.matrix);
      this.dummy.translateX(-.43 * (1 - ratio));
      this.dummy.translateZ(.012);
      this.dummy.scale.x = ratio;
      this.dummy.updateMatrix();
      this.barFill.setMatrixAt(i, this.dummy.matrix);
    }
    for (const mesh of [this.bars, this.barFill]) {
      if (!mesh.count) continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  workImpact(clip: Age1Clip, x: number, z: number): void {
    if (clip === Age1Clip.Gather) return;
    if (clip === Age1Clip.Mine) this.particles.spawn("spark", x, .38, z, this.lowQuality ? 1 : 3, .11);
    this.particles.spawn("dust", x, .11, z, this.lowQuality ? 1 : 2, .14);
  }

  private spawnShot(fromX: number, fromZ: number, toX: number, toZ: number, stone: boolean, releaseSlot?: number): void {
    const slot = this.shotPool.find((shot) => !shot.alive) ?? this.shotPool[0];
    if (slot === undefined) return;
    slot.alive = true;
    slot.t = 0;
    const distance = Math.hypot(toX - fromX, toZ - fromZ);
    slot.sling = releaseSlot !== undefined;
    slot.duration = slot.sling ? .075 + .027 * distance : .38 + .04 * distance;
    slot.releaseSlot = releaseSlot;
    slot.fromX = fromX;
    slot.fromZ = fromZ;
    slot.toX = toX;
    slot.toZ = toZ;
    slot.stone = stone;
  }

  private stepShots(dt: number): void {
    let n = 0;
    for (const shot of this.shotPool) {
      if (!shot.alive) continue;
      // The visible pose may be interpolated behind the worker tick. Launch
      // from that pose exactly once, including on slow displays.
      if (shot.releaseSlot !== undefined) {
        const from = this.prev?.entities.find(e => e.slot === shot.releaseSlot);
        if (from && from.typeIndex === this.slingerIndex) {
          const shift = age1IdleSpread("rock_slinger", from.slot, from.orderType ?? 0, from.animBits ?? 0);
          const origin = slingOrigin(from.posX / SCALE + shift.dx, from.posY / SCALE + shift.dz, from.facing / SCALE);
          shot.fromX = origin.x;
          shot.fromZ = origin.z;
        }
        shot.releaseSlot = undefined;
      } else shot.t += dt / shot.duration;
      if (shot.t >= 1) {
        shot.alive = false;
        this.particles.spawn("dust", shot.toX, 0.2, shot.toZ, 3, 0.25);
        if (shot.sling) this.particles.spawn("spark", shot.toX, .75, shot.toZ, this.lowQuality ? 2 : 4, .18);
        continue;
      }
      const pose = projectileArc(shot.t, shot.fromX, shot.fromZ, shot.toX, shot.toZ, shot.sling ? .33 : shot.stone ? 1.4 : 0.9);
      if (shot.sling) pose.y += .93 - .78 * shot.t;
      this.dummy.position.set(pose.x, pose.y, pose.z);
      if (shot.sling) this.dummy.scale.set(.64, .54, .58);
      else this.dummy.scale.setScalar(shot.stone ? 0.7 : 1.1);
      this.dummy.rotation.set(shot.t * 6, shot.t * 4, 0);
      this.dummy.updateMatrix();
      this.shots.setMatrixAt(n, this.dummy.matrix);
      n += 1;
    }
    this.shots.count = n;
    this.shots.visible = n > 0;
    this.shots.instanceMatrix.needsUpdate = true;
  }

  private spawnGhost(x: number, z: number, owner: number): void {
    const slot = this.ghostPool.find((ghost) => !ghost.alive) ?? this.ghostPool[0];
    if (slot === undefined) return;
    const rgb = teamColorRgb(owner);
    slot.alive = true;
    slot.x = x;
    slot.z = z;
    slot.life = 0.7;
    slot.r = rgb.r;
    slot.g = rgb.g;
    slot.b = rgb.b;
  }

  private stepGhosts(dt: number): void {
    let n = 0;
    for (const ghost of this.ghostPool) {
      if (!ghost.alive) continue;
      ghost.life -= dt;
      if (ghost.life <= 0) {
        ghost.alive = false;
        continue;
      }
      const fade = ghost.life / 0.7;
      this.dummy.position.set(ghost.x, 0.35 * fade, ghost.z);
      this.dummy.scale.set(1, fade, 1);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.ghosts.setMatrixAt(n, this.dummy.matrix);
      this.color.setRGB(ghost.r * fade, ghost.g * fade, ghost.b * fade);
      this.ghosts.setColorAt(n, this.color);
      n += 1;
    }
    this.ghosts.count = n;
    this.ghosts.visible = n > 0;
    this.ghosts.instanceMatrix.needsUpdate = true;
    if (this.ghosts.instanceColor !== null) this.ghosts.instanceColor.needsUpdate = true;
  }

  private stepMarkers(dt: number): void {
    for (const marker of this.pendingMarkers) {
      this.liveMarkers.push({ ...marker, life: 0.85 });
    }
    this.pendingMarkers = [];
    this.liveMarkers = this.liveMarkers.filter((marker) => {
      marker.life -= dt;
      return marker.life > 0;
    });
    let n = 0;
    for (const marker of this.liveMarkers) {
      if (n >= MAX_MARKERS) break;
      const pulse = 0.8 + (1 - marker.life / 0.85) * 0.7;
      this.dummy.position.set(marker.x, 0.06, marker.z);
      this.dummy.scale.set(pulse, 1, pulse);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.markers.setMatrixAt(n, this.dummy.matrix);
      if (marker.kind === "attack") this.color.setRGB(0.9, 0.25, 0.18);
      else this.color.setRGB(0.35, 0.85, 0.4);
      this.markers.setColorAt(n, this.color);
      n += 1;
    }
    this.markers.count = n;
    this.markers.visible = n > 0;
    this.markers.instanceMatrix.needsUpdate = true;
    if (this.markers.instanceColor !== null) this.markers.instanceColor.needsUpdate = true;
  }
}
