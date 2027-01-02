import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../../sim/data/registry";
import { fxFromInt, SCALE } from "../../../sim/math/fixed";
import { spawnCatalogUnit } from "../../../sim/pathing/session";
import { createDawnRuntime, encodeLmr1Snapshot, stepDawnRuntime } from "../../../sim/simWorker";
import { computeSimStateHash64, enqueueCommand } from "../../../sim/worldState";
import { decodeRenderSnapshot, encodeDecodedSnapshot, encodeRenderSnapshot } from "../../snapshot";
import type { SnapshotEntity } from "../../types";
import { ANIM_BIT_ATTACKING, ANIM_BIT_MOVING } from "./animState";
import { Age1Clip } from "./clips";
import { detectSlingShots } from "../../vfx/detect";
import { SLING_RELEASE } from "./poseBlend";
import { ClubmanMotion } from "./clubmanMotion";
import { ORDER_ATTACK, ORDER_MOVE, ORDER_NONE } from "./selectAnim";

function entity(overrides: Partial<SnapshotEntity> = {}): SnapshotEntity {
  return {
    slot: 1, typeIndex: 2, owner: 0, posX: 0, posY: 0, facing: 0, flags: 0,
    hp: 100, hpMax: 100, orderType: ORDER_ATTACK, cooldownTicks: 0, ...overrides,
  };
}

function duel(slinger = false) {
  const bundle: Record<string, unknown> = {};
  for (const file of DATA_FILE_NAMES) {
    bundle[file.slice(0, -5)] = JSON.parse(readFileSync(path.resolve("data", file), "utf8")) as unknown;
  }
  const registry = DataRegistry.fromBundle(bundle as unknown as DataBundleInput);
  const runtime = createDawnRuntime(registry, 0x51a7e, 2, { mapSize: "tiny" });
  const spawn = (owner: number) => spawnCatalogUnit(runtime.session, {
    owner, contentId: owner === 0 && slinger ? "rock_slinger" : "clubman", x: fxFromInt(20 + owner * (slinger ? 4 : 1)), y: fxFromInt(20),
  });
  const attacker = spawn(0);
  const target = spawn(1);
  enqueueCommand(runtime.world, {
    type: "attack", tick: runtime.world.tick, playerId: 0, entityIds: [attacker], targetId: target, targetKind: "unit",
  });
  return { runtime, attacker, target };
}

describe("Hearth character motion", () => {
  it("does not carry a previous body's observed recoil or pose into a distant reused slot",()=>{
    const motion=new ClubmanMotion(),fresh=new ClubmanMotion();
    motion.sample(entity(),1,0);
    motion.sample(entity({hp:80,cooldownTicks:25}),2,.05);
    expect(motion.flinch(1,.05)).toBeGreaterThan(0);
    const replacement=entity({posX:20*SCALE,hp:55,cooldownTicks:19,orderType:ORDER_NONE});
    expect(motion.sample(replacement,3,.1)).toEqual(fresh.sample(replacement,3,.1));
    expect(motion.flinch(1,.1)).toBe(0);
    expect(motion.readiness(1)).toBe(0);
    expect(motion.sample(replacement,3,.11)).toEqual(fresh.sample(replacement,3,.11));
  });

  it("plays one recoil for observed damage, never on a stationary health bar or fog reentry", () => {
    const motion = new ClubmanMotion();
    const injured = entity({ hp: 82, animBits: 4 });
    motion.sample(entity(), 1, 0);
    motion.sample(injured, 2, .05);
    const onset = motion.flinch(1, .05);
    expect(onset).toBeGreaterThan(0);
    motion.sample(injured, 2, .11);
    expect(motion.flinch(1, .11)).toBeCloseTo(1);
    motion.sample(injured, 3, .17);
    expect(motion.flinch(1, .17)).toBeLessThan(1);
    motion.sample(entity({ hp: 87 }), 4, .24);
    expect(motion.flinch(1, .33)).toBe(0);
    motion.forget(1);
    motion.sample(entity({ hp: 33 }), 5, .35);
    expect(motion.flinch(1, .35)).toBe(0);
  });

  it("takes the same left-foot step on two different-sized models", () => {
    const motion = new ClubmanMotion();
    for (const [slot, size] of [[1, .84], [3, 1.05]] as const) {
      const length = 1.84 * size;
      const worker = entity({ slot });
      motion.locomotion(worker, 0, 0, Age1Clip.Walk, undefined, length);
      worker.posX = Math.round(length * .25 * SCALE);
      expect(motion.locomotion(worker, 1, .05, Age1Clip.Walk, undefined, length)).toBeCloseTo(.25, 4);
    }
  });

  it("counts actual displayed displacement once across raw, interpolated and repeated frames", () => {
    const motion = new ClubmanMotion();
    expect(motion.sample(entity(), 0, 0).clip).toBe(Age1Clip.Idle);
    motion.sample(entity({ posX: SCALE }), 1, 0);
    const halfway = entity({ posX: SCALE / 2 });
    const first = motion.sample(halfway, 1, 0.025);
    expect(first.clip).toBe(Age1Clip.Walk);
    expect(first.phase).toBeCloseTo(0.5 / 1.55);
    expect(motion.sample(halfway, 1, 0.025)).toEqual(first);
    const end = entity({ posX: SCALE, orderType: ORDER_MOVE });
    expect(motion.sample(end, 1, 0.05).phase).toBeCloseTo(1 / 1.55);
    expect(motion.sample(end, 3, 0.15).clip).toBe(Age1Clip.Idle);
    expect(motion.sample(entity({ posX: SCALE * 8 }), 4, 0.2).clip).toBe(Age1Clip.Idle);
  });

  it("keeps the same planted feet through walking, carrying and a civilian's spawn offset", () => {
    const motion = new ClubmanMotion();
    const unit = entity();
    expect(motion.locomotion(unit, 0, 0, Age1Clip.Idle, { dx: 1, dz: 0 })).toBeUndefined();
    const phase = motion.locomotion(unit, 1, 0.05, Age1Clip.Walk, { dx: 0.5, dz: 0 });
    expect(phase).toBeCloseTo(0.5 / 1.55);
    expect(motion.locomotion(unit, 1, 0.07, Age1Clip.Carry, { dx: 0.5, dz: 0 })).toBe(phase);
    expect(motion.locomotion(unit, 2, 0.1, Age1Clip.Carry)).toBeCloseTo(1 / 1.55);
    expect(motion.locomotion(unit, 3, 0.15, Age1Clip.AttackThrow)).toBeUndefined();
  });

  it("rolls a ram wheel with displayed distance and only extends the beam on a real strike", () => {
    const motion = new ClubmanMotion();
    const ram = "spiked_ram_cart";
    motion.sample(entity(), 0, 0, ram);
    const shifted = { dx: .175, dz: 0 };
    expect(motion.sample(entity(), 1, .05, ram, shifted).clip).toBe(Age1Clip.Idle);
    const rolling = motion.sample(entity({ posX: .95 * SCALE }), 2, .10, ram);
    expect(rolling.clip).toBe(Age1Clip.Walk);
    expect(rolling.phase).toBeCloseTo(.5);
    const strike = motion.sample(entity({ posX: SCALE, cooldownTicks: 40 }), 3, .15, ram);
    expect(strike).toEqual({clip: Age1Clip.AttackMelee, phase: .5});
  });

  it("uses distance at 30 and 120 fps, then interrupts the approach on the damage frame", () => {
    const approach = (fps: number) => {
      const motion = new ClubmanMotion();
      motion.sample(entity(), 0, 0);
      let phase = 0;
      for (let frame = 1; frame <= fps; frame++) {
        const time = frame / fps;
        const unit = entity({ posY: Math.round(3.6 * time * SCALE) });
        const pose = motion.sample(unit, Math.ceil(20 * time), time);
        expect(pose.clip).toBe(Age1Clip.Walk);
        phase = pose.phase;
      }
      const hit = entity({ posY: Math.round(3.7 * SCALE), cooldownTicks: 28 });
      expect(motion.sample(hit, 21, 1)).toEqual({ clip: Age1Clip.AttackMelee, phase: 0.5 });
      expect(motion.sample(hit, 21, 1.01).phase).toBe(0.5);
      const recovery = entity({ posY: Math.round(3.75 * SCALE), cooldownTicks: 26, animBits: ANIM_BIT_ATTACKING });
      expect(motion.sample(recovery, 22, 1.05).clip).toBe(Age1Clip.AttackMelee);
      const chase = entity({ posY: Math.round(3.9 * SCALE), cooldownTicks: 24, animBits: ANIM_BIT_MOVING });
      expect(motion.sample(chase, 23, 1.1).clip).toBe(Age1Clip.Walk);
      return phase;
    };
    expect(approach(30)).toBeCloseTo(approach(120));
  });

  it("never loops through contact on a held order, stale snapshot, canceled order or fog reentry", () => {
    const motion = new ClubmanMotion();
    expect(motion.sample(entity(), 0, 0).clip).toBe(Age1Clip.Idle);
    const hit = entity({ cooldownTicks: 28 });
    expect(motion.sample(hit, 1, 0.05)).toEqual({ clip: Age1Clip.AttackMelee, phase: 0.5 });
    expect(motion.sample(entity({ cooldownTicks: 22 }), 4, 0.2).phase).toBeGreaterThan(0.5);
    const windup = entity({ cooldownTicks: 2 });
    expect(motion.sample(windup, 14, 0.7).phase).toBeLessThan(0.5);
    expect(motion.sample(windup, 14, 5).phase).toBeLessThan(0.5);
    expect(motion.sample(hit, 15, 5.05).phase).toBe(0.5);
    const stopped = entity({ cooldownTicks: 8, orderType: ORDER_NONE });
    expect(motion.sample(stopped, 25, 5.55).clip).toBe(Age1Clip.Idle);
    motion.forget(hit.slot);
    expect(motion.sample(hit, 29, 5.75).clip).toBe(Age1Clip.Idle);
    expect(motion.sample(entity({ hp: 0 }), 30, 5.8).clip).toBe(Age1Clip.Death);
  });

  it("shows contact for one display frame when a slow device receives two ticks before drawing", () => {
    const motion = new ClubmanMotion();
    const recovery = entity({ cooldownTicks: 26 });
    motion.sample(entity(), 0, 0);
    motion.sample(entity({ cooldownTicks: 28 }), 1, 0);
    motion.sample(recovery, 2, 0);
    expect(motion.sample(recovery, 2, 0.11)).toEqual({ clip: Age1Clip.AttackMelee, phase: 0.5 });
    expect(motion.sample(recovery, 2, 0.13).phase).toBeGreaterThan(0.5);
  });

  it("keeps LMR1 records aligned, saturates the former pad byte and leaves the simulation unchanged", () => {
    const { runtime: { world }, attacker } = duel();
    world.entities.cooldown[attacker] = 300;
    const hash = computeSimStateHash64(world);
    const raw = encodeLmr1Snapshot(world);
    const decoded = decodeRenderSnapshot(raw);
    const index = decoded.entities.findIndex(e => e.slot === attacker);
    const cooldownOffset = 24 + index * 32 + 3;
    expect(new Uint8Array(raw)[cooldownOffset]).toBe(255);
    expect(decoded.entities[index]?.cooldownTicks).toBe(255);
    expect(new Uint8Array(encodeRenderSnapshot(world))).toEqual(new Uint8Array(raw));
    expect(new Uint8Array(encodeDecodedSnapshot(decoded))).toEqual(new Uint8Array(raw));
    expect(computeSimStateHash64(world)).toBe(hash);
    const legacy = raw.slice(0);
    new Uint8Array(legacy)[cooldownOffset] = 0;
    expect(decodeRenderSnapshot(legacy).entities[index]).toEqual({ ...decoded.entities[index], cooldownTicks: 0 });
  });

  it("launches at the sling release pose, four simulation ticks before the real impact", () => {
    const { runtime, attacker, target } = duel(true);
    const { world } = runtime;
    const motion = new ClubmanMotion();
    const damage: number[] = [];
    const releases: number[] = [];
    const arcs: number[] = [];
    let last = decodeRenderSnapshot(encodeLmr1Snapshot(world));
    const thrower = last.entities.find(e => e.slot === attacker)!;
    motion.sample(thrower, 0, 0, "rock_slinger");
    let hp = world.entities.hp[target]!;
    for (let i = 1; i <= 49; i++) {
      stepDawnRuntime(runtime, "none");
      const snap = decodeRenderSnapshot(encodeLmr1Snapshot(world));
      snap.slingReleases=runtime.slingReleases;
      const unit = snap.entities.find(e => e.slot === attacker)!;
      const pose = motion.sample(unit, snap.tick, snap.tick / 20, "rock_slinger");
      if (pose.clip === Age1Clip.AttackThrow && pose.phase === SLING_RELEASE) releases.push(snap.tick);
      if (world.entities.hp[target]! < hp) damage.push(snap.tick);
      for (const shot of detectSlingShots(last, snap, thrower.typeIndex)) {
        expect(shot.victim?.slot).toBe(target);
        arcs.push(snap.tick);
      }
      hp = world.entities.hp[target]!;
      last = snap;
    }
    expect(damage.length).toBeGreaterThanOrEqual(2);
    expect(arcs).toEqual(releases);
    expect(releases.map(t=>t+4).filter(t=>t<=49)).toEqual(damage);
  });

  it("matches the real worker's damage ticks, including consecutive attacks with no zero timer frame", () => {
    const { runtime, attacker, target } = duel();
    const { world } = runtime;
    const motion = new ClubmanMotion();
    const damage: number[] = [];
    const contacts: number[] = [];
    let hp = world.entities.hp[target]!;
    for (let i = 0; i <= 45; i++) {
      if (i > 0) stepDawnRuntime(runtime, "none");
      const snap = decodeRenderSnapshot(encodeLmr1Snapshot(world));
      const unit = snap.entities.find(e => e.slot === attacker)!;
      const pose = motion.sample(unit, snap.tick, snap.tick / 20);
      if (pose.clip === Age1Clip.AttackMelee && pose.phase === 0.5) contacts.push(snap.tick);
      if (world.entities.hp[target]! < hp) damage.push(snap.tick);
      hp = world.entities.hp[target]!;
    }
    expect(damage.length).toBeGreaterThanOrEqual(2);
    expect(contacts).toEqual(damage);
  });
});
