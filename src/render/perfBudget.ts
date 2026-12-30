/**
 * iPad/desktop perf budget helpers. Draw-call, triangle, VRAM, shadow, and
 * DPR limits match BUILD_PLAN.md §2. Frame-time throttle is 18 ms.
 */

import { DESKTOP_PERF_BUDGET, IPAD_PERF_BUDGET } from "./renderConfig";
import type { GraphicsQualityPreset, PerfBudgetConfig, PerfStats } from "./types";
import { budgetForQuality } from "./renderConfig";

export interface PerfBudgetResult {
  ok: boolean;
  failures: string[];
}

export function clampDpr(devicePixelRatio: number, cap: number): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.min(dpr, cap);
}

/** Reallocating both colour and depth targets on every alternating fast
 * and slow frame is expensive on a tablet. Shed resolution immediately,
 * then require sustained headroom before trying another step. */
export class ResolutionGovernor {
  private headroom=0;
  private hold=0;

  sample(current:number,ms:number,budget:PerfBudgetConfig,device:number):number{
    const cap=clampDpr(device,budget.dprCap);
    if(current>cap) return cap;
    if(ms<=0 || !Number.isFinite(ms)) return current;
    if(ms>budget.frameTimeThrottleMs){
      this.headroom=0;
      this.hold=900;
      return Math.min(cap,budget.dprFloor);
    }
    if(this.hold>0) {
      this.hold-=ms;
      return current;
    }
    this.headroom+=ms;
    if(this.headroom<1600) return current;
    this.headroom=0;
    return nextDynamicDpr(current,ms,budget,device);
  }
}

/**
 * Dynamic resolution scaler: if the last frame exceeded 18 ms, drop DPR to 1.0.
 * Otherwise restore toward the quality cap.
 */
export function nextDynamicDpr(
  currentDpr: number,
  frameTimeMs: number,
  budget: PerfBudgetConfig,
  devicePixelRatio: number,
): number {
  const capped = clampDpr(devicePixelRatio, budget.dprCap);
  if (frameTimeMs > budget.frameTimeThrottleMs) {
    return budget.dprFloor;
  }
  if (currentDpr < capped) {
    return Math.min(capped, Math.max(budget.dprFloor, currentDpr + 0.25));
  }
  return capped;
}

export function evaluatePerfBudget(stats: PerfStats, budget: PerfBudgetConfig): PerfBudgetResult {
  const failures: string[] = [];
  if (stats.drawCalls > budget.maxDrawCalls) {
    failures.push(`draw calls ${stats.drawCalls} > ${budget.maxDrawCalls}`);
  }
  if (stats.visibleTriangles > budget.maxVisibleTriangles) {
    failures.push(`visible triangles ${stats.visibleTriangles} > ${budget.maxVisibleTriangles}`);
  }
  if (stats.textureVramMb > budget.maxTextureVramMb) {
    failures.push(`texture VRAM ${stats.textureVramMb} MB > ${budget.maxTextureVramMb} MB`);
  }
  if (budget.shadowMapSize > 0 && stats.shadowMapSize > budget.shadowMapSize) {
    failures.push(`shadow map ${stats.shadowMapSize} > ${budget.shadowMapSize}`);
  }
  if (stats.dpr > budget.dprCap + 1e-6) {
    failures.push(`DPR ${stats.dpr} > cap ${budget.dprCap}`);
  }
  return { ok: failures.length === 0, failures };
}

export function assertPerfBudget(stats: PerfStats, budget: PerfBudgetConfig = IPAD_PERF_BUDGET): void {
  const result = evaluatePerfBudget(stats, budget);
  if (!result.ok) {
    throw new Error(`Perf budget exceeded: ${result.failures.join("; ")}`);
  }
}

export function budgetForPreset(quality: GraphicsQualityPreset): PerfBudgetConfig {
  return budgetForQuality(quality);
}

export { IPAD_PERF_BUDGET, DESKTOP_PERF_BUDGET };
