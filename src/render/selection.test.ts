import { describe, expect, it } from "vitest";
import { IsometricCameraController } from "./IsometricCameraController";
import { cameraConfigFromControls } from "./renderConfig";
import { pointInPolygon, pointInRect, unitsInLasso, unitsInScreenRect } from "./projection";
import { readFileSync } from "node:fs";
import path from "node:path";

const CONTROLS = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "data/controls.json"), "utf8"),
) as Record<string, unknown>;

describe("screen-rect and lasso projection math", () => {
  it("selects projected points inside an axis-aligned rectangle", () => {
    const units = [
      { slot: 1, screenX: 10, screenY: 10 },
      { slot: 2, screenX: 50, screenY: 40 },
      { slot: 3, screenX: 90, screenY: 90 },
    ];
    expect(unitsInScreenRect(units, { x0: 0, y0: 0, x1: 60, y1: 50 })).toEqual([1, 2]);
    expect(unitsInScreenRect(units, { x0: 60, y0: 50, x1: 0, y1: 0 })).toEqual([1, 2]);
    expect(pointInRect(50, 40, { x0: 0, y0: 0, x1: 60, y1: 50 })).toBe(true);
    expect(pointInRect(90, 90, { x0: 0, y0: 0, x1: 60, y1: 50 })).toBe(false);
  });

  it("selects projected points inside a freeform lasso polygon", () => {
    const diamond = [
      { x: 50, y: 0 },
      { x: 100, y: 50 },
      { x: 50, y: 100 },
      { x: 0, y: 50 },
    ];
    expect(pointInPolygon(50, 50, diamond)).toBe(true);
    expect(pointInPolygon(5, 5, diamond)).toBe(false);
    const units = [
      { slot: 7, screenX: 50, screenY: 50 },
      { slot: 8, screenX: 5, screenY: 5 },
      { slot: 9, screenX: 50, screenY: 10 },
    ];
    expect(unitsInLasso(units, diamond)).toEqual([7, 9]);
  });

  it("projects world units through the isometric camera into screen space", () => {
    const camera = new IsometricCameraController(cameraConfigFromControls(CONTROLS), 800, 600);
    camera.jumpToWorld(0, 0);
    camera.setZoomTiles(camera.config.zoomDefaultTiles);
    const center = camera.worldToScreen(0, 0, 0);
    expect(center.x).toBeGreaterThan(390);
    expect(center.x).toBeLessThan(410);
    expect(center.y).toBeGreaterThan(290);
    expect(center.y).toBeLessThan(310);

    const east = camera.worldToScreen(4, 0, 0);
    const west = camera.worldToScreen(-4, 0, 0);
    expect(east.x).not.toBe(west.x);

    const projected = [
      { slot: 1, screenX: center.x, screenY: center.y },
      { slot: 2, screenX: east.x, screenY: east.y },
    ];
    const hits = unitsInScreenRect(projected, {
      x0: center.x - 8,
      y0: center.y - 8,
      x1: center.x + 8,
      y1: center.y + 8,
    });
    expect(hits).toEqual([1]);
  });
});
