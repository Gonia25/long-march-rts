import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { SCALE } from "../../../sim/math/fixed";
import type { RenderCatalog, RenderSnapshot, SnapshotEntity } from "../../types";
import { interpolateSnapshots } from "../../visibleSnapshot";
import { Age1Clip } from "./clips";
import { CrowdSpacing, MAX_CROWD_SHIFT } from "./crowd";
import type { HearthFrames } from "./hearth";
import { Age1UnitLayer } from "./layer";
import { ANIM_BIT_HUNT, ANIM_BIT_MOVING } from "./animState";
import { ORDER_DROPOFF, ORDER_GATHER } from "./selectAnim";
import { healingDirection, HearthTriage, PoseBlend, shamanRange, SLING_RELEASE, turnTowards, workDirection, WorkSites } from "./poseBlend";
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
      const loaded = layer.triangles("close");
      let cargo = 0;
      for (const mesh of loads) {
        expect(mesh.count).toBe(1);
        const triangles = (mesh.geometry.index?.count ?? mesh.geometry.getAttribute("position").count) / 3;
        expect(triangles).toBeLessThan(160);
        cargo += triangles;
        mesh.count = 0;
      }
      expect(loaded - layer.triangles("close")).toBe(cargo);
      for (const mesh of loads) mesh.count = 1;
      layer.tick(.05);
      layer.applySnapshot({ ...snap, tick: 2, entities: entities.map(e => ({ ...e, orderType: ORDER_GATHER, animBits: 0 })) }, catalog);
      for (const mesh of loads) expect(mesh.count).toBe(0);
      const meat = scene.getObjectByName("Age1/Load/meat") as THREE.InstancedMesh;
      const hunter = entities[0]!;
      const draw = (tick:number, animBits:number, carryAmount:number) => {
        layer.tick(.05);
        layer.applySnapshot({ ...snap, tick, entities: [{...hunter,animBits,carryAmount}] }, catalog);
      };
      draw(3,ANIM_BIT_HUNT | ANIM_BIT_MOVING,5);
      expect(meat.count).toBe(1);
      expect((meat.geometry.index?.count ?? meat.geometry.getAttribute("position").count) / 3).toBeLessThan(160);
      draw(4,ANIM_BIT_MOVING,5);
      expect(meat.count).toBe(1);
      expect(loads[0]!.count).toBe(0);
      draw(5,0,0);
      draw(6,ANIM_BIT_MOVING,5);
      expect(meat.count).toBe(0);
      expect(loads[0]!.count).toBe(1);
    } finally {
      layer.dispose();
      resetAge1Spread();
    }
  });

  it("forgets an old hunter load on a distant same-slot replacement, not on ordinary interpolated travel",()=>{
    const scene=new THREE.Scene(),layer=new Age1UnitLayer(scene);
    const hunter={...entity(16,7,5),typeIndex:1,carryResource:0,carryAmount:5,orderType:ORDER_DROPOFF,animBits:ANIM_BIT_HUNT|ANIM_BIT_MOVING};
    const frame=(tick:number,row:SnapshotEntity):RenderSnapshot=>({tick,entities:[row],buildings:[],resources:[],playerCivIndex:[0]});
    const meat=scene.getObjectByName("Age1/Load/meat") as THREE.InstancedMesh;
    const food=scene.getObjectByName("Age1/Load/food") as THREE.InstancedMesh;
    resetAge1Spread();
    try {
      const first=frame(1,hunter);
      layer.applySnapshot(first,catalog);
      expect(meat.count).toBe(1);
      const short=frame(2,{...hunter,posX:hunter.posX+Math.round(1.4*SCALE),animBits:ANIM_BIT_MOVING});
      layer.tick(.05);
      layer.applySnapshot(interpolateSnapshots(first,short,.05),catalog);
      expect(meat.count).toBe(1);
      const shortAgain=frame(3,{...short.entities[0]!,posX:hunter.posX+Math.round(2.8*SCALE)});
      layer.tick(.05);
      // Varied blend fractions span over 1.5 tiles despite the native
      // movement staying below the threshold. Only native rows may reset.
      layer.applySnapshot(interpolateSnapshots(short,shortAgain,.95),catalog);
      expect(meat.count).toBe(1);
      const coalesced=frame(6,{...shortAgain.entities[0]!,posX:hunter.posX+Math.round(4.8*SCALE)});
      layer.tick(.05);
      layer.applySnapshot(interpolateSnapshots(shortAgain,coalesced,.5),catalog);
      expect(meat.count).toBe(1);
      const replacement=frame(7,{...hunter,posX:hunter.posX+20*SCALE,animBits:ANIM_BIT_MOVING});
      layer.tick(.05);
      layer.applySnapshot(interpolateSnapshots(coalesced,replacement,.05),catalog);
      expect(meat.count).toBe(0);expect(food.count).toBe(1);
      layer.applySnapshot(interpolateSnapshots(coalesced,replacement,.75),catalog);
      expect(meat.count).toBe(0);expect(food.count).toBe(1);
    } finally {layer.dispose();resetAge1Spread();}
  });

  it("blends a stop from the planted foot pose, takes the short turn, snaps on release", () => {
    const poses = new PoseBlend();
    const walk = poses.sample(3, 0, Age1Clip.Walk, .519, Math.PI - .04, frame);
    const stop = poses.sample(3, .02, Age1Clip.Idle, 0, -Math.PI + .04, frame);
    expect(stop.from).toBe(walk.row);
    expect(stop.from).toBeCloseTo(Age1Clip.Walk * 17 + .519 * 16);
    expect(stop.weight).toBe(1);
    expect(stop.facing).toBeGreaterThan(walk.facing);
    expect(turnTowards(0, Math.PI, 1 / 60)).toBeLessThan(.142);
    const settling = poses.sample(3, .08, Age1Clip.Idle, .04, -Math.PI + .04, frame);
    expect(settling.weight).toBeCloseTo(.628, 2);
    expect(settling.weight).toBeLessThan(stop.weight);
    const release = poses.sample(3, .09, Age1Clip.AttackThrow, SLING_RELEASE, 0, frame);
    expect(release.weight).toBe(0);
    expect(release.facing).toBe(0);
    expect(release.row).toBe(Age1Clip.AttackThrow * 17 + 9);
  });

  it("uses the dominant source row when a pose transition is interrupted", () => {
    const poses = new PoseBlend();
    const walk = poses.sample(3, 0, Age1Clip.Walk, .519, 0, frame);
    const stop = poses.sample(3, .02, Age1Clip.Idle, 0, 0, frame);
    expect(stop.from).toBe(walk.row);
    const interruption=poses.sample(3, .04, Age1Clip.Build, 0, 0, frame);
    expect(interruption.from).toBe(walk.row);
    expect(interruption.weight).toBe(1);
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
    expect(workDirection(snap, catalog, { ...e, facing: Math.round(Math.PI * SCALE) }, Age1Clip.Build)).toBeCloseTo(Math.PI);
    expect(workDirection({ ...snap, resources: [] }, catalog, e, Age1Clip.Chop)).toBeUndefined();
    expect(healingDirection(snap, catalog, e)).toBe(0);
    expect(healingDirection({ ...snap, entities: [e] }, catalog, e)).toBeUndefined();
  });

  it("faces native assigned gather targets instead of equally near unrelated resources", () => {
    const worker = { ...entity(3,5.5,4.5), carryResource: 2, orderType: ORDER_GATHER,
      facing: Math.round(Math.PI/2 * SCALE) };
    const snap: RenderSnapshot = {tick:1, playerCivIndex:[0], entities:[worker], buildings:[],
      resources:[{slot:1,tileX:5,tileY:3,resourceIndex:2,remaining:20},
        {slot:2,tileX:5,tileY:5,resourceIndex:2,remaining:20}]};
    for (const clip of [Age1Clip.Chop, Age1Clip.Mine, Age1Clip.Gather, Age1Clip.Water, Age1Clip.Hunt]) {
      expect(workDirection(snap,catalog,worker,clip)).toBeCloseTo(Math.PI/2);
    }
    expect(workDirection({...snap,resources:[]},catalog,worker,Age1Clip.Chop)).toBeCloseTo(Math.PI/2);
  });

  it("reuses only the trusted immutable native resource rows across subframes",()=>{
    const old=new WorkSites(),fresh=new WorkSites();
    const sites=Array.from({length:400},(_,i)=>({slot:i,tileX:i%20,tileY:Math.floor(i/20),resourceIndex:i%4,remaining:20}));
    const changed=sites.map((site,i)=>i===0?{...site,remaining:0}:site);
    const reordered=[...changed].reverse();
    for(const rows of [sites,sites,sites,changed,changed,reordered,sites]){
      old.begin();fresh.begin(rows);
      for(let i=0;i<30;i++){const x=i%8,z=i%12;const a=old.near(rows,x,z),b=fresh.near(rows,x,z);expect(b===undefined?undefined:[...b]).toEqual(a===undefined?undefined:[...a]);}
    }
    fresh.begin();sites[0]!.remaining=0;old.begin();
    for(let i=0;i<10;i++){expect(fresh.near(sites,0,0)).toEqual(old.near(sites,0,0));}
  });
  it("chooses the same visible work sites after indexing, including boundary ties and depletion", () => {
    const index = new WorkSites();
    const worker = { ...entity(3,5,4.5), carryResource: 2 };
    const resources = Array.from({length: 400}, (_,i) =>
      ({slot:i, tileX:i%20, tileY:Math.floor(i/20), resourceIndex:i%4, remaining:20}));
    resources[0] = {slot:0, tileX:5, tileY:4, resourceIndex:2, remaining:20};
    resources[1] = {slot:1, tileX:4, tileY:4, resourceIndex:2, remaining:20};
    const snap: RenderSnapshot = {tick:1, playerCivIndex:[0], entities:[worker], buildings:[], resources};
    for (let frame=0; frame<2; ++frame) {
      index.begin();
      for (let i=0; i<10; i++) {
        expect(workDirection(snap,catalog,worker,Age1Clip.Chop,index)).toBe(frame ? Math.PI : 0);
      }
      for (let i=1; i<160; ++i) {
        const actor = { ...entity(i,(i*17)%21,(i*7)%23), carryResource:i%4 };
        expect(workDirection(snap,catalog,actor,Age1Clip.Chop,index))
          .toBe(workDirection(snap,catalog,actor,Age1Clip.Chop));
      }
      resources[0]!.remaining = 0;
    }
  });

  it("reserves each patient once, in healer slot order, even during travel", () => {
    const triage = new HearthTriage();
    const first = { ...entity(3, 10, 10), typeIndex: 2, animBits: ANIM_BIT_MOVING };
    const second = { ...entity(8, 10, 10), typeIndex: 2 };
    const patient = { ...entity(1, 16, 10), hp: 51 };
    const distant = { ...entity(7, 10, 17.5), hp: 51 };
    const snap: RenderSnapshot = { tick: 20, playerCivIndex: [0], buildings: [], resources: [],
      entities: [second, distant, patient, first, { ...entity(12, 9.5, 10, 1), hp: 83 }] };
    triage.prepare(snap, catalog, []);
    expect(triage.direction(first.slot)).toBe(0);
    expect(triage.direction(second.slot)).toBeUndefined();
    for (const id of ["civ_kemet", "civ_solari"]) {
      expect(shamanRange(id)).toBe(7.5);
      triage.prepare(snap, catalog, [id]);
      expect(triage.direction(first.slot)).toBe(0);
      expect(triage.direction(second.slot)).toBeCloseTo(Math.PI / 2);
    }
    distant.posY = 16 * SCALE;
    triage.prepare(snap, catalog, ["civ_valen"]);
    expect(triage.direction(first.slot)).toBe(0);
    expect(triage.direction(second.slot)).toBeCloseTo(Math.PI / 2);
    triage.prepare({ ...snap, entities: [] }, catalog, []);
    expect(triage.direction(first.slot)).toBeUndefined();
    expect(triage.direction(second.slot)).toBeUndefined();
  });
});
