import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { SCALE } from "../../sim/math/fixed";
import { OrderKind } from "../../sim/world/session";
import { fallDuration } from "../age1/units/clubmanMotion";
import type { RenderCatalog, RenderSnapshot, SnapshotBuilding, SnapshotEntity } from "../types";
import { detectDeaths, detectHits, detectSlingShots, slingPose, swings } from "./detect";
import { ParticlePool } from "./particles";
import { VfxLayer } from "./vfxLayer";

const units = ["rock_slinger", "clubman", "spiked_ram_cart", "hero_a1"];
const ranges = [5.5, .95, .9, 1];
const camera = new THREE.PerspectiveCamera();
const slinger: SnapshotEntity = {
  slot: 1, owner: 0, typeIndex: 0, posX: 0, posY: SCALE, facing: 0, hp: 50, hpMax: 50, flags: 1,
};
const victim = { ...slinger, slot: 2, owner: 1, typeIndex: 1, posX: 4 * SCALE };
const ram = { ...slinger, slot: 3, typeIndex: 2, posX: 3.15 * SCALE };
const wall: SnapshotBuilding = {
  slot: 2, owner: 1, typeIndex: 0, tileX: 4, tileY: 0, hp: 200, hpMax: 200, flags: 1, buildProgress: SCALE,
};
const flight = { from: slinger.slot, target: victim.slot, building: false, tick: 11, due: 15 };

function frame(tick: number, entities: SnapshotEntity[], buildings: SnapshotBuilding[] = []): RenderSnapshot {
  return { tick, entities, buildings, resources: [], playerCivIndex: [0, 1], slingReleases: [], confirmedDeaths: new Set() };
}

function setup(low = false) {
  const layer = new VfxLayer(low);
  layer.setCatalog({
    units: units.map(id => ({ id })), unitIdByTypeIndex: units,
    buildings: [{ id: "war_camp", footprintW: 3, footprintH: 3 }], buildingIdByTypeIndex: ["war_camp"],
  } as unknown as RenderCatalog);
  layer.setUnitRanges(ranges);
  const shadows = layer.group.getObjectByName("Projectile shadows") as THREE.InstancedMesh;
  const debris = layer.group.getObjectByName("Timber and rubble") as THREE.InstancedMesh;
  const render = (snapshot: RenderSnapshot, elapsed = 16) => {
    layer.ingest(snapshot, false);
    layer.ingest(snapshot);
    layer.update(elapsed, camera);
  };
  return { layer, shadows, debris, render };
}

describe("Confirmed contacts", () => {
  it("orients a hit at the pre-knockback position without recruiting an idle neighbour or a slinger", () => {
    const idle = { ...ram, slot: 4, typeIndex: 1, posX: 3.8 * SCALE };
    const old = frame(10, [ram, idle, victim, slinger]);
    const hit = { ...victim, hp: 29, posX: 5 * SCALE };
    const next = frame(11, [{ ...ram, cooldownTicks: 40 }, idle, hit, { ...slinger, cooldownTicks: 30 }]);
    const strikes = swings(old, next, ranges, 0);
    expect(strikes.map(s => s.source.slot)).toEqual([ram.slot]);
    expect(detectHits(old, next, ranges, strikes)).toMatchObject([{ sourceType: ram.typeIndex, x: 4, z: 1 }]);
    expect(detectHits(old, frame(11, [idle, hit]), ranges)[0]?.sourceType).toBe(-1);
    expect(detectHits(old, frame(11, [{ ...hit, owner: 0 }]), ranges)).toEqual([]);
    expect(detectHits(old, frame(11, [{ ...hit, hpMax: 30 }]), ranges)).toEqual([]);
  });

  it.each([true, false])("sheds finite timber on both sides of the ram collar only on damage (low = %s)", low => {
    const { layer, render, debris } = setup(low);
    const fired = { ...ram, cooldownTicks: 40 };
    render(frame(10, [ram], [wall]));
    render(frame(11, [fired], [wall]));
    expect(layer.liveParticleCount()).toBe(0);
    expect(debris.count).toBe(0);
    render(frame(50, [ram], [wall]));
    const contact = frame(51, [fired], [{ ...wall, hp: 170 }]);
    render(contact);
    const count = debris.count;
    expect(count).toBeGreaterThan(1);
    expect(count).toBeLessThanOrEqual(low ? 4 : 8);
    render(contact);
    expect(debris.count).toBe(count);
    const m = new THREE.Matrix4();
    const positions: number[] = [];
    for (let i = 0; i < count; ++i) {
      debris.getMatrixAt(i, m);
      expect(m.elements[12]).toBeGreaterThan(4.45);
      expect(m.elements[12]).toBeLessThan(4.75);
      positions.push(m.elements[14]);
    }
    expect(Math.min(...positions)).toBeLessThan(1);
    expect(Math.max(...positions)).toBeGreaterThan(1);
    layer.update(3200, camera);
    expect(debris.count).toBe(0);
    expect(layer.liveParticleCount()).toBe(0);
    layer.dispose();
  });

  it("reserves landing dust for the grounded frame of a visible death and clears it on seek", () => {
    const { layer, render } = setup();
    const removed = { ...frame(11, []), confirmedDeaths: new Set([victim.slot]) };
    expect(detectDeaths(frame(10, [{ ...victim, orderType: OrderKind.Populate }]), removed)).toHaveLength(0);
    render(frame(10, [victim]));
    render(removed, 0);
    const delay = .64 * fallDuration(victim.slot, false);
    for (let i = 1; i < 20; ++i) layer.update(delay * 50, camera);
    expect(layer.liveParticleCount()).toBe(0);
    layer.update(delay * 50 + 1, camera);
    expect(layer.liveParticleCount()).toBeGreaterThan(0);
    render(frame(10, [victim]));
    render(removed);
    layer.resetPlayback();
    for (let i = 0; i < 24; ++i) layer.update(50, camera);
    expect(layer.liveParticleCount()).toBe(0);
    layer.dispose();
  });
});

describe("Worker-timed sling flight", () => {
  const start = frame(10, [slinger, victim]);
  const release = { ...frame(11, [slinger, victim]), slingReleases: [flight] };

  it("keeps exact endpoints, a flatter short cast and a wall hit on the nearest face", () => {
    const pose = (t: number, distance: number) => slingPose(t, 0, 1, distance, 1, .88);
    expect(pose(0, 5)).toEqual({ x: 0, y: 1.53, z: 1 });
    expect(pose(1, 5)).toEqual({ x: 5, y: .88, z: 1 });
    expect(pose(.5, 5).y).toBeGreaterThan(pose(.5, 1).y);
    const wallShot = { ...frame(11, [slinger], [wall]), slingReleases: [{ ...flight, building: true }] };
    expect(detectSlingShots(start, wallShot, 0, [{ footprintW: 3, footprintH: 3 }])).toMatchObject([{ x: 4, z: 1 }]);
    expect(detectSlingShots(wallShot, { ...wallShot, tick: 12 }, 0)).toHaveLength(0);
  });

  it("never lands early on slow displays, and consumes the confirmed impact once", () => {
    const { render, layer, shadows } = setup();
    render(start);
    render(release);
    render(frame(14, [slinger, victim]), 400);
    expect(shadows.count).toBe(1);
    expect(layer.liveParticleCount()).toBe(0);
    const hit = frame(15, [slinger, { ...victim, hp: 34 }]);
    render(hit);
    expect(shadows.count).toBe(0);
    const count = layer.liveParticleCount();
    expect(count).toBeGreaterThan(0);
    render(hit);
    expect(layer.liveParticleCount()).toBe(count);
    layer.dispose();
  });

  it.each([true, false])("leaves no dust or hidden target trace when damage never arrives (fog = %s)", fog => {
    const { render, layer, shadows } = setup();
    render(start);
    render(release);
    if (fog) {
      render(frame(12, [slinger]));
      expect(shadows.count).toBe(0);
    }
    render(frame(15, [slinger, victim]));
    expect(shadows.count).toBe(0);
    expect(layer.liveParticleCount()).toBe(0);
    layer.dispose();
  });

  it("shares one bounded particle batch, with no lingering trail after a frame", () => {
    const pool = new ParticlePool(32);
    for (let i = 0; i < 80; ++i) pool.trace({ x: i, y: 1, z: 0 }, { x: i - .4, y: .9, z: .1 });
    pool.step(.016);
    expect(pool.mesh.count).toBe(32);
    expect(pool.mesh.geometry.index?.count).toBe(6);
    pool.step(.016);
    expect(pool.mesh.count).toBe(0);
    pool.dispose();
  });
});
