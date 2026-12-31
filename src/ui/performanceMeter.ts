import type { PerfStats } from "../render/types";

interface FrameSample {
  fps: number;
  p95Ms: number;
}

/** RAF intervals between painted game frames, including stalls. The game's
 * capped animation step and callbacks while paused would distort this. */
export class PerformanceMeter {
  private start = 0;
  private previous: number | undefined;
  private readonly intervals: number[] = [];

  reset(): void {
    this.previous = undefined;
    this.intervals.length = 0;
  }

  frame(now: number): FrameSample | undefined {
    if (this.previous === undefined || now < this.previous) {
      this.reset();
      this.start = this.previous = now;
      return;
    }
    if (now === this.previous) return;
    this.intervals.push(now - this.previous);
    this.previous = now;
    const elapsed = now - this.start;
    if (elapsed < 1000) return;
    const count = this.intervals.length;
    this.intervals.sort((a,b) => a - b);
    const p95Ms = this.intervals[Math.ceil(count * .95) - 1]!;
    this.intervals.length = 0;
    this.start = now;
    return {fps: Math.round(count * 1000 / elapsed), p95Ms};
  }
}

export function performanceLabel(sample: FrameSample, stats: Pick<PerfStats,"drawCalls"|"visibleTriangles">): string {
  return "FPS " + sample.fps + "    p95 " + sample.p95Ms.toFixed(1) + " ms\n" +
    stats.drawCalls + " calls   " + stats.visibleTriangles.toLocaleString("en-US") + " tris";
}
