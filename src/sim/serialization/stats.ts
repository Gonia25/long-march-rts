/**
 * Post-match statistics snapshot derived from SimWorld.
 * Labels come from ages.json / resources.json / modes.json.
 */

import { arePlayersAllied } from "./matchRules";
import { researchedByteIndex } from "../world/matchState";
import type { PlayerTotals } from "../world/playerLedger";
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
  /** Includes live allies sharing the winner's victory. */
  victors?: number[];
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
  totals?: readonly PlayerTotals[],
  resigned = false,
): MatchStatistics {
  const players: string[] = [];
  for (let p = 0; p < world.players.count; p++) {
    const civ = registry.civilizations[world.players.civIndex[p] ?? 0];
    players.push(civ?.name ?? `Player ${p + 1}`);
  }

  const victors = resigned || world.match.winner < 0 ? [] :
    Array.from({ length: world.players.count }, (_, p) => p).filter(p =>
      p === world.match.winner ||
      (!world.players.defeated[p] && arePlayersAllied(world, p, world.match.winner)));
  const popValues: string[] = [];
  const ageValues: string[] = [];
  const defeatValues: string[] = [];
  for (let p = 0; p < world.players.count; p++) {
    popValues.push(String(world.players.pop[p] ?? 0));
    const ageId = world.players.age[p] ?? registry.ages[0]?.id ?? 1;
    const age = registry.ages.find((entry) => entry.id === ageId);
    ageValues.push(age?.name ?? String(ageId));
    defeatValues.push(resigned && p===0 ? "Resigned" : victors.includes(p) ? "Victor" :
      (world.players.defeated[p] ?? 0) === 1 ? "Defeated" : "Alive");
  }

  const economy: MatchStatRow[] = [];
  const delivered: MatchStatRow[] = [];
  for (let r = 0; r < RESOURCE_CHANNEL_COUNT; r++) {
    const def = registry.resources.types[r];
    const values: string[] = [];
    for (let p = 0; p < world.players.count; p++) {
      values.push(String(getPlayerStock(world, p, r)));
    }
    const label=def?.name ?? "Resource "+r;
    economy.push({ label, values });
    if (totals) delivered.push({label,values:players.map((_,p)=>String(totals[p]?.delivered[r]??0))});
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

  const advances=players.map((_,p)=>{
    let count=0;
    for(let i=0;i<Math.min(64,registry.technologies.length);i++){
      const {byte,bit}=researchedByteIndex(p,i);
      if(((world.match.researchedBits[byte]??0) & (1<<bit))!==0) count++;
    }
    return String(count);
  });
  const resultRows:MatchStatRow[]=totals ? [
    {label:"Units lost",values:players.map((_,p)=>String(totals[p]?.unitLosses??0))},
    {label:"Buildings lost",values:players.map((_,p)=>String(totals[p]?.buildingsLost??0))},
  ]:[];
  return {
    tick: world.tick,
    durationSeconds: Math.floor(world.tick / SIM_TICK_HZ),
    winner: resigned ? -1 : world.match.winner,
    victors,
    players,
    military: [
      { label: "Live units", values: liveUnits },
      { label: "Live buildings", values: liveBuildings },
      ...resultRows,
      { label: "Status", values: defeatValues },
    ],
    economy: [
      { label: "Population", values: popValues },
      ...(totals ? [{label:"Peak population",values:players.map((_,p)=>String(totals[p]?.peakPopulation??0))}]:[]),
      ...economy,
    ],
    tech: [
      {label:"Age",values:ageValues},
      {label:"Technologies",values:advances},
    ],
    score: delivered.length ? delivered : [{label:"Result",values:defeatValues}],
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
  const victory = stats.victors?.includes(localPlayer) ?? stats.winner === localPlayer;
  return {
    outcome: victory ? "victory" : "defeat",
    title: victory ? "Victory" : "Defeat",
    durationLabel: `${minutes}:${String(seconds).padStart(2, "0")}`,
    players: stats.players,
    military: stats.military,
    economy: stats.economy,
    tech: stats.tech,
    score: stats.score,
    timeline: stats.timeline,
  };
}
