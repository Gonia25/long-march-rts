import { describe, expect, it } from "vitest";
import {
  duelInsight, isHearthDuel, matchClock, nearestSample, populationChart, sampleTime, statNumber,
} from "./hearthReport";
import type { StatsScreenData } from "./types";

function duel(patch: Partial<StatsScreenData> = {}): StatsScreenData {
  return {
    outcome: "defeat", title: "Defeat", durationLabel: "0:03",
    players: ["Valen Riverfolk", "Khorvath Iron-Clans"],
    military: [
      { label: "Units lost", values: ["0", "0"] },
      { label: "Status", values: ["Resigned", "Alive"] },
    ],
    economy: [
      { label: "Food", values: ["400", "165"] },
      { label: "Wood", values: ["400", "195"] },
    ],
    tech: [{ label: "Age", values: ["Primal Age", "Primal Age"] }],
    score: [
      { label: "Food", values: ["0", "75"] },
      { label: "Wood", values: ["0", "15"] },
    ],
    timeline: [12, 13, 14, 14], ...patch,
  };
}

describe("Hearth Age population history", () => {
  it("keeps the last reading at an exact tick without adding a spurious extra second", () => {
    const data = duel({ elapsedSeconds: 3, populationHistory: [[6, 6, 6, 6], [6, 7, 8, 8]] });
    const chart = populationChart(data);
    expect([chart.start, chart.end, chart.last]).toEqual([1, 3, 2]);
    expect(chart.series).toEqual([[6, 6, 6], [6, 7, 8]]);
    expect(data.populationHistory?.[0]).toHaveLength(4);
  });

  it("offers a real fractional final sample to touch and keyboard scrubbing", () => {
    const chart = populationChart(duel({ elapsedSeconds: 3.25, timeline: [12, 13, 14, 15] }));
    expect(chart.start).toBe(1);
    expect(nearestSample(chart, -1)).toBe(0);
    expect(nearestSample(chart, 2.1 / 2.25)).toBe(2);
    expect(nearestSample(chart, 2.15 / 2.25)).toBe(3);
    expect(nearestSample(chart, 2)).toBe(3);
    expect(sampleTime(chart, 2)).toBe(3);
    expect(matchClock(sampleTime(chart, 3), true)).toBe("0:03.25");
    expect(matchClock(3601.05, true)).toBe("60:01.05");
  });

  it("anchors partial histories at the end and never splits an old total into player estimates", () => {
    const chart = populationChart(duel({ durationLabel: "2:03", populationHistory: [[6], [7]] }));
    expect(chart.series).toEqual([[12, 13, 14]]);
    expect([chart.start, chart.end]).toEqual([121, 123]);
    expect(chart.ceiling % 2).toBe(0);
  });

  it("represents an immediate surrender with one point, and an empty log with none", () => {
    const chart = populationChart(duel({ elapsedSeconds: .25, timeline: [12] }));
    expect([chart.last, chart.start, chart.end]).toEqual([0, .25, .25]);
    expect(populationChart(duel({ timeline: [] })).last).toBe(-1);
  });
});

describe("Hearth Age duel feedback", () => {
  it("leaves later ages, incomplete ledgers, preview data and multiplayer tables intact", () => {
    expect(isHearthDuel(duel())).toBe(true);
    expect(isHearthDuel(duel({ tech: [{label:"Age", values:["Hearth Age", "Hearth Age"]}] }))).toBe(true);
    expect(isHearthDuel(duel({ tech: [{label:"Age", values:["Primal Age", "Age of Agriculture"]}] }))).toBe(false);
    expect(isHearthDuel(duel({ score: [] }))).toBe(false);
    expect(isHearthDuel(duel({ score: [{label:"Overall",values:["1","2"]}] }))).toBe(false);
    expect(isHearthDuel(duel({ players: ["A", "B", "C"] }))).toBe(false);
  });

  it("reports deliveries even if unspent stocks imply the opposite lead", () => {
    const data = duel();
    const insight = duelInsight(data, populationChart(data));
    expect(insight.evidence).toBe("You delivered 0 food. Your rival delivered 75.");
    expect(insight.resource).toBe("Food");
    expect(insight.advice).toContain("berries");
    data.score[0]!.values.reverse();
    expect(duelInsight(data, populationChart(data)).advice).toContain("train civilians");
    expect(statNumber("12532")).toBe("12,532");
    expect(statNumber("Primal Age")).toBe("Primal Age");
  });

  it("shows a real 30-second decline in the losing population without equating it to kills", () => {
    const yours = Array<number>(33).fill(20);
    const rival = [12, ...Array<number>(30).fill(24), 9, 9];
    const data = duel({
      outcome: "victory", durationLabel: "0:32", timeline: rival.map(n => n + 20),
      populationHistory: [yours, rival],
    });
    const insight = duelInsight(data, populationChart(data));
    expect(insight.interval).toEqual([1, 31]);
    expect(insight.evidence).toBe("Your rival’s population fell from 24 to 9 between 0:02 and 0:32.");
    expect(insight.advice).toContain("ram");
  });

  it("addresses a stalled opening before suggesting battle tactics", () => {
    const data = duel({ timeline: [12, 13, 10, 10], populationHistory: [[6, 6, 3, 3], [6, 7, 7, 7]] });
    expect(duelInsight(data, populationChart(data)).heading).toBe("Food supply");
    data.score[0]!.values[0] = "30";
    const insight = duelInsight(data, populationChart(data));
    expect(insight.interval).toEqual([0, 2]);
    expect(insight.advice).toContain("shaman");
  });

  it("uses recorded loss counts when only a combined history is available", () => {
    const data = duel({ outcome: "victory", military: [{label:"Units lost", values:["1","7"]}] });
    const insight = duelInsight(data, populationChart(data));
    expect(insight.evidence).toBe("You lost 1 unit. Your rival lost 7.");
    expect(insight.interval).toBeUndefined();
  });

  it("explains the sovereign objective even when the loser has more survivors", () => {
    const data = duel({ conclusion: "Your sovereign fell", military: [{label:"Live units", values:["16","1"]}] });
    const insight = duelInsight(data, populationChart(data));
    expect(insight.evidence).toBe("You finished with 16 units. Your rival had 1.");
    expect(insight.advice).toContain("sovereign");
  });

  it("makes no claim of an advantage in a level draw or an empty opening", () => {
    const data = duel({ outcome: "draw", score: [{label:"Food", values:["0","0"]}] });
    expect(duelInsight(data, populationChart(data)).evidence).toContain("Neither side");
    data.score[0]!.values = ["750","750"];
    expect(duelInsight(data, populationChart(data)).evidence).toContain("same amount");
  });
});
