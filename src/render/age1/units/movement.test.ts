import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { SCALE } from "../../../sim/math/fixed";
import type { RenderCatalog, RenderSnapshot, SnapshotEntity } from "../../types";
import { Age1Clip } from "./clips";
import { CrowdSpacing, MAX_CROWD_SHIFT } from "./crowd";
import type { HearthFrames } from "./hearth";
import { Age1UnitLayer } from "./layer";
import { ANIM_BIT_MOVING } from "./animState";
import { ORDER_DROPOFF, ORDER_GATHER } from "./selectAnim";
import { healingDirection, PoseBlend, SLING_RELEASE, turnTowards, workDirection } from "./poseBlend";
import { age1IdleSpread, prepareAge1Spread, resetAge1Spread, tickAge1Spread } from "./spread";

const catalog = { unitIdByTypeIndex: ["clubman", "civilian", "hearth_shaman"], buildings: [{ footprintW: 2, footprintH: 2 }] } as unknown as RenderCatalog;
const entity = (slot: number, x: number, z: number, owner = 0): SnapshotEntity => ({
  slot, owner, typeIndex: 0, posX: x * SCALE, posY: z * SCALE, hp: 90, hpMax: 90, flags: 0, facing: 0,
});
const frame: Pick<HearthFrames, "clips"> = { clips: Array.from({ length: 12 }, (_, i) => ({ start: i * 17, frames: 17 })) };

describe("Hearth battlefield spacing", () => {
  it("separates exact overlaps, bounds movement, and returns to the real position", () => {
    const group = [entity(10, 4, 4), entity(11, 4, 4, 1)];
    const original = structuredClone(group);
    const spacing = new CrowdSpacing();
    spacing.update(group, catalog, 0);
    const a = spacing.offset("clubman", 10)!;
    const b = spacing.offset("clubman", 11)!;
    expect(Math.hypot(a.dx - b.dx, a.dz - b.dz)).toBeGreaterThan(.8);
    expect(a.dx + b.dx).toBeCloseTo(0);
    expect(a.dz + b.dz).toBeCloseTo(0);
    expect(group).toEqual(original);
    const stacked = Array.from({ length: 24 }, (_, i) => entity(i, 3.9, 4));
    spacing.update(stacked, catalog, .05);
    for (const e of stacked) {
      const o = spacing.offset("clubman", e.slot)!;
      expect(Math.hypot(o.dx, o.dz)).toBeLessThanOrEqual(MAX_CROWD_SHIFT + .00001);
    }
    for (let i = 2; i < 24; i++) spacing.update([group[0]!], catalog, .05 * i);
    expect(Math.hypot(a.dx, a.dz)).toBe(0);
    expect(spacing.offset("clubman", 11)).toBeUndefined();
  });

  it("shares one offset with the displayed unit, direct tap, drag selection and overlays", () => {
    resetAge1Spread();
    try {
      const units = [entity(21, 2, 2), entity(22, 2.1, 2)];
      prepareAge1Spread(units, catalog);
      const x = age1IdleSpread("clubman", 21, 0, 0).dx;
      expect(x).toBeLessThan(-.25);
      prepareAge1Spread([units[0]!], catalog);
      expect(age1IdleSpread("clubman", 21, 2, 1).dx).toBe(x);
      tickAge1Spread(.05);
      prepareAge1Spread([units[0]!], catalog);
      expect(age1IdleSpread("clubman", 21, 2, 1).dx).toBeGreaterThan(x);
      expect(age1IdleSpread("clubman", 22, 0, 0)).toEqual({ dx: 0, dz: 0 });
    } finally { resetAge1Spread(); }
  });

  it("allows room for ram wheels and eases back at the same rate on 30 and 120 Hz displays", () => {
    const release = (fps: number) => {
      const spacing = new CrowdSpacing();
      const ramCatalog = { ...catalog, unitIdByTypeIndex: ["clubman", "spiked_ram_cart"] };
      const cart = { ...entity(5, 2, 2), typeIndex: 1 };
      spacing.update([cart, entity(7, 3.1, 2)], ramCatalog, 0);
      const body = spacing.offset("spiked_ram_cart", 5)!;
      expect(body.dx).toBeLessThan(-.07);
      for (let i = 1; i <= fps / 5; i++) spacing.update([cart], ramCatalog, i / fps);
      return body.dx;
    };
    expect(release(30)).toBeCloseTo(release(120), 6);
  });
});

describe("Hearth pose transitions", () => {
  it("draws one load per resource on return, leaving hands free when work resumes", () => {
    const scene = new THREE.Scene();
    const layer = new Age1UnitLayer(scene);
    const names = ["food", "water", "log", "stone", "gold", "copper"];
    const entities = names.map((_, i) => ({
      ...entity(16 + i, 7 + i, 5), typeIndex: 1, carryResource: i, carryAmount: 8,
      orderType: ORDER_DROPOFF, animBits: ANIM_BIT_MOVING,
    }));
    const snap: RenderSnapshot = { tick: 1, playerCivIndex: [0, 1], entities, resources: [], buildings: [] };
    const loads = names.map(name => scene.getObjectByName("Age1/Load/" + name) as THREE.InstancedMesh);
    resetAge1Spread();
    try {
      layer.applySnapshot(snap, catalog);
      for (const mesh of loads) {
        expect(mesh.count).toBe(1);
        expect(mesh.geometry.getAttribute("position").count / 3).toBeLessThan(160);
      }
      layer.tick(.05);
      layer.applySnapshot({ ...snap, tick: 2, entities: entities.map(e => ({ ...e, orderType: ORDER_GATHER, animBits: 0 })) }, catalog);
      for (const mesh of loads) expect(mesh.count).toBe(0);
    } finally {
      layer.dispose();
      resetAge1Spread();
    }
  });

  it("blends a stop from the planted foot pose, takes the short turn, snaps on release", () => {
    const poses = new PoseBlend();
    const walk = poses.sample(3, 0, Age1Clip.Walk, .5, Math.PI - .04, frame);
    const stop = poses.sample(3, .02, Age1Clip.Idle, 0, -Math.PI + .04, frame);
    expect(stop.from).toBe(walk.row);
    expect(stop.weight).toBe(1);
    expect(stop.facing).toBeGreaterThan(walk.facing);
    expect(turnTowards(0, Math.PI, 1 / 60)).toBeLessThan(.36);
    expect(poses.sample(3, .08, Age1Clip.Idle, .04, -Math.PI + .04, frame).weight).toBeCloseTo(.47, 1);
    const release = poses.sample(3, .09, Age1Clip.AttackThrow, SLING_RELEASE, 0, frame);
    expect(release.weight).toBe(0);
    expect(release.facing).toBe(0);
    expect(release.row).toBe(Age1Clip.AttackThrow * 17 + 9);
  });

  it("starts each worker on the initial pose and varies the cadence as they work", () => {
    const poses = new PoseBlend();
    for (const slot of [1, 2]) {
      const start = poses.sample(slot, 3, Age1Clip.Build, undefined, 0, frame);
      expect(start.phase).toBe(0);
      poses.sample(slot, 3.25, Age1Clip.Build, undefined, 0, frame);
    }
    expect(poses.get(1)?.phase).not.toEqual(poses.get(2)?.phase);
    poses.sample(1, 3.3, Age1Clip.Idle, undefined, 0, frame);
    expect(poses.sample(1, 3.4, Age1Clip.Build, undefined, 0, frame).phase).toBe(0);
  });

  it("faces a matching nearby work site or wounded ally without revealing hidden targets", () => {
    const e = { ...entity(1, 2.5, 2.5), carryResource: 2 };
    const snap: RenderSnapshot = {
      tick: 1, playerCivIndex: [0, 1], entities: [e, { ...entity(2, 4, 2.5), hp: 35 }],
      buildings: [{slot: 7, owner: 0, typeIndex: 0, flags: 1, tileX: 1, tileY: 3, buildProgress: 1, hp: 2, hpMax: 180}],
      resources: [{ slot: 2, tileX: 2, tileY: 1, resourceIndex: 2, remaining: 15 }],
    };
    expect(workDirection(snap, catalog, e, Age1Clip.Chop)).toBeCloseTo(-Math.PI / 2);
    expect(workDirection(snap, catalog, e, Age1Clip.Build)).toBeCloseTo(Math.atan2(1.5, -.5));
    expect(workDirection({ ...snap, resources: [] }, catalog, e, Age1Clip.Chop)).toBeUndefined();
    expect(healingDirection(snap, catalog, e)).toBe(0);
    expect(healingDirection({ ...snap, entities: [e] }, catalog, e)).toBeUndefined();
  });
});
