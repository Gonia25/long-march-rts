import * as THREE from "three";
import { hash2 } from "./noise";

/** Once a hinge is cut the crown accelerates towards the ground. The crown
 * hits first, rebounds once and sheds the rest of its energy. */
export function treeTilt(time:number):number {
  const t=Math.max(0,time);
  if(t<1)return .093*t+1.238*t*t*t;
  const bounce=Math.min(1,(t-1)/.32);
  return 1.331-.13*Math.sin(Math.PI*bounce)+.094*bounce;
}

interface Fall {
  crown:THREE.InstancedMesh;
  axis:THREE.Vector3;
  pos:THREE.Vector3;
  turn:THREE.Quaternion;
  size:THREE.Vector3;
  age:number;
  duration:number;
  cover:number;
}

/** Reuse the visible tree's exact model, texture cell, tint and yaw. Only
 * trees that were already on screen before the cut can enter this layer.
 * The underlying tile is available to pathfinding as soon as the sim says so. */
export class FellingLayer {
  private readonly falling:Fall[]=[];
  private readonly transform=new THREE.Object3D();
  private readonly color=new THREE.Color();
  constructor(private readonly parent:THREE.Group){}

  start(mesh:THREE.InstancedMesh,x:number,z:number):boolean {
    if(!mesh.visible || this.falling.length>=6)return false;
    const m=mesh.instanceMatrix.array;
    for(let i=0;i<mesh.count;i++){
      if(Math.floor(m[i*16+12]!)!==x || Math.floor(m[i*16+14]!)!==z)continue;
      const cover=mesh.geometry.getAttribute("cover")?.getX(i)??0;
      // The material and its lighting uniforms belong to the forest batch.
      const geo=mesh.geometry.clone();
      const species=mesh.geometry.getAttribute("species");
      if (species) geo.setAttribute("species", new THREE.InstancedBufferAttribute(new Uint8Array([species.getX(i)]),1));
      geo.setAttribute("cover",new THREE.InstancedBufferAttribute(new Float32Array([cover]),1));
      const crown=new THREE.InstancedMesh(geo,mesh.material,1);
      crown.name="Falling timber";
      crown.renderOrder=mesh.renderOrder;
      crown.castShadow=mesh.castShadow;
      if(mesh.customDepthMaterial) crown.customDepthMaterial=mesh.customDepthMaterial;
      crown.receiveShadow=true;
      crown.frustumCulled=false;
      mesh.getMatrixAt(i,this.transform.matrix);
      crown.setMatrixAt(0,this.transform.matrix);
      if(mesh.instanceColor){mesh.getColorAt(i,this.color);crown.setColorAt(0,this.color);}
      const pos=new THREE.Vector3(),turn=new THREE.Quaternion(),size=new THREE.Vector3();
      this.transform.matrix.decompose(pos,turn,size);
      const direction=hash2(x,z,827)*Math.PI*2;
      const axis=new THREE.Vector3(Math.cos(direction),0,Math.sin(direction));
      this.falling.push({pos,turn,size,axis,crown,cover,age:0,duration:.85*Math.sqrt(size.y)});
      this.parent.add(crown);
      return true;
    }
    return false;
  }

  setShadows(enabled:boolean):void {
    for(const f of this.falling)f.crown.castShadow=enabled && f.age<f.duration;
  }

  step(dt:number,impact?:(x:number,z:number)=>void):void {
    for(let i=this.falling.length-1;i>=0;i--){
      const f=this.falling[i]!;
      const first=f.age<f.duration;
      f.age+=Math.max(0,dt);
      const t=f.age/f.duration;
      if(t>=2.1){this.remove(i);continue;}
      const obj=this.transform;
      // Root coordinates seed the forest atlas. A translated root would
      // switch tree species as the trunk falls.
      obj.quaternion.setFromAxisAngle(f.axis,treeTilt(t));
      obj.position.copy(f.pos);
      obj.quaternion.multiply(f.turn);
      obj.scale.copy(f.size);
      obj.updateMatrix();
      f.crown.setMatrixAt(0,obj.matrix);
      f.crown.instanceMatrix.needsUpdate=true;
      if(first && t>=1) {
        const distance=f.size.y*2.35;
        impact?.(f.pos.x-f.axis.z*distance,f.pos.z+f.axis.x*distance);
        f.crown.castShadow=false;
      }
      if(t>1.3){
        const cover=f.crown.geometry.getAttribute("cover");
        cover.setX(0,THREE.MathUtils.lerp(f.cover,1.135,(t-1.3)/.8));
        cover.needsUpdate=true;
      }
    }
  }

  private remove(i:number):void {
    const mesh=this.falling[i]!.crown;
    this.parent.remove(mesh);
    mesh.geometry.dispose();
    mesh.dispose();
    this.falling.splice(i,1);
  }
  dispose():void {while(this.falling.length)this.remove(this.falling.length-1);}
}
