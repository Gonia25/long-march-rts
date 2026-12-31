import * as THREE from "three";
import { hash2 } from "./noise";
import { ScatterWindow } from "./scatterWindow";
import type { Age1EnvironmentLayout, ScatterInstance } from "./types";

const LIMIT = 24;
type Habitat = { x: number; z: number; scale: number; seed: number; marsh: boolean };

/** A few butterflies over flowering grass and damselflies among the reeds.
 * All flight and wing animation happens in one instanced draw, with no
 * changes to fog, targeting, collision, saves or the simulation's RNG. */
export class Pollinators {
  private readonly time = { value: 0 };
  private readonly fade = { value: 0 };
  private readonly positions = new THREE.InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4);
  private readonly window = new ScatterWindow<Habitat>();
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;

  constructor() {
    const geometry = new THREE.InstancedBufferGeometry();
    const points: number[] = [];
    // The local Y marks the body or a wing. Its animated height is
    // determined by the distance to the hinge at the edge of the thorax.
    for (const s of [-1, 1]) {
      points.push(
        0,1,.053, .088*s,1,.099, .105*s,1,.037,
        0,1,.053, .105*s,1,.037, 0,1,-.011,
        0,1,-.011, .084*s,1,.021, .071*s,1,-.057,
        0,1,-.011, .071*s,1,-.057, .013*s,1,-.047,
      );
    }
    points.push(-.012,0,.063, .012,0,.063, 0,0,-.069);
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
    geometry.setAttribute("habitat",this.positions);
    geometry.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime: this.time, uFade: this.fade },
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec4 habitat;
        uniform float uTime;
        uniform float uFade;
        varying vec4 pigment;
        void main() {
          float seed = habitat.z;
          float marsh = habitat.w;
          float t = uTime*(.69+.38*seed);
          float angle = t + seed*61.;
          float visit = smoothstep(-.49,.62, sin(t*.89+seed*31.));
          float flap = sin(uTime*(31.+seed*9.+marsh*29.) + seed*8.);
          float hinge = mix(.87+.68*flap,.25+.28*flap,marsh);
          float across = position.x*cos(hinge);
          float along = position.z*mix(1.,position.y>.5 ? .36 : 1.76,marsh);
          vec2 dir = normalize(vec2(cos(angle),-sin(1.37*angle)+.001));
          vec2 center = habitat.xy + vec2(.93*sin(angle),.65*cos(1.37*angle)) * (.31+.69*visit);
          vec2 p = center + dir*along + vec2(-dir.y,dir.x)*across;
          float h = .32+.45*visit+.089*sin(6.7*angle)+.25*marsh+abs(position.x)*sin(hinge);
          vec3 warm = mix(vec3(1.,.51,.086),vec3(1.,.93,.69),step(.61,seed));
          vec3 wings = mix(warm,vec3(.39,.79,.89),marsh) * (.79+.22*flap);
          pigment.rgb = mix(vec3(.045,.037,.014),wings,position.y);
          pigment.a = uFade * (1.-.24*marsh);
          gl_Position = projectionMatrix * viewMatrix * vec4(p.x,h,p.y,1.);
        }
      `,
      fragmentShader: `
        varying vec4 pigment;
        void main() { gl_FragColor = pigment; }
      `,
    });
    material.forceSinglePass = true;
    this.mesh = new THREE.Mesh(geometry,material);
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
    this.mesh.frustumCulled = false;
  }

  scatter(layout: Age1EnvironmentLayout): void {
    const habitat: Habitat[] = [];
    const select = (items: ScatterInstance[], marsh: boolean) => {
      for (const p of items) {
        const seed = hash2(p.x*71,p.z*71,399);
        if (seed >= (marsh ? .058 : .019)) continue;
        habitat.push({ x:p.x, z:p.z, seed: seed/(marsh ? .058 : .019), scale:1, marsh });
      }
    };
    select(layout.grassClumps,false);
    select(layout.reeds,true);
    this.window.set(habitat);
  }

  update(time: number, zoom: number, camera?: THREE.Camera): void {
    this.mesh.visible = false;
    if (!camera || zoom >= 41) return;
    this.time.value = time;
    this.fade.value = 1 - THREE.MathUtils.smoothstep(zoom, 31, 41);
    const visible = this.window.update(camera, 1.4, 1.2, false);
    if (visible) {
      this.mesh.geometry.instanceCount = Math.min(visible.length, LIMIT);
      for (let i=0; i<this.mesh.geometry.instanceCount; i++) {
        const item = visible[i]!;
        this.positions.setXYZW(i,item.x,item.z,item.seed,Number(item.marsh));
      }
      this.positions.needsUpdate = true;
    }
    this.mesh.visible = this.mesh.geometry.instanceCount > 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}
