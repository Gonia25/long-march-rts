import { describe, expect, it } from "vitest";
import { RepeatWrapping } from "three";
import { villageHutStamps, villageHutsForHomes } from "../age1/villageLayout";
import { buildAge1EnvironmentLayout } from "./envLayout";
import { buildRockKit, buildStumpKit, disposeKit } from "./foliage";
import { bakeGroundContact } from "./groundContact";
import { buildSplatMaps, sampleSplatChannel } from "./splatMap";
import { surfaceNoise } from "./surfaceNoise";
import { createWaterLayer } from "./water";
import { plantKit } from "./undergrowth";
import type { Age1EnvironmentLayout, TerrainMapView } from "./types";

function plain(width: number, height: number): TerrainMapView {
  return {
    width, height,
    tiles: new Uint8Array(width * height),
    occupied: new Uint8Array(width * height),
    elevation: new Uint8Array(width * height),
  };
}

describe("Hearth Age ground rendering", () => {
  it("meets every rotated doorway and keeps the footpath clear of ground cover", () => {
    const view = plain(38, 30);
    const home = { id: "home_base", centralHearth: true, yaw: .79, tileX: 16, tileY: 10, footprintW: 4, footprintH: 4 };
    const huts = villageHutsForHomes([home], view);
    const stamps = [home, ...villageHutStamps(huts)];
    const maps = buildSplatMaps(view, stamps);
    const wear = (x: number, z: number) => sampleSplatChannel(maps, x, z, 3, 0);
    for (const hut of huts) {
      expect(wear(hut.tileX + 1 + 1.24 * Math.sin(hut.yaw), hut.tileY + 1 + 1.24 * Math.cos(hut.yaw))).toBeGreaterThan(.13);
    }
    const layout = buildAge1EnvironmentLayout(view, stamps, [], maps);
    for (const p of [...layout.grassClumps, ...layout.ferns]) expect(wear(p.x, p.z)).toBeLessThanOrEqual(.12);
    for (const t of [...layout.pineTrees, ...layout.leafyTrees, ...layout.oakTrees]) {
      expect(wear(t.x, t.z)).toBeLessThanOrEqual(.035);
    }
    expect(view.occupied.some(Boolean)).toBe(false);
  });

  it("casts static shadows beyond the building, preserving all other terrain masks", () => {
    const view = plain(19, 13);
    const maps = buildSplatMaps(view);
    const original = maps.splat1.slice();
    const layout: Age1EnvironmentLayout = {
      pineTrees: [], oakTrees: [], leafyTrees: [], ferns: [], reeds: [], grassClumps: [], stumps: [],
      rocks: [{ x: 1, z: 1, yaw: .1, kind: 1, scale: .8 }],
    };
    const stamp = { tileX: 5, tileY: 5, footprintW: 2, footprintH: 2 };
    bakeGroundContact(maps, [stamp], layout);
    const ao = (x: number, z: number) => sampleSplatChannel(maps, x, z, 3, 1);
    expect(ao(8, 6)).toBeLessThan(ao(4, 6) - .29);
    expect(ao(6, 6)).toBeLessThan(ao(8, 6));
    expect(ao(1, 1)).toBeLessThan(.45);
    expect(original.every((n, i) => (i % 4) === 3 || maps.splat1[i] === n)).toBe(true);
  });

  it("keeps southern grass patches when the instance budget fills", () => {
    const view = plain(128, 128);
    const a = buildAge1EnvironmentLayout(view);
    const b = buildAge1EnvironmentLayout(view);
    expect(a.grassClumps.length).toBeLessThanOrEqual(2600);
    expect(a.grassClumps.some(p => p.z > view.height * .91)).toBe(true);
    expect(a.grassClumps).toEqual(b.grassClumps);
  });

  it("uses one water sheet, with a shared surface texture and independently advancing current", () => {
    const field = surfaceNoise();
    const water = createWaterLayer(19, 13, field);
    water.update(2.75);
    expect(water.mesh.geometry.index?.count).toBe(6);
    expect(water.material.uniforms.uTime?.value).toBe(2.75);
    expect(water.material.uniforms.uField?.value).toBe(field);
    let disposed = false;
    field.addEventListener("dispose", () => { disposed = true; });
    water.dispose();
    expect(disposed).toBe(false);
    field.dispose();
    expect(disposed).toBe(true);
  });

  it("keeps a close-up stone cluster within its original triangle budget", () => {
    const rocks = buildRockKit();
    expect(rocks.close.getAttribute("position").count / 3).toBeLessThanOrEqual(80);
    expect(rocks.combat.getAttribute("position").count / 3).toBeLessThanOrEqual(20);
    expect(rocks.strategic.getAttribute("color")).toBeTruthy();
    disposeKit(rocks);
  });

  it("keeps the cut visible from all angles, even with the 15 triangle stump", () => {
    const kit = buildStumpKit();
    for (const [level,budget] of [["close",128],["combat",49],["strategic",15]] as const) {
      const mesh = kit[level];
      expect(mesh.getAttribute("position").count/3).toBeLessThanOrEqual(budget);
      expect(mesh.boundingBox!.min.z).toBeLessThan(-.12);
      expect(mesh.boundingBox!.max.z).toBeGreaterThan(.12);
      const normals = mesh.getAttribute("normal");
      const colors = mesh.getAttribute("color");
      let cut = 0;
      for (let i=0;i<normals.count;i++) {
        if (normals.getY(i)>.85 && colors.getX(i)>.71) cut++;
      }
      expect(cut).toBeGreaterThanOrEqual(15);
    }
    disposeKit(kit);
  });

  it("uses a single mipmapped field and two triangles per ground plant across zoom levels", () => {
    const surface = surfaceNoise();
    expect(surface.wrapS).toBe(RepeatWrapping);
    expect(surface.wrapT).toBe(RepeatWrapping);
    expect(surface.generateMipmaps).toBe(true);
    surface.dispose();
    for (const name of ["ferns", "grassClumps", "reeds"] as const) {
      const kit = plantKit(name);
      for (const geometry of [kit.close, kit.combat, kit.strategic]) expect(geometry.index?.count).toBe(6);
      disposeKit(kit);
    }
  });
});
