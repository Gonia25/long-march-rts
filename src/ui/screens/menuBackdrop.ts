/**
 * Main-menu backdrop. Prefers a real-time WebGL2 Three.js diorama and falls
 * back to a painted canvas when GL is unavailable. DPR is capped at 1.5.
 * GL setup is deferred until after the menu chrome has painted so boot stays responsive.
 */

import { THEME_ERA_IDS, type ThemeEraId } from "../theme/types";
import { createFallbackBackdrop, type FallbackHandle } from "./diorama/fallback";
import { createDioramaRuntime, type DioramaHandle } from "./diorama/runtime";

export interface MenuBackdrop {
  canvas: HTMLCanvasElement;
  setEra(era: ThemeEraId): void;
  start(): void;
  stop(): void;
}

export function createMenuBackdrop(doc: Document, initial: ThemeEraId = "ancient"): MenuBackdrop {
  const canvas = doc.createElement("canvas");
  canvas.className = "lm-menu-canvas";
  canvas.dataset.testid = "menu-backdrop";
  canvas.dataset.era = initial;

  let era = initial;
  let handle: DioramaHandle | FallbackHandle | null = null;
  let started = false;
  let bootTimer = 0;

  const ensure = (): DioramaHandle | FallbackHandle => {
    if (handle !== null) return handle;
    handle = createDioramaRuntime(canvas, era) ?? createFallbackBackdrop(canvas, era);
    return handle;
  };

  return {
    canvas,
    setEra(next) {
      era = next;
      canvas.dataset.era = next;
      handle?.setEra(next);
    },
    start() {
      if (started) return;
      started = true;
      const boot = (): void => {
        bootTimer = 0;
        if (!started) return;
        ensure().start();
      };
      bootTimer = window.setTimeout(boot, 0);
    },
    stop() {
      started = false;
      if (bootTimer !== 0) {
        window.clearTimeout(bootTimer);
        bootTimer = 0;
      }
      handle?.stop();
      handle = null;
    },
  };
}

export function eraCycleOrder(): readonly ThemeEraId[] {
  return THEME_ERA_IDS;
}
