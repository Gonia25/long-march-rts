/**
 * Instanced GPU particle pool for fire, smoke, dust, sparks, and mild hit puffs.
 * Simulation is visual-only and uses a cheap CPU integrator writing instance matrices.
 */

import * as THREE from "three";

export type ParticleKind = "fire" | "smoke" | "dust" | "spark" | "blood" | "ember" | "heal" | "splinter" | "droplet" | "chaff";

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
}

interface ParticleStyle {
  color: readonly [number, number, number];
  opacity: number;
  size: number;
  life: number;
}

const STYLE: Record<ParticleKind, ParticleStyle> = {
  fire: { color: [1, 0.48, 0.12], opacity: 0.82, size: 0.42, life: 0.55 },
  smoke: { color: [0.42, 0.4, 0.38], opacity: 0.24, size: 0.72, life: 1.6 },
  dust: { color: [0.31, 0.21, 0.115], opacity: 0.21, size: 0.28, life: 0.36 },
  spark: { color: [1.5, 0.86, 0.32], opacity: 1, size: 0.125, life: 0.24 },
  blood: { color: [0.27, 0.045, 0.02], opacity: 0.5, size: 0.105, life: 0.24 },
  heal: { color:[.32,1,.48], opacity:.88,size:.115,life:.84 },
  splinter: {color:[.69,.363,.16], opacity:.87,size:.105,life:.38},
  droplet: {color:[.51,.94,1.21], opacity:.94,size:.081,life:.46},
  chaff: {color:[.74,.50,.23], opacity:.86,size:.078,life:.32},
  ember: { color: [1, 0.62, 0.18], opacity: 0.9, size: 0.18, life: 0.7 },
};

export class ParticlePool {
  readonly mesh: THREE.InstancedMesh;
  private readonly particles: Particle[];
  private readonly edge: THREE.InstancedBufferAttribute;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private cursor = 0;
  readonly capacity: number;

  constructor(capacity: number) {
    this.capacity = Math.max(32, capacity);
    // A soft camera-facing quad fades out without leaving dark, opaque beads.
    const geo = new THREE.PlaneGeometry(1, 1);
    this.edge = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 2), 2);
    this.edge.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("particleEdge", this.edge);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec2 particleEdge;
        varying vec4 vTint;
        varying vec2 vLocal;
        varying float vCore;
        void main() {
          vec4 center = modelViewMatrix * instanceMatrix[3];
          center.xy += position.xy * vec2(instanceMatrix[0].x, instanceMatrix[1].y);
          gl_Position = projectionMatrix * center;
          vLocal = uv * 2.0 - 1.0;
          vTint = vec4(instanceColor, particleEdge.x);
          vCore = particleEdge.y;
        }
      `,
      fragmentShader: `
        varying vec4 vTint;
        varying vec2 vLocal;
        varying float vCore;
        void main() {
          float coverage = 1.0 - smoothstep(vCore, 1.0, length(vLocal));
          gl_FragColor = vec4(vTint.rgb, vTint.a * coverage);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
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
    }));
  }

  liveCount(): number {
    let n = 0;
    for (const p of this.particles) if (p.alive) n += 1;
    return n;
  }

  spawn(kind: ParticleKind, x: number, y: number, z: number, count: number, spread = 0.25): void {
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
      if (kind === "dust") {
        p.y = Math.min(0.17, y + Math.random() * 0.035);
        p.vx *= 0.4;
        p.vz *= 0.4;
        p.vy = 0.12;
      } else if (kind === "droplet" || kind === "chaff") {
        const angle = Math.random() * Math.PI * 2;
        const speed = (.3 + Math.random() * .54) * (kind === "droplet" ? 1 : .65);
        p.vx = Math.sin(angle) * speed;
        p.vz = Math.cos(angle) * speed;
        p.vy = kind === "droplet" ? 1.15 + Math.random() * .85 : .24 + Math.random() * .5;
      } else if (kind === "heal") {
        p.vy=.80+Math.random()*.38;
        p.vx*=.37; p.vz*=.37;
      } else if (kind === "spark" || kind==="splinter") {
        p.vx *= 2.8;
        p.vz *= 2.8;
        p.vy *= 2;
      }
      p.life = STYLE[kind].life;
    }
  }

  step(dt: number): void {
    // Bound the physics step, but let stale effects expire on slow frames.
    const elapsed = Math.max(0, dt);
    const clamped = Math.min(0.05, elapsed);
    let written = 0;
    for (const p of this.particles) {
      if (!p.alive) continue;
      p.life -= elapsed;
      if (p.life <= 0) {
        p.alive = false;
        continue;
      }
      p.x += p.vx * clamped;
      p.y += p.vy * clamped;
      p.z += p.vz * clamped;
      if (p.kind === "smoke") p.vy += 0.08 * clamped;
      else if (p.kind === "droplet" || p.kind === "chaff") {
        p.vy -= 9.8 * clamped;
        if (p.y < .025) {
          p.alive = false;
          continue;
        }
      } else p.vy -= (p.kind==="splinter"?4.9:0.35) * clamped;
      const style = STYLE[p.kind];
      const fade = p.life / style.life;
      const size = style.size * (p.kind === "smoke" ? 1.4 - fade * 0.4 : 0.45 + fade * 0.55);
      this.dummy.position.set(p.x, p.y, p.z);
      if (p.kind === "dust") {
        const diameter = style.size * (1.35 - 0.55 * fade);
        this.dummy.scale.set(diameter, diameter * 0.6, 1);
      } else if (p.kind === "droplet" || p.kind === "chaff" || p.kind === "splinter") {
        this.dummy.scale.set(size * .78, size * (1.1 + .28 * Math.abs(p.vy)), 1);
      } else {
        this.dummy.scale.setScalar(Math.max(0.02, size));
      }
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(written, this.dummy.matrix);
      this.color.setRGB(...style.color);
      const alpha = style.opacity * fade;
      this.edge.setXY(written, alpha, p.kind === "droplet" ? .66 : p.kind === "spark" || p.kind === "ember" || p.kind === "splinter" ? 0.48 : 0);
      this.mesh.setColorAt(written, this.color);
      written += 1;
    }
    this.mesh.count = written;
    this.mesh.visible = written > 0;
    if (!written) return;
    for (const attr of [this.edge, this.mesh.instanceMatrix, this.mesh.instanceColor]) {
      if (!attr) continue;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, written * attr.itemSize);
      attr.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.dispose();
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
