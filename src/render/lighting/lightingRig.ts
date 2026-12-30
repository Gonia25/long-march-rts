/**
 * Age 1 lighting: warm directional sun, hemisphere fill, isometric shadow
 * frustum, haze, and filmic tone mapping. Visual only.
 */

import * as THREE from "three";
import type { GraphicsQualityPreset } from "../types";

export interface LightingRigOptions {
  quality: GraphicsQualityPreset;
  shadowMapSize: number;
}

export class LightingRig {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly fill: THREE.DirectionalLight;
  readonly sunDirection = new THREE.Vector3(0.46, 0.78, 0.32).normalize();

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer | null, options: LightingRigOptions) {
    scene.background = new THREE.Color(0xc4b89a);
    if (options.quality !== "low") {
      scene.fog = new THREE.FogExp2(0xcbbfa6, 0.0062);
    }

    this.hemi = new THREE.HemisphereLight(0xffe2b8, 0x3f4e2c, 0.58);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffd29a, 1.85);
    this.sun.castShadow = options.shadowMapSize > 0;
    this.sun.shadow.mapSize.set(Math.max(1, options.shadowMapSize), Math.max(1, options.shadowMapSize));
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = options.quality === "high" ? 2.4 : 1.4;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 220;
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.fill = new THREE.DirectionalLight(0xc5d4e8, 0.28);
    this.fill.position.set(-30, 24, -18);
    scene.add(this.fill);

    if (renderer !== null) {
      renderer.toneMapping = options.quality === "low" ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = options.shadowMapSize > 0;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
  }

  follow(targetX: number, targetZ: number, zoomTiles: number): void {
    const extent = Math.max(18, zoomTiles * 0.72);
    this.sun.shadow.camera.left = -extent;
    this.sun.shadow.camera.right = extent;
    this.sun.shadow.camera.top = extent;
    this.sun.shadow.camera.bottom = -extent;
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.target.position.set(targetX, 0, targetZ);
    this.sun.position.set(
      targetX + this.sunDirection.x * 90,
      this.sunDirection.y * 90,
      targetZ + this.sunDirection.z * 90,
    );
    this.sun.target.updateMatrixWorld();
  }
}
