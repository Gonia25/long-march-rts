/**
 * Post-match statistics snapshot derived from SimWorld.
 * Labels come from ages.json / resources.json / modes.json.
 */

import type { DataRegistry } from "../data/registry";
import { SIM_TICK_HZ } from "../world/clock";
import { RESOURCE_CHANNEL_COUNT, getPlayerStock, type SimWorld } from "../worldState";

export interface MatchStatRow {
  label: string;
  values: string[];
}

export interface MatchStatistics {
  tick: number;
  durationSeconds: number;
  winner: number;
  players: string[];
  military: MatchStatRow[];
  economy: MatchStatRow[];
  tech: MatchStatRow[];
  score: MatchStatRow[];
  timeline: number[];
}

export function collectMatchStatistics(
  world: SimWorld,
  registry: DataRegistry,
  timeline: number[] = [],
): MatchStatistics {
  const players: string[] = [];
  for (let p = 0; p < world.players.count; p++) {
    const civ = registry.civilizations[world.players.civIndex[p] ?? 0];
    players.push(civ?.name ?? `Player ${p + 1}`);
  }

  const popValues: string[] = [];
  const ageValues: string[] = [];
  const defeatValues: string[] = [];
  for (let p = 0; p < world.players.count; p++) {
    popValues.push(String(world.players.pop[p] ?? 0));
    const ageId = world.players.age[p] ?? registry.ages[0]?.id ?? 1;
    const age = registry.ages.find((entry) => entry.id === ageId);
    ageValues.push(age?.name ?? String(ageId));
    defeatValues.push((world.players.defeated[p] ?? 0) === 1 ? "Defeated" : "Alive");
  }

  const economy: MatchStatRow[] = [];
  for (let r = 0; r < RESOURCE_CHANNEL_COUNT; r++) {
    const def = registry.resources.types[r];
    const values: string[] = [];
    for (let p = 0; p < world.players.count; p++) {
      values.push(String(getPlayerStock(world, p, r)));
    }
    economy.push({ label: def?.name ?? `Resource ${r}`, values });
  }

  const liveUnits: string[] = [];
  const liveBuildings: string[] = [];
  for (let p = 0; p < world.players.count; p++) {
    let units = 0;
    for (let i = 0; i < world.entities.count; i++) {
      if (world.entities.alive[i] === 1 && (world.entities.owner[i] ?? 0) === p) units += 1;
    }
    let buildings = 0;
    for (let i = 0; i < world.buildings.count; i++) {
      if (world.buildings.alive[i] === 1 && (world.buildings.owner[i] ?? 0) === p) buildings += 1;
    }
    liveUnits.push(String(units));
    liveBuildings.push(String(buildings));
  }

  return {
    tick: world.tick,
    durationSeconds: Math.floor(world.tick / SIM_TICK_HZ),
    winner: world.match.winner,
    players,
    military: [
      { label: "Live units", values: liveUnits },
      { label: "Live buildings", values: liveBuildings },
      { label: "Status", values: defeatValues },
    ],
    economy: [
      { label: "Population", values: popValues },
      ...economy,
    ],
    tech: [{ label: "Age", values: ageValues }],
    score: [
      { label: "Winner", values: [world.match.winner < 0 ? "None" : String(world.match.winner + 1)] },
      { label: "Map", values: [`${world.match.mapTypeId} / ${world.match.mapSizeId}`] },
    ],
    timeline: timeline.slice(),
  };
}

export function sampleTimelinePoint(world: SimWorld): number {
  let pop = 0;
  for (let p = 0; p < world.players.count; p++) pop += world.players.pop[p] ?? 0;
  return pop;
}

export function statsScreenPayload(
  stats: MatchStatistics,
  localPlayer = 0,
): {
  outcome: "victory" | "defeat";
  title: string;
  durationLabel: string;
  players: string[];
  military: MatchStatRow[];
  economy: MatchStatRow[];
  tech: MatchStatRow[];
  score: MatchStatRow[];
  timeline: number[];
} {
  const minutes = Math.floor(stats.durationSeconds / 60);
  const seconds = stats.durationSeconds % 60;
  const won = stats.winner === localPlayer || stats.winner < 0;
  return {
    outcome: stats.winner === localPlayer ? "victory" : won && stats.winner < 0 ? "victory" : "defeat",
    title: stats.winner === localPlayer ? "Victory" : "Defeat",
    durationLabel: `${minutes}:${String(seconds).padStart(2, "0")}`,
    players: stats.players,
    military: stats.military,
    economy: stats.economy,
    tech: stats.tech,
    score: stats.score,
    timeline: stats.timeline,
  };
}
