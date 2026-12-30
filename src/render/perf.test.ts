import { describe, expect, it } from "vitest";
import {
  IPAD_PERF_BUDGET,
  assertPerfBudget,
  clampDpr,
  evaluatePerfBudget,
  nextDynamicDpr,
} from "./perfBudget";
import type { PerfStats } from "./types";

function stats(partial: Partial<PerfStats> = {}): PerfStats {
  return {
    drawCalls: 48,
    visibleTriangles: 90_000,
    textureVramMb: 12,
    dpr: 1.5,
    frameTimeMs: 16,
    lodTier: "combat",
    zoomTiles: 36,
    shadowMapSize: 1024,
    instanceCount: 600,
    ...partial,
  };
}

describe("perf budget assertion helper", () => {
  it("accepts a frame inside the iPad 120 draw-call budget", () => {
    expect(IPAD_PERF_BUDGET.maxDrawCalls).toBe(120);
    expect(evaluatePerfBudget(stats({ drawCalls: 120 }), IPAD_PERF_BUDGET).ok).toBe(true);
    expect(() => assertPerfBudget(stats({ drawCalls: 120 }))).not.toThrow();
  });

  it("rejects draw calls above 120", () => {
    const result = evaluatePerfBudget(stats({ drawCalls: 121 }), IPAD_PERF_BUDGET);
    expect(result.ok).toBe(false);
    expect(result.failures.some((line) => line.includes("draw calls"))).toBe(true);
    expect(() => assertPerfBudget(stats({ drawCalls: 121 }))).toThrow(/draw calls/);
  });

  it("caps iPad DPR at 1.5 and throttles to 1.0 above 18 ms frame time", () => {
    expect(clampDpr(3, IPAD_PERF_BUDGET.dprCap)).toBe(1.5);
    expect(IPAD_PERF_BUDGET.frameTimeThrottleMs).toBe(18);
    const held = nextDynamicDpr(1.5, 16, IPAD_PERF_BUDGET, 2);
    expect(held).toBe(1.5);
    const throttled = nextDynamicDpr(1.5, 18.01, IPAD_PERF_BUDGET, 2);
    expect(throttled).toBe(1.0);
    const atThreshold = nextDynamicDpr(1.5, 18, IPAD_PERF_BUDGET, 2);
    expect(atThreshold).toBe(1.5);
  });
});
