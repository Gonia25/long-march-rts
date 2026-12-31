import { Age1Clip } from "../age1/units/clips";
import { describe, expect, it } from "vitest";
import { SCALE } from "../../sim/math/fixed";
import * as THREE from "three";
import type { RenderCatalog, RenderSnapshot } from "../types";
import { VfxLayer } from "./vfxLayer";
import { detectSlingShots, detectDeaths, detectHits, detectWalkDust, isConstructing, projectileArc } from "./detect";
import { ParticlePool } from "./particles";

function snap(partial: Partial<RenderSnapshot> & Pick<RenderSnapshot, "entities">): RenderSnapshot {
  return {
    tick: partial.tick ?? 1,
    entities: partial.entities,
    buildings: partial.buildings ?? [],
    resources: partial.resources ?? [],
    playerCivIndex: partial.playerCivIndex ?? [0, 1],
  };
}

describe("Age 1 VFX snapshot readers", () => {
  it("detects hit sparks when a unit loses HP", () => {
    const prev = snap({
      entities: [
        {
          slot: 1,
          owner: 0,
          typeIndex: 0,
          flags: 1,
          posX: 4 * SCALE,
          posY: 4 * SCALE,
          facing: 0,
          hp: 40,
          hpMax: 55,
        },
        {
          slot: 2,
          owner: 1,
          typeIndex: 1,
          flags: 1,
          posX: 5 * SCALE,
          posY: 4 * SCALE,
          facing: 0,
          hp: 90,
          hpMax: 90,
        },
      ],
    });
    const curr = snap({
      entities: [
        { ...prev.entities[0]!, hp: 28 },
        prev.entities[1]!,
      ],
    });
    const hits = detectHits(prev, curr, [1, 1]);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.x).toBeCloseTo(4);
  });

  it("detects deaths and walking dust from snapshot deltas", () => {
    const prev = snap({
      entities: [
        {
          slot: 3,
          owner: 0,
          typeIndex: 0,
          flags: 1,
          posX: 2 * SCALE,
          posY: 2 * SCALE,
          facing: 0,
          hp: 10,
          hpMax: 55,
        },
      ],
    });
    const moved = snap({
      entities: [{ ...prev.entities[0]!, posX: 3 * SCALE }],
    });
    expect(detectWalkDust(prev, moved)).toHaveLength(1);
    expect(detectDeaths(prev, snap({ entities: [] }))).toHaveLength(1);
  });

  it("treats unfinished foundations as constructing and arcs projectiles", () => {
    expect(
      isConstructing({
        slot: 1,
        owner: 0,
        typeIndex: 0,
        flags: 1,
        tileX: 2,
        tileY: 2,
        hp: 20,
        hpMax: 200,
        buildProgress: Math.floor(SCALE * 0.4),
      }),
    ).toBe(true);
    const mid = projectileArc(0.5, 0, 0, 4, 0, 2);
    expect(mid.x).toBeCloseTo(2);
    expect(mid.y).toBeGreaterThan(1.5);
  });

  it("spawns and retires pooled particles", () => {
    const pool = new ParticlePool(64);
    pool.spawn("fire", 1, 0.4, 1, 8);
    expect(pool.liveCount()).toBe(8);
    pool.step(0.05);
    expect(pool.mesh.count).toBeGreaterThan(0);
    for (let i = 0; i < 40; i++) pool.step(0.05);
    expect(pool.liveCount()).toBe(0);
    pool.dispose();
  });
});

describe("battlefield particles", () => {
  const unit = { slot: 1, owner: 0, typeIndex: 0, posX: 0, posY: 0, hp: 90, hpMax: 90, flags: 0, facing: 0 };
  const walk = (i: number) => snap({ tick: i, entities: [{ ...unit, posX: Math.round(i * 0.18 * SCALE) }] });

  it("emits four footfalls over 3.6 tiles and ignores interpolation, teleports and fog changes", () => {
    const layer = new VfxLayer(false);
    layer.ingest(walk(0));
    for (let i = 1; i <= 20; i++) {
      layer.ingest(walk(i));
      layer.ingest({ ...walk(i - 1), tick: i });
    }
    expect(layer.liveParticleCount()).toBe(4);
    layer.ingest(walk(100));
    layer.ingest(snap({ tick: 101, entities: [{ ...unit, posX: 0 }] }));
    expect(layer.liveParticleCount()).toBe(4);
    const strides = new Map<number, number>();
    detectWalkDust(walk(0), walk(4), strides);
    detectWalkDust(walk(4), snap({ tick: 5, entities: [] }), strides);
    expect(strides.size).toBe(0);
    layer.dispose();
  });

  it("fades dust by alpha while retaining brighter sparks and two triangles per particle", () => {
    const pool = new ParticlePool(64);
    pool.spawn("dust", 1, 0.1, 1, 1);
    pool.spawn("spark", 1, 0.7, 1, 1);
    pool.step(0.016);
    const edge = pool.mesh.geometry.getAttribute("particleEdge");
    const initial = edge.getX(0);
    expect(initial).toBeGreaterThan(0);
    expect(initial).toBeLessThan(0.25);
    expect(edge.getX(1)).toBeGreaterThan(0.85);
    expect(pool.mesh.geometry.index?.count).toBe(6);
    pool.step(0.05);
    expect(edge.getX(0)).toBeLessThan(initial);
    const transform = new THREE.Matrix4();
    pool.mesh.getMatrixAt(0, transform);
    expect(transform.elements[13]).toBeLessThan(0.2);
    for (let i = 0; i < 7; i++) pool.step(0.05);
    expect(pool.liveCount()).toBe(0);
    pool.dispose();
  });

  it("throws droplets from the pail and scatters hide at the hunter's contact point", () => {
    for (const low of [false,true]) {
      const layer=new VfxLayer(low);
      const camera=new THREE.PerspectiveCamera();
      layer.workImpact(Age1Clip.Idle,0,0);
      layer.workImpact(Age1Clip.Gather,0,0);
      expect(layer.liveParticleCount()).toBe(0);
      layer.workImpact(Age1Clip.Water,2,5);
      layer.update(48,camera);
      const drops=layer.group.children[0] as THREE.InstancedMesh;
      expect(drops.count).toBe(low?3:7);
      const transform=new THREE.Matrix4();
      drops.getMatrixAt(0,transform);
      expect(transform.elements[13]).toBeGreaterThan(.19);
      expect(Math.abs(transform.elements[12]-2)).toBeLessThan(.2);
      expect(Math.abs(transform.elements[14]-5)).toBeLessThan(.2);
      for(let t=0;t<10;t++)layer.update(50,camera);
      expect(layer.liveParticleCount()).toBe(0);
      layer.workImpact(Age1Clip.Hunt,1,2);
      expect(layer.liveParticleCount()).toBe(low?2:5);
      layer.dispose();
    }
  });

  it("avoids a second death silhouette on an animated Clubman, retaining the fallback for later units", () => {
    function ghostsFor(id: string) {
      const layer = new VfxLayer(false);
      layer.setCatalog({ units: [{ id }], unitIdByTypeIndex: [id] } as unknown as RenderCatalog);
      layer.ingest(snap({ tick: 1, entities: [unit] }));
      layer.ingest(snap({ tick: 2, entities: [] }));
      layer.update(16, new THREE.PerspectiveCamera());
      const ghost = layer.group.children.find(
        mesh => mesh instanceof THREE.InstancedMesh && mesh.geometry instanceof THREE.CylinderGeometry,
      ) as THREE.InstancedMesh;
      const count = ghost.count;
      layer.dispose();
      return count;
    }
    expect(ghostsFor("clubman")).toBe(0);
    expect(ghostsFor("shortbowman")).toBe(1);
  });
});

describe("Rock Slinger projectile playback", () => {
  const thrower = { slot: 1, owner: 0, typeIndex: 0, posX: 0, posY: 0, hp: 50, hpMax: 50, flags: 0, facing: 0 };
  const victim = { ...thrower, slot: 2, typeIndex: 1, owner: 1, posX: 4 * SCALE };
  const idle = snap({tick: 0, entities: [thrower, victim]});
  const release = snap({tick: 1, entities: [{...thrower, cooldownTicks: 30}, {...victim, hp: 34}]});

  it("uses the attacker's direction and timer, never a bystander or a target lost to fog", () => {
    const upper = { ...victim, slot: 3, posY: SCALE };
    const before = snap({tick: 0, entities: [thrower, upper, victim]});
    const after = snap({tick: 1, entities: [{...upper, hp: 26}, ...release.entities]});
    expect(detectSlingShots(before, after, 0).map(s => s.victim?.slot)).toEqual([victim.slot]);
    expect(detectSlingShots(idle, snap({tick: 1, entities: [thrower, {...victim, hp: 34}]}), 0)).toEqual([]);
    const gone = snap({tick: 1, entities: [release.entities[0]!]});
    expect(detectSlingShots(idle, {...gone, confirmedDeaths: new Set()}, 0)).toEqual([]);
    expect(detectSlingShots(idle, {...gone, confirmedDeaths: new Set([2])}, 0)).toHaveLength(1);
  });

  it("starts at the pouch once despite repeated subframes, then emits sparks at arrival", () => {
    const layer = new VfxLayer(false);
    const camera = new THREE.PerspectiveCamera();
    layer.setCatalog({units: [{id:"rock_slinger"}, {id:"clubman"}], unitIdByTypeIndex: ["rock_slinger", "clubman"]} as unknown as RenderCatalog);
    layer.setUnitRanges([5.5, .9]);
    const shots = layer.group.children.find(
      m => m instanceof THREE.InstancedMesh && m.geometry instanceof THREE.SphereGeometry,
    ) as THREE.InstancedMesh;
    layer.ingest(idle);
    layer.ingest(release);
    layer.ingest({ ...release, entities: [{ ...release.entities[0]!, posX: -.125 * SCALE }, release.entities[1]!] });
    layer.update(360, camera);
    expect(shots.count).toBe(1);
    const shadows=layer.group.getObjectByName("Projectile shadows") as THREE.InstancedMesh;
    expect(shadows.count).toBe(1);
    expect(layer.liveParticleCount()).toBe(0);
    const transform = new THREE.Matrix4();
    shots.getMatrixAt(0, transform);
    expect(transform.elements[12]).toBeCloseTo(.75 - .125);
    expect(transform.elements[13]).toBeCloseTo(1.53);
    expect(transform.elements[14]).toBeCloseTo(.43);
    layer.update(85, camera);
    shots.getMatrixAt(0, transform);
    expect(transform.elements[12]).toBeGreaterThan(2);
    layer.update(90, camera);
    expect(shots.count).toBe(0);
    expect(shadows.visible).toBe(false);
    expect(layer.liveParticleCount()).toBeGreaterThan(0);
    layer.dispose();
  });
});
