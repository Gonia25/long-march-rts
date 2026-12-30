/**
 * Era II overlay kits: 1–N green Morale pips, Hero aura rings, Watchtower
 * detector placement rings, and Veiled Blade stealth material.
 * Radii and pip caps come from Era2VisualData (JSON), not hardcoded stats.
 */

import * as THREE from "three";
import { createGraphicRimOutlineMaterial, createStealthTranslucentMaterial } from "../shaders";
import { paintGeometry, ringBand, sphere } from "./geometry";
import type { Era2VisualData } from "./visualData";

export const MORALE_PIP_COLOR = 0x3dcc6a;
export const HERO_AURA_COLOR = 0xd4a054;
export const DETECTOR_RING_COLOR = 0x7ad0e0;

export interface OverlayInstance {
  x: number;
  z: number;
  scale: number;
}

export function buildMoralePipGeometry(): THREE.BufferGeometry {
  return paintGeometry(sphere(0.055, 0, 0.055, 0, 6), MORALE_PIP_COLOR, false);
}

export function buildHeroAuraGeometry(): THREE.BufferGeometry {
  return paintGeometry(ringBand(0.92, 1.0, 0.03, 28), HERO_AURA_COLOR, false);
}

export function buildDetectorRingGeometry(): THREE.BufferGeometry {
  return paintGeometry(ringBand(0.96, 1.0, 0.025, 36), DETECTOR_RING_COLOR, false);
}

export function createEra2StealthMaterial(data: Era2VisualData): THREE.ShaderMaterial {
  const material = createStealthTranslucentMaterial();
  material.uniforms.uOpacity = { value: data.stealthAlpha };
  material.transparent = true;
  material.depthWrite = false;
  return material;
}

export function createEra2OverlayMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function moralePipOffsets(morale: number, moraleMax: number): Array<{ x: number; z: number }> {
  const count = Math.max(0, Math.min(moraleMax, Math.floor(morale)));
  const spacing = 0.14;
  const origin = -((count - 1) * spacing) * 0.5;
  const out: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < count; i++) {
    out.push({ x: origin + i * spacing, z: 0.42 });
  }
  return out;
}

const MAX_OVERLAY_INSTANCES = 4096;

export class Era2OverlayLayer {
  readonly moralePips: THREE.InstancedMesh;
  readonly heroAuras: THREE.InstancedMesh;
  readonly detectorRings: THREE.InstancedMesh;
  readonly stealthMaterial: THREE.ShaderMaterial;
  readonly data: Era2VisualData;

  private readonly dummy = new THREE.Object3D();
  private readonly overlayMaterial: THREE.MeshBasicMaterial;
  private readonly pipGeometry: THREE.BufferGeometry;
  private readonly auraGeometry: THREE.BufferGeometry;
  private readonly ringGeometry: THREE.BufferGeometry;

  constructor(data: Era2VisualData) {
    this.data = data;
    this.overlayMaterial = createEra2OverlayMaterial();
    this.stealthMaterial = createEra2StealthMaterial(data);
    this.pipGeometry = buildMoralePipGeometry();
    this.auraGeometry = buildHeroAuraGeometry();
    this.ringGeometry = buildDetectorRingGeometry();
    this.moralePips = new THREE.InstancedMesh(this.pipGeometry, this.overlayMaterial, MAX_OVERLAY_INSTANCES);
    this.heroAuras = new THREE.InstancedMesh(this.auraGeometry, this.overlayMaterial, MAX_OVERLAY_INSTANCES);
    this.detectorRings = new THREE.InstancedMesh(this.ringGeometry, this.overlayMaterial, 64);
    for (const mesh of [this.moralePips, this.heroAuras, this.detectorRings]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.visible = false;
    }
  }

  attach(scene: THREE.Scene): void {
    scene.add(this.moralePips);
    scene.add(this.heroAuras);
    scene.add(this.detectorRings);
  }

  setMoralePips(units: ReadonlyArray<{ x: number; z: number; morale: number }>): void {
    let i = 0;
    for (const unit of units) {
      const offsets = moralePipOffsets(unit.morale, this.data.moraleMax);
      for (const offset of offsets) {
        if (i >= MAX_OVERLAY_INSTANCES) break;
        this.dummy.position.set(unit.x + offset.x, 0.02, unit.z + offset.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        this.moralePips.setMatrixAt(i, this.dummy.matrix);
        i += 1;
      }
    }
    this.moralePips.count = i;
    this.moralePips.instanceMatrix.needsUpdate = true;
    this.moralePips.visible = i > 0;
  }

  setHeroAuras(heroes: ReadonlyArray<{ x: number; z: number; radiusTiles: number }>): void {
    let i = 0;
    for (const hero of heroes) {
      if (i >= MAX_OVERLAY_INSTANCES) break;
      this.dummy.position.set(hero.x, 0.03, hero.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(hero.radiusTiles, 1, hero.radiusTiles);
      this.dummy.updateMatrix();
      this.heroAuras.setMatrixAt(i, this.dummy.matrix);
      i += 1;
    }
    this.heroAuras.count = i;
    this.heroAuras.instanceMatrix.needsUpdate = true;
    this.heroAuras.visible = i > 0;
  }

  setDetectorRings(rings: ReadonlyArray<{ x: number; z: number; radiusTiles: number }>): void {
    let i = 0;
    for (const ring of rings) {
      if (i >= 64) break;
      this.dummy.position.set(ring.x, 0.03, ring.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(ring.radiusTiles, 1, ring.radiusTiles);
      this.dummy.updateMatrix();
      this.detectorRings.setMatrixAt(i, this.dummy.matrix);
      i += 1;
    }
    this.detectorRings.count = i;
    this.detectorRings.instanceMatrix.needsUpdate = true;
    this.detectorRings.visible = i > 0;
  }

  overlayDrawCalls(): number {
    let calls = 0;
    if (this.moralePips.count > 0) calls += 1;
    if (this.heroAuras.count > 0) calls += 1;
    if (this.detectorRings.count > 0) calls += 1;
    return calls;
  }

  dispose(): void {
    this.pipGeometry.dispose();
    this.auraGeometry.dispose();
    this.ringGeometry.dispose();
    this.overlayMaterial.dispose();
    this.stealthMaterial.dispose();
  }
}

export function createEra2OpaqueMaterial(): THREE.ShaderMaterial {
  return createGraphicRimOutlineMaterial();
}
