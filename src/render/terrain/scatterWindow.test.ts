import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { LightingRig } from "../lighting/lightingRig";
import { CanopyCover } from "./canopy";
import { ScatterWindow } from "./scatterWindow";

describe("Hearth battlefield visibility", () => {
  it("culls large stands without dropping edge casters across pans or rotations", () => {
    const items = Array.from({length: 1200},(_,i) => ({
      id:i, x:(i*1.029)%99, z:(i*2.013)%91, scale:.69+(i%13)*.045,
    }));
    const cam = new THREE.OrthographicCamera(-12,12,8,-8,.1,240);
    const window = new ScatterWindow<(typeof items)[number]>();
    window.set(items);
    for (const [x,z,yaw] of [[5,5,.79],[41,39,1.56],[92,86,3.8]] as const) {
      cam.position.set(x+42*Math.sin(yaw),61,z+42*Math.cos(yaw));
      cam.lookAt(x,0,z);
      cam.updateMatrixWorld(true);
      const frustum = new THREE.Frustum().setFromProjectionMatrix(
        new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
      const expected = items.filter(p => {
        const h = p.scale*3.3, sphere = new THREE.Sphere(new THREE.Vector3(p.x,h*.5,p.z),2.45*p.scale+.25);
        if (frustum.intersectsSphere(sphere)) return true;
        sphere.center.set(p.x+.561*h,0,p.z-.288*h);
        sphere.radius += .64*h;
        return frustum.intersectsSphere(sphere);
      });
      const result = window.update(cam,2.45,3.3,true)!;
      expect(result.map(p=>p.id).sort((a,b)=>a-b)).toEqual(expected.map(p=>p.id));
      window.set(items);
      expect(window.update(cam,2.45,3.3,true)).toBeUndefined();
    }
    expect(window.update(undefined,2.45,3.3,true)).toBe(items);
    expect(window.update(cam,2.45,3.3,true)!.length).toBeLessThan(items.length);
  });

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
