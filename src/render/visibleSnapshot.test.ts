import { afterEach, describe, expect, it, vi } from "vitest";
import { cuesFromSnapshots } from "../audio/observer";
import { SCALE } from "../sim/math/fixed";
import { IsometricRenderer } from "./IsometricRenderer";
import { Age1Clip } from "./age1/units/clips";
import { ClubmanMotion } from "./age1/units/clubmanMotion";
import { lodConfigFromCamera } from "./renderConfig";
import { decodeRenderSnapshot, encodeDecodedSnapshot } from "./snapshot";
import { Age1Environment } from "./terrain/Age1Environment";
import type { RenderSnapshot, SnapshotEntity } from "./types";
import { detectDeaths } from "./vfx/detect";
import { applyFogToSnapshot, interpolateSnapshots } from "./visibleSnapshot";

const WIDTH = 16;
const fog = new Uint8Array(WIDTH * WIDTH);
fog[8 * WIDTH + 8] = 2;
const visible: SnapshotEntity = {
  slot: 2, owner: 1, typeIndex: 0, posX: 8 * SCALE, posY: 8 * SCALE,
  hp: 90, hpMax: 90, facing: 0, flags: 0, cooldownTicks: 0,
};
const hidden = { ...visible, posX: 12 * SCALE };
const audioCatalog = { unitIdByTypeIndex: ["clubman"], resourceIdByIndex: [] };

function frame(tick: number, entities: SnapshotEntity[], prev?: RenderSnapshot): RenderSnapshot {
  const raw = encodeDecodedSnapshot({ tick, entities, buildings: [], resources: [], playerCivIndex: [0, 1] });
  return applyFogToSnapshot(decodeRenderSnapshot(raw), fog, WIDTH, 0, prev);
}

function headlessRenderer(): IsometricRenderer {
  vi.spyOn(Age1Environment.prototype, "startLoad").mockResolvedValue();
  const camera = { pitchDeg: 45, zoomMinTiles: 18, zoomDefaultTiles: 36, zoomMaxTiles: 78 };
  return new IsometricRenderer({
    canvas: {} as HTMLCanvasElement, width: 1280, height: 720, quality: "low",
    mapWidthTiles: WIDTH, mapHeightTiles: WIDTH,
    catalog: {
      camera, lod: lodConfigFromCamera(camera), unitIdByTypeIndex: ["clubman"],
      units: [{ id: "clubman", age: 1, pop: 1, role: "melee" }], buildings: [],
      buildingIdByTypeIndex: [], resources: [], architectureSets: ["Hearth-Timber"],
    },
  });
}

afterEach(() => vi.restoreAllMocks());

describe("fog-filtered snapshot playback", () => {
  it("drops hidden positions, including on interpolation, and never reports deaths behind fog", () => {
    const first = frame(1, [visible]);
    const obscured = frame(2, [hidden], first);
    const gone = frame(3, [], obscured);
    expect(obscured.entities).toEqual([]);
    expect(interpolateSnapshots(first, obscured, 0.5).entities).toEqual([]);
    expect(obscured.confirmedDeaths?.size).toBe(0);
    expect(gone.confirmedDeaths?.size).toBe(0);
    expect(detectDeaths(first, obscured)).toEqual([]);
    expect(detectDeaths(obscured, gone)).toEqual([]);
    expect(cuesFromSnapshots(first, obscured, audioCatalog, 0)).toEqual([]);
  });

  it("keeps a single corpse only for a visible death, even with repeated frames and simultaneous fog loss", () => {
    const renderer = headlessRenderer();
    try {
      const first = frame(1, [visible]);
      const obscured = frame(2, [hidden], first);
      const returned = frame(3, [visible, { ...visible, slot: 3 }], obscured);
      const loss = frame(4, [hidden], returned);
      renderer.applySnapshot(first);
      expect(renderer.getPerfStats().instanceCount).toBe(1);
      renderer.applySnapshot(obscured);
      renderer.applySnapshot(interpolateSnapshots(first, obscured, 0.5));
      expect(renderer.getPerfStats().instanceCount).toBe(0);
      renderer.applySnapshot(returned);
      expect(renderer.getPerfStats().instanceCount).toBe(2);
      renderer.applySnapshot(loss);
      renderer.applySnapshot(interpolateSnapshots(returned, loss, 0.25));
      renderer.render(16);
      expect(renderer.getPerfStats().instanceCount).toBe(1);
      expect(detectDeaths(returned, loss)).toHaveLength(1);
      expect(cuesFromSnapshots(returned, loss, audioCatalog, 0)).toHaveLength(1);
      renderer.render(2500);
      expect(renderer.getPerfStats().instanceCount).toBe(0);
    } finally {
      renderer.dispose();
    }
  });

  it("turns to a new target on the contact tick while ordinary turns interpolate", () => {
    const first = frame(1, [visible]);
    const facing = Math.round(Math.PI * SCALE);
    const turn = frame(2, [{ ...visible, facing }], first);
    const hit = frame(2, [{ ...visible, facing, cooldownTicks: 28 }], first);
    expect(Math.abs(interpolateSnapshots(first, turn, .5).entities[0]!.facing)).toBeCloseTo(facing * .5, -1);
    expect(interpolateSnapshots(first, hit, .05).entities[0]!.facing).toBe(facing);
  });

  it("passes the current hit timer through the actual renderer while interpolating positions", () => {
    const renderer = headlessRenderer();
    const sample = vi.spyOn(ClubmanMotion.prototype, "sample");
    try {
      const first = frame(1, [visible]);
      const impact = frame(2, [{ ...visible, cooldownTicks: 28, posX: visible.posX + SCALE / 2 }], first);
      const halfway = interpolateSnapshots(first, impact, 0.5);
      renderer.applySnapshot(encodeDecodedSnapshot(first));
      renderer.applySnapshot(impact);
      renderer.applySnapshot(halfway);
      renderer.render(16);
      expect(sample.mock.lastCall?.[0]).toMatchObject({ posX: visible.posX + SCALE / 4, cooldownTicks: 28 });
      expect(sample.mock.results.at(-1)?.value).toEqual({ clip: Age1Clip.AttackMelee, phase: 0.5 });
    } finally {
      renderer.dispose();
    }
  });
});
