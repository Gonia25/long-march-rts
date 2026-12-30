/**
 * AI opponent contracts. Gameplay numbers are never declared here.
 */

import type { DataRegistry } from "../data/registry";
import type { Fixed } from "../math/fixed";
import type { PlayerCommand } from "../types";
import type { SimWorld } from "../worldState";

/** Lobby AI difficulty ids matching `/data/modes.json` `ai_difficulties`. */
export type AIDifficulty = "easy" | "normal" | "hard" | "brutal";

/** Fog cell values from BUILD_PLAN: 0 Unexplored, 1 Shroud, 2 Visible. */
export const FOG_UNEXPLORED = 0;
export const FOG_SHROUD = 1;
export const FOG_VISIBLE = 2;

export interface FogGrid {
  readonly width: number;
  readonly height: number;
  /** Row-major `y * width + x`. */
  readonly cells: Uint8Array;
}

export interface DetectorAura {
  readonly x: Fixed;
  readonly y: Fixed;
  readonly radiusTilesFx: Fixed;
}

export interface AIRuntime {
  registry: DataRegistry;
  mapWidth: number;
  mapHeight: number;
  /** Per-player fog grids. AI reads only `fogByPlayer[playerId]`. */
  fogByPlayer: FogGrid[];
  /** Per-player detector auras used to reveal cloaked enemies. */
  detectorsByPlayer: DetectorAura[][];
  researchedTechs: Set<string>[];
  /** Buildings currently under construction, keyed by building slot. */
  completedBuildings: Uint8Array;
  populatedCivilians: Uint8Array;
  ageUpInProgress: Uint8Array;
}

export interface ScoutedEnemy {
  slot: number;
  kind: "unit" | "building";
  typeId: string;
  armorClass: string;
  damageClass: string;
  x: Fixed;
  y: Fixed;
  hp: number;
  cloaked: boolean;
}

export interface AIPerception {
  playerId: number;
  age: number;
  civilians: number[];
  military: number[];
  idleCivilians: number[];
  idleMilitary: number[];
  ownBuildings: number[];
  scoutedEnemies: ScoutedEnemy[];
  visibleEnemyBuildings: ScoutedEnemy[];
}

export interface DirectorContext {
  world: SimWorld;
  runtime: AIRuntime;
  playerId: number;
  difficulty: AIDifficulty;
  perception: AIPerception;
  commands: PlayerCommand[];
}

export type AIDirector = (ctx: DirectorContext) => void;
