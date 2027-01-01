import * as THREE from "three";
import { LocalCandidates } from "./candidates";
import type { RenderCatalog, RenderSnapshot } from "../../types";

interface Roof { x:number; z:number; radius:number; height:number }
const capacity = 18;
// Spend at most this many extra triangles across *all* animated silhouettes.
const budget = 8200;

/** A coarse view-space rejection before the GPU's exact depth test. The
 * camera is orthographic. A taller roof can cover a unit farther behind it. */
export function behindRoof(x:number,z:number,roof:Roof,eyeX:number,eyeZ:number,slope:number):boolean {
  const dx=roof.x-x, dz=roof.z-z;
  const back=dx*eyeX+dz*eyeZ;
  return back > 0 && back < roof.radius + slope*roof.height &&
    Math.abs(dx*eyeZ-dz*eyeX) < roof.radius+.44;
}

// Draw between opaque architecture and the ordinary animated character
// pass. Only fragments hidden by existing geometry pass the depth test.
// Reuse the same skeletal animation and pose blend for the silhouette.
const fragmentShader = `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vTeamColor;
void main() {
  if(vWorldPos.y<.14) discard;
  float rim=1.-abs(dot(normalize(vWorldNormal),normalize(cameraPosition-vWorldPos)));
  vec3 dye=pow(vTeamColor,vec3(1.7));
  vec3 c=mix(dye,vec3(1.,.83,.54),.08+.34*rim*rim);
  gl_FragColor=vec4(c,.26+.36*rim*rim);
  #include <colorspace_fragment>
}`;

function silhouette(source:THREE.InstancedMesh) {
  const mat = source.material as THREE.ShaderMaterial;
  // The occlusion cue shares the animated pose only. Never sample or
  // publish the sun map through a roof.
  const defines = {...mat.defines};
  delete defines.DAYLIGHT;
  delete defines.HEARTH_LIGHTS;
  const shader = new THREE.ShaderMaterial({
    vertexShader:mat.vertexShader, defines, uniforms:mat.uniforms,
    fragmentShader, transparent:true, depthWrite:false, depthFunc:THREE.GreaterDepth,
  });
  const geometry=new THREE.BufferGeometry();
  for(const [name,attribute] of Object.entries(source.geometry.attributes)){
    geometry.setAttribute(name, name.startsWith("instance")
      ? new THREE.InstancedBufferAttribute(new Float32Array(attribute.itemSize*capacity),attribute.itemSize)
      : attribute);
  }
  const mesh = new THREE.InstancedMesh(geometry,shader,capacity);
  mesh.name="Behind roofs";
  mesh.renderOrder=-2;
  mesh.frustumCulled=false;
  mesh.count=0;
  return mesh;
}

export class ShelteredUnits {
  private readonly copies=new Map<THREE.InstancedMesh,ReturnType<typeof silhouette>>();
  private roofs:Roof[]=[];
  private readonly nearby = new LocalCandidates<Roof>();
  private indexedSlope=2;
  private readonly eye=new THREE.Vector3();
  private slope=1;
  calls=0;
  triangles=0;

  setRoofs(snap:RenderSnapshot,catalog:RenderCatalog,huts:readonly {tileX:number;tileY:number}[]):void {
    this.roofs=huts.map(h=>({x:h.tileX+1,z:h.tileY+1,radius:1,height:2}));
    for (const b of snap.buildings) {
      const def=catalog.buildings[b.typeIndex];
      if (!def || def.id==="farm_plot") continue;
      const radius=.5*Math.max(def.footprintW,def.footprintH);
      this.roofs.push({x:b.tileX+def.footprintW*.5,z:b.tileY+def.footprintH*.5,
        radius,height:def.id==="home_base"?4.2:Math.min(3.4,1.3+radius)});
    }
    this.indexRoofs();
  }

  private indexRoofs():void {
    this.nearby.clear();
    for (const r of this.roofs) {
      // In the horizontal camera basis, reach is at most the sum of
      // longitudinal and lateral limits in behindRoof, rounded outwards.
      this.nearby.add(r,2*r.radius + this.indexedSlope*r.height + .45);
    }
  }

  clearDraws():void {
    this.calls=this.triangles=0;
    for(const mesh of this.copies.values()){
      mesh.count=0;
      mesh.visible=false;
    }
  }

  begin(camera?:THREE.Camera):void {
    this.clearDraws();
    if(!camera) {this.eye.set(0,0,0);return;}
    this.eye.setFromMatrixColumn(camera.matrixWorld,2);
    this.slope=Math.hypot(this.eye.x,this.eye.z)/Math.max(.15,this.eye.y);
    this.eye.setY(0).normalize();
    if (this.slope>this.indexedSlope) {
      this.indexedSlope=Math.ceil(this.slope);
      this.indexRoofs();
    }
  }

  add(source:THREE.InstancedMesh, outline=source.geometry.index):void {
    if(!source.visible || !source.count || !source.parent || !this.roofs.length) return;
    const geo=source.geometry;
    const triangles=(outline?.count??geo.getAttribute("position").count)/3;
    const animation=geo.getAttribute("instanceAnim");
    let dest=this.copies.get(source);
    const matrices=source.instanceMatrix.array;
    for(let i=0;i<source.count && this.triangles+triangles<=budget;i++){
      if(animation.getZ(i)<.99) continue;
      const x=matrices[i*16+12]!,z=matrices[i*16+14]!;
      if(!this.nearby.at(x,z).some(r=>behindRoof(x,z,r,this.eye.x,this.eye.z,this.slope)))continue;
      if(!dest) {
        dest=silhouette(source);
        this.copies.set(source,dest);
        source.parent.add(dest);
        const release = () => {
          source.removeEventListener("dispose", release);
          this.release(source);
        };
        source.addEventListener("dispose", release);
      }
      if(dest.count>=capacity)break;
      if(!dest.count){
        dest.geometry.setIndex(outline);
        dest.visible=true;
        this.calls++;
      }
      dest.instanceMatrix.copyAt(dest.count,source.instanceMatrix,i);
      for(const name of ["instanceTeamColor","instanceAnim","instancePoseMix"]){
        const attr=dest.geometry.getAttribute(name) as THREE.InstancedBufferAttribute;
        attr.copyAt(dest.count,geo.getAttribute(name) as THREE.BufferAttribute,i);
        attr.needsUpdate=true;
      }
      dest.instanceMatrix.needsUpdate=true;
      dest.count++;
      this.triangles+=triangles;
    }
  }

  private release(source:THREE.InstancedMesh):void {
    const dest=this.copies.get(source);
    if(!dest)return;
    this.copies.delete(source);
    dest.removeFromParent();
    dest.geometry.dispose();
    dest.material.dispose();
    dest.dispose();
  }
}
