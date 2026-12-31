import { describe, expect, it } from "vitest";
import { buildFlowField, marchStep } from "../../src/sim/pathing/flowField";
import { NavGrid } from "../../src/sim/pathing/navgrid";

// A cold, independent cost/index heap is the oracle. Compare the exact next
// tile, not just distance, with origins deliberately out of distance order.
function check(grid: NavGrid, owner: number, goal: number, origins: readonly number[]): void {
  const field = buildFlowField(grid, goal % grid.width, Math.floor(goal / grid.width), owner);
  const expected = origins.map(i => i + field.flowX[i]! + grid.width * field.flowY[i]!);
  expect(origins.map(i => marchStep(grid, owner, i, goal))).toEqual(expected);
}

describe("Shared march destinations", () => {
  it("resumes across queue wraps, equal-cost arrivals, stale entries and unreachable islands", () => {
    const grid = new NavGrid(57, 43);
    grid.blockRect(3, 0, 1, 43);
    for (let i = 9; i < 54; i += 6) {
      grid.blockRect(i, i % 4 === 1 ? 0 : 8, 1, 35);
    }
    const cells = Array.from({ length: grid.walk.length }, (_, i) => (i * 827) % grid.walk.length)
      .filter(i => grid.walk[i] === 0);
    const goal = grid.index(56, 42);
    check(grid, 0, goal, cells);
    check(grid, 0, goal, cells.reverse());
  });

  it("discards owner-specific frontiers after a gate edit, diagonal block and shortcut opening", () => {
    const grid = new NavGrid(37, 23);
    grid.blockRect(18, 0, 1, 21);
    const goal = grid.index(35, 2);
    const cells = Array.from({ length: grid.walk.length }, (_, i) => i);
    const verify = () => {
      for (const owner of [1, 0, 1]) {
        check(grid, owner, goal, cells.filter(i =>
          grid.isWalkable(i % grid.width, Math.floor(i / grid.width), owner)));
      }
    };
    verify();
    grid.addGate(7, 1, 18, 2, "1x1");
    verify();
    grid.blockRect(34, 2, 1, 1);
    verify();
    grid.addGate(8, 0, 18, 5, "1x1");
    verify();
    grid.setGateOpen(7, true);
    verify();
  });

  it("matches the heap after more destinations than the direction-plane budget, then revisits old goals", () => {
    const grid = new NavGrid(27, 21);
    grid.blockRect(13, 0, 1, 19);
    const origins = Array.from({ length: 54 }, (_, i) => grid.index(i % 11, Math.floor(i / 11)));
    for (let j = 0; j < 100; j++) {
      const i = j % 90;
      check(grid, i % 3, grid.index(16 + i % 10, Math.floor(i / 10)), origins);
    }
  });
});
