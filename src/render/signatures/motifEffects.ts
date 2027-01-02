import * as THREE from "three";
import type { MotifElement,MotifKind,MotifPalette,VisualMotifRecipe } from "./signatureRecipe";
interface Event {alive:boolean;recipe:VisualMotifRecipe|null;x:number;y:number;z:number;scale:number;age:number;life:number;facing:number|undefined}
interface Batch {mesh:THREE.InstancedMesh;params:THREE.InstancedBufferAttribute;tint:THREE.InstancedBufferAttribute}
const PALETTE:Record<MotifPalette,THREE.Color>={steel:new THREE.Color(0xc3d0d5),warmMetal:new THREE.Color(0xd7b67f),wood:new THREE.Color(0xb49571),earth:new THREE.Color(0xab997f),stone:new THREE.Color(0xb2b1aa),cyan:new THREE.Color(0x87cecf),violet:new THREE.Color(0x9989c7),cloth:new THREE.Color(0xd0c7ad)};
function motifGeometry(kind:MotifKind):THREE.BufferGeometry {
  const points:number[]=[];
  if(kind==="arc")for(let i=0;i<24;i++){
    const a=i/24,b=(i+1)/24;
    // Parametric unit strip, expanded into the authored curve by the
    // per-instance art attributes. No world travel or projectile path.
    points.push(a,0,0,a,1,0,b,0,0,a,1,0,b,1,0,b,0,0);
  }else if(kind==="bar")points.push(-.5,-1,0,.5,-1,0,-.5,1,0,.5,-1,0,.5,1,0,-.5,1,0);
  else points.push(0,.5,0,-.5,0,0,.5,0,0,-.5,0,0,0,-.5,0,.5,0,0);
  return new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(points,3));
}
const vertex=/* glsl */`
attribute vec4 motifParams; attribute vec3 motifTint;
varying vec4 vTint;
void main(){
  vec3 p=position;
#ifdef MOTIF_ARC
  float a=motifParams.x+motifParams.y*position.x;
  float taper=.12+.88*sin(position.x*3.14159265);
  float r=.73+position.y*motifParams.z*taper;
  p.xy=vec2(cos(a),sin(a))*r;
#elif defined(MOTIF_BAR)
  p.y*=motifParams.z;
#endif
  vTint=vec4(motifTint,motifParams.w);
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
}
`;
const fragment=/* glsl */`varying vec4 vTint;void main(){gl_FragColor=vTint;\n#include <colorspace_fragment>\n}`;
/** Three shared instanced primitive types for distinct authored combinations.
 * Bounded, lazy, vertical-plane accents, no model copies or per-profile draw
 * calls. The sole world input is the already-observed visible contact point. */
export class MotifEffects {
  private readonly pool:Event[];
  private readonly batches=new Map<MotifKind,Batch>();
  private readonly dummy=new THREE.Object3D();
  private readonly right=new THREE.Vector3();private readonly up=new THREE.Vector3();
  private readonly turn=new THREE.Quaternion();private readonly axis=new THREE.Vector3(0,0,1);
  private count=0;private elementCount=0;
  readonly capacity:number;readonly elementCapacity:number;
  constructor(private readonly group:THREE.Group|undefined,low:boolean){
    this.capacity=low?14:32;this.elementCapacity=low?28:72;
    this.pool=Array.from({length:this.capacity},()=>({alive:false,recipe:null,x:0,y:0,z:0,scale:1,age:0,life:0,facing:undefined}));
  }
  get activeCount(){return this.count;}
  private batch(kind:MotifKind):Batch {
    const old=this.batches.get(kind);if(old)return old;
    const geometry=motifGeometry(kind),params=new THREE.InstancedBufferAttribute(new Float32Array(this.elementCapacity*4),4).setUsage(THREE.DynamicDrawUsage),tint=new THREE.InstancedBufferAttribute(new Float32Array(this.elementCapacity*3),3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("motifParams",params);geometry.setAttribute("motifTint",tint);
    const mat=new THREE.ShaderMaterial({defines:kind==="arc"?{MOTIF_ARC:1}:kind==="bar"?{MOTIF_BAR:1}:{},vertexShader:vertex,fragmentShader:fragment,transparent:true,side:THREE.DoubleSide,depthWrite:false,toneMapped:false});
    const mesh=new THREE.InstancedMesh(geometry,mat,this.elementCapacity);mesh.name="Authored local motif · "+kind;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.visible=false;mesh.frustumCulled=false;mesh.count=0;this.group?.add(mesh);
    const batch={mesh,params,tint};this.batches.set(kind,batch);return batch;
  }
  emit(recipe:VisualMotifRecipe,x:number,y:number,z:number,scale:number,facing?:number):boolean {
    const n=recipe.elements.length;if(!n||n>3||!Number.isFinite(x+y+z+scale)||scale<=0||this.count>=this.capacity||this.elementCount+n>this.elementCapacity)return false;
    const e=this.pool.find(v=>!v.alive);if(!e)return false;
    e.alive=true;e.recipe=recipe;e.x=x;e.y=y;e.z=z;e.scale=scale;e.age=0;e.facing=Number.isFinite(facing)?facing:undefined;
    // Presentation fades only; never alter native attack/cast/work duration.
    e.life=.20+.26*(recipe.fadeFraction??.46);this.count++;this.elementCount+=n;
    for(const element of recipe.elements)this.batch(element.kind);
    return true;
  }
  private paint(element:MotifElement,e:Event,t:number,camera:THREE.Camera):void {
    const b=this.batches.get(element.kind)!,i=b.mesh.count++;
    this.dummy.position.set(e.x,e.y,e.z);
    // Source-local cues follow the visible actor's body plane; a verified
    // receiver cue without a body direction faces the lens. Both vertical.
    if(e.facing!==undefined){const yaw=Math.PI/2-e.facing;
      this.dummy.position.x+=Math.cos(yaw)*element.offset[0]*e.scale;
      this.dummy.position.z-=Math.sin(yaw)*element.offset[0]*e.scale;
      this.dummy.position.y+=element.offset[1]*e.scale;
      this.dummy.rotation.set(0,yaw,0);
    }else{
      this.dummy.position.addScaledVector(this.right,element.offset[0]*e.scale).addScaledVector(this.up,element.offset[1]*e.scale);
      this.dummy.quaternion.copy(camera.quaternion);
    }
    this.dummy.quaternion.multiply(this.turn.setFromAxisAngle(this.axis,element.rotation));
    const bloom=1+.09*t;this.dummy.scale.set(element.scale[0]*e.scale*bloom,element.scale[1]*e.scale*bloom,1);
    this.dummy.updateMatrix();b.mesh.setMatrixAt(i,this.dummy.matrix);
    const alpha=element.opacity*Math.min(1,.35+t*10)*(1-t)*(1-t);
    b.params.setXYZW(i,element.start,element.span,element.width,alpha);
    const color=PALETTE[element.palette];b.tint.setXYZ(i,color.r,color.g,color.b);
  }
  step(dt:number,camera:THREE.Camera):void {
    if(this.count===0)return;
    this.right.setFromMatrixColumn(camera.matrixWorld,0);this.up.setFromMatrixColumn(camera.matrixWorld,1);
    const elapsed=Math.max(0,Number.isFinite(dt)?dt:0);
    for(const b of this.batches.values())b.mesh.count=0;
    for(const e of this.pool){if(!e.alive||!e.recipe)continue;e.age+=elapsed;if(e.age>=e.life){this.elementCount-=e.recipe.elements.length;e.alive=false;e.recipe=null;this.count--;continue;}for(const element of e.recipe.elements)this.paint(element,e,e.age/e.life,camera);}
    for(const {mesh,params,tint} of this.batches.values()){
      mesh.visible=mesh.count>0;if(!mesh.count)continue;
      for(const a of [mesh.instanceMatrix,params,tint]){a.clearUpdateRanges();a.addUpdateRange(0,mesh.count*a.itemSize);a.needsUpdate=true;}
    }
  }
  reset():void {this.count=this.elementCount=0;for(const e of this.pool){e.alive=false;e.recipe=null;}for(const {mesh} of this.batches.values()){mesh.count=0;mesh.visible=false;}}
  dispose():void {this.reset();for(const {mesh} of this.batches.values()){mesh.removeFromParent();mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();mesh.dispose();}this.batches.clear();}
}
