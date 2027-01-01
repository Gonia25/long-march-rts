import type { StatsRow, StatsScreenData } from "./types";

/** The first three ages share a theme. Only use duel comparisons for two
 * Hearth Age players with a complete ledger. Other reports keep every column. */
export function isHearthDuel(data: StatsScreenData): boolean {
  const age = data.tech.find(row => row.label === "Age");
  return data.players.length === 2 && age?.values.length === 2 &&
    age.values.every(name => name === "Primal Age" || name === "Hearth Age") &&
    data.military.some(row => row.label === "Status") && data.score.length > 0 &&
    data.score.every(row => pair(row) && data.economy.some(stock => stock.label === row.label));
}

export function matchClock(seconds: number, precise = false): string {
  const fraction = precise && !Number.isInteger(seconds) ? (seconds % 1).toFixed(2).slice(1) : "";
  return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0") + fraction;
}

export interface PopulationChart {
  series: number[][];
  start: number;
  end: number;
  last: number;
  ceiling: number;
}

/** Whole-second ticks start at 0:01. A partial saved history can start later.
 * On an exact second the final report duplicates that tick, so keep only the
 * final reading for that instant. Never infer player shares of a saved total. */
export function populationChart(data: StatsScreenData): PopulationChart {
  const { populationHistory, timeline } = data;
  const [minutes = 0, seconds = 0] = data.durationLabel.split(":").map(Number);
  const reported = data.elapsedSeconds ?? (minutes * 60 + seconds);
  const end = Number.isFinite(reported) ? reported : Math.max(0, timeline.length - 1);
  const rows = populationHistory?.length === 2 && populationHistory.every(row =>
    row.length === timeline.length && row.every(v => Number.isFinite(v) && v >= 0))
    ? populationHistory : [timeline];
  const duplicate = Number.isInteger(end) && timeline.length > 1;
  const series = duplicate ? rows.map(row => [...row.slice(0, -2), row.at(-1)!]) : rows;
  const last = series[0]!.length - 1;
  const start = last <= 0 ? end : Math.ceil(end) - last;
  let peak = 1;
  for (const row of series) for (const value of row) peak = Math.max(peak, value);
  const step = peak > 32 ? 10 : peak > 12 ? 4 : 2;
  return { series, start, end, last, ceiling: Math.ceil((peak + 1) / step) * step };
}

export function sampleTime(chart: PopulationChart, index: number): number {
  return index === chart.last ? chart.end : chart.start + index;
}

/** Nearest real sample, including the potentially short final interval. */
export function nearestSample(chart: PopulationChart, fraction: number): number {
  const span = chart.end - chart.start;
  const offset = Math.max(0, Math.min(1, fraction)) * span;
  return offset >= (chart.last - 1 + span) / 2 ? chart.last : Math.round(offset);
}

export interface DuelInsight {
  heading: string;
  evidence: string;
  advice: string;
  portrait: string;
  interval?: [number, number];
  resource?: string;
}

const resourceAdvice: Record<string, [gather: string, spend: string]> = {
  Food: [
    "Gather berries first. Spend the food on more civilians at your Home Base.",
    "Use early food deliveries to train civilians while the War Camp trains clubmen.",
  ],
  Water: [
    "Send civilians to the river early to keep the War Camp supplied with water.",
    "Train rock slingers at the Sling Grounds and protect them with clubmen.",
  ],
  Wood: [
    "Build a Timber Yard near the forest to shorten the walk back with each load.",
    "Use timber for dwellings before your village reaches its population limit.",
  ],
  Stone: [
    "Gather stone close to camp so you can keep training rock slingers.",
    "Put your stone toward ram carts. Send clubmen along to protect them.",
  ],
  Gold: [
    "Assign a civilian to gold before you start training shamans.",
    "Train shamans at the Hearth Sanctuary to heal wounded units behind the front line.",
  ],
  Copper: [
    "Gather copper early if you plan to expand with a Supply Outpost.",
    "Place a Supply Outpost near distant resources to shorten delivery trips.",
  ],
};

function pair(row?: StatsRow): [number, number] | undefined {
  if (!row || row.values.length !== 2 || row.values.some(v => !/^\d+$/.test(v))) return;
  return [Number(row.values[0]), Number(row.values[1])];
}

export function statNumber(value: string): string {
  return /^\d{4,}$/.test(value) ? Number(value).toLocaleString("en-US") : value;
}

function supplyInsight(rows: readonly StatsRow[]): DuelInsight | undefined {
  let gap = 0;
  let supply: DuelInsight | undefined;
  for (const row of rows) {
    const amounts = pair(row);
    const advice = resourceAdvice[row.label];
    if (!amounts || !advice) continue;
    const difference = Math.abs(amounts[0] - amounts[1]);
    if (difference <= gap) continue;
    gap = difference;
    supply = {
      heading: row.label + " supply",
      evidence: "You delivered " + statNumber(row.values[0]!) + " " + row.label.toLowerCase() +
        ". Your rival delivered " + statNumber(row.values[1]!) + ".",
      resource: row.label, advice: amounts[0] > amounts[1] ? advice[1] : advice[0], portrait: "civilian_f",
    };
  }
  return supply;
}

/** Contrast one observed difference with a suggestion. The report never
 * treats a population drop as a kill, or a stockpile as earned resources. */
export function duelInsight(data: StatsScreenData, chart: PopulationChart): DuelInsight {
  const won = data.outcome === "victory";
  const survivors = pair(data.military.find(r => r.label === "Live units"));
  if (data.conclusion?.includes("sovereign") && survivors) {
    return {
      heading: won ? "Target the sovereign" : "Guard your sovereign",
      evidence: "You finished with " + survivors[0] + (survivors[0] === 1 ? " unit." : " units.") +
        " Your rival had " + survivors[1] + ".",
      advice: won ? "Use clubmen to hold the enemy line while slingers focus on the sovereign."
        : "Shield your sovereign with clubmen. Keep a shaman close enough to heal.",
      portrait: won ? "slinger" : "shaman",
    };
  }
  const guard = "Keep clubmen in front of your slingers. Pull wounded units back to a shaman.";
  const press = "When enemy numbers fall, send a ram with clubmen to guard it.";
  const losses = pair(data.military.find(r => r.label === "Units lost"));
  const side = won ? 1 : 0;
  const supply = supplyInsight(data.score);
  if (!won && supply && data.score.every(row => pair(row)?.[0] === 0)) return supply;
  if (chart.series.length === 2) {
    const row = chart.series[side]!;
    let from = 0, to = 0;
    for (let i = 1; i < row.length; i++) {
      const first = Math.max(i - 30, 0);
      if (row[first]! - row[i]! > row[from]! - row[to]!) { from = first; to = i; }
    }
    if (row[from]! - row[to]! >= 3) {
      return {
        heading: won ? "Press the advantage" : "Protect your forces",
        evidence: (won ? "Your rival’s" : "Your") + " population fell from " + row[from] +
          " to " + row[to] + " between " + matchClock(sampleTime(chart, from)) + " and " +
          matchClock(sampleTime(chart, to), true) + ".",
        portrait: won ? "spiked_ram_cart" : "shaman",
        interval: [from, to],
        advice: won ? press : guard,
      };
    }
  }
  if (losses && losses[side] > losses[1 - side]!) {
    return {
      heading: won ? "Fewer losses" : "Protect your forces",
      evidence: "You lost " + losses[0] + (losses[0] === 1 ? " unit." : " units.") +
        " Your rival lost " + losses[1] + ".",
      advice: won ? press : guard, portrait: won ? "clubman" : "shaman",
    };
  }
  if (supply) return supply;
  const population = pair(data.economy.find(r => r.label === "Peak population"));
  if (population && population[0] !== population[1]) {
    return {
      heading: "Village growth",
      evidence: "Your population peaked at " + population[0] + ". Your rival peaked at " + population[1] + ".",
      portrait: "civilian", advice: "Queue civilians at the Home Base and build a dwelling before you hit the population limit.",
    };
  }
  const empty = data.score.every(row => pair(row)?.every(n => n === 0));
  const equal = data.score.every(row => row.values[0] === row.values[1]);
  return {
    heading: "Opening move", portrait: "civilian_f",
    evidence: empty ? "Neither side made a delivery before the match ended." :
      equal ? "Both sides delivered the same amount of each resource." : data.durationLabel + " of play.",
    advice: resourceAdvice.Food![0],
  };
}
