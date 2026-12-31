import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { LightingRig } from "./lightingRig";
import { IsometricCameraController } from "../IsometricCameraController";
import { Age1UnitLayer } from "../age1/units/layer";

describe("Age 1 lighting rig", () => {
  it("sizes the sun shadow frustum to the isometric zoom and follows the look-at", () => {
    const scene = new THREE.Scene();
    const rig = new LightingRig(scene, null, { quality: "high", shadowMapSize: 2048 });
    rig.follow(40, 36, 36);
    expect(rig.sun.castShadow).toBe(true);
    expect(rig.sun.shadow.camera.right).toBeGreaterThan(20);
    expect(rig.sun.target.position.x).toBe(40);
    expect(rig.sun.target.position.z).toBe(36);
    expect(rig.sun.color.r).toBeGreaterThan(rig.sun.color.b);
    expect(rig.sunDirection.y).toBeLessThan(0.7);
    expect(scene.fog).toBeInstanceOf(THREE.FogExp2);
  });

  it("disables shadow casting when the quality budget has no shadow map", () => {
    const scene = new THREE.Scene();
    const rig = new LightingRig(scene, null, { quality: "low", shadowMapSize: 0 });
    expect(rig.sun.castShadow).toBe(false);
  });
});


const config = { pitchDeg: 45, zoomMinTiles: 18, zoomDefaultTiles: 36, zoomMaxTiles: 78 };

describe("World-space sunlight", () => {
  it.each([[1280, 720, 18, 45], [740, 1024, 78, 90], [1024, 740, 36, 215], [390, 844, 78, 318]])(
    "encloses ground and roof corners at %i × %i, zoom %i, yaw %i", (w, h, zoom, yaw) => {
      const view = new IsometricCameraController(config, w, h);
      view.setYawDeg(yaw);
      view.setZoomTiles(zoom);
      view.jumpToWorld(0, 95);
      const rig = new LightingRig(new THREE.Scene(), null, {quality: "auto_ipad", shadowMapSize: 1024});
      const corners = view.groundCorners();
      expect(corners).toHaveLength(4);
      rig.follow(0, 95, zoom, corners);
      rig.sun.updateMatrixWorld();
      rig.sun.shadow.updateMatrices(rig.sun);
      for (const {x, y} of corners) for (const height of [0, 4.8]) {
        const p = new THREE.Vector3(x, height, y).project(rig.sun.shadow.camera);
        expect(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z))).toBeLessThan(1);
      }
    });

  it("moves the light by whole texels during a pan while following the precise camera target", () => {
    const view = new IsometricCameraController(config, 1280, 720);
    const rig = new LightingRig(new THREE.Scene(), null, {quality: "high", shadowMapSize: 2048});
    const {sun} = rig;
    const fixed = new THREE.Vector3(48, 1.3, 51);
    function pixel(x: number) {
      view.jumpToWorld(x, 51.24);
      rig.follow(x, 51.24, 36, view.groundCorners());
      sun.updateMatrixWorld();
      sun.shadow.updateMatrices(sun);
      expect(sun.target.position.x).toBe(x);
      return fixed.clone().project(sun.shadow.camera).multiplyScalar(1024);
    }
    const start = pixel(48.128);
    for (const x of [48.1281, 48.331, 49.735]) {
      const offset = pixel(x).sub(start);
      expect(offset.x).toBeCloseTo(Math.round(offset.x), 6);
      expect(offset.y).toBeCloseTo(Math.round(offset.y), 6);
    }
  });

  it.each(["high", "auto_ipad", "medium", "low"] as const)(
    "shares baked animation in the close High shadow pass only (%s)", quality => {
      const scene = new THREE.Scene();
      const layer = new Age1UnitLayer(scene, undefined, quality);
      try {
        const sheep = scene.getObjectByName("Age1/sheep/legacy") as THREE.InstancedMesh;
        const far = scene.getObjectByName("Age1/sheep/legacy/distance")!;
        expect(far.castShadow).toBe(false);
        expect(sheep.castShadow).toBe(quality === "high");
        const depth = sheep.customDepthMaterial as THREE.ShaderMaterial | undefined;
        const visible = sheep.material as THREE.ShaderMaterial;
        if (quality === "high") {
          expect(depth?.vertexShader).toBe(visible.vertexShader);
          expect(depth?.uniforms.uVat).toBe(visible.uniforms.uVat);
          expect(depth?.colorWrite).toBe(false);
        } else expect(depth).toBeUndefined();
      } finally { layer.dispose(); }
    });
});
