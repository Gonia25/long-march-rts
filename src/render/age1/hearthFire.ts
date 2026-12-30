/** Lodge fire, rising embers and cooking smoke. Effects are anchored to
 * the actual pit and roof vent. The larger materials carry their own glow. */
import * as THREE from "three";
import type { GraphicsQualityPreset, RenderCatalog, RenderSnapshot } from "../types";
import { box, cyl, merge, paint } from "./props/geom";
import { hearthEffect } from "./combustion";
import { SCALE } from "../../sim/math/fixed";

const MAX_HEARTHS = 8;
const PIT_OFFSET = 2.179 / Math.SQRT2;

function firePitGeometry(): THREE.BufferGeometry {
  const stones: THREE.BufferGeometry[] = [];
  for (let i=0;i<13;i++) {
    const a=i/13*Math.PI*2;
    const g=new THREE.IcosahedronGeometry(.106,0);
    g.scale(1.11,.75,.98).rotateY(a).translate(Math.cos(a)*.368,.095,Math.sin(a)*.368);
    stones.push(paint(g,[0x53463c,0x775743,0x60534b,0x9c7951][i%4]!));
  }
  for(let i=0;i<6;i++) {
    const g=box(.439,.055,.064,0,.136+i*.011,0);
    g.rotateY(i*1.17);
    stones.push(paint(g,i%2?0x381e0c:0x9d3810));
  }
  return merge([...stones,paint(cyl(.316,.36,.065,0,.066,0,12),0x6a2006)]);
}

export class HearthFireLayer {
  readonly group = new THREE.Group();
  private readonly pits: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly flame = hearthEffect(false,MAX_HEARTHS);
  private readonly smoke = hearthEffect(true,MAX_HEARTHS);
  private readonly matrix = new THREE.Matrix4();
  private elapsed = 0;

  constructor(quality: GraphicsQualityPreset) {
    const pitMat = new THREE.MeshLambertMaterial({vertexColors:true,emissive:0x421604,emissiveIntensity:.75});
    this.pits = new THREE.InstancedMesh(firePitGeometry(), pitMat, MAX_HEARTHS);
    this.pits.receiveShadow=quality!=="low";
    this.pits.frustumCulled=false;
    this.pits.count=0;
    this.group.add(this.pits,this.flame,this.smoke);
  }

  applySnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog): void {
    let count=0;
    for(const building of snapshot.buildings) {
      if(count>=MAX_HEARTHS)break;
      const id=catalog.buildingIdByTypeIndex[building.typeIndex]??catalog.buildings[building.typeIndex]?.id;
      if(id!=="home_base" || building.buildProgress<SCALE)continue;
      const def=catalog.buildings.find(b=>b.id===id);
      const x=building.tileX+(def?.footprintW??4)/2,z=building.tileY+(def?.footprintH??4)/2;
      this.pits.setMatrixAt(count,this.matrix.makeTranslation(x+PIT_OFFSET,.16,z+PIT_OFFSET));
      this.flame.setMatrixAt(count,this.matrix.makeTranslation(x+PIT_OFFSET+.105,.455,z+PIT_OFFSET+.105));
      this.smoke.setMatrixAt(count,this.matrix.makeTranslation(x,3.407,z));
      count++;
    }
    for(const mesh of [this.pits,this.flame,this.smoke]){
      mesh.count=count;
      mesh.visible=count>0;
      mesh.instanceMatrix.needsUpdate=true;
    }
  }

  update(dtSec:number):void{
    this.elapsed+=Math.max(0,dtSec);
    this.smoke.material.uniforms.uTime!.value=this.elapsed;
    this.flame.material.uniforms.uTime!.value=this.elapsed;
    this.pits.material.emissiveIntensity=1.1+.26*Math.sin(this.elapsed*11);
  }
  drawCalls():number {return this.pits.count ? 3 : 0;}
  dispose():void{
    for(const mesh of [this.pits,this.flame,this.smoke]){
      mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();
    }
  }
}

export function hearthCountFromSnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog): number {
  return snapshot.buildings.filter(b=>(catalog.buildingIdByTypeIndex[b.typeIndex]??catalog.buildings[b.typeIndex]?.id)==="home_base").length;
}
