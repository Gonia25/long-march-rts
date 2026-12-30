/**
 * Instanced GPU particle pool for fire, smoke, dust, sparks, and mild hit puffs.
 * Simulation is visual-only and uses a cheap CPU integrator writing instance matrices.
 */

import * as THREE from "three";

export type ParticleKind = "fire" | "smoke" | "dust" | "spark" | "blood" | "ember";

interface Particle {
  alive: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  r: number;
  g: number;
  b: number;
}

const KIND_COLOR: Record<ParticleKind, readonly [number, number, number]> = {
  fire: [1.0, 0.48, 0.12],
  smoke: [0.42, 0.4, 0.38],
  dust: [0.62, 0.52, 0.36],
  spark: [1.0, 0.86, 0.42],
  blood: [0.55, 0.12, 0.1],
  ember: [1.0, 0.62, 0.18],
};

export class ParticlePool {
  readonly mesh: THREE.InstancedMesh;
  private readonly particles: Particle[];
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private cursor = 0;
  readonly capacity: number;

  constructor(capacity: number) {
    this.capacity = Math.max(32, capacity);
    const geo = new THREE.SphereGeometry(0.5, 6, 5);
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: false,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 4;
    const colors = new Float32Array(this.capacity * 3);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
    this.particles = Array.from({ length: this.capacity }, () => ({
      alive: false,
      kind: "dust" as ParticleKind,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      size: 0.2,
      r: 1,
      g: 1,
      b: 1,
    }));
  }

  liveCount(): number {
    let n = 0;
    for (const p of this.particles) if (p.alive) n += 1;
    return n;
  }

  spawn(kind: ParticleKind, x: number, y: number, z: number, count: number, spread = 0.25): void {
    const rgb = KIND_COLOR[kind];
    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      p.alive = true;
      p.kind = kind;
      p.x = x + (Math.random() - 0.5) * spread;
      p.y = y + Math.random() * spread * 0.4;
      p.z = z + (Math.random() - 0.5) * spread;
      p.vx = (Math.random() - 0.5) * (kind === "smoke" ? 0.25 : 0.55);
      p.vz = (Math.random() - 0.5) * (kind === "smoke" ? 0.25 : 0.55);
      p.vy = kind === "smoke" ? 0.55 + Math.random() * 0.35 : kind === "fire" || kind === "ember" ? 0.7 + Math.random() * 0.5 : 0.15 + Math.random() * 0.25;
      p.maxLife = kind === "smoke" ? 1.6 : kind === "fire" ? 0.55 : kind === "spark" ? 0.28 : 0.7;
      p.life = p.maxLife;
      p.size = kind === "smoke" ? 0.72 : kind === "fire" ? 0.42 : kind === "ember" ? 0.18 : kind === "spark" ? 0.1 : 0.2;
      p.r = rgb[0];
      p.g = rgb[1];
      p.b = rgb[2];
    }
  }

  step(dt: number): void {
    const clamped = Math.min(0.05, Math.max(0.001, dt));
    let written = 0;
    for (const p of this.particles) {
      if (!p.alive) continue;
      p.life -= clamped;
      if (p.life <= 0) {
        p.alive = false;
        continue;
      }
      p.x += p.vx * clamped;
      p.y += p.vy * clamped;
      p.z += p.vz * clamped;
      if (p.kind === "smoke") p.vy += 0.08 * clamped;
      else p.vy -= 0.35 * clamped;
      const fade = p.life / p.maxLife;
      const size = p.size * (p.kind === "smoke" ? 1.4 - fade * 0.4 : 0.45 + fade * 0.55);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.scale.setScalar(Math.max(0.02, size));
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(written, this.dummy.matrix);
      this.color.setRGB(p.r * fade, p.g * fade, p.b * fade);
      this.mesh.setColorAt(written, this.color);
      written += 1;
    }
    this.mesh.count = written;
    this.mesh.visible = written > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor !== null) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }

  private alloc(): Particle {
    for (let i = 0; i < this.capacity; i++) {
      const idx = (this.cursor + i) % this.capacity;
      const p = this.particles[idx];
      if (p !== undefined && !p.alive) {
        this.cursor = (idx + 1) % this.capacity;
        return p;
      }
    }
    const fallback = this.particles[this.cursor] ?? this.particles[0];
    this.cursor = (this.cursor + 1) % this.capacity;
    if (fallback === undefined) {
      throw new Error("particle pool is empty");
    }
    return fallback;
  }
}
