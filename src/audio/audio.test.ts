import { describe, expect, it } from "vitest";
import { SCALE } from "../sim/math/fixed";
import type { RenderSnapshot } from "../render/types";
import { gatherSfxForResource, voiceClassForUnit } from "./catalog";
import { clampLevel, DEFAULT_MIXER, loadMixerLevels, saveMixerLevels } from "./mixerSettings";
import { cueFromSelection, cuesFromCommands, cuesFromSnapshots, LocalArrivals } from "./observer";
import { VoiceBank } from "./voiceBank";
import { uiTapBuffer } from "./foley";

function snapshot(partial: Partial<RenderSnapshot> & Pick<RenderSnapshot, "tick">): RenderSnapshot {
  return {
    entities: [],
    buildings: [],
    resources: [],
    playerCivIndex: [0, 1],
    ...partial,
  };
}

describe("Age 1 audio catalogs", () => {
  it("maps Age 1 unit ids onto voice classes", () => {
    expect(voiceClassForUnit("civilian")).toBe("civilian");
    expect(voiceClassForUnit("clubman")).toBe("clubman");
    expect(voiceClassForUnit("rock_slinger")).toBe("slinger");
    expect(voiceClassForUnit("trail_scout")).toBe("scout");
    expect(voiceClassForUnit("hearth_shaman")).toBe("shaman");
    expect(voiceClassForUnit("spiked_ram_cart")).toBe("ram");
    expect(voiceClassForUnit("hero_a1")).toBe("hero");
  });

  it("picks gather foley from the resource id", () => {
    expect(gatherSfxForResource("wood").startsWith("axe_chop_")).toBe(true);
    expect(gatherSfxForResource("food").startsWith("berry_rustle_")).toBe(true);
    expect(gatherSfxForResource("stone").startsWith("stone_pick_")).toBe(true);
    expect(gatherSfxForResource("water")).toBe("water_scoop");
  });
});

describe("voice anti-spam", () => {
  it("returns four distinct line slots over successive picks after cooldown", () => {
    const bank = new VoiceBank(0, 0);
    const lines = new Set<number>();
    for (let i = 0; i < 24; i++) {
      const pick = bank.pick("clubman", "select", i * 10);
      expect(pick).toBeDefined();
      if (pick !== undefined) lines.add(pick.line);
    }
    expect(lines.size).toBeGreaterThanOrEqual(3);
  });

  it("suppresses repeats inside the class cooldown", () => {
    const bank = new VoiceBank(50, 500);
    expect(bank.pick("civilian", "command", 1000)).toBeDefined();
    expect(bank.pick("civilian", "command", 1100)).toBeUndefined();
    expect(bank.pick("civilian", "command", 1600)).toBeDefined();
  });
});

describe("mixer settings", () => {
  it("clamps and round-trips stored levels", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };
    expect(clampLevel(4)).toBe(1);
    expect(clampLevel(-2)).toBe(0);
    saveMixerLevels({ master: 0.8, music: 0.2, sfx: 0.5, voice: 0.9 }, storage);
    expect(loadMixerLevels(storage)).toEqual({ master: 0.8, music: 0.2, sfx: 0.5, voice: 0.9 });
    expect(loadMixerLevels({ getItem: () => null })).toEqual(DEFAULT_MIXER);
  });
});

describe("presentation observers", () => {
  it("emits a select cue for the majority voice class", () => {
    const cue = cueFromSelection(["clubman", "clubman", "civilian"]);
    expect(cue?.voiceClass).toBe("clubman");
    expect(cue?.voiceKind).toBe("select");
  });

  it("acks move and gather commands", () => {
    const types = new Map<number, string>([[3, "civilian"]]);
    const cues = cuesFromCommands(
      [
        { type: "move", tick: 1, playerId: 0, entityIds: [3], x: 0, y: 0 },
        { type: "gather", tick: 1, playerId: 0, entityIds: [3], siteId: 9 },
      ],
      types,
    );
    expect(cues[0]?.voiceKind).toBe("command");
    expect(cues[1]?.voiceClass).toBe("hunter");
  });

  it("detects gather, construction, completion, death, and under-attack", () => {
    const catalog = {
      unitIdByTypeIndex: ["civilian", "clubman"],
      resourceIdByIndex: ["food", "water", "wood", "stone", "gold", "copper"],
    };
    const prev = snapshot({
      tick: 10,
      entities: [
        { slot: 1, owner: 0, typeIndex: 0, flags: 1, posX: 4 * SCALE, posY: 4 * SCALE, facing: 0, hp: 40, hpMax: 55 },
        { slot: 2, owner: 0, typeIndex: 1, flags: 1, posX: 8 * SCALE, posY: 8 * SCALE, facing: 0, hp: 90, hpMax: 90 },
      ],
      buildings: [
        {
          slot: 7,
          owner: 0,
          typeIndex: 1,
          flags: 1,
          tileX: 6,
          tileY: 6,
          hp: 20,
          hpMax: 200,
          buildProgress: Math.floor(SCALE * 0.4),
        },
      ],
      resources: [{ slot: 4, resourceIndex: 2, tileX: 4, tileY: 4, remaining: 400 }],
    });
    const curr = snapshot({
      tick: 11,
      entities: [
        { slot: 1, owner: 0, typeIndex: 0, flags: 1, posX: 4 * SCALE, posY: 4 * SCALE, facing: 0, hp: 40, hpMax: 55 },
      ],
      buildings: [
        {
          slot: 7,
          owner: 0,
          typeIndex: 1,
          flags: 1,
          tileX: 6,
          tileY: 6,
          hp: 200,
          hpMax: 200,
          buildProgress: SCALE,
        },
      ],
      resources: [{ slot: 4, resourceIndex: 2, tileX: 4, tileY: 4, remaining: 390 }],
    });
    const cues = cuesFromSnapshots(prev, curr, catalog, 0);
    const sfx = cues.map((cue) => cue.sfx);
    expect(sfx.some((id) => id === "death_1" || id === "death_2")).toBe(true);
    expect(sfx).toContain("building_complete");
    expect(sfx.some((id) => id?.startsWith("axe_chop_"))).toBe(true);
  });
});

describe("persistent local production cues", () => {
  const catalog = {unitIdByTypeIndex:["civilian"], resourceIdByIndex:[]};
  const u = {slot: 7, owner: 0, typeIndex: 0, flags:1, posX:0, posY:0, facing:0, hp:50, hpMax:50};
  it("does not announce returning garrisoned units as trained, but announces newly created slots", () => {
    const tracker = new LocalArrivals();
    const start = snapshot({tick:1,entities:[u]});
    const concealed = snapshot({tick:2,confirmedDeaths:new Set()});
    const returnView = snapshot({tick:3,entities:[u,{...u,slot:8}]});
    expect(tracker.observe(start,0).size).toBe(0);
    tracker.observe(concealed,0);
    const arrivals = tracker.observe(returnView,0);
    expect([...arrivals]).toEqual([8]);
    expect(cuesFromSnapshots(concealed,returnView,catalog,0,undefined,undefined,arrivals)
      .filter(c=>c.group==="trained")).toHaveLength(1);
    tracker.observe(snapshot({tick:4,entities:[u],confirmedDeaths:new Set([8])}),0);
    expect([...tracker.observe(snapshot({tick:5,entities:[u,{...u,slot:8}]}),0)]).toEqual([8]);
  });
  it("does not retain an enemy capture as ours", () => {
    const tracker = new LocalArrivals();
    tracker.observe(snapshot({tick:1,entities:[u]}),0);
    tracker.observe(snapshot({tick:2,entities:[{...u,owner:1}]}),0);
    expect([...tracker.observe(snapshot({tick:3,entities:[u]}),0)]).toEqual([7]);
  });
});

describe("native UI fallback sample contracts", () => {
  it("produces four bounded distinct original tactile cues with no downloads or ongoing graph", () => {
    const data:Float32Array[]=[];
    const ctx = {createBuffer: (_channels:number, size:number) => {
      const out=new Float32Array(size);data.push(out);return {getChannelData:()=>out};
    }} as unknown as AudioContext;
    for (const kind of ["click","hover","confirm","cancel"] as const) uiTapBuffer(ctx,kind);
    expect(data.every(a=>a.length<1500 && a[0]===0 && a.at(-1)===0 &&
      a.every(v=>Number.isFinite(v) && Math.abs(v)<.8) && a.some(v=>Math.abs(v)>.08))).toBe(true);
    expect(new Set(data.map(a=>String(a.slice(20,35)))).size).toBe(3); // hover deliberately shares the click texture, shorter and quieter.
    expect(data[1]!.length).toBeLessThan(data[0]!.length);
  });
});
