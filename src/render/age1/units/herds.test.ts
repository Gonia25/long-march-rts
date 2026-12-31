import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { DEER_FOOD, SHEEP_FOOD } from "../../../sim/world/herds";
import { SiteKind } from "../../../sim/world/session";
import { TerrainId } from "../../terrain/types";
import type { RenderCatalog, RenderSnapshot, SnapshotResource } from "../../types";
import { bakeVat, sampleVatPosition } from "./bake";
import { Age1Clip } from "./clips";
import { Age1UnitLayer } from "./layer";
import { ANIM_BIT_HUNT, ANIM_BIT_MOVING } from "./animState";
import { ORDER_DROPOFF } from "./selectAnim";
import { SCALE } from "../../../sim/math/fixed";
import { buildAge1UnitKit } from "./meshes";
import { Age1Bone, computeBindWorld, computeSkinMatrices, transformPoint } from "./rig";
import { Herds, Pasture, wildlifeBlend, wildlifePhase } from "./wildlife";

function animal(siteKind: SiteKind, slot = 4): SnapshotResource {
  return { slot, siteKind, tileX: 11, tileY: 10, resourceIndex: 0,
    remaining: siteKind === SiteKind.Sheep ? SHEEP_FOOD : DEER_FOOD };
}
function view(...resources: SnapshotResource[]): RenderSnapshot {
  return { tick: 20, resources, entities: [], buildings: [], playerCivIndex: [] };
}

describe("Foraging wildlife", () => {
  it("clears animals, cargo and casualties on a replay seek while reusing the loaded batches", () => {
    const scene = new THREE.Scene(), layer = new Age1UnitLayer(scene);
    const catalog = { resources: [], units: [], unitIdByTypeIndex: ["civilian"], buildings: [], buildingIdByTypeIndex: [] } as unknown as RenderCatalog;
    const hunter = { slot: 2, owner: 0, typeIndex: 0, posX: 9*SCALE, posY: 10*SCALE, hp: 80, hpMax: 80, flags:0,
      facing: 0, orderType: ORDER_DROPOFF, carryAmount: 5, carryResource: 0, animBits: ANIM_BIT_HUNT | ANIM_BIT_MOVING };
    const snap = { ...view(animal(SiteKind.Sheep)), entities:[hunter,{...hunter,slot:4}] };
    try {
      layer.applySnapshot(snap, catalog);
      const sheep = layer.animalPositions()[0]!;
      const bytes = layer.textureBytes;
      const meshes = scene.children.slice();
      layer.tick(.08);
      const single = { ...snap, tick: snap.tick+1, entities:[hunter] };
      layer.applySnapshot(single, catalog);
      expect(layer.instanceCount()).toBe(4); // worker, meat, corpse and ewe
      layer.resetPlayback();
      expect(layer.instanceCount()).toBe(0);
      expect(layer.drawCalls()).toBe(0);
      expect([...layer.visibleActors()]).toHaveLength(0);
      expect(layer.animalPositions()).toHaveLength(0);
      expect(layer.textureBytes).toBe(bytes);
      expect(scene.children.every((mesh,i)=>mesh===meshes[i])).toBe(true);
      // Reusing a tick and slot must not inherit a prior hunter's load.
      layer.applySnapshot({...single, entities:[{...hunter,animBits:0}]}, catalog);
      expect(layer.instanceCount()).toBe(3);
      expect(layer.animalPositions()[0]).not.toBe(sheep);
      expect((scene.getObjectByName("Age1/Load/food") as THREE.InstancedMesh).count).toBe(1);
      expect((scene.getObjectByName("Age1/Load/meat") as THREE.InstancedMesh).count).toBe(0);
      layer.applySnapshot({...single,tick:1,entities:[]},catalog);
      expect(layer.instanceCount()).toBe(1);
    } finally { layer.dispose(); }
  });

  it("holds the supporting diagonal in place as the sheep walks forward", () => {
    const bind = computeBindWorld("quadruped");
    for (const [bone,x] of [[Age1Bone.ArmL,.217],[Age1Bone.LegR,-.229]] as const) {
      const positions = [2,3,4,5].map(frame => {
        const skin = computeSkinMatrices("quadruped",Age1Clip.Walk,frame,bind);
        const [px,y] = transformPoint(skin,bone*16,x,.046,.137);
        expect(y).toBeCloseTo(.046,4);
        return px + .56*frame/7;
      });
      expect(Math.max(...positions)-Math.min(...positions)).toBeLessThan(.0001);
    }
  });

  it("rejects escape paths crossing a river, a tree or a hut and clears stale buildings after a map change", () => {
    const pasture = new Pasture();
    const map = { width: 16, height: 16, tiles: new Uint8Array(256), elevation: new Uint8Array(256), occupied: new Uint8Array(256) };
    const blocked = () => !pasture.clearPath(3.5, 4.5, 7.5, 4.5);
    pasture.setTerrain(map);
    expect(blocked()).toBe(false);
    for (const tile of [TerrainId.Water, TerrainId.Ford, TerrainId.Forest]) {
      map.tiles[4 * 16 + 5] = tile;
      expect(blocked()).toBe(true);
    }
    map.tiles.fill(TerrainId.Grass);
    const catalog = { buildingIdByTypeIndex: ["hut"], buildings: [{ id: "hut", footprintW: 1, footprintH: 1 }] } as unknown as RenderCatalog;
    const snap = view();
    pasture.update({ ...snap, buildings: [{ typeIndex: 0, tileX: 5, tileY: 4 } as RenderSnapshot["buildings"][number]] }, catalog);
    expect(blocked()).toBe(true);
    pasture.setTerrain(map);
    pasture.update(snap, catalog);
    expect(blocked()).toBe(false);
  });
  it("draws one pickable target per animal and none over bushes or farms", () => {
    const layer = new Age1UnitLayer(new THREE.Scene());
    const catalog = { resources: [], units: [], unitIdByTypeIndex: [], buildings: [], buildingIdByTypeIndex: [] } as unknown as RenderCatalog;
    try {
      const sheep = animal(SiteKind.Sheep, 10), deer = animal(SiteKind.Deer, 11);
      layer.applySnapshot(view(sheep, deer, animal(SiteKind.Forage), animal(SiteKind.Farm, 9)), catalog);
      expect(layer.animalPositions().map(a => a.slot)).toEqual([10, 11]);
      expect(layer.instanceCount()).toBe(2);
      layer.applySnapshot(view({ ...sheep, remaining: SHEEP_FOOD - 1 }), catalog);
      expect(layer.animalPositions().map(a => a.slot)).toEqual([10]);
      layer.applySnapshot(view({ ...sheep, remaining: 0 }), catalog);
      expect(layer.animalPositions()).toHaveLength(0);
    } finally { layer.dispose(); }
  });

  it("keeps a pursued animal on the same slot, does not teleport after a dropped frame and holds the last death pose", () => {
    const herds = new Herds(), pasture = new Pasture();
    const deer = animal(SiteKind.Deer);
    let elapsed = 0;
    const frame = (dt: number) => Array.from(herds.update(view(deer), pasture, new Map(), elapsed += dt))[0]!;
    const live = frame(0);
    const x = live.x;
    deer.siteKind = SiteKind.FlushedDeer;
    deer.tileX += 3;
    const running = frame(2);
    expect(running).toBe(live);
    expect(running.clip).toBe(Age1Clip.Run);
    expect(running.x - x).toBeGreaterThan(0);
    expect(running.x - x).toBeLessThan(.55);
    const moved = running.x;
    expect(frame(0).x).toBe(moved);
    for (let i = 0; i < 10; i++) frame(.1);
    expect(Math.abs(live.x - deer.tileX - .5)).toBeLessThan(.3);
    deer.remaining--;
    expect(frame(.1).clip).toBe(Age1Clip.Death);
    for (let i = 0; i < 11; i++) frame(.1);
    expect(live.fall).toBe(1);
    expect(frame(5).fall).toBe(1);
  });

  it("blends a grazing pose into an alert pose and holds it through a pause", () => {
    const herds = new Herds(), pasture = new Pasture(), ewe = animal(SiteKind.Sheep);
    const actor = Array.from(herds.update(view(ewe), pasture, new Map(), 1))[0]!;
    expect(actor.clip).toBe(Age1Clip.Gather);
    expect(wildlifeBlend(actor, 1, 25)).toBe(0);
    const threat = new Map([[0, { x: actor.x, z: actor.z }]]);
    herds.update(view(ewe), pasture, threat, 1.1);
    expect(actor.clip).toBe(Age1Clip.Idle);
    expect(wildlifeBlend(actor, 1.1, 2)).toBe(1);
    expect(actor.fromRow).toBe(25);
    expect(wildlifeBlend(actor, 1.24, 3)).toBeCloseTo(.5);
    expect(wildlifeBlend(actor, 1.24, 3)).toBeCloseTo(.5);
    expect(wildlifeBlend(actor, 1.4, 4)).toBe(0);
    herds.update(view(ewe), pasture, new Map(), 1.46);
    expect(actor.clip).toBe(Age1Clip.Idle);
    expect(actor.alertUntil).toBeCloseTo(1.86);
  });


  it.each([SiteKind.Sheep,SiteKind.Deer])("alternates short steps and grazing without leaving site %s", kind => {
    const herds = new Herds(), pasture = new Pasture(), site = animal(kind);
    const clips = new Set<number>();
    let max = 0, moved = 0;
    for (let frame=0; frame<=20*12; frame++) {
      const now = frame / 20;
      const actor = Array.from(herds.update(view(site), pasture, new Map(), now))[0]!;
      const phase = wildlifePhase(actor, now);
      expect(phase).toBeGreaterThanOrEqual(0);
      expect(phase).toBeLessThan(1);
      clips.add(actor.clip);
      max = Math.max(max, Math.hypot(actor.x-11.5,actor.z-10.5));
      if (actor.clip === Age1Clip.Walk) moved++;
    }
    expect(max).toBeGreaterThan(.21);
    expect(max).toBeLessThan(.4);
    expect(moved).toBeGreaterThan(7);
    expect(moved).toBeLessThan(80);
    expect(clips.has(Age1Clip.Gather)).toBe(true);
    expect(clips.has(Age1Clip.Run)).toBe(false);
  });

  it("locks fleeing strides to distance, including at a lower display frame rate", () => {
    const flee = (fps: number) => {
      const herds = new Herds(), pasture = new Pasture(), site = animal(SiteKind.Deer);
      const actor = Array.from(herds.update(view(site), pasture, new Map(), 0))[0]!;
      site.tileY += 3;
      for (let frame=1; frame<=fps*.4; frame++) herds.update(view(site), pasture, new Map(), frame/fps);
      expect(actor.clip).toBe(Age1Clip.Run);
      const phase = wildlifePhase(actor,.4);
      expect(wildlifePhase(actor,4)).toBe(phase);
      return phase;
    };
    expect(flee(30)).toBeCloseTo(flee(120),7);
  });

  it("keeps the indexed fleece small and lowers the muzzle toward the grass", () => {
    const kit = buildAge1UnitKit("sheep");
    const mesh = kit.close, p = mesh.getAttribute("position");
    expect(p.count).toBeLessThan(1100);
    expect(mesh.index!.count / 3).toBeLessThan(1250);
    expect(kit.strategic.index!.count / 3).toBeLessThan(260);
    expect(kit.animatedDistance).toBe(true);
    const far = kit.strategic;
    const source = far.getAttribute("vertexIndex");
    const q = far.getAttribute("position");
    let max = 0;
    for(let i=0; i<q.count; i++) {
      const j = source.getX(i);
      expect(far.getAttribute("boneIndex").getX(i)).toBe(mesh.getAttribute("boneIndex").getX(j));
      max = Math.max(max, new THREE.Vector3().fromBufferAttribute(q,i)
        .distanceTo(new THREE.Vector3().fromBufferAttribute(p,j)));
    }
    expect(max).toBeLessThan(.105);
    const animation = bakeVat(mesh, kit.rig);
    let nose = 0;
    for (let i = 1; i < p.count; i++) if (p.getX(i) > p.getX(nose)) nose = i;
    const up = sampleVatPosition(animation, Age1Clip.Idle, 0, nose);
    const down = sampleVatPosition(animation, Age1Clip.Gather, 4, nose);
    expect(up[1]).toBeGreaterThan(.45);
    expect(down[1]).toBeGreaterThanOrEqual(0);
    expect(down[1]).toBeLessThan(.15);
    animation.texture.dispose();
    animation.normalTexture.dispose();
    kit.close.dispose();
    kit.strategic.dispose();
  });
});
