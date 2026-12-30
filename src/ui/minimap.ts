/** Empire Earth-style minimap painter. Colors come from resource/building data. */

import type { DataRegistry } from "../sim/data/registry";
import type { InputWorldView } from "../input/types";

export function minimapNormFromEvent(canvas: HTMLCanvasElement, ev: PointerEvent): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const x = rect.width === 0 ? 0 : (ev.clientX - rect.left) / rect.width;
  const y = rect.height === 0 ? 0 : (ev.clientY - rect.top) / rect.height;
  return { x: clamp01(x), y: clamp01(y) };
}

export function drawMinimap(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  world: InputWorldView,
  registry: DataRegistry,
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#1a2418";
  ctx.fillRect(0, 0, width, height);

  const sx = world.mapWidth === 0 ? 0 : width / world.mapWidth;
  const sy = world.mapHeight === 0 ? 0 : height / world.mapHeight;

  for (const site of world.resources) {
    if (!site.alive) continue;
    const def = registry.resources.types.find((t) => t.id === site.resourceId);
    ctx.fillStyle = def?.color_hex ?? "#c4b19a";
    ctx.fillRect(site.tileX * sx, site.tileY * sy, Math.max(sx, 1), Math.max(sy, 1));
  }

  for (const building of world.buildings) {
    if (!building.alive) continue;
    ctx.fillStyle = building.owner === world.playerId ? "#d4a054" : "#c94a38";
    ctx.fillRect(building.tileX * sx, building.tileY * sy, Math.max(sx * 2, 2), Math.max(sy * 2, 2));
  }

  for (const entity of world.entities) {
    if (!entity.alive) continue;
    ctx.fillStyle = entity.owner === world.playerId ? "#9dcc8a" : "#f0a0a0";
    ctx.fillRect(entity.x * sx, entity.y * sy, 2, 2);
  }
}

function clamp01(n: number): number {
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}
