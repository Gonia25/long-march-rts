import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { LightingRig } from "../lighting/lightingRig";
import { CanopyCover } from "./canopy";
import { ScatterWindow } from "./scatterWindow";

describe("Hearth battlefield visibility", () => {
  it("brings trees back when panning and invalidates a stationary camera on resource changes", () => {
    const cam = new THREE.OrthographicCamera(-4, 4, 4, -4, .1, 200);
    const setX = (x: number) => {
      cam.position.set(x, 12, 12);
      cam.lookAt(x, 0, 0);
      cam.updateMatrixWorld(true);
    };
    const west = {x: 0, z: 0, scale: 1}, east = {x: 40, z: 0, scale: 1};
    const window = new ScatterWindow<typeof west>();
    window.set([west, east]);
    setX(0);
    expect(window.update(cam, 2, 3, true)).toEqual([west]);
    expect(window.update(cam, 2, 3, true)).toBeUndefined();
    setX(40);
    expect(window.update(cam, 2, 3, true)).toEqual([east]);
    setX(0);
    expect(window.update(cam, 2, 3, true)).toEqual([west]);
    window.set([east]);
    expect(window.update(cam, 2, 3, true)).toEqual([]);
  });

  it("retains a caster just outside the image when the sun projects its shadow into view", () => {
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 60);
    cam.position.set(0, 12, 12);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld(true);
    const rig = new LightingRig(new THREE.Scene(), null, { quality: "high", shadowMapSize: 2048 });
    const sun = rig.sunDirection;
    const tree = { x: 3 * sun.x / sun.y, z: 3 * sun.z / sun.y, scale: 1 };
    const window = new ScatterWindow<typeof tree>();
    window.set([tree]);
    expect(window.update(cam, .2, 3, false)).toEqual([]);
    window.set([tree]);
    expect(window.update(cam, .2, 3, true)).toEqual([tree]);
  });

  it("fades only crowns between a visible unit and the camera, with yaw and scale", () => {
    const cover = new CanopyCover();
    cover.reset(0);
    cover.add(3.9, 0);
    expect(cover.overlaps(4.1, 2, 1)).toBe(true);
    expect(cover.overlaps(4.1, -2, 1)).toBe(false);
    expect(cover.overlaps(4.1, 2, .4)).toBe(false);
    cover.reset(Math.PI / 2);
    expect(cover.overlaps(5.9, 0, 1)).toBe(false);
    cover.add(3.9, 0);
    expect(cover.overlaps(5.9, 0, 1)).toBe(true);
    expect(cover.overlaps(4.1, 2, 1)).toBe(false);
  });
});
