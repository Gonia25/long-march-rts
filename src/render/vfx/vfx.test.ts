import { describe, expect, it } from "vitest";
import { SCALE } from "../../sim/math/fixed";
import type { RenderSnapshot } from "../types";
import { detectDeaths, detectHits, detectWalkDust, isConstructing, projectileArc } from "./detect";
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
