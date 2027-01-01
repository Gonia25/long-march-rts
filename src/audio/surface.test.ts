import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../sim/data/registry";
import { presentation } from "../sim/data/presentation";
import { SCALE } from "../sim/math/fixed";
import { buildingSurface, type StructureSurface } from "../render/combatArt";
import { catalogFromRegistry } from "../render/renderConfig";
import type { RenderSnapshot, SnapshotBuilding, SnapshotEntity } from "../render/types";
import { CombatFoley } from "./combat";
import type { HearthMix } from "./mix";
import { cuesFromSnapshots, type AudioCue } from "./observer";
import { PeriodFoley } from "./periodFoley";
import { EFFECTS } from "./recordings";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name =>
  [name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8"))])) as DataBundleInput);
const view = catalogFromRegistry(registry);
const catalog = { ...view, resourceIdByIndex: view.resources.map(r => r.id), eraProfiles: presentation(registry) };
const camera = {x: 4, y: 6, zoom: 22, yaw: 0};
const site = (id: string, ownerAge = 18): SnapshotBuilding => ({
  typeIndex: catalog.buildingIdByTypeIndex.indexOf(id), slot: 2, owner: 1, tileX: 5, tileY: 6, ownerAge,
  hpMax: 100, hp: 100, flags: 1, buildProgress: SCALE,
});
const unit = (id: string, slot: number, owner = 0): SnapshotEntity => ({
  typeIndex: catalog.unitIdByTypeIndex.indexOf(id), slot, owner, posX: (owner ? 2 : 5) * SCALE, posY: 6 * SCALE,
  hpMax: 100, hp: 100, flags: 1, facing: 0, orderType: 0, animBits: 0, cooldownTicks: 0,
});
const frame = (tick: number, buildings: SnapshotBuilding[], entities: SnapshotEntity[] = [], pairs: number[] = []): RenderSnapshot => ({
  tick, entities, buildings, resources: [], playerCivIndex: [0, 1], contacts: new Int32Array(pairs),
});
const cues = (before: RenderSnapshot, after: RenderSnapshot) => cuesFromSnapshots(before, after, catalog, 0);

function studio() {
  const buffers: Float32Array[] = [];
  const ctx = { currentTime: 0, createBuffer: (_channels: number, size: number) => {
    const data = new Float32Array(size);
    buffers.push(data);
    return {getChannelData: () => data};
  }};
  const start = vi.fn((_bank: string, _bus: string, _params: Parameters<HearthMix["start"]>[2]) => ({}));
  const playBuffer = vi.fn();
  const mix = {ctx, start, playBuffer} as unknown as HearthMix;
  const period = new PeriodFoley(), combat = new CombatFoley();
  function hear(cue: AudioCue) {
    ctx.currentTime += 2;
    const eq = period.play(mix, [cue], camera);
    const organic = combat.play(mix, [cue], camera, 1, true, true);
    expect(!!eq === !!organic).toBe(false); // exactly one owner
    return eq ?? organic;
  }
  return {ctx, mix, period, start, playBuffer, hear, buffers};
}

describe("material response to visible damage", () => {
  it("routes damage and confirmed losses through all 49 live and advanced skins", () => {
    const {hear, buffers} = studio();
    const expected: Record<StructureSurface, [string,string]> = {
      wood:["hammer_2","timber_break"], earth:["berry_rustle_1","berry_rustle_3"],
      stone:["period:chip","period:rubble"], concrete:["period:spall","period:rubble"],
      armor:["period:armor","period:wreck"], energy:["period:barrier","period:discharge"],
    };
    expect(registry.buildings).toHaveLength(49);
    const seen = new Set<string>();
    for (const {id, age} of registry.buildings) {
      for (const ownerAge of new Set([age, 18])) {
        const b = site(id, ownerAge);
        const first = frame(1, [b]);
        const hit = cues(first, frame(2, [{ ...b, hp: 73 }]));
        const fallen = cues(first, {...frame(2, []), destroyedBuildings: new Set([2])});
        const skin = buildingSurface(id, ownerAge);
        expect(hit, id).toMatchObject([{group:"hit", structure:true, surface:skin, damageFraction:.27}]);
        expect(fallen, id).toMatchObject([{group:"fall", structure:true, surface:skin}]);
        expect([hear(hit[0]!), hear(fallen[0]!)], id).toEqual(expected[skin]);
        seen.add(skin);
      }
    }
    expect(seen).toEqual(new Set(Object.keys(expected)));
    expect(buffers.reduce((bytes,b) => bytes + b.byteLength, 0)).toBeLessThan(400 * 1024);
    for (const b of buffers) {
      expect(b.every(x => Number.isFinite(x) && Math.abs(x) < .96)).toBe(true);
      expect(b.some(x => Math.abs(x) > .05)).toBe(true);
      // The existing 24 kHz timber resonance has a decaying tail.
      expect(Math.abs(b[0]!)+Math.abs(b[b.length-1]!)).toBeLessThan(.002);
    }
  });

  it("keeps slot domains separate and plays only once for a many-to-one volley", () => {
    const {hear} = studio();
    const b = site("armor_foundry");
    const actors = [unit("trench_rifleman", 2), unit("landship_tank", 3), unit("heavy_he_tank", 4, 1)];
    const first = frame(1, [b], actors);
    const after = (pairs: number[], tick = 2) => frame(tick, [{...b,hp:79}], actors.map(u => u.slot === 4 ? {...u,hp:90} : u), pairs);
    const reply = cues(first, after([2,4, 2,~2, 3,~2, 3,~2]));
    expect(reply).toMatchObject([{group:"hit", slot:4, contact:"rifle"}, {group:"hit", slot:2, structure:true, contact:"shell"}]);
    expect(reply.map(hear)).toEqual(["period:ping","period:armor"]);
    expect(cues(first, after([3,~2, 2,~2]))[1]?.contact).toBe("shell");
    expect(cues(first, after([2,4], 4)).every(c => !c.contact)).toBe(true);
    expect(cues(first, after([942,4])).every(c => !c.contact)).toBe(true);
    expect(cues(first, frame(2, [b], actors, [2,~2]))).toEqual([]);
  });

  it("sources a tower report only from a confirmed direct contact, without replaying field or utility events", () => {
    const {hear, playBuffer} = studio();
    for (const [id, family] of Object.entries({
      watchtower:"bow", mg_tower:"rifle", cannon_tower:"shell", flak_battery:"breech",
      missile_tower:"launch", laser_point_defense:"phase",
    })) {
      const b = site(id);
      const target = unit("landship_tank", 2);
      const first = frame(1,[b],[target]);
      const next = frame(2,[b],[{...target,hp:38}],[~2,2, ~2,2]);
      const reply = cues(first, next);
      const fired = reply.filter(c => c.group === "impact");
      expect(fired, id).toMatchObject([{structure:true}]);
      expect(hear(fired[0]!)).toBe("period:"+family);
      expect(playBuffer.mock.calls.at(-1)![2].pan).toBeGreaterThan(0);
      expect(cues(first, {...next, contacts:new Int32Array(0)}).some(c => c.group === "impact")).toBe(false);
      expect(cues(next, next)).toEqual([]);
    }
    const b = site("dwelling");
    const target = unit("landship_tank", 2);
    expect(cues(frame(1,[b],[target]), frame(2,[b],[target],[~2,2]))).toEqual([]);
  });

  it("keeps fog, construction, slot reuse, bonuses and real repair distinct", () => {
    const b = {...site("energy_wall"), owner:0, hp:71};
    const before = frame(1,[b]);
    for (const patch of [{owner:1}, {tileX:6}, {tileY:8}, {typeIndex:0}, {hpMax:109}, {hpMax:0}]) {
      expect(cues(before,frame(2,[{...b,hp:51,...patch}]))).toEqual([]);
    }
    for (const owner of [0,1]) {
      const base = {...b,owner};
      expect(cues(frame(1,[base]), {...frame(2,[]),destroyedBuildings:new Set()})).toEqual([]);
      const slab = {...base, buildProgress:SCALE/4};
      expect(cues(frame(1,[slab]), frame(2,[{...slab,hp:32}])).every(c => c.alert)).toBe(true);
      expect(cues(frame(1,[slab]), {...frame(2,[]),destroyedBuildings:new Set([2])})).toEqual([]);
    }
    expect(cues(before, frame(2,[{...b,hp:72}]))).toMatchObject([{group:"build",workAge:18}]);
    expect(cues(before, frame(2,[{...b,hp:30}])).some(c => c.village === "fire")).toBe(false);
  });

  it("uses water for hulls and soft fabric for the balloon, without a tree falling or a voice", () => {
    for (const id of ["obs_balloon","river_galley","attack_sub","ironclad"]) {
      const {hear,start} = studio();
      const actor = unit(id, 4, 1);
      const before = frame(1,[],[actor]);
      hear(cues(before,{...frame(2,[]),confirmedDeaths:new Set([4])})[0]!);
      const takes = start.mock.calls.map(([, , p]) => p.slice);
      expect(takes,id).toContain(id==="obs_balloon" ? EFFECTS.berry_rustle_3 : EFFECTS.water_scoop_2);
      expect(takes,id).not.toContain(EFFECTS.falling_tree);
      expect(start.mock.calls.every(([,bus])=>bus==="sfx"),id).toBe(true);
    }
  });

  it("keeps the existing period window and distance limits under 1,200 overlapping contacts", () => {
    const {mix,period,playBuffer,buffers,ctx} = studio();
    const sites = ["concrete_wall","energy_wall","stone_wall","armor_foundry"].map(id=>site(id));
    const hits = sites.map(b => cues(frame(1,[b]), frame(2,[{...b,hp:35}]))[0]!);
    const mass = Array.from({length:1200},(_,i) => hits[i%hits.length]!);
    period.play(mix,mass,{...camera,x:450});
    expect(buffers).toHaveLength(0);
    period.play(mix,mass,camera);
    period.play(mix,mass,camera);
    expect(playBuffer).toHaveBeenCalledTimes(2);
    ctx.currentTime++;
    period.play(mix,mass,camera);
    expect(playBuffer).toHaveBeenCalledTimes(4);
    expect(buffers).toHaveLength(2);
  });
});
