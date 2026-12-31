/** One directional shadow map. World space directions are shared with painted surfaces. */
import * as THREE from "three";
import type { GraphicsQualityPreset } from "../types";

export interface LightingRigOptions {
  quality: GraphicsQualityPreset;
  shadowMapSize: number;
}

export function hearthSun(): THREE.Vector3 {
  return new THREE.Vector3(-.74, .66, .38).normalize();
}

export class LightingRig {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly fill: THREE.DirectionalLight;
  readonly sunDirection = hearthSun();
  private readonly right = new THREE.Vector3(this.sunDirection.z, 0, -this.sunDirection.x).normalize();
  private readonly up = new THREE.Vector3().crossVectors(this.sunDirection, this.right);

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer | null, options: LightingRigOptions) {
    scene.background = new THREE.Color(0x42413d);
    if (options.quality !== "low") {
      scene.fog = new THREE.FogExp2(0xe2dfd4, .0036);
    }

    // Neutral skylight above, warm earth bounce below. Avoid the old
    // green cast on skin and the unlit sides of timber.
    this.hemi = new THREE.HemisphereLight(0xe5edff, 0xb29679, .84);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffe6c4, 3.35);
    this.sun.castShadow = options.shadowMapSize > 0;
    this.sun.shadow.mapSize.setScalar(Math.max(1, options.shadowMapSize));
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 220;
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.fill = new THREE.DirectionalLight(0xc5daf9, .32);
    this.fill.position.set(24, 21, -31);
    scene.add(this.fill);

    if (renderer !== null) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = options.shadowMapSize > 0;
      renderer.shadowMap.type = THREE.PCFShadowMap;
    }
  }

  /** Fit both axes of the sun camera to the actual view, including tall
   * tablet orientations. Offset the projection, not the player's look-at,
   * to keep the light's texels fixed to the ground between pan samples. */
  follow(targetX: number, targetZ: number, zoomTiles: number,
         corners?: readonly {x:number; y:number}[]): void {
    const sun = this.sun, shadow = sun.shadow, cam = shadow.camera;
    let w = Math.max(18, zoomTiles * .72), h = w, distance = 90;
    const {right, up, sunDirection:dir} = this;
    if (sun.castShadow && corners?.length === 4) {
      let x = 0, y = 0, z = 0;
      for (const corner of corners) {
        const a = corner.x - targetX, b = corner.y - targetZ;
        x = Math.max(x, Math.abs(a * right.x + b * right.z));
        y = Math.max(y, Math.abs(a * up.x + b * up.z));
        z = Math.max(z, Math.abs(a * dir.x + b * dir.z));
      }
      // Round up to half a tile. Camera translation cannot alter density.
      w = Math.ceil(x * 2 - 1e-6) * .5 + 1;
      h = Math.ceil(y * 2 - 1e-6) * .5 + 5;
      distance = Math.max(40, Math.ceil(z) + 16);
    }
    const dx = w * 2 / shadow.mapSize.x, dy = h * 2 / shadow.mapSize.y;
    const sx = targetX * right.x + targetZ * right.z;
    const sy = targetX * up.x + targetZ * up.z;
    const ox = Math.round(sx / dx) * dx - sx;
    const oy = Math.round(sy / dy) * dy - sy;
    cam.left = -w + ox;
    cam.right = w + ox;
    cam.top = h + oy;
    cam.bottom = -h + oy;
    cam.far = distance * 2;
    cam.updateProjectionMatrix();
    const texel = Math.max(dx, dy);
    // Bias is in depth-buffer space. A constant here used to detach
    // shadows from thin rails and boots as the frustum depth changed.
    shadow.bias = -Math.min(.042, .006 + .26 * texel) / (cam.far - cam.near);
    shadow.normalBias = Math.min(.048, .008 + .37 * texel);
    shadow.radius = THREE.MathUtils.clamp(.043 / texel, 1.04, 3.35);
    sun.target.position.set(targetX, 0, targetZ);
    sun.position.copy(sun.target.position).addScaledVector(dir, distance);
    sun.target.updateMatrixWorld();
  }
}
