import { fxFromInt, type Fixed } from "../math/fixed";
import type { PlayerCommand } from "../types";
import type { DirectorContext } from "./types";

export function pushCommand(ctx: DirectorContext, command: PlayerCommand): void {
  ctx.commands.push(command);
}

export function tileCenter(tile: number): Fixed {
  return fxFromInt(tile);
}

export function cmdTick(ctx: DirectorContext): number {
  return ctx.world.tick;
}
