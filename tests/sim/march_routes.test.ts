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
