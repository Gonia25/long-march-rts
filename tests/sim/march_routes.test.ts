import { describe, expect, it } from "vitest";
import { buildFlowField, marchStep } from "../../src/sim/pathing/flowField";
import { NavGrid } from "../../src/sim/pathing/navgrid";

describe("sparse march paths", () => {
  it("matches reverse flow ties, sealed regions and gate ownership on every tile", () => {
    const grid = new NavGrid(33, 29);
    let seed = 703;
    for (let i = 0; i < 157; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      grid.blockRect(seed % 33, (seed >>> 15) % 29, 1, 1);
    }
    grid.blockRect(16, 0, 1, 29);
    grid.addGate(2, 1, 15, 13, "3x1");
    for (const owner of [1, 0, 1]) {
      for (const goal of [18, 230, 438, 601, 925]) {
        const x = goal % grid.width, y = Math.floor(goal / grid.width);
        const to = grid.nearestWalkable(x, y, owner);
        const field = buildFlowField(grid, to.x, to.y, owner);
        const target = grid.index(to.x, to.y);
        const expected: number[] = [], actual: number[] = [];
        for (let cell = 0; cell < grid.walk.length; cell++) {
          if (!grid.isWalkable(cell % grid.width, Math.floor(cell / grid.width), owner)) continue;
          actual.push(marchStep(grid, owner, cell, target));
          expected.push(cell + field.flowX[cell]! + field.flowY[cell]! * grid.width);
        }
        expect(actual).toEqual(expected);
      }
    }
  });
  it("invalidates a previously shared path on obstruction", () => {
    const grid = new NavGrid(128, 128);
    expect(marchStep(grid, 0, 0, 127)).toBe(1);
    expect(marchStep(grid, 0, 45, 127)).toBe(46);
    grid.blockRect(46, 0, 1, 1);
    expect(marchStep(grid, 0, 45, 127)).toBe(173);
  });
});

describe("march route invalidation", () => {
  it("records persistent blockers even when a temporary cost is already present", () => {
    const grid = new NavGrid(4, 4);
    const map = { width: 4, height: 4, tiles: new Uint8Array(16),
      occupied: new Uint8Array(16), elevation: new Uint8Array(16) };
    map.occupied[5] = 1;
    grid.syncFromTileMap(map);
    const version = grid.costVersion;
    grid.blockRect(1, 1, 1, 1);
    grid.blockRect(-3, -3, 1, 1);
    expect(grid.costVersion).toBe(version);
    expect(grid.manualBlocked[5]).toBe(1);
    map.occupied[5] = 0;
    grid.syncFromTileMap(map);
    expect(grid.isWalkable(1, 1, 0)).toBe(false);
    grid.blockRect(1, 1, 2, 1);
    expect(grid.costVersion).toBe(version + 1);
  });

  it("rejects a distant broken diagonal and restores the preferred path when the side opens", () => {
    const grid = new NavGrid(12, 12);
    const goal = grid.index(10, 10);
    expect(marchStep(grid, 0, 0, goal)).toBe(13);
    const side = grid.index(7, 6);
    grid.blockRect(7, 6, 1, 1);
    const field = buildFlowField(grid, 10, 10, 0);
    for (const origin of [0, 13, 26, 78]) {
      expect(marchStep(grid, 0, origin, goal)).toBe(origin + field.flowX[origin]! + 12 * field.flowY[origin]!);
    }
    grid.walk[side] = 0;
    grid.costVersion++;
    expect(marchStep(grid, 0, 78, goal)).toBe(91);
  });

  it("matches fresh Dijkstra during mixed edits, ties and asymmetric gate access", () => {
    const grid = new NavGrid(23, 18);
    grid.blockRect(11, 0, 1, 18);
    grid.addGate(3, 1, 10, 9, "3x1");
    let seed = 12345;
    const draw = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
    for (let i = 0; i < 80; i++) {
      const x = 1 + draw() % 21, y = 1 + draw() % 16;
      if (i % 3 === 0) grid.blockRect(x, y, 1, 1);
      else if (i % 3 === 1) grid.addGate(i + 4, i % 2, x, y, "1x1");
      else grid.setGateOpen(3, i % 2 === 0);
      for (const owner of [0, 1]) {
        const goal = i % 4 ? 413 : 23 * (draw() % 18) + 22;
        const field = buildFlowField(grid, 22, Math.floor(goal / 23), owner);
        const wanted: number[] = [], found: number[] = [];
        for (let from = 0; from < 414; from += 7) {
          if (!grid.isWalkable(from % 23, Math.floor(from / 23), owner)) continue;
          wanted.push(from + field.flowX[from]! + field.flowY[from]! * 23);
          found.push(marchStep(grid, owner, from, goal));
        }
        expect(found).toEqual(wanted);
      }
    }
  });
});
