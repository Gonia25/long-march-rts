import { RepeatWrapping, ShaderLib, Texture, Vector3, DataTexture, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { hearthSun } from "../lighting/lightingRig";
import { canopyMaterials } from "./canopy";
import { buildAge1EnvironmentLayout } from "./envLayout";
import { buildRockKit, disposeKit } from "./foliage";
import { riverProfile } from "./riverProfile";
import { TerrainId, type TerrainMapView } from "./types";
import { createWaterLayer } from "./water";

function river(): TerrainMapView {
  const width = 32, height = 54;
  const tiles = new Uint8Array(width * height);
  for (let z = 0; z < height; z++) {
    const left = z * width + 3 + Math.floor(z / 3);
    tiles.fill(TerrainId.Riverbank, left - 1, left + 8);
    tiles.fill(z === 21 ? TerrainId.Ford : TerrainId.Water, left, left + 7);
  }
  return { width, height, tiles, elevation: new Uint8Array(tiles.length), occupied: new Uint8Array(tiles.length) };
}

describe("River Valley water and shore", () => {
  it("smooths tile steps while retaining the exact wet width and crossing rows", () => {
    const view = river();
    const data = riverProfile(view.width, view.height, view);
    expect(data.length).toBe(4 * view.height);
    let last = 6.5;
    for (let z = 0; z < view.height; ++z) {
      const x = data[4*z]! + data[4*z+1]! / 255;
      expect(Math.abs(x - (6.5 + Math.floor(z / 3)))).toBeLessThan(.55);
      expect(Math.abs(x - last)).toBeLessThan(.45);
      expect(data[4*z+2]).toBe(7);
      expect(data[4*z+3]).toBe(z === 21 ? 255 : 0);
      last = x;
    }
    view.occupied.fill(1);
    expect(riverProfile(view.width, view.height, view)).toEqual(data);
  });

  it("uses wind ripples for isolated lakes and open coasts", () => {
    const view = river();
    view.tiles[0] = TerrainId.Water;
    expect(riverProfile(view.width, view.height, view).some(Boolean)).toBe(false);
    view.tiles.fill(TerrainId.Water);
    expect(riverProfile(view.width, view.height, view).some(Boolean)).toBe(false);
    view.tiles.fill(TerrainId.Grass, 0, view.width);
    expect(riverProfile(view.width, view.height, view).some(Boolean)).toBe(false);
  });

  it("culls dry fragments and preserves every filtered texel at row seams and the map rim", () => {
    const w=128, h=78;
    const pixels=new Uint8Array(w*h*4);
    const mask=new DataTexture(pixels,w,h);
    const layer=createWaterLayer(w/4,h/4);
    const refresh=()=>layer.setMaps(mask,w/4,h/4);
    refresh();
    expect(layer.mesh.geometry.index!.count).toBe(0);
    const peaks=[[0,0],[52,15],[58,16],[93,45],[127,77]] as const;
    for (const [x,y] of peaks) pixels[4*(y*w+x)+2]=255;
    refresh();
    const g=layer.mesh.geometry, points=g.getAttribute("position");
    const coverage=(x:number,y:number)=>{
      let count=0;
      for(let i=0;i<points.count;i+=4) {
        const left=(points.getX(i)*4+w/2), right=(points.getX(i+3)*4+w/2);
        const top=(points.getZ(i)*4+h/2), bottom=(points.getZ(i+3)*4+h/2);
        if (x>=left && x<right && y>=top && y<bottom) ++count;
      }
      return count;
    };
    for(const [x,y] of peaks) for(const dx of [-.49,.5,1.49]) for(const dy of [-.49,.5,1.49]) {
      if (x+dx>=0 && x+dx<w && y+dy>=0 && y+dy<h) expect(coverage(x+dx,y+dy)).toBe(1);
    }
    expect(coverage(112,5)).toBe(0);
    expect(coverage(92,59)).toBe(0);
    for(let i=0;i<points.count;++i) expect(g.getAttribute("normal").getY(i)).toBeCloseTo(1);
    layer.dispose();
    mask.dispose();
  });

  it("releases the generated textures, keeps the borrowed masks and resets wakes on rewind", () => {
    const view = river();
    const water = createWaterLayer(view.width, view.height);
    const mask = new Texture();
    const uniforms = water.material.uniforms;
    water.setMaps(mask, view.width, view.height, view);
    const crests = uniforms.uRipples!.value as DataTexture;
    const profile = uniforms.uProfile!.value as DataTexture;
    expect(profile.image.data).toEqual(riverProfile(view.width, view.height, view));
    expect(crests.wrapS).toBe(RepeatWrapping);
    expect(crests.wrapT).toBe(RepeatWrapping);
    expect(crests.generateMipmaps).toBe(true);
    expect(crests.image.data!.byteLength).toBeLessThanOrEqual(128*128*4);
    let freed = 0;
    crests.addEventListener("dispose", () => ++freed);
    profile.addEventListener("dispose", () => ++freed);
    mask.addEventListener("dispose", () => ++freed);
    water.update(19);
    for (let i = 0; i < 12; ++i) water.disturb(10 + i*.5, 21.5);
    water.update(19.2);
    expect(uniforms.uWading!.value).toBe(true);
    expect(uniforms.uWakes!.value).toHaveLength(4);
    water.update(2);
    expect(uniforms.uWading!.value).toBe(false);
    water.disturb(10, 21.5);
    water.update(2.1);
    expect(uniforms.uWading!.value).toBe(true);
    water.update(3.3);
    expect(uniforms.uWading!.value).toBe(false);
    water.dispose();
    expect(freed).toBe(2);
    mask.dispose();
  });

  it("keeps displaced clumps out of the crossing, occupied tiles and building footprints", () => {
    const view = river();
    const site = { tileX: 13, tileY: 33, footprintW: 3, footprintH: 3 };
    for (let i = 0; i < view.tiles.length; i += 7) view.occupied[i] = 1;
    const tiles = view.tiles.slice();
    const layout = buildAge1EnvironmentLayout(view, [site]);
    const plants = [...layout.reeds, ...layout.ferns, ...layout.grassClumps];
    expect(layout.reeds.length).toBeGreaterThan(10);
    expect(layout.rocks.some(p => p.kind === 2)).toBe(true);
    expect(layout.rocks.some(p => p.kind === 1 && Math.floor(p.z) === 21)).toBe(true);
    for (const p of [...plants, ...layout.rocks]) {
      const x = Math.floor(p.x), z = Math.floor(p.z), i = z * view.width + x;
      expect(x >= 0 && x < view.width && z >= 0 && z < view.height).toBe(true);
      expect(view.occupied[i]).toBe(0);
      expect(x >= 13 && x < 16 && z >= 33 && z < 36).toBe(false);
      if (view.tiles[i] === TerrainId.Ford) {
        expect(p.kind).toBe(1);
        expect(p.scale).toBeLessThan(.62);
      }
      if (view.tiles[i] === TerrainId.Water) expect(p.kind).toBe(2);
    }
    expect(view.tiles).toEqual(tiles);
    view.tiles.fill(TerrainId.Grass);
    expect(buildAge1EnvironmentLayout(view).reeds).toHaveLength(0);
  });

  it("buries each ledge base and keeps softened normals on the visible side of each facet", () => {
    const kit = buildRockKit();
    for (const geo of [kit.close, kit.combat, kit.strategic]) {
      const positions = geo.getAttribute("position"), normals = geo.getAttribute("normal");
      const normal = new Vector3();
      expect(geo.boundingBox!.min.y).toBeLessThan(0);
      expect(geo.boundingBox!.max.y).toBeGreaterThan(.25);
      for (let i = 0; i < positions.count; i += 3) {
        const a = new Vector3().fromBufferAttribute(positions, i);
        const ab = new Vector3().fromBufferAttribute(positions, i + 1).sub(a);
        const ac = new Vector3().fromBufferAttribute(positions, i + 2).sub(a);
        const face = ab.cross(ac).normalize();
        for (let j = 0; j < 3; ++j) {
          expect(face.dot(normal.fromBufferAttribute(normals, i+j))).toBeGreaterThan(0);
        }
      }
    }
    disposeKit(kit);
  });

  it("keeps the sun-facing tree shadow fixed when the visible crown turns with the camera", () => {
    const atlas = new Texture();
    const { color, depth } = canopyMaterials(atlas, "pineTrees", .035);
    const visible = {...ShaderLib.basic, uniforms: {}} as Parameters<typeof color.onBeforeCompile>[0];
    const caster = {...ShaderLib.depth, uniforms: {}} as Parameters<typeof depth.onBeforeCompile>[0];
    color.onBeforeCompile(visible, {} as WebGLRenderer);
    depth.onBeforeCompile(caster, {} as WebGLRenderer);
    const axis = caster.uniforms.uRight!.value as Vector3;
    const before = axis.clone();
    const right = visible.uniforms.uRight!.value as Vector3;
    right.set(0, 0, -1);
    expect(axis).toEqual(before);
    expect(axis.length()).toBeCloseTo(1);
    expect(axis.dot(hearthSun())).toBeCloseTo(0);
    expect(caster.uniforms.uTime).toBe(visible.uniforms.uTime);
    expect(depth.alphaTest).toBe(color.alphaTest);
    expect(depth.map).toBe(atlas);
    depth.dispose();
    color.dispose();
    atlas.dispose();
  });
});
