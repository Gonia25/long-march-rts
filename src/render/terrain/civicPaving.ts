/** Small reversible, decorative civic forecourts. Only unoccupied observed
 * grass gets a ground-height paver; no new walkability, roads or sim tiles. */
import * as THREE from "three";
import {TerrainId,type BuildingStamp,type TerrainMapView} from "./types";
import type {PropResource} from "../age1/props/layout";
import {hash2} from "./noise";

export const MAX_CIVIC_PAVERS=256;
export type PavingStyle=0|1|2|3|4|5;
export interface CivicStamp extends BuildingStamp {paving?:PavingStyle;}
export interface Paver {x:number; z:number; style:PavingStyle; key:number;}
export function civicPavingStyle(age:number,complete:boolean):PavingStyle|undefined {
  if(!complete||age<4)return undefined;
  return age<=5?0:age===6?1:age<=8?2:age<=12?3:age<=15?4:5;
}

/** A short apron and a narrow axial approach. A contested or wet plaza
 * becomes smaller instead of visually overwriting the actual terrain. */
export function civicPavers(map:TerrainMapView,stamps:readonly CivicStamp[],dressing:readonly BuildingStamp[],sites:readonly PropResource[]):Paver[]{
  const homes=stamps.filter(b=>b.paving!==undefined);
  if(!homes.length)return [];
  const pavers:Paver[]=[], placed=new Set<number>(),blocked=new Set<number>();
  // Only sites close enough to an actual civic apron are relevant, but the
  // compact tile-key set makes deduplication linear even in a dense match.
  for(const s of sites)blocked.add(s.tileY*map.width+s.tileX);
  // Tile occupancy deltas can trail a new visible foundation by a few sim
  // ticks. Reserve the actual observed building/dressing rectangles too.
  for(const stamp of [...stamps,...dressing]){
    const left=Math.max(0,Math.floor(stamp.tileX)),right=Math.min(map.width,Math.ceil(stamp.tileX+stamp.footprintW));
    const top=Math.max(0,Math.floor(stamp.tileY)),bottom=Math.min(map.height,Math.ceil(stamp.tileY+stamp.footprintH));
    for(let z=top;z<bottom;z++)for(let x=left;x<right;x++)blocked.add(z*map.width+x);
  }
  const available=(x:number,z:number):boolean=>{
    const k=z*map.width+x;
    if(x<0||z<0||x>=map.width||z>=map.height||map.tiles[k]!==TerrainId.Grass||map.occupied[k]||map.elevation[k]!>=3||blocked.has(k)||placed.has(k))return false;
    return true;
  };
  for(const home of homes){
    const front=Math.ceil(home.tileY+home.footprintH),left=Math.floor(home.tileX),w=Math.ceil(home.footprintW);
    for(let depth=0;depth<4;depth++)for(let dx=0;dx<w;dx++){
      if(depth>=2&&(dx===0||dx===w-1))continue;
      const x=left+dx,z=front+depth,k=z*map.width+x;
      if(!available(x,z))continue;
      pavers.push({x:x+.5,z:z+.5,style:home.paving!,key:k});placed.add(k);
      if(pavers.length>=MAX_CIVIC_PAVERS)return pavers;
    }
  }
  return pavers;
}

/** Hand-laid stone, brick, concrete, ceramic panels, and alloy. These tiny
 * repeatable material tiles are native texture data, not a loaded asset. */
function texture(style:PavingStyle):THREE.DataTexture {
  const size=64, data=new Uint8Array(size*size*4);
  const colours=[[159,143,118],[132,122,109],[140,87,64],[133,133,126],[83,101,110],[139,151,157]][style]!;
  const rows=style===0?2:style===1?4:style===2?4:2,cols=style===1?4:style===2?2:2;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const v=y/size*rows,row=Math.floor(v),u=x/size*cols+(row%2&&style<=2?.5:0),col=Math.floor(u);
    const fx=u-col,fy=v-row;
    const mortar=Math.min(fx,fy,1-fx,1-fy),r=hash2(col%cols,row,17+style),noise=hash2(x,y,51+style)-.5;
    const edge=mortar<.033?.54:mortar<.057?.84:mortar>.42?1.06:1;
    const fleck=(noise*.11+(r-.5)*.15)*(style>=4?.55:1);
    const k=(y*size+x)*4;
    const seam=style>=4&&(x===3||y===3);
    for(let c=0;c<3;c++)data[k+c]=Math.max(0,Math.min(255,Math.round((colours[c]!*(edge+fleck)+(seam?[0,14,18][c]!:0)))));
    data[k+3]=255;
  }
  const tex=new THREE.DataTexture(data,size,size);tex.colorSpace=THREE.SRGBColorSpace;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
  return tex;
}

interface Batch {mesh:THREE.InstancedMesh<THREE.PlaneGeometry,THREE.MeshLambertMaterial>;texture:THREE.DataTexture;}
export class CivicPavingLayer {
  readonly group=new THREE.Group();
  private readonly batches=new Map<PavingStyle,Batch>();
  private geometry?:THREE.PlaneGeometry;
  private readonly dummy=new THREE.Object3D();
  private readonly mapSize={value:new THREE.Vector2(1,1)};
  private readonly ground={value:null as THREE.Texture|null};
  private cells:readonly Paver[]=[];
  constructor(){this.group.name="Civic forecourts";this.group.visible=false;}
  private get(style:PavingStyle):Batch {
    const old=this.batches.get(style);if(old)return old;
    this.geometry??=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
    const tex=texture(style),material=new THREE.MeshLambertMaterial({map:tex,color:0xffffff});
    material.customProgramCacheKey=()=>"civic-paving-grounded-v1";
    material.onBeforeCompile=shader=>{
      shader.uniforms.uCivicGround=this.ground;shader.uniforms.uCivicMap=this.mapSize;
      shader.vertexShader=shader.vertexShader.replace("#include <common>","#include <common>\nvarying vec2 vCivicWorld;").replace("#include <project_vertex>",`#include <project_vertex>
        vCivicWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xz;`);
      shader.fragmentShader=shader.fragmentShader.replace("#include <common>","#include <common>\nvarying vec2 vCivicWorld;uniform sampler2D uCivicGround;uniform vec2 uCivicMap;")
        .replace("#include <map_fragment>",`#include <map_fragment>
        float groundAO=texture2D(uCivicGround,vCivicWorld/uCivicMap).a;
        diffuseColor.rgb*=mix(vec3(.26,.29,.32),vec3(.98),smoothstep(.10,.96,groundAO));`);
    };
    const mesh=new THREE.InstancedMesh(this.geometry,material,MAX_CIVIC_PAVERS);mesh.count=0;mesh.visible=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.receiveShadow=true;mesh.castShadow=false;
    this.group.add(mesh);const batch={mesh,texture:tex};this.batches.set(style,batch);return batch;
  }
  set(cells:readonly Paver[],map:TerrainMapView,mask:THREE.Texture):void {
    this.ground.value=mask;this.mapSize.value.set(map.width,map.height);
    if(cells.length===this.cells.length&&cells.every((p,i)=>p.key===this.cells[i]!.key&&p.style===this.cells[i]!.style&&p.x===this.cells[i]!.x&&p.z===this.cells[i]!.z))return;
    this.cells=cells;this.group.visible=!!cells.length;
    for(const {mesh} of this.batches.values()){mesh.count=0;mesh.visible=false;}
    for(const p of cells){
      const {mesh}=this.get(p.style);
      this.dummy.position.set(p.x,.037,p.z);this.dummy.updateMatrix();mesh.setMatrixAt(mesh.count++,this.dummy.matrix);
    }
    for(const {mesh} of this.batches.values())if(mesh.count){mesh.visible=true;mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();}
  }
  get instanceCount():number {return this.cells.length;}
  get textureBytes():number {return this.batches.size*21844;} // 64×64 RGBA plus complete mip chain
  drawCalls():number {let n=0;for(const {mesh} of this.batches.values())if(mesh.visible)n++;return n;}
  dispose():void {for(const {mesh,texture} of this.batches.values()){mesh.dispose();mesh.material.dispose();texture.dispose();}this.geometry?.dispose();this.batches.clear();this.group.clear();}
}
