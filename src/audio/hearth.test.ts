import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { SCALE } from "../sim/math/fixed";
import type { RenderSnapshot, SnapshotBuilding, SnapshotEntity, SnapshotResource } from "../render/types";
import { AGE1_AUDIO_ROOT, BANKS, identity, type VoiceAction, type VoiceClass } from "./catalog";
import { VOICES, EFFECTS, SIGNALS, LANDSCAPE } from "./recordings";
import { CONTACT } from "./contact";
import { VoiceBank } from "./voiceBank";
import { HearthScore } from "./score";
import type { HearthMix } from "./mix";
import { cuesFromCommands, cuesFromSnapshots } from "./observer";
import { landscape, place, BattleState } from "./soundscape";
import { loadMixerLevels, saveMixerLevels, DEFAULT_MIXER } from "./mixerSettings";

const catalog = {
  unitIdByTypeIndex: ["civilian", "clubman", "rock_slinger", "trail_scout", "spiked_ram_cart", "hearth_shaman", "hero_a1"],
  resourceIdByIndex: ["food", "water", "wood", "stone", "gold", "copper"],
  buildingIdByTypeIndex: ["home_base"],
};
const unit: SnapshotEntity = {
  slot: 2, owner: 0, posX: 6 * SCALE, posY: 7 * SCALE, typeIndex: 0,
  flags: 1, facing: 0, hp: 100, hpMax: 100, cooldownTicks: 0, carryAmount: 0, carryResource: 2,
};
const house: SnapshotBuilding = {
  slot: 3, owner: 0, tileX: 10, tileY: 5, typeIndex: 0, hp: 120, hpMax: 120, buildProgress: SCALE, flags: 1,
};
const sheep: SnapshotResource = { slot: 1, siteKind: 10, tileX: 5, tileY: 7, resourceIndex: 0, remaining: 110 };
const state = (tick: number, patch: Partial<RenderSnapshot> = {}): RenderSnapshot => ({
  tick, playerCivIndex: [0, 1], entities: [unit], buildings: [house], resources: [], ...patch,
});
const changes = (before: Partial<RenderSnapshot>, after: Partial<RenderSnapshot>) =>
  cuesFromSnapshots(state(1, before), state(2, after), catalog, 0);

describe("Hearth media contracts", () => {
  it("ships every MP3 within the per-file and total compressed budgets", () => {
    let total = 0;
    for (const id of BANKS) {
      const file = readFileSync(`public/${AGE1_AUDIO_ROOT}/${id}.mp3`);
      expect(file.subarray(0, 3).toString()).toBe("ID3");
      expect(file.length).toBeLessThan(900_000);
      total += file.length;
    }
    expect(total).toBeLessThan(3_500_000);
  });

  it("separates all atlas markers by silence, with usable head and tail room", () => {
    for (const atlas of [VOICES, EFFECTS, SIGNALS, LANDSCAPE, CONTACT]) {
      let end = 0;
      for (const [offset, duration] of Object.values(atlas)) {
        expect(duration).toBeGreaterThan(.1);
        expect(offset - end).toBeGreaterThan(.03);
        end = offset + duration;
      }
    }
  });

  it("uses a separate signal for all 15 civilizations", () => {
    const ids = Array.from({ length: 15 }, (_, i) => identity(i).signal);
    expect(new Set(ids).size).toBe(15);
    for (const id of ids) expect(EFFECTS[id]).toBeDefined();
    expect(identity(99)).toEqual(identity(0));
  });

  it("chooses playable clips for every role and action without adjacent repeats", () => {
    const voices = new VoiceBank(0, 0);
    const roles: VoiceClass[] = ["civilian", "hunter", "clubman", "hero", "ram", "scout", "shaman", "slinger"];
    const actions: VoiceAction[] = ["move", "attack", "hold", "wood", "stone", "food", "water", "ore", "hunt", "build", "heal"];
    for (const role of roles) {
      let last = "";
      for (let n = 0; n < 8; n++) {
        const take = voices.pick(role, "select", 10)!;
        expect(take.id).not.toEqual(last);
        last = take.id;
      }
      for (const action of actions) {
        const call = voices.pick(role, "command", 10, 3, action)!;
        expect(VOICES[call.id]).toBeDefined();
      }
    }
    expect(voices.pick("civilian", "command", 12, 4, "build")?.id).toBe("worker_13");
    expect(voices.pick("civilian", "command", 13, 5, "wood")?.id).toBe("forager_7");
    expect(voices.pick("civilian", "command", 14, 5, "wood")?.id).not.toBe("forager_7");
  });
});

describe("what the player can actually hear", () => {
  it("sends a hunting line to herd sites, and a tool-specific order to hardwood", () => {
    const map = new Map([[2, "civilian"]]);
    const gather = { type: "gather", playerId: 0, tick: 20, siteId: 1, entityIds: [2] } as const;
    const command = (site: SnapshotResource) => cuesFromCommands([gather], map, state(4, { resources: [site] }), catalog)[0];
    expect(command(sheep)).toMatchObject({ voiceClass: "hunter", action: "hunt", slot: 2 });
    expect(command({ ...sheep, siteKind: 7, resourceIndex: 2 })).toMatchObject({ voiceClass: "civilian", action: "wood" });
    expect(command({ ...sheep, siteKind: 8 })).toMatchObject({ action: "move" });
    expect(command({ ...sheep, siteKind: 4, resourceIndex: 4 })).toMatchObject({ action: "ore" });
  });

  it("counts gathering once at an inexhaustible water source and once at dropoff", () => {
    const load = { ...unit, carryResource: 1, carryAmount: 9, orderType: 12 };
    const gather = changes({}, { entities: [load] });
    expect(gather).toHaveLength(1);
    expect(gather[0]).toMatchObject({ group: "work", sfx: "water_scoop", at: { x: 6, y: 7 } });
    expect(changes({ entities: [load] }, {})[0]?.sfx).toBe("deposit");
  });

  it("does not mistake fog loss, garrisoning, or disappearing enemy buildings for combat", () => {
    const unseen = { ...unit, owner: 1 };
    const site = { ...house, owner: 1 };
    expect(changes({ entities: [unseen], buildings: [site] }, {
      entities: [], buildings: [], confirmedDeaths: new Set(),
    })).toEqual([]);
    expect(changes({ entities: [{ ...unit, orderType: 13 }] }, { entities: [], confirmedDeaths: new Set([unit.slot]) })).toEqual([]);
  });

  it("detects one sling release on cooldown reset and a separate impact on damage", () => {
    const sling = { ...unit, typeIndex: 2 };
    const launch = { ...sling, cooldownTicks: 24 };
    const snap = changes({ entities: [sling] }, { entities: [launch] });
    expect(snap).toHaveLength(1);
    expect(snap[0]?.sfx).toMatch(/^sling_snap_/);
    expect(snap[0]?.combat).toBe(true);
    expect(changes({ entities: [launch] }, { entities: [{ ...launch, cooldownTicks: 22 }] })).toEqual([]);
    const impact = changes({}, { entities: [{ ...unit, hp: 54 }] });
    expect(impact.some(c => c.alert)).toBe(true);
    expect(impact.filter(c => c.group === "hit")).toHaveLength(1);
  });

  it("uses visible release events across skipped frames without duplicating cooldown resets", () => {
    const shooter = { ...unit, typeIndex: 2, cooldownTicks: 1 };
    const release = { from: unit.slot, target: 3, building: false, tick: 2, due: 7 };
    for (const cooldownTicks of [0, 25]) {
      const result = changes({ entities: [shooter] }, { entities: [{ ...shooter, cooldownTicks }], slingReleases: [release] });
      expect(result.filter(cue => cue.sfx?.startsWith("sling_snap"))).toHaveLength(1);
    }
  });

  it("plays a fleeing animal or falling tree only on a visible site transition", () => {
    const deer = { ...sheep, siteKind: 11, remaining: 155 };
    const tree = { ...sheep, siteKind: 7, resourceIndex: 2, remaining: 140 };
    const chase = changes({ resources: [deer] }, { resources: [{ ...deer, siteKind: 13, tileX: 9 }] });
    expect(chase[0]?.sfx).toBe("deer_flight");
    expect(changes({ resources: [tree] }, { resources: [] })).toEqual([]);
    const logged = changes({ resources: [tree] }, { resources: [{ ...tree, tileY: 6, remaining: 139 }] });
    expect(logged[0]?.sfx).toBe("split_wood");
  });

  it("connects the shaman voice to an injured ally healing within range", () => {
    const shaman = { ...unit, slot: 9, typeIndex: 5 };
    const healed = changes({ entities: [shaman, { ...unit, hp: 80 }] }, { entities: [shaman, unit] });
    expect(healed[0]).toMatchObject({ voiceClass: "shaman", action: "heal", slot: 9 });
    expect(changes({ entities: [{ ...unit, hp: 80 }] }, {})).toEqual([]);
  });

  it("warns about a building under attack, including total destruction", () => {
    expect(changes({}, { buildings: [{ ...house, hp: 60 }] }).some(c => c.alert)).toBe(true);
    const lost = changes({}, { buildings: [] });
    expect(lost.some(c => c.sfx === "timber_break")).toBe(true);
    expect(lost.some(c => c.alert)).toBe(true);
  });

  it("keeps opponent-on-opponent sounds local, without alarming the player", () => {
    const enemy = { ...unit, owner: 1, typeIndex: 1 };
    const result = changes({ entities: [enemy] }, { entities: [{ ...enemy, hp: 92, cooldownTicks: 18 }] });
    expect(result.some(c => c.group === "impact")).toBe(true);
    expect(result.some(c => c.combat || c.alert)).toBe(false);
  });

  it("can hear individual strides, but not jitter or teleports", () => {
    const walk = (n: number) => changes({}, { entities: [{ ...unit, posX: unit.posX + SCALE * n }] });
    expect(walk(.01)).toEqual([]);
    expect(walk(.85)).toMatchObject([{ group: "step" }]);
    expect(walk(20)).toEqual([]);
  });
});

describe("soundscape", () => {
  const view = { x: 6, y: 7, zoom: 30, yaw: 0 };
  it("rotates the stereo field and rolls off distant sounds", () => {
    const source = { x: 12, y: 7 };
    expect(place(view, source).pan).toBeGreaterThan(0);
    expect(place({ ...view, yaw: 180 }, source).pan).toBeLessThan(0);
    expect(place(view, { x: 126, y: 7 }).gain).toEqual(0);
  });

  it("tracks the actual hearth, nearby flock and surface water", () => {
    const stream = { ...sheep, slot: 4, resourceIndex: 1, siteKind: 12 };
    const mix = landscape(view, state(1, { resources: [stream, sheep] }), catalog);
    expect(mix.fire.gain).toBeGreaterThan(0);
    expect(mix.flock).toBeDefined();
    expect(mix.stream.gain).toBeGreaterThan(.1);
    const bare = landscape(view, state(1, { resources: [{ ...stream, siteKind: 9 }], buildings: [] }), catalog);
    expect(bare.stream.gain).toEqual(0);
    expect(bare.fire.gain).toEqual(0);
    expect(bare.flock).toBeUndefined();
    const harvested = landscape(view, state(3, { resources: [{ ...sheep, remaining: 108 }] }), catalog);
    expect(harvested.flock).toBeUndefined();
  });

  it("renews combat without spamming the horn and returns to peace on a simulation clock", () => {
    const music = new BattleState();
    expect(music.inCombat(0)).toEqual(false);
    expect(music.observe(1, 1, true)).toEqual(true);
    expect(music.inCombat(1)).toEqual(true);
    const initial = music.volume(1);
    expect(music.observe(2, 6, true)).toBe(false);
    expect(music.volume(2)).toBeGreaterThan(initial);
    expect(music.volume(12)).toBeLessThan(initial);
    expect(music.volume(14)).toEqual(0);
    expect(music.observe(20, 1, true)).toEqual(true);
    expect(music.offset(20)).toBe(0);
    expect(music.offset(33)).toBe(12);
  });

  it("keeps settings usable when persistent storage is blocked", () => {
    const blocked = () => { throw new Error("storage denied"); };
    expect(loadMixerLevels({ getItem: blocked })).toEqual(DEFAULT_MIXER);
    expect(() => saveMixerLevels(DEFAULT_MIXER, { setItem: blocked })).not.toThrow();
  });
});

it("clears the music on a draw without playing a loss sting, even if media arrives late",()=>{
  const score=new HearthScore();
  let starts=0,stops=0;
  const mix={start:()=>{starts++;},clear:()=>{stops++;}} as unknown as HearthMix;
  score.finish("draw",mix);
  score.playEnding(mix);
  expect(score.ended).toBe(true);
  expect(stops).toBe(1);
  expect(starts).toBe(0);
});
