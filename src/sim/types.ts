/**
 * Shared simulation contracts for later waves.
 * Gameplay numbers are never declared here — they are loaded from `/data/*.json`.
 */

import type { Fixed } from "./math/fixed";

/** Six resource identifiers as stored in `data/resources.json`. */
export type ResourceId = string;

/** Integer resource stockpile keyed by {@link ResourceId}. */
export type ResourceStock = Record<ResourceId, number>;

/** 16.16 resource stockpile keyed by {@link ResourceId}. */
export type ResourceStockFx = Record<ResourceId, Fixed>;

/** Armor class id from `data/armor_damage_matrix.json`. */
export type ArmorClassId = string;

/** Damage class id from `data/armor_damage_matrix.json`. */
export type DamageClassId = string;

/** Stable string id used by units, buildings, techs, civs, maps, and modes. */
export type ContentId = string;

/**
 * Commands issued by a player (human, AI, or replay).
 * Positions and ranges are Fixed 16.16. Entity ids are SoA slot indices.
 */
export type PlayerCommand =
  | MoveCommand
  | AttackCommand
  | AttackMoveCommand
  | PatrolCommand
  | GatherCommand
  | BuildCommand
  | RepairCommand
  | PopulateCommand
  | DeliverCommand
  | StopCommand
  | HoldPositionCommand
  | TrainCommand
  | ResearchCommand
  | EmbarkCommand
  | LandCommand
  | AbilityCommand
  | AgeUpCommand
  | RallyCommand
  | AutoGatherCommand
  | ClearRallyCommand
  | ReleaseResidentsCommand
  | CancelLastCommand
  | StanceCommand;

interface CommandBase {
  /** Simulation tick this command is scheduled for. */
  tick: number;
  /** Player slot that issued the command. */
  playerId: number;
}

export interface MoveCommand extends CommandBase {
  type: "move";
  entityIds: readonly number[];
  x: Fixed;
  y: Fixed;
}

export interface AttackCommand extends CommandBase {
  type: "attack";
  entityIds: readonly number[];
  targetId: number;
  targetKind: EntityKind;
}

export interface AttackMoveCommand extends CommandBase {
  type: "attackMove";
  entityIds: readonly number[];
  x: Fixed;
  y: Fixed;
}

/** Patrol each selected unit between its issue position and the tapped
 * waypoint, using native attack-move awareness on both legs. */
export interface PatrolCommand extends CommandBase {
  type: "patrol";
  entityIds: readonly number[];
  x: Fixed;
  y: Fixed;
}

export interface GatherCommand extends CommandBase {
  type: "gather";
  entityIds: readonly number[];
  siteId: number;
}

export interface BuildCommand extends CommandBase {
  type: "build";
  entityIds: readonly number[];
  buildingId: ContentId;
  x: Fixed;
  y: Fixed;
}

export interface RepairCommand extends CommandBase {
  type: "repair";
  entityIds: readonly number[];
  buildingSlot: number;
}

/** At a fort an empty selection means deploy the sheltered infantry. */
export interface PopulateCommand extends CommandBase {
  type: "populate";
  entityIds: readonly number[];
  buildingSlot: number;
}

/** Bank the selected carriers' current loads at a particular drop-off. */
export interface DeliverCommand extends CommandBase {
  type: "deliver";
  entityIds: readonly number[];
  buildingSlot: number;
}

export interface StopCommand extends CommandBase {
  type: "stop";
  entityIds: readonly number[];
}

export interface HoldPositionCommand extends CommandBase {
  type: "holdPosition";
  entityIds: readonly number[];
}

export interface TrainCommand extends CommandBase {
  type: "train";
  buildingSlot: number;
  unitId: ContentId;
}

export interface ResearchCommand extends CommandBase {
  type: "research";
  buildingSlot: number;
  techId: ContentId;
}

export interface EmbarkCommand extends CommandBase {
  type:"embark";
  transport:number;
  entityIds:readonly number[];
}
export interface LandCommand extends CommandBase {
  type:"land";
  transport:number;
  x:Fixed;
  y:Fixed;
}

export interface AbilityCommand extends CommandBase {
  type: "ability";
  action: import("./data/actions").SpecialAction;
  /** A building slot for Launch, a unit slot for a seer. */
  source: number;
  x: Fixed;
  y: Fixed;
}

export interface AgeUpCommand extends CommandBase {
  type: "ageUp";
  buildingSlot: number;
}

export interface RallyCommand extends CommandBase {
  type: "rally";
  buildingSlot: number;
  x: Fixed;
  y: Fixed;
}

/** Optional, explicit per-Home-Base orders (homeOrdersVersion 1 only). */
export interface AutoGatherCommand extends CommandBase {
  type: "autoGather";
  buildingSlot: number;
  enabled: boolean;
}

export interface ClearRallyCommand extends CommandBase {
  type: "clearRally";
  buildingSlot: number;
}

export interface ReleaseResidentsCommand extends CommandBase {
  type: "releaseResidents";
  buildingSlot: number;
}

export interface CancelLastCommand extends CommandBase {
  type: "cancelLast";
  buildingSlot: number;
  /** Ignore a stale tap if production has advanced since the last snapshot. */
  expectedLength: number;
}

export interface StanceCommand extends CommandBase {
  type: "stance";
  entityIds: readonly number[];
  stance: UnitStance;
}

export function isHomeOrder(command:PlayerCommand):command is AutoGatherCommand|ClearRallyCommand|ReleaseResidentsCommand {
  return command.type==="autoGather"||command.type==="clearRally"||command.type==="releaseResidents";
}

/** What a SoA slot refers to when a command names a target. */
export type EntityKind = "unit" | "building" | "resourceSite";

/** Military stance values used by Stop / Hold / Persistent Orders. */
export type UnitStance = "aggressive" | "defensive" | "standGround" | "hold";

/** Discriminant union of every {@link PlayerCommand} type tag. */
export type PlayerCommandType = PlayerCommand["type"];

/** Result of attempting to enqueue a command. */
export interface CommandEnqueueResult {
  ok: boolean;
  reason?: string;
}
