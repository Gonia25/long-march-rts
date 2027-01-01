import {describe,expect,it,vi} from "vitest";
import {InstancedMesh,Matrix4} from "three";
import { IsometricRenderer } from "./IsometricRenderer";
import { lodConfigFromCamera } from "./renderConfig";
import { Age1Environment } from "./terrain/Age1Environment";
import type { RenderSnapshot } from "./types";

describe("exact resource placement reuse",()=>{
  it("keeps unchanged instance buffers while stocks change, then rebuilds moves, removal, camera and direct river orientation edits",()=>{
    const spy=vi.spyOn(Age1Environment.prototype,"startLoad").mockResolvedValue();
    const camera={pitchDeg:45,zoomMinTiles:18,zoomDefaultTiles:36,zoomMaxTiles:78};
    const r=new IsometricRenderer({canvas:{} as HTMLCanvasElement,width:1280,height:720,quality:"low",mapWidthTiles:96,mapHeightTiles:96,
      catalog:{camera,lod:lodConfigFromCamera(camera),units:[],unitIdByTypeIndex:[],buildings:[],buildingIdByTypeIndex:[],
        resources:[{id:"water",colorHex:"#8888ff",siteCapacity:100},{id:"stone",colorHex:"#777777",siteCapacity:100}],architectureSets:["Hearth-Timber"]}});
    try{
      const terrain={width:96,height:96,tiles:new Uint8Array(96*96),elevation:new Uint8Array(96*96),occupied:new Uint8Array(96*96)};
      terrain.tiles[20*96+21]=1;
      r.setWorldTerrain(terrain);r.cameraController.jumpToWorld(20,20);
      const batches=(r as unknown as {resourceBatches:Map<string,{opaque:InstancedMesh}>}).resourceBatches;
      const snapshot:RenderSnapshot={tick:1,entities:[],buildings:[],playerCivIndex:[],
        resources:[{slot:0,resourceIndex:0,siteKind:1,tileX:20,tileY:20,remaining:100,workers:0},{slot:1,resourceIndex:1,tileX:22,tileY:20,remaining:100}]};
      r.applySnapshot(snapshot,true);
      const river=batches.get("river_access")!.opaque,stone=batches.get("stone")!.opaque;
      expect([river.count,stone.count]).toEqual([1,1]);
      const oldRiver=new Matrix4();river.getMatrixAt(0,oldRiver);
      const before=[river.instanceMatrix.version,stone.instanceMatrix.version];
      snapshot.tick++;snapshot.resources[0]!.remaining=90;snapshot.resources[0]!.workers=1;
      r.applySnapshot(snapshot,true);
      expect([river.instanceMatrix.version,stone.instanceMatrix.version]).toEqual(before);
      // Direct terrain edits alter the same river site's orientation.
      terrain.tiles[20*96+21]=0;terrain.tiles[21*96+20]=1;
      snapshot.tick++;r.applySnapshot(snapshot,true);
      const changed=new Matrix4();river.getMatrixAt(0,changed);
      expect(changed.equals(oldRiver)).toBe(false);
      snapshot.tick++;snapshot.resources[1]!.tileX=24;r.applySnapshot(snapshot,true);
      const matrix=new Matrix4();stone.getMatrixAt(0,matrix);expect(matrix.elements[12]).toBe(24.5);
      snapshot.tick++;snapshot.resources.pop();r.applySnapshot(snapshot,true);expect(stone.count).toBe(0);
      r.cameraController.jumpToWorld(90,90);r.render(16);expect(river.count).toBe(0);
      r.cameraController.jumpToWorld(20,20);r.render(16);expect(river.count).toBe(1);
    }finally{r.dispose();spy.mockRestore();}
  });
});
