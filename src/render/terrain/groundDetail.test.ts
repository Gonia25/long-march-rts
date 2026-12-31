import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { buildAge1PropLayout } from "../age1/props/layout";
import { GroundCache } from "./groundCache";
import { groundDetail } from "./groundDetail";
import { createLightMaterial } from "./lightGround";
import { buildSplatMaps, sampleSplatChannel } from "./splatMap";
import { createTerrainMaterial } from "./terrainMaterial";
import { disposeTextureSet, loadTerrainTextures } from "./textures";
import { TerrainId, type TerrainMapView } from "./types";

function plain(width = 31, height = 27): TerrainMapView {
  const channel = () => new Uint8Array(width * height);
  return { width, height, tiles: channel(), occupied: channel(), elevation: channel() };
}

describe("Hearth Age surface details", () => {
  it("paints deterministic signed marks and a seamless height field for mip filtering", () => {
    const a = groundDetail(), b = groundDetail();
    try {
      const { width, height, data } = a.image;
      const twin = b.image.data;
      if (!data || !twin) throw new Error("Ground texture did not generate pixels");
      expect(width).toBe(512);
      expect(height).toBe(width);
      expect(a.wrapS).toBe(THREE.RepeatWrapping);
      expect(a.wrapT).toBe(a.wrapS);
      expect(a.generateMipmaps).toBe(true);
      expect(a.minFilter).toBe(THREE.LinearMipmapLinearFilter);
      expect(data.every((v, i) => v === twin[i])).toBe(true);
      for (let channel = 0; channel < 3; channel++) {
        let light = 0, dark = 0, untouched = 0;
        for (let i = channel; i < data.length; i += 4) {
          const v = data[i]!;
          if (v < 115) dark++;
          if (v > 141) light++;
          if (v === 128) untouched++;
        }
        expect(Math.min(dark, light)).toBeGreaterThan(1500);
        expect(untouched).toBeGreaterThan(width*height*.33);
      }
      const at = (x: number, z: number) => data[(z*width+x)*4+3]!;
      let seam = 0;
      for (let i = 0; i < width; i++) {
        seam += Math.abs(at(0,i) - at(width-1,i)) + Math.abs(at(i,0) - at(i,height-1));
      }
      expect(seam / (2*width)).toBeLessThan(7);
    } finally {
      a.dispose();
      b.dispose();
    }
  });

  it.each([false, true])("keeps the texture and lookup budgets, including an offline paint pass (low=%s)", async light => {
    const loader = vi.spyOn(THREE.TextureLoader.prototype, "loadAsync").mockRejectedValue(new Error("offline"));
    const textures = await loadTerrainTextures(light);
    const material = light
      ? createLightMaterial(textures, 31, 27, {value:null}, {value:0})
      : createTerrainMaterial(textures, 31, 27).material;
    try {
      expect(loader.mock.calls.length).toBeLessThanOrEqual(light ? 3 : 9);
      const shader = { ...THREE.ShaderLib.lambert, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0];
      material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
      expect(shader.uniforms.uGroundDetail?.value).toBe(textures.groundDetail);
      const fragment = shader.fragmentShader;
      // Three supplies the grass sampler via the regular map on low.
      expect(fragment.match(/uniform sampler2D/g)?.length).toBeLessThanOrEqual(light ? 4 : 13);
      expect(fragment.match(/texture2D\(/g)?.length).toBeLessThanOrEqual(light ? 7 : 15);
      expect(fragment).toContain("#include <lights_lambert_fragment>");
      expect(fragment).toContain("#include <fog_fragment>");
    } finally {
      loader.mockRestore();
      material.dispose();
      disposeTextureSet(textures);
    }
  });

  it("leaves a trampled yard outside the actual foliage exclusion lane", () => {
    const stamp = { tileX:14, tileY:12, footprintW:4, footprintH:4, centralHearth:true, yaw:Math.PI/2 };
    const map = buildSplatMaps(plain(), [stamp]);
    expect(sampleSplatChannel(map, 17,20,2,0)).toBeGreaterThan(.11);
    expect(sampleSplatChannel(map, 17,20,3,0)).toBe(0);
    expect(sampleSplatChannel(map, 18,14,3,0)).toBeGreaterThan(.3);
    expect(map.splat0.some((v,i) => i%4===2 && v>83 && map.splat0[i+1]!>17)).toBe(true);
  });

  it("removes outcrop fragments with the visible site and never edits the water or mud", () => {
    const view = plain();
    const props = buildAge1PropLayout(view, []);
    const cache = new GroundCache(view);
    cache.repaint([], props, [], []);
    const { splat1 } = cache.maps, original = splat1.slice();
    cache.repaint([], props, [{tileX:7, tileY:6, resourceIndex:4}], []);
    expect(sampleSplatChannel(cache.maps, 7.5, 6.5, 0, 1)).toBeGreaterThan(.46);
    expect(splat1.some((v,i) => i%4===0 && v>original[i]!)).toBe(true);
    expect(splat1.every((v,i) => i%4===0 || i%4===3 || v===original[i])).toBe(true);
    cache.repaint([], props, [], []);
    expect(splat1.every((v,i) => v===original[i])).toBe(true);
  });

  it("keeps river depth and current intact where a village yard overlaps the low-preset bank", () => {
    const view = plain();
    for (let z = 0; z < view.height; z++) {
      const edge = z * view.width + 16;
      view.tiles.fill(TerrainId.Riverbank, edge, edge + 8);
      view.tiles.fill(z===14 ? TerrainId.Ford : TerrainId.Water, edge + 1, edge + 7);
    }
    const cache = new GroundCache(view, true);
    const { splat1 } = cache.maps, original = splat1.slice();
    const stamp = { id:"home_base", owner:0, tileX:11, tileY:12, footprintW:4, footprintH:4, centralHearth:true, yaw:Math.PI/2 };
    cache.repaint([stamp], buildAge1PropLayout(view, [stamp]), [], []);
    expect(splat1.some((v,i) => i%4===1 && v>original[i]!)).toBe(true);
    expect(splat1.every((v,i) => i%2===1 || v===original[i])).toBe(true);
    const depth = (z: number) => sampleSplatChannel(cache.maps, 19.5,z,2,1);
    expect(depth(14.5)).toBeLessThan(depth(11.5));
    expect(depth(14.5)).toBeGreaterThan(.22);
  });
});
