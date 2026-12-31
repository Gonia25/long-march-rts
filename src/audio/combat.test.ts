import { describe, expect, it, vi } from "vitest";
import { SCALE } from "../sim/math/fixed";
import type { RenderSnapshot, SnapshotBuilding, SnapshotEntity } from "../render/types";
import { audioCachePath, AGE1_AUDIO_ROOT } from "./catalog";
import { CombatFoley } from "./combat";
import { CONTACT } from "./contact";
import { EFFECTS } from "./recordings";
import { priming, type HearthMix } from "./mix";
import { cuesFromSnapshots, type AudioCue } from "./observer";
import { HearthScore } from "./score";
import { VoiceBank } from "./voiceBank";

const catalog = {
  unitIdByTypeIndex: ["clubman", "rock_slinger", "trail_scout", "spiked_ram_cart"],
  buildings: [{footprintW: 4, footprintH: 4}], resourceIdByIndex: [],
};
const unit: SnapshotEntity = {
  typeIndex: 0, owner: 0, slot: 1, hp: 100, hpMax: 100, posX: 4 * SCALE, posY: 6 * SCALE,
  flags: 1, facing: 0, cooldownTicks: 0,
};
const hall: SnapshotBuilding = { owner: 1, slot: 1, typeIndex: 0, hp: 500, hpMax: 500, tileX: 8, tileY: 4, buildProgress: SCALE, flags: 1 };
const camera = { x: 7, y: 6, zoom: 22, yaw: 0 };
const state = (tick: number, patch: Partial<RenderSnapshot> = {}): RenderSnapshot => ({
  tick, entities: [unit], buildings: [hall], playerCivIndex: [0, 1], resources: [], ...patch,
});
function recorder() {
  const calls: Parameters<HearthMix["start"]>[] = [];
  const ctx = { currentTime: 0, createBuffer: (_channels: number, size: number) => ({ getChannelData: () => new Float32Array(size) }) };
  const pan = { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() };
  const mix = {
    ctx, set: vi.fn(), stop: vi.fn(), tone: vi.fn(), clear: vi.fn(), playBuffer: vi.fn(),
    start: (...args: Parameters<HearthMix["start"]>) => {
      calls.push(args);
      return { source: { buffer: { duration: 40 } }, pan: { pan } };
    },
  } as unknown as HearthMix;
  return { ctx, calls, mix, pan, slices: () => calls.map(c => c[2].slice) };
}

describe("the visible fight", () => {
  it("keeps all four weapon families in a mass attack, one group call, no repeat burst on catch-up", () => {
    const squad = Array.from({ length: 600 }, (_, slot) => ({ ...unit, slot, typeIndex: slot % 4 }));
    const events = cuesFromSnapshots(state(1, { entities: squad }), state(2, {
      entities: squad.map(u => ({ ...u, cooldownTicks: 20 })),
    }), catalog, 0);
    const { mix, calls, slices } = recorder();
    const combat = new CombatFoley();
    combat.play(mix, events, camera, 2, true, true);
    expect(slices()).toContain(EFFECTS.spear_impact);
    expect(slices().some(s => s === CONTACT.siege_1 || s === CONTACT.siege_2)).toBe(true);
    for (const prefix of ["sling_snap", "club_thud"]) {
      expect(Object.entries(EFFECTS).some(([id, s]) => id.startsWith(prefix) && slices().includes(s))).toBe(true);
    }
    const voices = calls.filter(([, bus]) => bus === "call");
    expect(voices).toHaveLength(1);
    expect([CONTACT.group_1, CONTACT.group_2]).toContain(voices[0]?.[2].slice);
    expect(calls.length).toBeLessThan(14);
    const count = calls.length;
    combat.play(mix, events, camera, 3, true, true);
    expect(calls).toHaveLength(count);
  });

  it("follows a visible sling to the centre of a lodge, and needs visible damage at arrival", () => {
    const sling = { ...unit, typeIndex: 1 };
    const flight = { from: 1, building: true, target: 1, tick: 2, due: 6 };
    const prev = state(1, { entities: [sling] });
    const launch = state(2, { entities: [{ ...sling, cooldownTicks: 24 }], slingReleases: [flight] });
    const shot = cuesFromSnapshots(prev, launch, catalog, 0);
    expect(shot).toMatchObject([{ group: "impact", flightTo: {x: 10, y: 6} }]);
    const { mix, ctx, pan, calls, slices } = recorder();
    const combat = new CombatFoley();
    combat.play(mix, shot, camera, 2, true, false);
    expect(pan.setValueAtTime.mock.calls[0]?.[0]).toBeLessThan(0);
    expect(pan.linearRampToValueAtTime.mock.calls[0]?.[0]).toBeGreaterThan(0);
    const count = calls.length;
    ctx.currentTime = .2;
    const loss = cuesFromSnapshots(launch, { ...launch, buildings: [], tick: 6, destroyedBuildings: new Set() }, catalog, 0);
    combat.play(mix, loss, camera, 6, true, false);
    expect(calls).toHaveLength(count);
    const second = new CombatFoley();
    second.play(mix, shot, camera, 2, true, false);
    const hit = cuesFromSnapshots(launch, { ...launch, buildings: [{ ...hall, hp: 487 }], tick: 6 }, catalog, 0);
    expect(hit).toMatchObject([{ group: "hit", material: "timber", combat: false }]);
    second.play(mix, hit, camera, 6, true, false);
    expect(slices()).toContain(EFFECTS.stone_pick_2);
    expect(calls.some(([, bus]) => bus === "call")).toBe(false);
  });

  it("does not invent a target from the slinger's cooldown or an invisible destination", () => {
    const sling = { ...unit, typeIndex: 1 };
    const launch = state(2, { entities: [{ ...sling, cooldownTicks: 24 }],
      slingReleases: [{ from: 1, target: 72, tick: 2, due: 6, building: false }] });
    const shot = cuesFromSnapshots(state(1, { entities: [sling] }), launch, catalog, 0);
    expect(shot[0]?.flightTo).toBeUndefined();
    const { mix, calls } = recorder();
    new CombatFoley().play(mix, shot, camera, 2, true, false);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[0]).toBe("effects");
  });

  it("keeps injury, destruction, ordinary travel and an actual charge distinct", () => {
    const moved = { ...unit, posX: 5 * SCALE };
    const change = (u: SnapshotEntity) => cuesFromSnapshots(state(1), state(2, { entities: [u] }), catalog, 0);
    expect(change(moved).some(c => c.group === "charge")).toBe(false);
    expect(change({ ...moved, orderType: 2 }).some(c => c.group === "charge")).toBe(true);
    const wound = change({ ...unit, hp: 80 });
    expect(wound.some(c => c.material === "hide")).toBe(true);
    expect(wound.some(c => c.sfx?.includes("death"))).toBe(false);
    const lost = cuesFromSnapshots(state(1), state(2, { buildings: [], destroyedBuildings: new Set([1]) }), catalog, 0);
    expect(lost).toMatchObject([{ group: "fall", sfx: "timber_break", combat: false }]);
  });

  it("respects the separate effects and voice levels, including distant and massed fighters", () => {
    const { mix, calls } = recorder();
    const attack: AudioCue = { at: camera, group: "impact", sfx: "club_thud_1", voiceClass: "clubman" };
    new CombatFoley().play(mix, [attack], { ...camera, x: 99 }, 2, true, true);
    expect(calls).toHaveLength(0);
    new CombatFoley().play(mix, [attack], camera, 2, false, true);
    expect(calls.map(c => c[1])).toEqual(["call"]);
  });
});

describe("responses to orders and pressure", () => {
  it.each(["scout", "ram"] as const)("uses the new %s hold, attack and travel takes only for the corresponding orders", role => {
    const bank = new VoiceBank(0, 0);
    expect(bank.pick(role, "command", 0, 1, "hold")?.id).toBe(role + "_6");
    expect(bank.pick(role, "command", 0, 1, "attack")?.id).toBe(role + "_7");
    expect(bank.pick(role, "command", 0, 1, "attack")?.id).not.toBe(role + "_7");
    expect([role + "_4", role + "_5"]).toContain(bank.pick(role, "command", 0, 1, "move")?.id);
    expect(audioCachePath(AGE1_AUDIO_ROOT + "/voices.mp3")).toContain("?v=");
  });

  it("keeps the shaman's healing lines out of attack-move acknowledgements", () => {
    const bank = new VoiceBank(0, 0);
    expect(bank.pick("shaman", "command", 0, 1, "attack")?.id).toMatch(/shaman_[45]/);
    expect(bank.pick("shaman", "command", 0, 1, "heal")?.id).toMatch(/shaman_[789]/);
  });

  it("swells on a sustained fight, releases the melody first, then returns to peace without restarting percussion", () => {
    const { mix, ctx, calls } = recorder();
    const score = new HearthScore();
    const tick = (time: number, contacts: number) => {
      ctx.currentTime = time;
      score.battle.observe(time, contacts, false);
      score.sync(mix, time, 0);
    };
    tick(0, 0);
    tick(1, 1);
    tick(2, 0);
    expect(calls.filter(c => c[1] === "music").map(c => c[0])).toEqual(["river", "war"]);
    tick(3, 7);
    tick(4, 3);
    expect(calls.filter(c => c[2].rate === .5)).toHaveLength(1);
    expect(mix.tone).toHaveBeenCalled();
    tick(11, 0);
    expect(mix.stop).toHaveBeenCalledTimes(2);
    tick(16, 0);
    expect(calls.filter(c => c[0] === "war")).toHaveLength(1);
    expect(calls.at(-1)?.[0]).toBe("journey");
  });
});


it("compensates only decoders that kept the MP3 priming frames, using the native rate", () => {
  expect(priming("contact", 12.865958)).toBe(0);
  expect(priming("contact", 12.936 - 1 / 48000)).toBeCloseTo(1105 / 24000, 7);
  expect(priming("war", 38.10)).toBe(0);
  expect(priming("war", 38.16)).toBeCloseTo(1105 / 32000, 7);
  expect(priming("sky", 15)).toBeCloseTo(1105 / 24000, 7);
  expect(priming("voices", 81.389125)).toBe(0);
  expect(priming("voices", 81.456)).toBeCloseTo(1105 / 24000, 7);
});
