import { describe, expect, it, vi } from "vitest";
import { InstancedMesh, Mesh, OrthographicCamera, ShaderMaterial, Texture, TextureLoader, Vector3 } from "three";
import { SCALE } from "../../sim/math/fixed";
import { EntityFlag } from "../../sim/worldState";
import { buildAge1PropLayout } from "../age1/props/layout";
import { lodConfigFromCamera } from "../renderConfig";
import type { SnapshotEntity } from "../types";
import { Age1Environment } from "./Age1Environment";
import { buildAge1EnvironmentLayout } from "./envLayout";
import { Footpaths } from "./footpaths";
import { GroundCache } from "./groundCache";
import { Pollinators } from "./pollinators";
import { buildSplatMaps, sampleSplatChannel } from "./splatMap";
import { TerrainId, type TerrainMapView } from "./types";
import { createWaterLayer } from "./water";

function meadow(width = 23, height = 17): TerrainMapView {
  return {
    width, height,
    tiles: new Uint8Array(width * height),
    occupied: new Uint8Array(width * height),
    elevation: new Uint8Array(width * height),
  };
}

function walker(x: number, z = 4.5): SnapshotEntity {
  return {
    slot: 73, owner: 0, typeIndex: 2, posX: x*SCALE, posY: z*SCALE,
    facing: 0, flags: 0, hp: 100, hpMax: 100,
  };
}

describe("Hearth Age landscape", () => {
  it.each(["low","auto_ipad","medium","high"] as const)(
    "keeps the river and harvestable trees on %s and culls batches across zooms",
    async quality => {
      const loader = vi.spyOn(TextureLoader.prototype,"loadAsync")
        .mockImplementation(async () => new Texture<HTMLImageElement>());
      const scene = new Age1Environment(1,1,quality);
      try {
        await scene.startLoad();
        expect(scene.drawCalls()).toBe(0);
        const view = meadow(40,25);
        for (let y=0;y<view.height;y++) {
          view.tiles[y*view.width+11] = y===8 ? TerrainId.Ford : TerrainId.Water;
          view.tiles[y*view.width+3] = TerrainId.Forest;
          view.occupied[y*view.width+3] = 1;
        }
        scene.setMapView(view);
        const camera = new OrthographicCamera(-32,32,28,-28,.1,200);
        const look = (x: number) => {
          camera.position.set(x,60,72);
          camera.lookAt(x,0,12);
          camera.updateMatrixWorld(true);
        };
        const lod = lodConfigFromCamera({pitchDeg:45,zoomMinTiles:18,zoomDefaultTiles:27,zoomMaxTiles:70});
        look(20);
        scene.update(1,27,"close",lod,0,camera);
        const meshes = scene.group.children.filter(child => child instanceof InstancedMesh);
        const trees = meshes.filter(m => m.customDepthMaterial);
        const treeCount = () => trees.reduce((n,m)=>n+m.count,0);
        expect(treeCount()).toBe(25);
        expect(trees.every(m => m.geometry.index?.count === 6)).toBe(true);
        expect(trees.some(m => m.castShadow)).toBe(quality !== "low");
        const layers = scene.group.children.filter(m => m instanceof Mesh && !(m instanceof InstancedMesh) &&
          m.material instanceof ShaderMaterial && m.material.uniforms.uWakes);
        expect(layers.length).toBe(quality==="low" ? 0 : 1);
        expect(loader.mock.calls.some(([url]) => url.endsWith("grass_nor.jpg"))).toBe(quality !== "low");
        expect(scene.drawCalls()).toBeLessThanOrEqual(11);
        const versions = meshes.map(m => m.instanceMatrix.version);
        scene.update(2,27,"close",lod,0,camera);
        expect(meshes.map(m=>m.instanceMatrix.version)).toEqual(versions);
        look(180);
        scene.update(3,68,"strategic",lod,0,camera);
        expect(treeCount()).toBe(0);
        expect(trees.some(m => m.castShadow)).toBe(quality !== "low");
        look(20);
        scene.update(3.1,56,"strategic",lod,0,camera);
        expect(treeCount()).toBe(25);
        expect(trees.some(m => m.castShadow)).toBe(quality !== "low");
        scene.setTreeShadows(false);
        expect(trees.every(m=>!m.castShadow)).toBe(true);
        scene.setTreeShadows(true);
        expect(trees.some(m => m.castShadow)).toBe(quality !== "low");
        look(20);
        scene.update(4,42,"combat",lod,0,camera);
        expect(treeCount()).toBe(25);
        scene.updateTiles([3,TerrainId.Grass,0]);
        scene.update(5,42,"combat",lod,0,camera);
        expect(treeCount()).toBe(24);
        const stumps = meshes.find(m=>m.name==="stumps");
        expect(stumps?.count).toBe(1);
        scene.updateTiles([3,TerrainId.Grass,1]);
        scene.update(6,42,"combat",lod,0,camera);
        expect(stumps?.count).toBe(0);
        expect(view.tiles[3]).toBe(TerrainId.Forest);
        expect(view.occupied[3]).toBe(1);
      } finally {
        scene.dispose();
        loader.mockRestore();
      }
      expect(scene.drawCalls()).toBe(0);
    },
  );

  it("reuses map buffers and restores every mask after construction and removal", () => {
    const view = meadow();
    const cache = new GroundCache(view);
    const props = buildAge1PropLayout(view, []);
    const stamps = [
      {tileX: 2, tileY: 3, footprintW: 3, footprintH: 3, centralHearth:true, yaw:.75},
      {tileX: 9, tileY: 10, footprintW: 2, footprintH: 2, yaw:1.04},
    ];
    const { splat0, splat1, heightMap } = cache.maps;
    const scatter = cache.repaint([], props, [], []);
    const before = splat0.slice(), shadows = splat1.slice();
    const moved = cache.repaint(stamps, props, [], []);
    expect(cache.lanesChanged).toBe(true);
    cache.repaint(stamps.slice(), props, [{tileX:8,tileY:5,resourceIndex:4}], []);
    expect(cache.lanesChanged).toBe(false);
    expect(cache.maps.splat0).toBe(splat0);
    expect(cache.maps.splat1).toBe(splat1);
    expect(cache.maps.heightMap).toBe(heightMap);
    const fresh = buildSplatMaps(view, stamps);
    expect(splat0.every((v,i)=>fresh.splat0[i]===v)).toBe(true);
    expect(before.some((v,i) => splat0[i] !== v)).toBe(true);
    for (const p of [...moved.ferns,...moved.grassClumps]) {
      expect(sampleSplatChannel(cache.maps,p.x,p.z,3,0)).toBeLessThanOrEqual(.12);
    }
    expect(cache.repaint([], props, [], [])).toEqual(scatter);
    expect(splat0.every((v,i)=>before[i]===v)).toBe(true);
    expect(splat1.every((v,i)=>shadows[i]===v)).toBe(true);
    expect(view.occupied.some(Boolean)).toBe(false);
  });

  it("preserves the shallow crossing and contact pass in the single-texture fallback", () => {
    const view = meadow();
    for (let z=0;z<view.height;z++) {
      view.tiles[z*view.width+13] = z===5 ? TerrainId.Ford : TerrainId.Water;
    }
    const cache = new GroundCache(view,true);
    const props = buildAge1PropLayout(view,[]);
    cache.repaint([],props,[],[]);
    const before = cache.maps.splat1.slice();
    expect(cache.maps.splat0.length).toBe(0);
    expect(cache.maps.heightMap.length).toBe(0);
    const blue = (z:number)=>sampleSplatChannel(cache.maps,13.5,z,2,1);
    expect(blue(5.5)).toBeLessThan(blue(8.5));
    cache.repaint([{tileX:2,tileY:1,footprintW:3,footprintH:4}],props,[],[]);
    expect(cache.maps.splat1.some((v,i)=>v!==before[i])).toBe(true);
    cache.repaint([],props,[],[]);
    expect(cache.maps.splat1.every((v,i)=>v===before[i])).toBe(true);
  });

  it("removes just the felled crown and clears the stump when its tile is reused", () => {
    const view = meadow();
    const slots = [5,7].map(x => 6*view.width+x);
    for (const i of slots) {
      view.tiles[i] = TerrainId.Forest;
      view.occupied[i] = 1;
    }
    const cache = new GroundCache(view);
    const props = buildAge1PropLayout(view, []);
    const first = cache.repaint([], props, [], []);
    const trees = [...first.leafyTrees,...first.oakTrees,...first.pineTrees];
    expect(trees).toHaveLength(2);
    const retained = trees.find(p => Math.floor(p.x) === 7)!;
    view.tiles[slots[0]!] = TerrainId.Grass;
    view.occupied[slots[0]!] = 0;
    const cut = [{tileX:5,tileY:6}];
    const next = cache.repaint([], props, [], cut);
    expect([...next.leafyTrees,...next.oakTrees,...next.pineTrees]).toEqual([retained]);
    expect(next.stumps).toHaveLength(1);
    expect(sampleSplatChannel(cache.maps,retained.x,retained.z,3,1)).toBeLessThan(.37);
    view.occupied[slots[0]!] = 1;
    expect(cache.repaint([], props, [], cut).stumps).toHaveLength(0);
  });

  it("restores the same shadows for a whole crew felling trees together or over several frames", () => {
    const serial = meadow(), batched = meadow();
    for (const view of [serial,batched]) {
      view.tiles.fill(TerrainId.Forest);
      view.occupied.fill(1);
    }
    const one = new GroundCache(serial), all = new GroundCache(batched);
    const props = buildAge1PropLayout(serial,[]);
    const sites = [];
    for (const x of [0,1,7,8,9,10,21,22]) for (const z of [0,5,6,16]) {
      sites.push({tileX:x,tileY:z});
      for (const view of [serial,batched]) {
        view.tiles[z*view.width+x] = TerrainId.Grass;
        view.occupied[z*view.width+x] = 0;
      }
      one.repaint([],props,[],sites);
    }
    const clearing = all.repaint([],props,[],sites);
    expect(clearing.stumps).toHaveLength(sites.length);
    expect(all.maps.splat1.every((v,i) => one.maps.splat1[i] === v)).toBe(true);
  });

  it("keeps southern rock and reed scatter, without growing reeds inside rocks", () => {
    const view = meadow(96,96);
    view.tiles.fill(TerrainId.Riverbank);
    const cache = new GroundCache(view);
    const props = buildAge1PropLayout(view, []);
    const result = cache.repaint([],props,[],[]);
    expect(result.rocks.some(p=>p.z>90)).toBe(true);
    expect(result.reeds.some(p=>p.z>90)).toBe(true);
    const positions = new Set(result.rocks.map(p=>p.x+","+p.z));
    expect(result.reeds.every(p=>!positions.has(p.x+","+p.z))).toBe(true);
  });

  it("marks travelled distance, ignores idle units and never bridges unseen movement", () => {
    const paths = new Footpaths(meadow());
    const total = () => paths.pixels.reduce((sum,n)=>sum+n,0);
    paths.update(1,[walker(2)]);
    paths.update(2,[walker(2)]);
    paths.update(3,[]);
    paths.update(4,[walker(2.5)]);
    paths.update(5,[walker(8)]);
    paths.update(6,[{...walker(8.5),hp:0}]);
    paths.update(7,[walker(8.5)]);
    expect(total()).toBe(0);
    expect(paths.update(8,[walker(9)])).toBe(false);
    const afterStep = total();
    expect(afterStep).toBeGreaterThan(0);
    expect(paths.update(8,[walker(9.4)])).toBe(false);
    expect(total()).toBe(afterStep);
    expect(paths.update(10,[walker(9)])).toBe(true);
    expect(paths.update(22,[walker(9)])).toBe(false);
    expect(total()).toBe(afterStep);
    for (let i=0;i<80;i++) paths.update(23+i,[walker(9+(i%2)*.5)]);
    expect(paths.pixels.some(n=>n===255)).toBe(true);
  });

  it("ignores hidden, garrisoned and newly reused entity slots", () => {
    const paths = new Footpaths(meadow());
    paths.update(1,[walker(3)]);
    paths.update(2,[{...walker(3.5),flags:EntityFlag.Garrisoned}]);
    paths.update(3,[walker(4)]);
    paths.update(4,[{...walker(4.5),flags:EntityFlag.Stealthed}]);
    paths.update(5,[walker(5)]);
    paths.update(6,[{...walker(5.5),typeIndex:7}]);
    paths.update(7,[{...walker(6),typeIndex:7,owner:3}]);
    expect(paths.pixels.some(Boolean)).toBe(false);
  });

  it("marks 640 travelling units deterministically at most twice per second on Gigantic", () => {
    const view = meadow(256,256);
    const first = new Footpaths(view), second = new Footpaths(view);
    const pixels = first.pixels;
    let uploads = 0;
    const actors = Array.from({length:640}, (_,slot) => ({
      ...walker(2+(slot%32)*3,2+Math.floor(slot/32)*4),slot,
    }));
    for (let tick=0;tick<80;tick++) {
      for (const entity of actors) entity.posX += SCALE/8;
      if (first.update(tick,actors)) uploads++;
      second.update(tick,actors.slice().reverse());
      second.update(tick,actors);
    }
    expect(uploads).toBe(8);
    expect(first.pixels).toBe(pixels);
    expect(pixels.byteLength).toBe(576*1024);
    expect(pixels.some(Boolean)).toBe(true);
    expect(pixels.every((p,i) => p===second.pixels[i])).toBe(true);
    expect(view.tiles.some(Boolean)).toBe(false);
  });

  it("wading breaks the current once per group of steps without painting the water", () => {
    const view = meadow();
    view.tiles.fill(TerrainId.Ford);
    const paths = new Footpaths(view);
    const water = createWaterLayer(view.width,view.height);
    water.update(3);
    for (let i=0;i<4;i++) paths.update(i,[walker(2+.27*i)],water.disturb);
    water.update(3.1);
    const wakes = water.material.uniforms.uWakes!.value as Vector3[];
    expect(wakes.filter(w=>w.z===3)).toHaveLength(1);
    expect(water.material.uniforms.uWading!.value).toBe(true);
    expect(paths.pixels.some(Boolean)).toBe(false);
    water.update(4.5);
    expect(water.material.uniforms.uWading!.value).toBe(false);
    water.dispose();
  });

  it("bounds and culls the decorative flight pass at distant zooms", () => {
    const camera = new OrthographicCamera(-120,120,120,-120,.01,600);
    camera.position.set(44,100,44);
    camera.lookAt(44,0,44);
    camera.updateMatrixWorld(true);
    const flight = new Pollinators();
    flight.scatter(buildAge1EnvironmentLayout(meadow(96, 96)));
    flight.update(3,27,camera);
    expect(flight.mesh.visible).toBe(true);
    expect(flight.mesh.geometry.instanceCount).toBeLessThanOrEqual(24);
    expect(flight.mesh.geometry.getAttribute("position").count).toBe(27);
    flight.update(4,70,camera);
    expect(flight.mesh.visible).toBe(false);
    flight.dispose();
  });
});
