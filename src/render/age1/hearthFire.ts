/**
 * Lodge fire-pit glow and rising smoke. Visual only; reads home_base snapshots.
 */

import * as THREE from "three";
import type { GraphicsQualityPreset, RenderCatalog, RenderSnapshot } from "../types";
import { box, cone, cyl, merge, paint, sphere } from "./props/geom";

const MAX_HEARTHS = 8;
const SMOKE_PER_HEARTH = 10;

interface HearthPose {
  x: number;
  z: number;
}

function firePitGeometry(): THREE.BufferGeometry {
  const stones: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    stones.push(paint(sphere(0.11, Math.cos(a) * 0.38, 0.08, Math.sin(a) * 0.38, 5), 0x7a7670));
  }
  return merge([
    ...stones,
    paint(cyl(0.28, 0.32, 0.08, 0, 0.05, 0, 8), 0x3a2414),
    paint(box(0.42, 0.07, 0.08, 0.02, 0.1, 0.04), 0x5a3a22),
    paint(box(0.08, 0.07, 0.4, -0.04, 0.1, 0), 0x6b4423),
    paint(cone(0.16, 0.38, 0, 0.32, 0, 6), 0xe07030),
    paint(cone(0.09, 0.26, 0.02, 0.4, 0.01, 5), 0xf0d78c),
  ]);
}

export class HearthFireLayer {
  readonly group = new THREE.Group();

  private readonly quality: GraphicsQualityPreset;
  private readonly pits: THREE.InstancedMesh;
  private readonly smoke: THREE.InstancedMesh;
  private readonly glow: THREE.PointLight;
  private readonly dummy = new THREE.Object3D();
  private hearths: HearthPose[] = [];
  private elapsed = 0;

  constructor(quality: GraphicsQualityPreset) {
    this.quality = quality;
    const pitMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x4a1808, emissiveIntensity: 0.55 });
    this.pits = new THREE.InstancedMesh(firePitGeometry(), pitMat, MAX_HEARTHS);
    this.pits.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.pits.count = 0;
    this.pits.castShadow = quality !== "low";
    this.pits.receiveShadow = true;
    this.pits.frustumCulled = false;
    this.group.add(this.pits);

    const smokeMat = new THREE.MeshLambertMaterial({
      color: 0xc8c2b8,
      transparent: true,
      opacity: 0.19,
      depthWrite: false,
    });
    this.smoke = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 6, 5), smokeMat, MAX_HEARTHS * SMOKE_PER_HEARTH);
    this.smoke.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.smoke.count = 0;
    this.smoke.frustumCulled = false;
    this.smoke.renderOrder = 3;
    this.group.add(this.smoke);

    this.glow = new THREE.PointLight(0xff761c, quality === "low" ? 0.6 : 1.35, 9, 2);
    this.glow.castShadow = false;
    this.group.add(this.glow);
  }

  applySnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog): void {
    const next: HearthPose[] = [];
    for (const building of snapshot.buildings) {
      if (next.length >= MAX_HEARTHS) break;
      const id = catalog.buildingIdByTypeIndex[building.typeIndex] ?? catalog.buildings[building.typeIndex]?.id;
      if (id !== "home_base") continue;
      const def = catalog.buildings.find((entry) => entry.id === id);
      const w = def?.footprintW ?? 4;
      const h = def?.footprintH ?? 4;
      next.push({
        x: building.tileX + w * 0.5 + 1.65,
        z: building.tileY + h * 0.5 + 1.65,
      });
    }
    this.hearths = next;
    this.writePits();
  }

  update(dtSec: number): void {
    this.elapsed += Math.max(0, dtSec);
    const flicker = 1.15 + Math.sin(this.elapsed * 9.5) * 0.18 + Math.sin(this.elapsed * 17.0) * 0.08;
    this.glow.intensity = (this.quality === "low" ? 0.55 : 3.75) * flicker;
    const first = this.hearths[0];
    if (first !== undefined) {
      this.glow.position.set(first.x, 0.55, first.z);
      this.glow.visible = true;
    } else {
      this.glow.visible = false;
    }
    this.writeSmoke();
  }

  drawCalls(): number {
    let calls = 0;
    if (this.pits.count > 0) calls += 1;
    if (this.smoke.count > 0) calls += 1;
    return calls;
  }

  dispose(): void {
    this.pits.geometry.dispose();
    (this.pits.material as THREE.Material).dispose();
    this.smoke.geometry.dispose();
    (this.smoke.material as THREE.Material).dispose();
  }

  private writePits(): void {
    for (let i = 0; i < this.hearths.length; i++) {
      const hearth = this.hearths[i];
      if (hearth === undefined) continue;
      this.dummy.position.set(hearth.x, 0, hearth.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.pits.setMatrixAt(i, this.dummy.matrix);
    }
    this.pits.count = this.hearths.length;
    this.pits.instanceMatrix.needsUpdate = true;
    this.pits.visible = this.hearths.length > 0;
  }

  private writeSmoke(): void {
    const perHearth = this.quality === "low" ? 5 : SMOKE_PER_HEARTH;
    let n = 0;
    for (let h = 0; h < this.hearths.length; h++) {
      const hearth = this.hearths[h];
      if (hearth === undefined) continue;
      for (let i = 0; i < perHearth; i++) {
        const t = (this.elapsed * 0.35 + i / SMOKE_PER_HEARTH + h * 0.17) % 1;
        const rise = t * 3.4;
        const drift = Math.sin(this.elapsed * 0.7 + i) * 0.18 * t;
        const size = 0.18 + t * 0.55;
        this.dummy.position.set(hearth.x - 1.65 + drift, 3.60 + rise*.59, hearth.z -1.65 +drift*.55);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(size);
        this.dummy.updateMatrix();
        this.smoke.setMatrixAt(n, this.dummy.matrix);
        n += 1;
      }
    }
    this.smoke.count = n;
    this.smoke.instanceMatrix.needsUpdate = true;
    this.smoke.visible = n > 0;
  }
}

export function hearthCountFromSnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog): number {
  let n = 0;
  for (const building of snapshot.buildings) {
    const id = catalog.buildingIdByTypeIndex[building.typeIndex] ?? catalog.buildings[building.typeIndex]?.id;
    if (id === "home_base") n += 1;
  }
  return n;
}
