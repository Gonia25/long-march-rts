/**
 * Instanced GPU particle pool for fire, smoke, dust, sparks, and mild hit puffs.
 * Simulation is visual-only and uses a cheap CPU integrator writing instance matrices.
 */

import * as THREE from "three";

type ContactKind = "fibre" | "wood" | "fleck" | "powder" | "grit";
export type ParticleKind = "fire" | "smoke" | "dust" | "spark" | "blood" | "ember" | "heal" | "splinter" | "droplet" | "chaff" | "trace" | ContactKind;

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
  scale: number;
}

interface ParticleStyle {
  color: readonly [number, number, number];
  opacity: number;
  size: number;
  life: number;
}

const STYLE: Record<ParticleKind, ParticleStyle> = {
  trace: { color: [.95, .83, .64], opacity: .58, size: .12, life: 1 },
  fibre: { color: [.87, .58, .28], opacity: .94, size: .102, life: .26 },
  wood: { color: [.91, .51, .185], opacity: .98, size: .145, life: .44 },
  fleck: { color: [.26, .033, .012], opacity: .78, size: .080, life: .22 },
  powder: { color: [.68, .51, .32], opacity: .42, size: .57, life: .30 },
  grit: { color: [.29, .17, .076], opacity: .44, size: .52, life: .48 },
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
          // Spare matrix column carries world motion. Rotate with the lens
          // so fragments and the stone's short exposure follow their travel.
          if (particleEdge.y < 0.) {
            vec2 v = (modelViewMatrix * vec4(instanceMatrix[2].xyz, 0.)).xy;
            float speed = max(.00001, length(v));
            vec2 dir = v / speed;
            vec2 side = vec2(dir.y, -dir.x);
            float width = instanceMatrix[0].x;
            center.xy += side * position.x * width;
            if (particleEdge.y < -1.5) center.xy -= (1. - uv.y) * v;
            else center.xy += dir * position.y * instanceMatrix[1].y;
          } else center.xy += position.xy * vec2(instanceMatrix[0].x, instanceMatrix[1].y);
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
          float coverage = 1.0 - smoothstep(vCore < 0. ? .48 : vCore, 1.0, length(vLocal));
          if (vCore < -1.5) {
            float u = vLocal.y * .5 + .5;
            coverage = u * (1. - smoothstep(.0, .26 + .74 * u, abs(vLocal.x)));
          }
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
      scale: 1,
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
      p.scale = 1;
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

  /** A single-frame tapered blur. Both endpoints are on the same simulated
   * trajectory. No history accumulates behind a stopped or hidden target. */
  trace(head: THREE.Vector3Like, tail: THREE.Vector3Like): void {
    const p = this.alloc();
    p.alive = true;
    p.kind = "trace";
    p.life = p.scale = 1;
    p.x = head.x; p.y = head.y; p.z = head.z;
    p.vx = head.x - tail.x; p.vy = head.y - tail.y; p.vz = head.z - tail.z;
  }

  /** Throw individual chips in a cone about the impulse. Cosmetic hashes
   * keep the burst stable across replays without touching the game RNG. */
  scatter(kind: ContactKind, x: number, y: number, z: number, dx: number, dz: number,
    count: number, seed: number, force = 1): void {
    let state = (seed ^ (kind.charCodeAt(0) << 21) ^ (kind.charCodeAt(1) << 9) ^ kind.length) >>> 0;
    const roll = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
    const cloud = kind === "powder" || kind === "grit";
    const direction = Math.atan2(dz, dx);
    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      const angle = direction + (roll() - .5) * (dx || dz ? 2.95 : Math.PI * 2);
      const speed = (cloud ? .38 + .81 * roll() : 1 + 1.83 * roll()) * force;
      p.alive = true;
      p.kind = kind;
      p.x = x + (roll() - .5) * .10;
      p.z = z + (roll() - .5) * .10;
      p.y = y + roll() * .085;
      p.vx = Math.cos(angle) * speed;
      p.vz = Math.sin(angle) * speed;
      p.vy = cloud ? .12 + roll() * .33 : (roll() * 2.76 - .73) * force;
      p.scale = (.72 + roll() * .56) * Math.sqrt(force);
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
      const trace = p.kind === "trace";
      const chip = p.kind === "wood" || p.kind === "fibre" || p.kind === "fleck";
      const cloud = p.kind === "grit" || p.kind === "powder";
      if (!trace) p.life -= elapsed;
      if (p.life <= 0) {
        p.alive = false;
        continue;
      }
      if (!trace) {
        p.x += p.vx * clamped;
        p.y += p.vy * clamped;
        p.z += p.vz * clamped;
      }
      if (trace) p.alive = false;
      else if (chip) {
        p.vy -= 9.81 * clamped;
        if (p.y <= .034) { p.alive = false; continue; }
      } else if (cloud) {
        const drag = 1 - clamped * 3.4;
        p.vx *= drag; p.vz *= drag;
      } else if (p.kind === "smoke") p.vy += 0.08 * clamped;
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
      if (trace || chip) {
        this.dummy.scale.set(trace ? style.size : size * .58 * p.scale, size * 1.85 * p.scale, 1);
      } else if (cloud) {
        const diameter = style.size * p.scale * (1.65 - 1.05 * fade);
        this.dummy.scale.set(diameter, diameter * (p.kind === "grit" ? .48 : .84), 1);
      } else if (p.kind === "dust") {
        const diameter = style.size * (1.35 - 0.55 * fade);
        this.dummy.scale.set(diameter, diameter * 0.6, 1);
      } else if (p.kind === "droplet" || p.kind === "chaff" || p.kind === "splinter") {
        this.dummy.scale.set(size * .78, size * (1.1 + .28 * Math.abs(p.vy)), 1);
      } else {
        this.dummy.scale.setScalar(Math.max(0.02, size));
      }
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      if (trace || chip) {
        const m = this.dummy.matrix.elements;
        m[8] = p.vx; m[9] = p.vy; m[10] = p.vz;
      }
      this.mesh.setMatrixAt(written, this.dummy.matrix);
      this.color.setRGB(...style.color);
      const alpha = style.opacity * fade;
      this.edge.setXY(written, alpha, trace ? -2 : chip ? -1 : p.kind === "droplet" ? .66 : p.kind === "spark" || p.kind === "ember" || p.kind === "splinter" ? 0.48 : 0);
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
