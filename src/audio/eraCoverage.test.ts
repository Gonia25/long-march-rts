import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../sim/data/registry";
import { presentation } from "../sim/data/presentation";
import { SCALE } from "../sim/math/fixed";
import { NavalOrder } from "../sim/world/navalOrders";
import { ANIM_BIT_ATTACKING, ANIM_BIT_CAST, ANIM_BIT_DELAY, ANIM_BIT_MOVING } from "../sim/world/siteDisplay";
import { marchPhase, marchRig } from "../render/marchRig";
import { catalogFromRegistry } from "../render/renderConfig";
import type { RenderSnapshot, SnapshotEntity } from "../render/types";
import { AudioEngine } from "./audioEngine";
import { CombatFoley } from "./combat";
import type { HearthMix } from "./mix";
import { DEFAULT_MIXER } from "./mixerSettings";
import { cueFromSelection, cuesFromCommands, cuesFromSnapshots, type AudioCue } from "./observer";
import { PeriodFoley } from "./periodFoley";
import { EFFECTS, VOICES } from "./recordings";
import { VillageFoley } from "./village";
import { VoiceBank } from "./voiceBank";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name =>
  [name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8"))])) as DataBundleInput);
const view = catalogFromRegistry(registry);
const catalog = { ...view, resourceIdByIndex: view.resources.map(r => r.id), eraProfiles: presentation(registry) };
const camera = {x: 4, y: 6, zoom: 22, yaw: 0};
const unit = (id: string, patch: Partial<SnapshotEntity> = {}): SnapshotEntity => ({
  typeIndex: catalog.unitIdByTypeIndex.indexOf(id), slot: 2, owner: 0, posX: 4 * SCALE, posY: 6 * SCALE,
  hpMax: 100, hp: 100, flags: 1, facing: 0, orderType: 0, animBits: 0, cooldownTicks: 0, ...patch,
});
const frame = (tick: number, ...entities: SnapshotEntity[]): RenderSnapshot => ({
  tick, entities, buildings: [], resources: [], playerCivIndex: [0, 1],
});
const delta = (u: SnapshotEntity, patch: Partial<SnapshotEntity>) =>
  cuesFromSnapshots(frame(1, u), frame(2, {...u, ...patch}), catalog, 0);
const run = { posX: 5.25 * SCALE, animBits: ANIM_BIT_MOVING };
const release = { cooldownTicks: 21, animBits: ANIM_BIT_ATTACKING };

function studio() {
  const buffers: Float32Array[] = [];
  const ctx = { currentTime: 0, state: "running", createBuffer: (_channels: number, size: number) => {
    const data = new Float32Array(size);
    buffers.push(data);
    return {getChannelData: () => data};
  }};
  const start = vi.fn((_bank: string, _bus: string, _params: Parameters<HearthMix["start"]>[2]) =>
    ({ source: {buffer: {duration: 40}} }));
  const playBuffer = vi.fn(), stop = vi.fn();
  const mix = {ctx, start, playBuffer, stop, applyLevels: vi.fn(), duckFor: vi.fn(), tone: vi.fn(), set: vi.fn()} as unknown as HearthMix;
  const period = new PeriodFoley(), combat = new CombatFoley(), village = new VillageFoley();
  function hear(cues: AudioCue[]) {
    ctx.currentTime += 5;
    return period.play(mix, cues, camera) ?? combat.play(mix, cues, camera, 1, true, true) ??
      village.play(mix, cues, camera, false);
  }
  return {ctx, mix, period, village, start, playBuffer, stop, hear, buffers};
}

describe("catalogue through audio observer and playback", () => {
  it("routes travel, replies, actual weapon families and confirmed losses for all 168 kits", () => {
    const {hear, mix, period, ctx, buffers} = studio();
    const voices = new VoiceBank(0, 0);
    const inventory = [];
    for (const def of [...registry.units, ...registry.mercenaries]) {
      const id = def.id, u = unit(id), era = catalog.eraProfiles.get(id);
      const selection = cueFromSelection([id], [u.slot], catalog)!;
      const response = period.acknowledge(mix, selection);
      expect(selection.voiceClass ?? response, id).toBeTruthy();
      if (era && era.age >= 10) expect(response, id).toBe(era.age >= 13 ? "period:link" : "period:radio");
      if (selection.voiceClass) {
        for (const action of ["move", "attack", "hold"] as const) {
          const line = voices.pick(selection.voiceClass, "command", ctx.currentTime, u.slot, action, 0, !!era)!;
          expect(VOICES[line.id], id).toBeDefined();
        }
      }
      const travel = hear(delta(u, run));
      expect(travel, id).toBeTruthy();
      const attack = era || def.attack ? hear(delta(u, release)) : undefined;
      if (def.attack) expect(attack, id).toBeTruthy();
      else if (era) expect(attack, id).toBeUndefined();
      const hit = hear(delta(u, {hp: 90}));
      const missing = (dead: boolean) => cuesFromSnapshots(frame(1, u), {...frame(2),
        confirmedDeaths: new Set(dead ? [u.slot] : [])}, catalog, 0);
      expect(missing(false), id).toEqual([]);
      const fall = hear(missing(true));
      expect(hit, id).toBeTruthy();
      expect(fall, id).toBeTruthy();
      inventory.push({id, age: era?.age ?? 1, speaker: selection.voiceClass, response, travel,
        attack: def.attack ? attack : undefined, strike: era?.strike, gait: era?.travel, machine: era?.machine, hit, fall});
    }
    expect(inventory).toHaveLength(168);
    expect(inventory.filter(x => x.age > 1)).toHaveLength(161);
    expect(buffers.reduce((bytes, b) => bytes + b.byteLength, 0)).toBeLessThan(1.5 * 1024 * 1024);
    for (const b of buffers) {
      expect(b.every(x => Number.isFinite(x) && Math.abs(x) < .96)).toBe(true);
      expect(b.some(x => Math.abs(x) > .05)).toBe(true);
    }
    if (process.env.AUDIO_AUDIT) console.log("AUDIO_INVENTORY " + JSON.stringify(inventory));
  });

  it("keeps the assigned weapon identity within broad damage classes", () => {
    const {hear} = studio();
    for (const [id, family] of Object.entries({
      flint_spearman: "thrust", copper_axeman: "blade", shortbowman: "bow", heavy_crossbow: "latch",
      trebuchet: "siege", line_musketeer: "powder", trench_rifleman: "rifle", heavy_mg: "breech",
      biplane_fighter: "breech", biplane_bomber: "shell", heavy_he_tank: "shell", attack_heli: "launch",
      attack_sub: "launch", railgun_tank: "pulse", rail_sniper: "beam", singularity_colossus: "phase",
    })) expect(hear(delta(unit(id), release)), id).toBe("period:" + family);
  });

  it("keeps older equipment, hero and faction names out of later selection and command takes", () => {
    const random = vi.spyOn(Math, "random");
    try {
      for (const value of [0, .28, .52, .78, .999]) {
        random.mockReturnValue(value);
        for (const actor of ["clubman", "scout", "slinger", "hero", "shaman", "ram"] as const) {
          const bank = new VoiceBank(0, 0);
          for (const action of ["select", "attack", "attack", "hold", "hold", "move", "move"] as const) {
            const take = action === "select" ? bank.pick(actor, action, 0, 1, "move", 0, true) :
              bank.pick(actor, "command", 0, 1, action, 0, true);
            expect(take, actor).toBeDefined();
            expect(take!.id).not.toMatch(/^(slinger_[27]|hero_[278]|scout_2|shaman_[3789]|ram_[45])$/);
          }
        }
      }
    } finally { random.mockRestore(); }
  });

  it("responds once per confirmed field effect, from the correct side of the listener", () => {
    const {period, mix, ctx, playBuffer} = studio();
    const actions = ["tremor", "blight", "ashfall", "gale", "ion", "seismic", "flare", "gravity"] as const;
    for (const kind of actions) {
      ctx.currentTime += 2;
      playBuffer.mockClear();
      const seer = unit("storm_caller", {posX: 2 * SCALE});
      const packet = {...frame(2, {...seer, animBits: ANIM_BIT_CAST}), impacts: [{kind, tick: 2, x: 6, y: 6, radius: 3}]};
      const cues = cuesFromSnapshots(frame(1, seer), packet, catalog, 0);
      period.play(mix, cues, camera);
      expect(playBuffer).toHaveBeenCalledTimes(2);
      expect(playBuffer.mock.calls[0]![2].pan).toBeGreaterThan(0);
      expect(playBuffer.mock.calls[1]![2].pan).toBeLessThan(0);
      expect(cuesFromSnapshots(packet, {...packet, tick: 3, entities: [seer]}, catalog, 0)).toEqual([]);
    }
  });

  it("keeps construction and repair on the owner's tools without hammering a max-health upgrade", () => {
    const {hear} = studio();
    const wall = {slot: 0, typeIndex: 0, owner: 0, tileX: 4, tileY: 6, hp: 82, hpMax: 100, flags: 1, buildProgress: SCALE};
    for (let age = 1; age <= 18; age++) {
      const current = {...wall, ownerAge: age};
      const prev = {...frame(1), buildings: [current]};
      const expected = age >= 9 ? /^stone_pick_/ : /^hammer_/;
      const repair = {...frame(2), buildings: [{...current, hp: 89}]};
      const build = {...frame(2), buildings: [{...current, buildProgress: SCALE / 2}]};
      const foundation = {...frame(1), buildings: [{...current, buildProgress: SCALE / 4}]};
      expect(hear(cuesFromSnapshots(prev, repair, catalog, 0))).toMatch(expected);
      expect(hear(cuesFromSnapshots(foundation, build, catalog, 0))).toMatch(expected);
      expect(cuesFromSnapshots(prev, {...frame(2), buildings: [{...current, hp: 110, hpMax: 130}]}, catalog, 0)).toEqual([]);
    }
  });

  it("reserves effort for real heavy work, sharing the unloading cooldown and respecting the voice switch", () => {
    const {mix, village, start, ctx} = studio();
    const home = {slot: 0, typeIndex: 0, owner: 0, tileX: 4, tileY: 6, hp: 100, hpMax: 100, flags: 1,
      buildProgress: SCALE, ownerAge: 12};
    const load = (resource: string) => {
      const worker = unit("civilian", {carryResource: catalog.resourceIdByIndex.indexOf(resource), carryAmount: 0});
      const before = {...frame(1, worker), buildings:[home]};
      const after = {...frame(2, {...worker, carryAmount: 1}), buildings:[home]};
      return cuesFromSnapshots(before, after, catalog, 0);
    };
    const calls = () => start.mock.calls.filter(([bank]) => bank === "voices");
    for (const food of ["water", "food"]) {
      ctx.currentTime++;
      village.play(mix, load(food), camera, false, true);
    }
    village.play(mix, load("wood"), camera, false, false);
    expect(calls()).toHaveLength(0);
    for (const resource of ["stone", "wood", "gold", "copper"]) {
      ctx.currentTime++;
      village.play(mix, load(resource), camera, false, true);
    }
    expect(calls()).toHaveLength(1);
    expect(calls()[0]![2].slice).toBe(VOICES.worker_6);
    village.play(mix, [{group:"deposit", resource:"stone", slot:2}], camera, false, true);
    expect(calls()).toHaveLength(1);
    expect(start.mock.calls.some(([, , p]) => p.slice === EFFECTS.deposit)).toBe(true);
  });

  it("requires a complete visible local clinic and a recovering patient inside its authored range", () => {
    const clinic = {slot: 3, owner: 0, typeIndex: catalog.buildingIdByTypeIndex.indexOf("field_clinic"), tileX: 3,
      tileY: 5, hp: 100, hpMax: 100, flags: 1, buildProgress: SCALE, ownerAge: 10};
    const patient = unit("civilian", {hp: 90});
    const before = {...frame(1, patient), buildings: [clinic]};
    const recovery = (patch: Partial<typeof clinic>) => cuesFromSnapshots(before,
      {...frame(2, {...patient, hp: 91}), buildings: [{...clinic, ...patch}]}, catalog, 0);
    expect(recovery({})).toMatchObject([{group: "care", structure: true}]);
    expect(recovery({owner: 1})).toEqual([]);
    expect(recovery({buildProgress: SCALE / 2})).toEqual([]);
    expect(recovery({tileX: 44})).toEqual([]);
  });

  it("honours visible allied treatment in either direction, never inferring an alliance or a conversion", () => {
    const {hear} = studio();
    const masks = [3, 3, 4];
    for (const owner of [0, 1]) {
      const medic = unit("field_medic", {slot: 3, owner});
      const patient = unit("civilian", {hp: 90, owner: 1 - owner});
      const before = {...frame(1, medic, patient), friendlySupportMasks: masks};
      const after = frame(2, medic, {...patient, hp: 91});
      expect(cuesFromSnapshots(before, after, catalog, 0)).toEqual([]);
      expect(cuesFromSnapshots(before, {...after, friendlySupportMasks: [1, 2, 4]}, catalog, 0)).toEqual([]);
      const care = cuesFromSnapshots(before, {...after, friendlySupportMasks: masks}, catalog, 0);
      expect(care).toMatchObject([{group: "care", slot: 3}]);
      expect(hear(care)).toBe("period:care");
    }
  });

  it("distinguishes actual travel rigs and suppresses blocked movement, knockback and teleports", () => {
    const {hear} = studio();
    for (const [id, family] of Object.entries({
      trebuchet: "cart_", field_cannon: "cart_", heavy_howitzer: "cart_", scout_rider: "period:hoof",
      obs_balloon: "period:canvas", biplane_fighter: "period:prop", attack_heli: "period:rotor",
      supersonic_jet: "period:turbine", recon_jeep: "period:motor", landship_tank: "period:tread",
      fishing_raft: "period:wake", ironclad: "period:screw", combat_walker: "period:servo",
      nano_medic: "period:hover", singularity_avatar: "period:hover", hero_a11: "step_",
    })) {
      const u = unit(id);
      expect(hear(delta(u, run)), id).toContain(family);
      expect(delta(u, {animBits: ANIM_BIT_MOVING}), id).toEqual([]);
      expect(delta(u, {posX: run.posX}), id).toEqual([]);
      expect(delta(u, {...run, posX: 50 * SCALE}), id).toEqual([]);
    }
  });

  it.each(["shortbowman", "bastion_knight", "combat_walker"])("lands steps at %s's rig phase across a stop and fog", id => {
    const strides = new Map<number, number>();
    const actor = unit(id), cycle = marchRig(id).cycle;
    let x = actor.posX, prev = frame(0, actor), prior = Math.floor(marchPhase(actor.slot) * 2);
    for (let tick = 1; tick <= 40; tick++) {
      const moving = tick < 10 || tick > 15;
      if (moving) x += SCALE / 8;
      const now = frame(tick, {...actor, posX: x, animBits: moving ? ANIM_BIT_MOVING : 0});
      const phase = Math.floor((marchPhase(actor.slot) + (x - actor.posX) / (cycle * SCALE)) * 2);
      expect(cuesFromSnapshots(prev, now, catalog, 0, strides).length).toBe(phase - prior);
      prior = phase;
      prev = now;
    }
    cuesFromSnapshots(prev, {...frame(41), confirmedDeaths: new Set()}, catalog, 0, strides);
    expect(strides.size).toBe(0);
  });

  it("culls only inaudible travel, preserves sparse loss order and keeps gait phase across camera pans", () => {
    const far = {...camera, x: 200};
    const hero = unit("combat_walker", {slot: 65535}), tank = unit("heavy_he_tank", {slot: 1});
    const strides = new Map<number, number>(), reference = new Map<number, number>();
    let prev = frame(0, hero, tank), skipped = 0, near = 0;
    for (let tick = 1; tick <= 40; tick++) {
      const now = frame(tick, {...hero, posX: hero.posX + tick * SCALE / 8, animBits: ANIM_BIT_MOVING}, tank);
      const full = cuesFromSnapshots(prev, now, catalog, 0, reference);
      const cut = cuesFromSnapshots(prev, now, catalog, 0, strides, undefined, undefined, tick <= 20 ? far : camera);
      if (tick <= 20) {
        expect(cut).toEqual([]);
        skipped += full.length;
      } else {
        expect(cut).toEqual(full);
        near += cut.length;
      }
      prev = now;
    }
    expect(skipped).toBeGreaterThan(1);
    expect(near).toBeGreaterThan(1);
    const fire = frame(41, {...hero, ...release, hp: 91}, tank);
    const audible = cuesFromSnapshots(prev, fire, catalog, 0, strides, undefined, undefined, far);
    expect(audible.map(c => c.group ?? c.sfx)).toEqual(["hit", "impact", "under_attack_horn"]);
    const lost = {...frame(42), confirmedDeaths: new Set([tank.slot, hero.slot])};
    const offscreen = cuesFromSnapshots(fire, lost, catalog, 0, strides, undefined, undefined, far);
    expect(offscreen.map(c => c.slot ?? c.sfx)).toEqual([hero.slot, tank.slot, "under_attack_horn"]);
    expect(strides.size).toBe(0);
  });

  it("reserves a shot immediately after travel and coalesces a mixed army even on catch-up", () => {
    const {period, mix, playBuffer, ctx} = studio();
    const march = ["attack_heli", "biplane_bomber", "scout_rider", "medium_ap_tank"].flatMap(id => delta(unit(id), run));
    const many = Array.from({length: 1200}, (_, i) => march[i % march.length]!);
    period.play(mix, many, camera);
    expect(playBuffer).toHaveBeenCalledTimes(2);
    ctx.currentTime += .05;
    const strike = delta(unit("landship_tank"), release);
    expect(period.play(mix, strike, camera)).toBe("period:shell");
    for (let i = 0; i < 10; i++) period.play(mix, [...many, ...strike], camera);
    expect(playBuffer).toHaveBeenCalledTimes(3);
  });

  it("does not mistake a delay for a weapon or an order for a successful cast", () => {
    const tank = unit("landship_tank"), seer = unit("storm_caller");
    expect(delta(tank, {...release, animBits: ANIM_BIT_DELAY | ANIM_BIT_ATTACKING})).toEqual([]);
    expect(delta(tank, {...release, animBits: 0})).toEqual([]);
    expect(delta(seer, release)).toEqual([]);
    const current = {...frame(2, {...seer, animBits: ANIM_BIT_CAST}),
      impacts: [{kind: "tremor" as const, tick: 2, x: 8, y: 5, radius: 2}]};
    const cues = cuesFromSnapshots(frame(1, seer), current, catalog, 0);
    expect(cues).toMatchObject([{group: "impact", at: {x: 8, y: 5}}, {group: "cast", at: {x: 4, y: 6}}]);
    expect(cuesFromSnapshots(current, {...current, tick: 3, entities: [seer]}, catalog, 0)).toEqual([]);
    const actors = new Map([[2, "storm_caller"]]);
    const ability = {type: "ability", source: 2, tick: 0, x: 0, y: 0, playerId: 0} as const;
    expect(cuesFromCommands([{...ability, action: "launch"}], actors, undefined, catalog)).toEqual([{sfx: "ui_confirm"}]);
    expect(cuesFromCommands([{...ability, action: "tremor"}], actors, undefined, catalog)[0]).toMatchObject({voiceClass:"shaman"});
  });

  it("requires a real local catch and delivery on all four fishing hulls", () => {
    const {hear} = studio();
    for (const id of ["fishing_raft", "fishing_boat", "steam_trawler", "auto_harvester_ship"]) {
      const vessel = unit(id, {orderType: NavalOrder.Fishing, carryAmount: 0});
      expect(hear(delta(vessel, {carryAmount: 2})), id).toMatch(/^water_scoop/);
      expect(delta(vessel, {carryAmount: 2, animBits: ANIM_BIT_MOVING})).toEqual([]);
      expect(delta({...vessel, owner: 1}, {carryAmount: 2})).toEqual([]);
      expect(hear(delta({...vessel, carryAmount: 5, orderType: NavalOrder.FishDropoff}, vessel))).toBe("deposit");
    }
  });

  it("only responds to completed conversions or recovery near an eligible local healer", () => {
    const {hear} = studio();
    for (const id of ["temple_oracle", "field_chaplain", "field_medic", "trauma_team", "psi_splicer",
      "nano_medic", "singularity_harmonizer", "bio_restorer"]) {
      const healer = unit(id, {slot: 3}), patient = unit("civilian"), converting = id === "field_chaplain";
      const before = frame(1, healer, {...patient, hp: converting ? 100 : 91, owner: converting ? 1 : 0});
      const after = frame(2, healer, patient);
      const care = cuesFromSnapshots(before, after, catalog, 0);
      expect(care, id).toMatchObject([{group: "care", slot: 3}]);
      expect(hear(care), id).toBeTruthy();
      expect(cuesFromSnapshots(before, frame(2, {...healer, posX: 40 * SCALE}, patient), catalog, 0)).toEqual([]);
      expect(cuesFromSnapshots(after, frame(3, healer, patient), catalog, 0)).toEqual([]);
    }
  });

  it("lets a spoken word finish, answers only the latest order, and honors mute, unmute and pause", () => {
    vi.stubGlobal("window", {addEventListener: vi.fn()});
    vi.stubGlobal("document", {addEventListener: vi.fn()});
    try {
      const {mix, start, playBuffer, stop, ctx} = studio();
      const engine = new AudioEngine();
      Object.assign(engine, {mix, interacted: true, started: true, recordings: {buffers: new Map([["voices", {}]])},
        score: {sync: vi.fn(), observeAge:vi.fn(), battle: {observe: vi.fn(), inCombat: vi.fn()}}, levels: DEFAULT_MIXER});
      engine.setCatalog(catalog);
      const soldier = unit("trench_rifleman");
      const roster = new Map([[2, "trench_rifleman"], [3, "sensor_drone"]]);
      const halt = {type:"stop", entityIds:[2], tick:1, playerId:0} as const;
      const voice = () => start.mock.calls.filter(([, bus]) => bus === "voice");
      engine.observeSnapshot(frame(1, soldier));
      engine.observeSelection(["trench_rifleman"], [2]);
      engine.observeCommands([{...halt, type:"attack", targetId:4, targetKind:"unit"}], roster);
      engine.observeCommands([halt], roster);
      expect(voice()).toHaveLength(1);
      ctx.currentTime = 1;
      engine.observeSnapshot(frame(2, soldier));
      expect(voice()).toHaveLength(2);
      expect(voice()[1]![2]).toMatchObject({slice: VOICES.slinger_6, highpass: 310});
      expect(stop).not.toHaveBeenCalled();
      engine.setLevels({...DEFAULT_MIXER, master: 0});
      start.mockClear(); playBuffer.mockClear();
      ctx.currentTime = 2;
      engine.observeCommands([halt], roster);
      expect(start).not.toHaveBeenCalled();
      expect(playBuffer).not.toHaveBeenCalled();
      engine.setLevels({...DEFAULT_MIXER, voice: 0});
      engine.observeCommands([{...halt, entityIds:[3]}], roster);
      expect(playBuffer).toHaveBeenCalledTimes(1);
      expect(voice()).toHaveLength(0);
      engine.setLevels({...DEFAULT_MIXER, sfx: 0});
      ctx.currentTime = 3;
      engine.observeCommands([halt], roster);
      expect(voice()).toHaveLength(1);
      expect(playBuffer).toHaveBeenCalledTimes(1);
      Object.assign(mix,{setPaused:vi.fn()});
      engine.setPaused(true);
      engine.observeCommands([halt], roster);
      expect(voice()).toHaveLength(1);
    } finally { vi.unstubAllGlobals(); }
  });
});
