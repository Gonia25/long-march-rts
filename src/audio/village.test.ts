import { afterEach, describe, expect, it, vi } from "vitest";
import type { RenderSnapshot, SnapshotBuilding, SnapshotEntity, SnapshotResource } from "../render/types";
import { SCALE } from "../sim/math/fixed";
import { DEER_FOOD, SHEEP_FOOD } from "../sim/world/herds";
import { OrderKind, SiteKind } from "../sim/world/session";
import { ANIM_BIT_HUNT, ANIM_BIT_MOVING } from "../sim/world/siteDisplay";
import type { HearthMix } from "./mix";
import { CONTACT } from "./contact";
import { cuesFromSnapshots, type AudioCue } from "./observer";
import { EFFECTS, LANDSCAPE, VOICES } from "./recordings";
import { HearthScore } from "./score";
import { landscape } from "./soundscape";
import { VillageFoley, VillageTakes } from "./village";

const catalog = {
  unitIdByTypeIndex: ["civilian", "trail_scout"],
  resourceIdByIndex: ["food", "water", "wood", "stone", "gold", "copper"],
  buildingIdByTypeIndex: ["home_base", "dwelling"],
  buildings: [{ footprintW: 4, footprintH: 4 }, { footprintW: 2, footprintH: 2 }],
  hearthCivilizations: ["civ_valen"],
};
const camera = { x: 8, y: 8, yaw: 0, zoom: 24 };
const worker: SnapshotEntity = {
  slot: 0, owner: 0, posX: 8 * SCALE, posY: 8 * SCALE, typeIndex: 0, flags: 1, facing: 0,
  hp: 100, hpMax: 100, orderType: OrderKind.Gather, animBits: 0, carryAmount: 0, carryResource: 2,
};
const hall: SnapshotBuilding = { tileX: 4, tileY: 4, slot: 0, owner: 0, flags: 1, typeIndex: 0, buildProgress: SCALE, hp: 100, hpMax: 100 };
const tree: SnapshotResource = { slot: 3, resourceIndex: 2, siteKind: SiteKind.Wood, tileX: 9, tileY: 8, remaining: 300 };
const sheep = { ...tree, siteKind: SiteKind.Sheep, resourceIndex: 0, remaining: SHEEP_FOOD };
const view = (tick: number, patch: Partial<RenderSnapshot> = {}): RenderSnapshot => ({
  tick, entities: [{ ...worker }], buildings: [], resources: [tree], playerCivIndex: [0], ...patch,
});

function recordingMix() {
  const calls: Parameters<HearthMix["start"]>[] = [];
  const ctx = { currentTime: 0 };
  const pan = { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() };
  const mix = {
    ctx, set: vi.fn(),
    start: (...args: Parameters<HearthMix["start"]>) => {
      calls.push(args);
      return { pan: { pan } };
    },
  } as unknown as HearthMix;
  return { ctx, calls, mix, pan };
}
afterEach(() => { vi.restoreAllMocks(); });

describe("work and travel", () => {
  it("uses the first visible tool contact before the first load, cancelling if the worker moves or the site disappears", () => {
    const run = (change: (tick: number) => Partial<RenderSnapshot>) => {
      const foley = new VillageFoley();
      const strokes: number[] = [];
      let prev = view(0);
      for (let tick = 1; tick <= 20; ++tick) {
        const curr = view(tick, change(tick));
        const cues = cuesFromSnapshots(prev, curr, catalog, 0, undefined, foley);
        if (cues.some(cue => cue.group === "work")) strokes.push(tick);
        prev = curr;
      }
      return strokes;
    };
    expect(run(() => ({}))).toEqual([11]);
    expect(run(tick => tick > 5 ? { resources: [] } : {})).toEqual([]);
    expect(run(tick => tick > 5 ? { entities: [{ ...worker, animBits: ANIM_BIT_MOVING }] } : {})).toEqual([]);
    expect(run(() => ({ resources: [{ ...tree, resourceIndex: 1 }] }))).toEqual([]);
  });

  it("maps hunt, carried water and delivery to the real payload including the empty return tick", () => {
    const hunt = { ...worker, carryResource: 0, carryAmount: 1, animBits: ANIM_BIT_HUNT };
    const load = { ...worker, posX: 9 * SCALE, carryResource: 1, carryAmount: 15, orderType: OrderKind.Dropoff };
    const result = cuesFromSnapshots(view(1), view(2, { entities: [hunt] }), catalog, 0);
    expect(result).toMatchObject([{ group: "work", hunting: true, sfx: "spear_impact" }]);
    const loaded = view(2, { entities: [load] });
    expect(cuesFromSnapshots(view(1), loaded, catalog, 0)).toContainEqual(expect.objectContaining({ group: "step", resource: "water" }));
    const unloaded = view(3, { entities: [{ ...load, carryAmount: 0, carryResource: -1 }] });
    expect(cuesFromSnapshots(loaded, unloaded, catalog, 0)).toMatchObject([{ group: "deposit", resource: "water" }]);
  });

  it.each([[SiteKind.Sheep, SHEEP_FOOD], [SiteKind.FlushedDeer, DEER_FOOD]] as const)(
    "only gives a live herd site %i an opening strike, then varies quieter hide work",
    (siteKind, food) => {
      vi.spyOn(Math, "random").mockReturnValue(0);
      const { calls, ctx, mix } = recordingMix();
      const foley = new VillageFoley();
      const hunter = { ...worker, carryResource: 0, animBits: ANIM_BIT_HUNT };
      const scene = (tick: number, remaining: number) => view(tick, {
        entities: [{ ...hunter }], resources: [{ ...sheep, siteKind, remaining }],
      });
      for (const remaining of [food, food - 1]) {
        const start = scene(1, remaining);
        cuesFromSnapshots(scene(0, remaining), start, catalog, 0, undefined, foley);
        const cues = cuesFromSnapshots(start, scene(15, remaining), catalog, 0, undefined, foley);
        foley.play(mix, cues, camera, false);
        expect(cues).toHaveLength(remaining === food ? 1 : 0);
      }
      for (let i = 1; i <= 3; ++i) {
        ctx.currentTime = i;
        foley.play(mix, [{ group: "work", hunting: true, resource: "food" }], camera, false);
      }
      expect(calls.map(([, , p]) => p.slice)).toEqual([
        EFFECTS.spear_impact, CONTACT.hide_1, CONTACT.swing_1, EFFECTS.berry_rustle_1,
      ]);
    },
  );

  it("keeps the two nearest different tool sounds audible under a crowd and enforces a cooldown", () => {
    const { mix, calls } = recordingMix();
    const foley = new VillageFoley();
    const work = (resource: string, x: number): AudioCue => ({ group: "work", resource, at: { x, y: 8 } });
    const crowd = Array.from({ length: 600 }, () => work("wood", 14));
    const cues = [work("stone", 16), ...crowd, work("water", 6), work("wood", 9)];
    foley.play(mix, cues, camera, false);
    const leads = calls.filter(([, , part]) => (part.delay ?? 0) <= .09);
    expect(leads).toHaveLength(2);
    expect(leads[0]![2].pan).toBeGreaterThan(0);
    expect(leads[1]![2]).toMatchObject({ delay: .09, pan: expect.closeTo(-.15) });
    expect(foley.play(mix, [...crowd, work("water", 6)], camera, false)).toBeUndefined();
    expect(foley.play(mix, [work("food", 80)], camera, false)).toBeUndefined();
  });

  it("avoids immediately repeating a take and gives a marching group at most two staggered footfalls", () => {
    const takes = new VillageTakes();
    const first = takes.pick("wood", "axe_chop_1");
    expect(takes.pick("wood", first)).not.toBe(first);
    const { mix, calls } = recordingMix();
    const steps: AudioCue[] = Array.from({ length: 1200 }, (_, i) => ({ group: "step", at: { x: i % 2 ? 10 : 6, y: 8 } }));
    new VillageFoley().play(mix, steps, camera, false);
    expect(calls).toHaveLength(2);
    expect(calls[0]![2].slice).not.toEqual(calls[1]![2].slice);
    expect(calls[1]![2].delay).toBeGreaterThan(.04);
    expect(calls[1]![2].pan).toBeGreaterThan(0);
    const combat = new VillageFoley();
    calls.length = 0;
    combat.play(mix, steps, camera, true);
    combat.play(mix, steps, camera, true);
    expect(calls).toHaveLength(1);
  });

  it("moves from stone bedding to deeper timber and lighter finishing taps as a building rises", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const { ctx, calls, mix } = recordingMix();
    const foley = new VillageFoley();
    for (const buildProgress of [.1, .6, .9]) {
      ctx.currentTime++;
      foley.play(mix, [{ group: "build", at: camera, buildProgress, sfx: "hammer_2" }], camera, false);
    }
    expect(calls[1]![2].slice).toEqual(EFFECTS.stone_pick_1);
    expect(calls[3]![2].slice).toEqual(EFFECTS.step_2);
    expect(calls[5]![2].delay).toBeGreaterThan(.1);
    expect(calls[4]![2].rate!).toBeGreaterThan(calls[0]![2].rate!);
  });

  it("keeps the matching worker's exertion separate from cargo, with no incidental speech during combat or voice mute", () => {
    const cue: AudioCue = { group: "deposit", slot: 3, resource: "wood", at: camera };
    for (const [battle, voice] of [[false, true], [true, true], [false, false]] as const) {
      const { mix, calls } = recordingMix();
      new VillageFoley().play(mix, [cue], camera, battle, voice);
      const effort = calls.find(([bank]) => bank === "voices");
      if (voice && !battle) expect(effort).toMatchObject(["voices", "call", { slice: VOICES.forager_6 }]);
      else expect(effort).toBeUndefined();
      expect(calls[0]![2].slice).toEqual(EFFECTS.deposit);
    }
  });

  it("moves fleeing hoofbeats from the old visible tile toward the new one", () => {
    const { mix, pan } = recordingMix();
    const deer = { ...sheep, siteKind: SiteKind.Deer, remaining: 155, tileX: 6 };
    const before = view(1, { resources: [deer] });
    const after = view(2, { resources: [{ ...deer, siteKind: SiteKind.FlushedDeer, tileX: 9 }] });
    new VillageFoley().play(mix, cuesFromSnapshots(before, after, catalog, 0), camera, false);
    expect(pan.setValueAtTime.mock.calls[0]![0]).toBeLessThan(0);
    expect(pan.linearRampToValueAtTime.mock.calls[0]![0]).toBeGreaterThan(0);
  });
});

describe("living landscape", () => {
  it("balances opposite riverbanks and rotates woodland birds with the camera", () => {
    const water = { ...tree, resourceIndex: 1, siteKind: SiteKind.Spring };
    const scene = view(1, { resources: [tree, { ...water, tileX: 5 }, { ...water, tileX: 10 }] });
    const front = landscape(camera, scene, catalog);
    expect(front.stream.pan).toBeCloseTo(0);
    expect(front.birds.pan).toBeGreaterThan(0);
    expect(landscape({ ...camera, yaw: 180 }, scene, catalog).birds.pan).toBeCloseTo(-front.birds.pan);
  });

  it("uses visible building health to switch the completed hearth to a blaze and silences idle cooking", () => {
    const scene = view(1, { buildings: [hall], entities: [{ ...worker, orderType: OrderKind.None }] });
    const idle = landscape(camera, scene, catalog);
    expect(idle.hearth).toBeDefined();
    const wounded = { ...hall, hp: 43 };
    const blaze = landscape(camera, { ...scene, buildings: [wounded] }, catalog);
    expect(blaze.fire.gain).toBeGreaterThan(idle.fire.gain);
    expect(blaze.hearth).toBeUndefined();
    expect(landscape(camera, { ...scene, buildings: [{ ...wounded, buildProgress: SCALE / 2 }] }, catalog).fire.gain).toBe(0);
  });

  it("does not keep prehistoric cooking noises at an upgraded home base", () => {
    const nearby = view(1, { buildings: [{ ...hall, ownerAge: 13 }], entities: [{...worker, orderType:OrderKind.None}] });
    const scene=landscape(camera,nearby,catalog);
    expect(scene.fire.gain).toBe(0);
    expect(scene.hearth).toBeUndefined();
  });

  it("checks a second live sheep is still visible before it answers and varies the forest phrases", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const score = new HearthScore();
    const { mix, ctx, calls } = recordingMix();
    const pair = [sheep, { ...sheep, slot: 5, tileX: 11 }];
    score.updateLandscape(mix, camera, view(1, { resources: pair }), catalog, 4);
    ctx.currentTime = 1.5;
    score.updateLandscape(mix, camera, view(2, { resources: [sheep] }), catalog, 5.5);
    ctx.currentTime = 8;
    score.updateLandscape(mix, camera, view(3), catalog, 12);
    expect(calls.filter(([bank]) => bank === "effects")).toHaveLength(1);
    const phrases = calls.filter(([bank, , p]) => bank === "landscape" && p.slice);
    expect(phrases).toHaveLength(2);
    expect(phrases[1]![2].slice![0]).toBeGreaterThan(LANDSCAPE.birds[0]);
  });
});
