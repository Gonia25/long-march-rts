import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { IsometricCameraController } from "./IsometricCameraController";
import { cameraConfigFromControls, lodConfigFromCamera } from "./renderConfig";
import { lodTierForZoom, usesBillboardImpostors } from "./lod";

const CONTROLS = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "data/controls.json"), "utf8"),
) as Record<string, unknown>;

function makeCamera(): IsometricCameraController {
  const config = cameraConfigFromControls(CONTROLS);
  return new IsometricCameraController(config, 1280, 720);
}

describe("IsometricCameraController zoom clamp", () => {
  it("loads 18 / 36 / 78 tile zoom and 45° pitch from controls.json", () => {
    const config = cameraConfigFromControls(CONTROLS);
    expect(config.pitchDeg).toBe(45);
    expect(config.zoomMinTiles).toBe(18);
    expect(config.zoomDefaultTiles).toBe(36);
    expect(config.zoomMaxTiles).toBe(78);
    const camera = makeCamera();
    expect(camera.getZoomTiles()).toBe(config.zoomDefaultTiles);
  });

  it("clamps zoom to the controls.json 18..78 tile range", () => {
    const camera = makeCamera();
    camera.setZoomTiles(4);
    expect(camera.getZoomTiles()).toBe(camera.config.zoomMinTiles);
    camera.setZoomTiles(120);
    expect(camera.getZoomTiles()).toBe(camera.config.zoomMaxTiles);
    camera.setZoomTiles(36);
    expect(camera.getZoomTiles()).toBe(36);
    camera.setZoomTiles(18);
    expect(camera.getZoomTiles()).toBe(18);
    camera.setZoomTiles(78);
    expect(camera.getZoomTiles()).toBe(78);
  });

  it("pans and jumpToWorld move the look-at target", () => {
    const camera = makeCamera();
    camera.jumpToWorld(20, 12);
    expect(camera.getTarget()).toEqual({ x: 20, z: 12 });
    camera.pan(3, -2);
    expect(camera.getTarget()).toEqual({ x: 23, z: 10 });
  });

  it("picks the look-at tile from screen-center NDC", () => {
    const camera = makeCamera();
    camera.jumpToWorld(10.2, 14.8);
    const tile = camera.pickWorldTile({ x: 0, y: 0 });
    expect(tile).not.toBeNull();
    expect(tile?.tileX).toBe(10);
    expect(tile?.tileY).toBe(14);
  });
});

describe("LOD tier switching", () => {
  it("switches Close / Combat / Strategic from zoom tiles", () => {
    const lod = lodConfigFromCamera(cameraConfigFromControls(CONTROLS));
    expect(lodTierForZoom(18, lod)).toBe("close");
    expect(lodTierForZoom(29.9, lod)).toBe("close");
    expect(lodTierForZoom(30, lod)).toBe("combat");
    expect(lodTierForZoom(36, lod)).toBe("combat");
    expect(lodTierForZoom(54.9, lod)).toBe("combat");
    expect(lodTierForZoom(55, lod)).toBe("strategic");
    expect(lodTierForZoom(78, lod)).toBe("strategic");
    expect(usesBillboardImpostors(54.9, lod)).toBe(false);
    expect(usesBillboardImpostors(55, lod)).toBe(true);
    expect(usesBillboardImpostors(78, lod)).toBe(true);
  });
});

it("limits portrait views and restores the gameplay projection on exit",()=>{
  const camera=makeCamera();
  camera.jumpToWorld(22.5,35.5);
  const old=camera.worldToScreen(24,0,31);
  camera.portraitPitch(2);
  camera.setZoomTiles(1);
  expect(camera.getPitchDeg()).toEqual(28);
  expect(camera.getZoomTiles()).toEqual(7);
  expect(camera.pickWorldTile({x:0,y:0})).toMatchObject({tileX:22,tileY:35});
  camera.portraitPitch(90);
  expect(camera.getPitchDeg()).toEqual(64);
  camera.portraitPitch();
  expect(camera.getPitchDeg()).toEqual(45);
  expect(camera.getZoomTiles()).toEqual(18);
  camera.setZoomTiles(36);
  expect(camera.worldToScreen(24,0,31)).toEqual(old);
});
