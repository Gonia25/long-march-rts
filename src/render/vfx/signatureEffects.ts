import * as THREE from "three";
import type { VisualSignatureProfile } from "../motionSignatures";

type Shape="crescent"|"seam"|"upperHalo";
interface Cue {alive:boolean;shape:Shape;x:number;y:number;z:number;facing:number;scale:number;age:number;life:number}
interface Batch {mesh:THREE.InstancedMesh;alpha:THREE.InstancedBufferAttribute}
const PAINT:Record<Shape,number>={crescent:0xc2d1d6,seam:0x90d6d1,upperHalo:0x9786c3};
function arch(out:number[],start:number,span:number,radius:number,width:number,steps:number,taper:boolean):void {
  const point=(i:number,outer:boolean):[number,number]=>{
    const t=i/steps,a=start+span*t,w=taper?width*(.12+.88*Math.sin(Math.PI*t)):width;
    const r=radius+(outer?w:0);return [r*Math.cos(a),r*Math.sin(a)];
  };
  for(let i=0;i<steps;i++){
    const a=point(i,false),b=point(i,true),c=point(i+1,false),d=point(i+1,true);
    out.push(...a,0,...b,0,...c,0,...b,0,...d,0,...c,0);
  }
}
function band(out:number[],x:number,y:number,dx:number,dy:number,w:number):void {
  const size=Math.hypot(dx,dy)||1,nx=-dy*w/size,nY=dx*w/size;
  out.push(x+nx,y+nY,0,x-nx,y-nY,0,x+dx-nx,y+dy-nY,0,
    x+nx,y+nY,0,x+dx-nx,y+dy-nY,0,x+dx+nx,y+dy+nY,0);
}
/** Local vertical, not ground-plane, geometry. Thin silhouette edges remain
 * legible at RTS scale without a glowing beam, map ring or targeting marker. */
export function signatureGeometry(shape:Shape):THREE.BufferGeometry {
  const data:number[]=[];
  if(shape==="crescent")arch(data,-.80,1.93,.74,.075,22,true);
  else if(shape==="seam"){
    band(data,-.26,.08,.23,.09,.019);band(data,-.11,-.13,.27,.11,.015);band(data,.05,.22,.21,.08,.013);
  }else for(let i=0;i<4;i++)arch(data,i*Math.PI/2+.24,.86,.81,.018,12,false);
  return new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(data,3));
}

/** A tiny bounded presentation batch. Only actual visible release cues can
 * enqueue; no trace follows targets, no world/gameplay state is consulted.
 * No draw or additional allocations for a match without one of these cues. */
export class SignatureEffects {
  private readonly pool:Cue[];
  private readonly batches=new Map<Shape,Batch>();
  private readonly dummy=new THREE.Object3D();
  private count=0;
  readonly capacity:number;
  readonly emitted:Record<Shape,number>={crescent:0,seam:0,upperHalo:0};
  constructor(private readonly group:THREE.Group|undefined,low:boolean){
    this.capacity=low?14:32;
    this.pool=Array.from({length:this.capacity},()=>({alive:false,shape:"crescent",x:0,y:0,z:0,facing:0,scale:1,age:0,life:0}));
  }
  get activeCount(){return this.count;}
  private batch(shape:Shape):Batch {
    const existing=this.batches.get(shape);if(existing)return existing;
    const geometry=signatureGeometry(shape),alpha=new THREE.InstancedBufferAttribute(new Float32Array(this.capacity),1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("cueAlpha",alpha);
    const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,
      uniforms:{uTint:{value:new THREE.Color(PAINT[shape])}},
      vertexShader:`attribute float cueAlpha;varying float vAlpha;void main(){vAlpha=cueAlpha;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform vec3 uTint;varying float vAlpha;void main(){gl_FragColor=vec4(uTint,vAlpha);\n#include <colorspace_fragment>\n}`});
    const mesh=new THREE.InstancedMesh(geometry,material,this.capacity);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.name="Motion signature · "+shape;
    this.group?.add(mesh);const batch={mesh,alpha};this.batches.set(shape,batch);return batch;
  }
  emit(profile:VisualSignatureProfile,x:number,y:number,z:number,facing:number):boolean {
    const shape=profile.shape;
    if(shape!=="crescent"&&shape!=="seam"&&shape!=="upperHalo")return false;
    if(!Number.isFinite(x+y+z+facing)||this.count>=this.capacity)return false;
    const event=this.pool.find(e=>!e.alive);if(!event)return false;
    event.alive=true;event.shape=shape;event.x=x;event.y=y;event.z=z;event.facing=facing;event.scale=profile.scale;event.age=0;
    // These are lifetimes of decorative fades only, never simulation timings.
    event.life=shape==="crescent"?.26:shape==="seam"?.33:.47;
    this.count++;this.emitted[shape]++;this.batch(shape);return true;
  }
  step(dt:number,camera:THREE.Camera):void {
    if(this.count===0)return;
    const elapsed=Math.max(0,Number.isFinite(dt)?dt:0);
    for(const batch of this.batches.values())batch.mesh.count=0;
    for(const e of this.pool){
      if(!e.alive)continue;e.age+=elapsed;if(e.age>=e.life){e.alive=false;this.count--;continue;}
      const batch=this.batches.get(e.shape)!;const t=e.age/e.life,i=batch.mesh.count++;
      const fade=Math.min(1,.35+t*10)*(1-t)*(1-t);
      this.dummy.position.set(e.x,e.y,e.z);
      // Above-body halo and seam remain legible across camera yaw; the
      // crescent keeps the visible actor's silhouette direction.
      if(e.shape==="crescent"){
        this.dummy.rotation.set(-.35,Math.PI/2-e.facing,-.48+.38*t);
        this.dummy.position.x+=Math.cos(e.facing)*.30;this.dummy.position.z+=Math.sin(e.facing)*.30;
        this.dummy.scale.set(e.scale,e.scale,e.scale);
      }else{
        this.dummy.quaternion.copy(camera.quaternion);
        const s=e.scale*(1+(e.shape==="upperHalo"?.15:.04)*t);
        this.dummy.scale.set(s,s,s);
        if(e.shape==="upperHalo")this.dummy.position.y+=.08*t;
      }
      this.dummy.updateMatrix();batch.mesh.setMatrixAt(i,this.dummy.matrix);
      batch.alpha.setX(i,fade*(e.shape==="crescent"?.62:e.shape==="seam"?.92:.55));
    }
    for(const {mesh,alpha} of this.batches.values()){
      mesh.visible=mesh.count>0;
      if(mesh.count){mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,16*mesh.count);mesh.instanceMatrix.needsUpdate=true;alpha.clearUpdateRanges();alpha.addUpdateRange(0,mesh.count);alpha.needsUpdate=true;}
    }
  }
  reset():void {this.count=0;for(const e of this.pool)e.alive=false;for(const {mesh} of this.batches.values()){mesh.count=0;mesh.visible=false;}}
  dispose():void {this.reset();for(const {mesh} of this.batches.values()){mesh.removeFromParent();mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();mesh.dispose();}this.batches.clear();}
}
