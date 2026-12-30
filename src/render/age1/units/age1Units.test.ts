import { describe, expect, it } from "vitest";
import { createSimWorld, spawnEntity } from "../../../sim/worldState";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../../sim/data/registry";
import { fxFromInt } from "../../../sim/math/fixed";
import { readFileSync } from "node:fs";
import path from "node:path";
import { packEntityAnimWord, unpackEntityAnimWord, ANIM_BIT_MOVING } from "./animState";
import { bakeVat, sampleVatPosition, vatLayout } from "./bake";
import { Age1Clip, AGE1_VAT_ROWS } from "./clips";
import { age1IdleSpread, resetAge1Spread, tickAge1Spread } from "./spread";
import { AGE1_UNIT_IDS, buildAge1UnitKit, isAge1RenderedUnit, teamMaskCoverageAge1 } from "./meshes";
import { selectAge1Clip } from "./selectAnim";
import { ANIMAL_CLIP_MAP, HUMAN_CLIP_MAP } from "./bakeSkinned";
import { age1GltfVisualIds } from "./gltfKits";
import { decodeRenderSnapshot, encodeRenderSnapshot } from "../../snapshot";

function loadRegistry(): DataRegistry {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.resolve(process.cwd(), "data", fileName), "utf8")) as unknown;
  }
  return DataRegistry.fromBundle(bundle as unknown as DataBundleInput);
}

describe("Age 1 units and VAT animation", () => {
  it("packs large animation frames into complete rows within the mobile texture limit", () => {
    for (const count of [1, 4096, 4097, 8460]) {
      const { width, height, stride } = vatLayout(count);
      expect(width).toBeLessThanOrEqual(4096);
      expect(stride).toBeGreaterThanOrEqual(count);
      expect(stride % width).toBe(0);
      expect(width * height).toBe(AGE1_VAT_ROWS * stride);
    }
  });

  it("eases away the starting offset on the first order without snapping back on idle", () => {
    resetAge1Spread();
    const idle = age1IdleSpread("civilian", 0, 0, 0);
    expect(idle.dx).toBeGreaterThan(0);
    expect(age1IdleSpread("civilian", 0, 1, ANIM_BIT_MOVING)).toEqual(idle);
    for (let i = 0; i < 4; i++) tickAge1Spread(0.08);
    const halfway = age1IdleSpread("civilian", 0, 1, ANIM_BIT_MOVING);
    expect(halfway.dx).toBeGreaterThan(0);
    expect(halfway.dx).toBeLessThan(idle.dx);
    for (let i = 0; i < 6; i++) tickAge1Spread(0.08);
    expect(age1IdleSpread("civilian", 0, 0, 0)).toEqual({ dx: 0, dz: 0 });
    resetAge1Spread();
  });

  it("builds every Age 1 roster kit plus wildlife with team-color coverage", () => {
    for (const id of AGE1_UNIT_IDS) {
      const kit = buildAge1UnitKit(id);
      expect(kit.close.getAttribute("position").count).toBeGreaterThan(24);
      expect(kit.close.getAttribute("boneIndex")).toBeDefined();
      expect(kit.strategic.getAttribute("position").count).toBeGreaterThan(0);
      if (id !== "deer" && id !== "boar" && id !== "wolf") {
        expect(teamMaskCoverageAge1(kit.close)).toBeGreaterThan(0.04);
      }
    }
    expect(isAge1RenderedUnit("civilian")).toBe(true);
    expect(isAge1RenderedUnit("clubman")).toBe(true);
    expect(isAge1RenderedUnit("hero_a1")).toBe(true);
    expect(isAge1RenderedUnit("shortbowman")).toBe(false);
    expect(age1GltfVisualIds()).toEqual(expect.arrayContaining(["civilian", "civilian_f", "hero_a1", "deer", "wolf"]));
    expect(HUMAN_CLIP_MAP[Age1Clip.Chop]?.includes("Working")).toBe(true);
    expect(ANIMAL_CLIP_MAP[Age1Clip.Gather]?.some((name) => name.includes("Eating"))).toBe(true);
  });

  it("bakes distinct idle and walk frames into the VAT", () => {
    const kit = buildAge1UnitKit("clubman");
    const vat = bakeVat(kit.close, kit.rig);
    const positions = kit.close.getAttribute("position");
    let movingVertex = 0;
    for (let i = 0; i < positions.count; i++) {
      if (positions.getY(i) > 0.7) {
        movingVertex = i;
        break;
      }
    }
    const idle = sampleVatPosition(vat, Age1Clip.Idle, 0, movingVertex);
    const walk = sampleVatPosition(vat, Age1Clip.Walk, 2, movingVertex);
    const death = sampleVatPosition(vat, Age1Clip.Death, 7, movingVertex);
    expect(idle[1]).toBeGreaterThan(0.4);
    expect(Math.hypot(walk[0] - idle[0], walk[1] - idle[1], walk[2] - idle[2])).toBeGreaterThan(0.001);
    expect(death[1]).toBeLessThan(idle[1] + 0.15);
  });

  it("selects gather, carry, attack, and death clips from sim-facing state", () => {
    expect(
      selectAge1Clip({
        unitId: "civilian",
        orderType: 10,
        carryResource: 2,
        carryAmount: 0,
        animBits: 0,
        hp: 40,
        movingHint: true,
      }),
    ).toBe(Age1Clip.Walk);
    expect(
      selectAge1Clip({
        unitId: "civilian",
        orderType: 10,
        carryResource: 2,
        carryAmount: 0,
        animBits: 0,
        hp: 40,
        movingHint: false,
      }),
    ).toBe(Age1Clip.Chop);
    expect(
      selectAge1Clip({
        unitId: "civilian",
        orderType: 10,
        carryResource: 3,
        carryAmount: 0,
        animBits: 0,
        hp: 40,
        movingHint: false,
      }),
    ).toBe(Age1Clip.Mine);
    expect(
      selectAge1Clip({
        unitId: "civilian",
        orderType: 10,
        carryResource: 0,
        carryAmount: 0,
        animBits: 0,
        hp: 40,
        movingHint: false,
      }),
    ).toBe(Age1Clip.Gather);
    expect(
      selectAge1Clip({
        unitId: "civilian",
        orderType: 11,
        carryResource: -1,
        carryAmount: 0,
        animBits: 0,
        hp: 40,
        movingHint: true,
      }),
    ).toBe(Age1Clip.Walk);
    expect(
      selectAge1Clip({
        unitId: "civilian",
        orderType: 11,
        carryResource: -1,
        carryAmount: 0,
        animBits: 0,
        hp: 40,
        movingHint: false,
      }),
    ).toBe(Age1Clip.Build);
    expect(
      selectAge1Clip({
        unitId: "civilian",
        orderType: 12,
        carryResource: 0,
        carryAmount: 8,
        animBits: ANIM_BIT_MOVING,
        hp: 40,
        movingHint: true,
      }),
    ).toBe(Age1Clip.Carry);
    expect(
      selectAge1Clip({
        unitId: "rock_slinger",
        orderType: 2,
        carryResource: -1,
        carryAmount: 0,
        animBits: 0,
        hp: 50,
        movingHint: false,
      }),
    ).toBe(Age1Clip.AttackThrow);
    expect(
      selectAge1Clip({
        unitId: "clubman",
        orderType: 2,
        carryResource: -1,
        carryAmount: 0,
        animBits: 0,
        hp: 50,
        movingHint: false,
      }),
    ).toBe(Age1Clip.AttackMelee);
    expect(
      selectAge1Clip({
        unitId: "civilian",
        orderType: 0,
        carryResource: -1,
        carryAmount: 0,
        animBits: 0,
        hp: 0,
        movingHint: false,
      }),
    ).toBe(Age1Clip.Death);
  });

  it("packs gather/carry/move bits into the snapshot trailer without changing positions", () => {
    const registry = loadRegistry();
    const world = createSimWorld({ seed: 11, playerCount: 2, registry });
    const civilian = registry.unitsById.get("civilian");
    if (civilian === undefined) throw new Error("missing civilian");
    const slot = spawnEntity(world, {
      owner: 0,
      typeIndex: registry.units.findIndex((u) => u.id === "civilian"),
      kind: 0,
      x: fxFromInt(6),
      y: fxFromInt(9),
      facing: 0,
      hp: civilian.hp,
    });
    world.entities.orderType[slot] = 10;
    world.match.carryResource[slot] = -1;
    world.match.lastResource[slot] = 2;
    world.match.carryAmount[slot] = 7;
    world.match.movedThisTick[slot] = 1;
    const packed = packEntityAnimWord(world, slot);
    const unpacked = unpackEntityAnimWord(packed);
    expect(unpacked.orderType).toBe(10);
    expect(unpacked.carryResource).toBe(2);
    expect(unpacked.carryAmount).toBe(7);
    expect(unpacked.animBits & ANIM_BIT_MOVING).toBe(ANIM_BIT_MOVING);

    const decoded = decodeRenderSnapshot(encodeRenderSnapshot(world));
    expect(decoded.entities[0]?.posX).toBe(fxFromInt(6));
    expect(decoded.entities[0]?.orderType).toBe(10);
    expect(decoded.entities[0]?.carryResource).toBe(2);
    expect(decoded.entities[0]?.carryAmount).toBe(7);
  });
});
