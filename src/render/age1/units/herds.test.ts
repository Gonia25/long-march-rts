import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { DEER_FOOD, SHEEP_FOOD } from "../../../sim/world/herds";
import { SiteKind } from "../../../sim/world/session";
import type { RenderCatalog, RenderSnapshot, SnapshotResource } from "../../types";
import { bakeVat, sampleVatPosition } from "./bake";
import { Age1Clip } from "./clips";
import { Age1UnitLayer } from "./layer";
import { buildAge1UnitKit } from "./meshes";
import { Herds, Pasture, wildlifeBlend } from "./wildlife";

function animal(siteKind: SiteKind, slot = 4): SnapshotResource {
  return { slot, siteKind, tileX: 11, tileY: 10, resourceIndex: 0,
    remaining: siteKind === SiteKind.Sheep ? SHEEP_FOOD : DEER_FOOD };
}
function view(...resources: SnapshotResource[]): RenderSnapshot {
  return { tick: 20, resources, entities: [], buildings: [], playerCivIndex: [] };
}

describe("Foraging wildlife", () => {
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
  });

  it("keeps the indexed fleece small and lowers the muzzle toward the grass", () => {
    const kit = buildAge1UnitKit("sheep");
    const mesh = kit.close, p = mesh.getAttribute("position");
    expect(p.count).toBeLessThan(1100);
    expect(mesh.index!.count / 3).toBeLessThan(1250);
    expect(kit.strategic.index!.count / 3).toBeLessThan(260);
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
