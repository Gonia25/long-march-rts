import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { LightingRig } from "./lightingRig";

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
