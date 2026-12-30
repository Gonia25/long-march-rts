import { describe, it, expect } from "vitest";
import * as THREE from "three";
import type { RenderSnapshot, RenderCatalog } from "../types";
import { TerrainId } from "../terrain/types";
import { Pasture } from "./units/wildlife";
import { villageHutsForHomes } from "./villageLayout";
import { VillageDressingLayer } from "./villageDressing";
import { supplyKit, timberKit } from "./supplies";
import { triangleCount } from "./geometry";

const home = { id:"home_base",tileX:12,tileY:12,footprintW:4,footprintH:4,owner:1 };
const catalog={buildingIdByTypeIndex:["home_base"],buildings:[home]} as unknown as RenderCatalog;
const snapshot={buildings:[{...home,typeIndex:0}]} as unknown as RenderSnapshot;
function meadow(){
  return {width:32,height:32,tiles:new Uint8Array(1024),elevation:new Uint8Array(1024),occupied:new Uint8Array(1024)};
}
describe("Hearth village presentation",()=>{
  it("keeps grazing sites outside buildings and water without changing the map",()=>{
    const field=meadow();
    field.tiles[3*32+4]=TerrainId.Water;
    const before=structuredClone(field), pasture=new Pasture();
    pasture.setTerrain(field);
    expect(pasture.update(snapshot,catalog)).toBe(true);
    expect(pasture.update(snapshot,catalog)).toBe(false);
    expect(pasture.open(4.5,3.5)).toBe(false);
    expect(pasture.open(14,14)).toBe(false);
    for(const h of villageHutsForHomes([home],field)){
      expect(pasture.open(h.tileX+1,h.tileY+1)).toBe(false);
    }
    const herd:{x:number;z:number}[]=[];
    for(let i=0;i<4;i++){
      const p=pasture.locate(14,14,i,herd)!;
      expect(pasture.open(p.x,p.z)).toBe(true);
      for(const q of herd)expect(Math.hypot(q.x-p.x,q.z-p.z)).toBeGreaterThan(1.4);
      herd.push(p);
    }
    expect(field).toEqual(before);
  });
  it("preserves owner colors and keeps the full placement list when culling huts",()=>{
    const mat=new THREE.MeshBasicMaterial();
    const layer=new VillageDressingLayer(mat,"high");
    layer.setMapView(meadow());
    layer.applySnapshot(snapshot,catalog);
    const huts=layer.huts();
    expect(huts.length).toBe(5);
    expect(huts.every(h=>h.owner===1)).toBe(true);
    const mesh=layer.group.children[0] as THREE.InstancedMesh;
    const dye=mesh.geometry.getAttribute("instanceTeamColor");
    const camera=new THREE.OrthographicCamera(-12,12,12,-12,.1,80);
    for(const x of [14,75,14]){
      camera.position.set(x,30,15);
      camera.lookAt(x,0,14);
      camera.updateMatrixWorld(true);
      layer.update("close",camera);
      expect(mesh.count).toBe(x===14?5:0);
      expect(layer.huts()).toBe(huts);
    }
    expect(dye.getX(0)).toBeGreaterThan(dye.getZ(0));
    layer.dispose();mat.dispose();
  });
  it("keeps sites and stockpiles affordable with complete atlas attributes",()=>{
    for(const kit of [
      ...["food","water","gold","copper","stone"].map(id=>supplyKit(id)!),
      timberKit("logPiles"),timberKit("stonePiles"),timberKit("palisades"),timberKit("hideRacks"),
    ]) {
      expect(triangleCount(kit.close)).toBeLessThan(750);
      expect(triangleCount(kit.combat)).toBeLessThanOrEqual(triangleCount(kit.close));
      for(const g of [kit.close,kit.combat]){
        const count=g.getAttribute("position").count;
        for(const name of ["normal","uv","color","teamMask"])expect(g.getAttribute(name).count).toBe(count);
        expect(g.boundingSphere?.radius).toBeLessThan(2);
      }
    }
    expect(supplyKit("wood")).toBeUndefined();
  });
});
