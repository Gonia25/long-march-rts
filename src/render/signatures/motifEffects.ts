import * as THREE from "three";
import {sampleReceiptLocalMotion} from "./receiptLocalMotion";
import type { MotifElement,MotifKind,MotifPalette,VisualMotifRecipe } from "./signatureRecipe";
export interface MotifSurfaceNormal {nx:number;ny:number;nz:number}
export type MotifReceiptFinish="soft"|"wet"|"hard";
interface Event {alive:boolean;recipe:VisualMotifRecipe|null;x:number;y:number;z:number;scale:number;age:number;life:number;facing:number|undefined;surface:boolean;surfaceQuaternion:THREE.Quaternion;receiptFinish:MotifReceiptFinish|undefined}
interface Batch {mesh:THREE.InstancedMesh;params:THREE.InstancedBufferAttribute;tint:THREE.InstancedBufferAttribute}
const PALETTE:Record<MotifPalette,THREE.Color>={steel:new THREE.Color(0xc3d0d5),warmMetal:new THREE.Color(0xd7b67f),wood:new THREE.Color(0xb49571),earth:new THREE.Color(0xab997f),stone:new THREE.Color(0xb2b1aa),cyan:new THREE.Color(0x87cecf),violet:new THREE.Color(0x9989c7),cloth:new THREE.Color(0xd0c7ad),pearl:new THREE.Color(0xf1eee5),whiteGold:new THREE.Color(0xffe6a8),jade:new THREE.Color(0x67bd91),indigo:new THREE.Color(0x7183cc),orchid:new THREE.Color(0xd4b2ec),midnight:new THREE.Color(0x514b72),swarmAmethyst:new THREE.Color(0x913cf2),swarmAmber:new THREE.Color(0xffa93c)};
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
varying vec4 vTint; varying vec2 vLocal; varying float vStyle;
void main(){
  float style=floor(motifParams.z); float width=style>.5?fract(motifParams.z):motifParams.z;
  vStyle=style; vLocal=position.xy;
  vec3 p=position;
#ifdef MOTIF_ARC
  float a=motifParams.x+motifParams.y*position.x;
  float taper=.12+.88*sin(position.x*3.14159265);
  float r=.73+position.y*(style>.5?min(.18,width*2.15):width)*taper;
  p.xy=vec2(cos(a),sin(a))*r;
#elif defined(MOTIF_BAR)
  p.y*=style>.5?min(.40,width*4.8):width;
#endif
  vTint=vec4(motifTint,motifParams.w);
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
}
`;
const fragment=/* glsl */`
varying vec4 vTint; varying vec2 vLocal; varying float vStyle;
void main(){
  vec4 tint=vTint;
  if(vStyle>.5){
    // Premium tiny local material accents, not a game-space area indicator.
    // Distinct brushed crystalline, glass, wet and holographic appearances.
    vec2 p=vLocal;
    float grain=sin((p.x*99.+p.y*47.)+sin(p.y*59.)*2.)*sin(p.y*83.-p.x*37.);
    float ridge=pow(.5+.5*cos(p.x*11.+p.y*15.),8.);
    float strata=pow(.5+.5*cos(p.x*23.-p.y*10.),5.);
    float energy=pow(.5+.5*cos(p.y*9.+p.x*10.),7.);
    vec3 pearl=vec3(1.,.96,.85),ink=tint.rgb;
    float lattice=step(12.5,vStyle),grainLattice=step(16.5,vStyle);
    float rich=step(8.5,vStyle)*(1.-lattice);
    float style=vStyle>16.5?vStyle-16.:vStyle>12.5?vStyle-12.:vStyle>8.5?vStyle-8.:vStyle>4.5?vStyle-4.:vStyle;
    if(style<1.5)tint.rgb=mix(ink*(.65+.25*grain),pearl,.35+.45*ridge);
    else if(style<2.5)tint.rgb=mix(ink*.65,vec3(.85,1.,1.),.38+.48*strata);
    else if(style<3.5)tint.rgb=mix(ink*(.54+.16*grain),vec3(.9,.98,1.),.32+.54*energy);
    else tint.rgb=mix(ink,vec3(1.,.94,1.),.30+.58*ridge)*(.86+.14*strata);
    tint.a*=.78+.22*ridge;
    if(vStyle>4.5){
      // Tiny physically situated receiving glints need a broken luminous
      // material edge, not the solid translucent rectangles of an overlay.
      // Original field/logistics and other existing motifs keep their exact
      // previous material programs and opacity.
      vec2 q=p;
#ifdef MOTIF_BAR
      q.y*=.5;
#endif
      float fracture;
#ifdef MOTIF_ARC
      fracture=(1.-smoothstep(.21,.48,abs(q.y-.49+.13*sin(q.x*29.))))
        *smoothstep(.02,.24,.45+.37*cos(q.x*29.+grain));
#else
      float bend=.065*sin(q.x*14.+.9)+.035*sin(q.x*37.);
      float sliver=abs(q.y+.21*q.x+bend);
      float tapered=.10+.14*max(0.,1.-2.*abs(q.x));
      fracture=(1.-smoothstep(.035,tapered,sliver))*smoothstep(-.30,.31,cos(q.x*21.+q.y*13.)*.63+grain*.25);
#endif
      float glints=pow(max(0.,ridge*strata),4.);
      // Exact separately reviewed dense-grain accents retain irregular
      // edges but have a readable layered material body at strategic zoom.
      // Do not increase the opacity of other receiving, source or field art.
      float dense=0.;
      if(rich>.5){
#ifdef MOTIF_ARC
      dense=(1.-smoothstep(.31,.49,abs(q.y-.49+.05*sin(q.x*29.))))
        *(.38+.62*pow(.5+.5*cos(q.x*34.+grain),2.));
#else
      dense=(1.-smoothstep(.14,.37,sliver))*(.36+.64*pow(.5+.5*cos(q.x*16.-q.y*42.+grain),2.));
#endif
      }
      float materialBody=max(fracture,glints*.78);
      if(rich>.5)materialBody=max(materialBody,dense*.72);
      tint.a*=.08+.91*materialBody;
      tint.rgb=mix(ink*.61,mix(tint.rgb,pearl,.28),.53+.47*max(fracture,glints));
      if(rich>.5)tint.rgb=mix(tint.rgb,ink*.92+vec3(.21,.17,.12),dense*.24);
      if(lattice>.5){
        // Exact Swarm receiving art: irregular saturated crystalline veins
        // inside each existing small petal/grain, not a uniform translucent
        // plaque or a new radius. No other material uses this shader path.
        float edge=.5-abs(q.x)-abs(q.y);
        float inset=smoothstep(.005,.031,edge);
        float curve=.075*sin(q.y*8.6+.38)+.025*sin(q.y*22.);
        float spine=1.-smoothstep(.035,.145,abs(q.x-curve));
        float rib=pow(.5+.5*cos(q.y*29.-abs(q.x-curve)*18.+grain*.62),5.);
        float cracks=smoothstep(.04,.58,.48+.40*cos(q.y*36.+q.x*18.+grain*.57));
        float ribs=clamp(rib*(.52+.48*cracks),0.,1.);
        float body=max(spine*.98,ribs*.82);
        if(grainLattice>.5){
          float bead=1.-smoothstep(.05,.35,length(q*vec2(1.05,.72)));
          body=max(bead*.85,spine*.54)*(.62+.38*cracks);
        }
        // The narrow vein is hot ivory; the adjoining broken ribs retain
        // the individually authored orchid, indigo and warm gold palette.
        vec3 hue=max(vec3(.015),ink*1.08+vec3(.14,.035,.01));
        vec3 hot=mix(vec3(1.,.72,.24),vec3(.95,.90,1.),smoothstep(.24,.75,ink.b));
        tint.rgb=mix(hue*.93,hot,.58*spine+.25*ribs);
        tint.a=vTint.a*inset*(.19+.81*body);
      }
    }
  }
  gl_FragColor=tint;
#include <colorspace_fragment>
}`;
/** Three shared instanced primitive types for distinct authored combinations.
 * Bounded, lazy, vertical-plane accents, no model copies or per-profile draw
 * calls. The sole world input is the already-observed visible contact point. */
export class MotifEffects {
  private readonly pool:Event[];
  private readonly batches=new Map<MotifKind,Batch>();
  private readonly dummy=new THREE.Object3D();
  private readonly right=new THREE.Vector3();private readonly up=new THREE.Vector3();
  private readonly turn=new THREE.Quaternion();private readonly axis=new THREE.Vector3(0,0,1);private readonly foldAxis=new THREE.Vector3(0,1,0);
  private readonly surfaceNormal=new THREE.Vector3();private readonly surfaceRight=new THREE.Vector3();private readonly surfaceUp=new THREE.Vector3();private readonly surfaceMatrix=new THREE.Matrix4();
  private readonly receiptScratch=new Float32Array(6);
  private count=0;private elementCount=0;
  readonly capacity:number;readonly elementCapacity:number;
  constructor(private readonly group:THREE.Group|undefined,low:boolean){
    this.capacity=low?14:32;this.elementCapacity=low?28:72;
    this.pool=Array.from({length:this.capacity},()=>({alive:false,recipe:null,x:0,y:0,z:0,scale:1,age:0,life:0,facing:undefined,surface:false,surfaceQuaternion:new THREE.Quaternion(),receiptFinish:undefined}));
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
  emit(recipe:VisualMotifRecipe,x:number,y:number,z:number,scale:number,facing?:number,normal?:MotifSurfaceNormal,finish?:MotifReceiptFinish):boolean {
    const n=recipe.elements.length;if(!n||n>3||!Number.isFinite(x+y+z+scale)||scale<=0||this.count>=this.capacity||this.elementCount+n>this.elementCapacity)return false;
    const e=this.pool.find(v=>!v.alive);if(!e)return false;
    e.alive=true;e.recipe=recipe;e.x=x;e.y=y;e.z=z;e.scale=scale;e.age=-(recipe.receiptDelay??0);e.facing=Number.isFinite(facing)?facing:undefined;
    e.surface=false;e.receiptFinish=recipe.receiptMicrograin?finish:undefined;
    if(normal&&Number.isFinite(normal.nx+normal.ny+normal.nz)){
      this.surfaceNormal.set(normal.nx,normal.ny,normal.nz);
      if(this.surfaceNormal.lengthSq()>.1){this.surfaceNormal.normalize();
        this.surfaceUp.set(0,Math.abs(this.surfaceNormal.y)>.92?0:1,Math.abs(this.surfaceNormal.y)>.92?1:0);
        this.surfaceRight.crossVectors(this.surfaceUp,this.surfaceNormal).normalize();this.surfaceUp.crossVectors(this.surfaceNormal,this.surfaceRight).normalize();
        e.surfaceQuaternion.setFromRotationMatrix(this.surfaceMatrix.makeBasis(this.surfaceRight,this.surfaceUp,this.surfaceNormal));e.surface=true;
      }
    }
    // Presentation fades only; never alter native attack/cast/work duration.
    e.life=recipe.receiptChoreography?.life??(.20+.26*(recipe.fadeFraction??.46));this.count++;this.elementCount+=n;
    for(const element of recipe.elements)this.batch(element.kind);
    return true;
  }
  private paint(element:MotifElement,e:Event,t:number,camera:THREE.Camera,ordinal:number,total:number):void {
    const choreography=e.recipe?.receiptChoreography,local=this.receiptScratch;
    if(choreography){sampleReceiptLocalMotion(choreography,t,ordinal,total,local);if(local[5]!<=0)return;}
    else{local[0]=local[1]=local[2]=local[5]=1;local[3]=local[4]=0;}
    const b=this.batches.get(element.kind)!,i=b.mesh.count++;
    this.dummy.position.set(e.x,e.y,e.z);
    const offsetScale=e.scale*(e.recipe?.receiptMicrograin ? .54 : 1)*local[2]!;
    const localY=element.offset[1]*offsetScale+local[3]!*e.scale;
    // Source-local cues follow the visible actor's body plane; a verified
    // receiver cue without a body direction faces the lens. Both vertical.
    if(e.surface){
      // The new explicit local material glint can follow a genuine existing
      // authored display triangle. No world hitbox/collision semantics.
      this.surfaceRight.set(1,0,0).applyQuaternion(e.surfaceQuaternion);this.surfaceUp.set(0,1,0).applyQuaternion(e.surfaceQuaternion);
      this.dummy.position.addScaledVector(this.surfaceRight,element.offset[0]*offsetScale).addScaledVector(this.surfaceUp,localY);
      this.dummy.quaternion.copy(e.surfaceQuaternion);
      if((e.recipe?.receiptRichMaterial||e.recipe?.receiptLattice)&&e.recipe?.receiptRelief){
        // Local embossed petal folds: use the actual observed surface basis,
        // never the viewing direction, and retain the same receipt center.
        // Opposite small tilts and a minute surface-normal relief make a
        // thin facet visible at glancing angles without a billboard or a
        // second contact. No extra geometry, event lifetime or pool use.
        const petal=e.recipe.receiptLattice==="petal";
        const lift=Math.min(petal?1.12:.65,Math.max(0,e.recipe.receiptRelief));
        const progress=Math.max(0,Math.min(1,t));
        const side=ordinal%2===0?-1:1,fold=lift*Math.sin(Math.PI*Math.min(1,progress+.16))*side;
        this.surfaceNormal.set(0,0,1).applyQuaternion(e.surfaceQuaternion);
        this.dummy.position.addScaledVector(this.surfaceNormal,Math.abs(fold)*(petal?.054:.028)*e.scale);
        // Central lattice petal curls about its own horizontal rib; the
        // side petals fold around the surface upright in opposite directions.
        this.foldAxis.set(petal&&ordinal===1?1:0,petal&&ordinal===1?0:1,0);
        this.dummy.quaternion.multiply(this.turn.setFromAxisAngle(this.foldAxis,fold));
      }
    }else if(e.facing!==undefined){const yaw=Math.PI/2-e.facing;
      this.dummy.position.x+=Math.cos(yaw)*element.offset[0]*offsetScale;
      this.dummy.position.z-=Math.sin(yaw)*element.offset[0]*offsetScale;
      this.dummy.position.y+=localY;
      this.dummy.rotation.set(0,yaw,0);
    }else{
      this.dummy.position.addScaledVector(this.right,element.offset[0]*offsetScale).addScaledVector(this.up,localY);
      this.dummy.quaternion.copy(camera.quaternion);
    }
    this.dummy.quaternion.multiply(this.turn.setFromAxisAngle(this.axis,element.rotation+local[4]!));
    const bloom=1+.09*t;this.dummy.scale.set(element.scale[0]*e.scale*bloom*local[0]!,element.scale[1]*e.scale*bloom*local[1]!,1);
    this.dummy.updateMatrix();b.mesh.setMatrixAt(i,this.dummy.matrix);
    const style=e.recipe?.receiptMaterial,baseMaterial=style==="facet"?1:style==="glass"?2:style==="wet"?3:style==="hologram"?4:0;
    const material=e.recipe?.receiptMicrograin&&baseMaterial?baseMaterial+(e.recipe.receiptLattice==="petal"?12:e.recipe.receiptLattice==="grain"?16:e.recipe.receiptRichMaterial?8:4):baseMaterial;
    const alpha=element.opacity*(e.receiptFinish==="soft"?.80:e.receiptFinish==="wet"?.95:1)*(choreography?local[5]!:(material?Math.min(1,.85+t*8)*(1-t)*(1-t):Math.min(1,.35+t*10)*(1-t)*(1-t)));
    b.params.setXYZW(i,element.start,element.span,element.width+material,alpha);
    const color=PALETTE[element.palette];
    // Existing rendered art class only; do not pretend to sample an exact
    // real-world material, apply physics or alter a native event outcome.
    if(e.receiptFinish==="soft")b.tint.setXYZ(i,.64*color.r+.36*.58,.64*color.g+.36*.50,.64*color.b+.36*.40);
    else if(e.receiptFinish==="wet")b.tint.setXYZ(i,.82*color.r+.18*.48,.82*color.g+.18*.67,.82*color.b+.18*.75);
    else b.tint.setXYZ(i,color.r,color.g,color.b);
  }
  step(dt:number,camera:THREE.Camera):void {
    if(this.count===0)return;
    this.right.setFromMatrixColumn(camera.matrixWorld,0);this.up.setFromMatrixColumn(camera.matrixWorld,1);
    const elapsed=Math.max(0,Number.isFinite(dt)?dt:0);
    for(const b of this.batches.values())b.mesh.count=0;
    for(const e of this.pool){if(!e.alive||!e.recipe)continue;e.age+=elapsed;if(e.age<0)continue;if(e.age>=e.life){this.elementCount-=e.recipe.elements.length;e.alive=false;e.recipe=null;this.count--;continue;}for(let i=0;i<e.recipe.elements.length;i++)this.paint(e.recipe.elements[i]!,e,e.age/e.life,camera,i,e.recipe.elements.length);}
    for(const {mesh,params,tint} of this.batches.values()){
      mesh.visible=mesh.count>0;if(!mesh.count)continue;
      for(const a of [mesh.instanceMatrix,params,tint]){a.clearUpdateRanges();a.addUpdateRange(0,mesh.count*a.itemSize);a.needsUpdate=true;}
    }
  }
  reset():void {this.count=this.elementCount=0;for(const e of this.pool){e.alive=false;e.recipe=null;}for(const {mesh} of this.batches.values()){mesh.count=0;mesh.visible=false;}}
  dispose():void {this.reset();for(const {mesh} of this.batches.values()){mesh.removeFromParent();mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();mesh.dispose();}this.batches.clear();}
}
