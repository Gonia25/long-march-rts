import * as THREE from "three";
import { SCALE } from "../../sim/math/fixed";
import { EntityFlag } from "../../sim/worldState";
import { ANIM_BIT_MOVING } from "../../sim/world/siteDisplay";
import type { SnapshotEntity, SnapshotBuilding, RenderSnapshot } from "../types";
import { AVATAR_BEAT_TICKS, AVATAR_FINISH_TICK, avatarPalmLocal, sampleAvatarRhythm } from "../eraUnits/avatarRhythm";
import { MARCH_LIFT } from "../eraUnits/motion";
import { observedSignatureContinuity } from "../signatures/observedSignals";

/** Fantasy artwork for a single already-completed native visible contact.
 * Six alternating echoes illustrate one event. They never enter simulation,
 * produce a hit, select a target, or carry a target's later position. */
export const AVATAR_CREST_TICKS = AVATAR_BEAT_TICKS;
const END=AVATAR_FINISH_TICK+1;
type Body=SnapshotEntity|SnapshotBuilding;
type Point={x:number;y:number;z:number};
interface Echo {
  active:boolean;tick:number;source:SnapshotEntity;target:Body;targetIsBuilding:boolean;gone:boolean;at:Point;
}
const hidden=EntityFlag.Stealthed|EntityFlag.Garrisoned|EntityFlag.HomeResident;
const clear=(row:SnapshotEntity|undefined):row is SnapshotEntity=>
  !!row&&!!(row.flags&EntityFlag.Alive)&&!(row.flags&hidden)&&row.hp>0;
const finitePoint=(v:Point)=>[v.x,v.y,v.z].every(Number.isFinite);
const sameTarget=(a:Body,b:Body):boolean=>a.slot===b.slot&&a.owner===b.owner&&a.typeIndex===b.typeIndex
  &&a.hpMax===b.hpMax&&((("tileX"in a)&&("tileX"in b))||(("posX"in a)&&("posX"in b)));
const colors=[
  new THREE.Color(0xff315f),new THREE.Color(0xb36dff),new THREE.Color(0xffe6f4),new THREE.Color(0xf3e7ff),
];
const up=new THREE.Vector3(0,1,0);
const palmWeights=new Float32Array(4);
const ease=(t:number)=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const sameFacing=(a:number,b:number)=>Math.abs(Math.atan2(Math.sin((a-b)/SCALE),Math.cos((a-b)/SCALE)))<.9;

/** Native visible source only; reject discontinuity of identity and unknown
 * old geometry. DirectContacts already checks receiver HP and ownership. */
export function avatarContactSource(old:Body|undefined,current:Body,tick:number):current is SnapshotEntity {
  return !!old&&"posX" in old&&"posX" in current&&observedSignatureContinuity(old,current,tick-1,tick)&&
    (current.animBits===undefined||!(current.animBits&ANIM_BIT_MOVING));
}

/** The local hand envelope of the existing fitted Avatar art. This is purely
 * a renderer location; it doesn't drive the native action. Side color and
 * left/right labels follow the model's positive/negative local X. */
export function avatarEchoHand(source:SnapshotEntity,side:number,age:number):Point {
  sampleAvatarRhythm(age,0,palmWeights);
  const handed=side&1?1:0;
  const [x,y,z]=avatarPalmLocal(handed===0?1:-1,palmWeights[handed]!);
  const a=Math.PI/2-source.facing/SCALE,c=Math.cos(a),s=Math.sin(a);
  return {x:source.posX/SCALE+c*x+s*z,y:y+MARCH_LIFT,z:source.posY/SCALE-s*x+c*z};
}

/** Bounded, lazily allocated, true volumetric 3-D ornament batch. Instances
 * are small ellipsoidal light strokes; the mesh uses depth testing and never
 * draws through opaque terrain or models. All positions are fixed to the one
 * observed contact, not a homing effect. */
export class AvatarEchoEffects {
  private readonly pool:Echo[]=[];
  private mesh:THREE.InstancedMesh|undefined;
  private alpha:THREE.InstancedBufferAttribute|undefined;
  private shape:THREE.InstancedBufferAttribute|undefined;
  private readonly dummy=new THREE.Object3D();
  private readonly delta=new THREE.Vector3();
  private readonly pts=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
  private tick=-1;
  readonly capacity:number;
  readonly instanceCapacity:number;
  completed=0; admitted=0;
  // Counter exposed for native presentation tests; not gameplay state.
  get activeCount(){return this.pool.reduce((n,e)=>n+(e.active?1:0),0);}
  hasSource(slot:number):boolean{return this.pool.some(e=>e.active&&e.source.slot===slot);}
  constructor(private readonly group:THREE.Group|undefined,low:boolean){
    this.capacity=low?3:7;this.instanceCapacity=this.capacity*24;
  }
  private drawBatch():THREE.InstancedMesh {
    if(this.mesh)return this.mesh;
    const geo=new THREE.SphereGeometry(1,8,6);
    this.alpha=new THREE.InstancedBufferAttribute(new Float32Array(this.instanceCapacity),1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("echoAlpha",this.alpha);
    this.shape=new THREE.InstancedBufferAttribute(new Float32Array(this.instanceCapacity),1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("echoShape",this.shape);
    const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,toneMapped:false,
      blending:THREE.AdditiveBlending,uniforms:{},vertexShader:`
      attribute float echoAlpha;
      attribute float echoShape;
      varying vec3 vTint; varying float vAlpha; varying vec3 vNormalEye; varying vec2 vStroke;
      void main(){
        vTint=instanceColor;vAlpha=echoAlpha;
        vec3 local=position;
        float y=clamp(local.y,-1.,1.);
        // Unlike a rounded glow, a light stroke has a long tapered tail
        // and a short faceted tip. Both use the same bounded draw call.
        if(echoShape>.5){
          float original=sqrt(max(.0001,1.-y*y));
          float edge=y<.31?pow(clamp((y+1.)/1.31,0.,1.),1.56):pow(clamp((1.-y)/.69,0.,1.),.86);
          local.xz*=edge/original;
        }
        vStroke=vec2(echoShape,y);
        vNormalEye=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(local,1.0);
      }`,fragmentShader:`
      varying vec3 vTint;varying float vAlpha;varying vec3 vNormalEye; varying vec2 vStroke;
      void main(){
        float core=.35+.65*abs(normalize(vNormalEye).z);
        float tail=mix(1.,.26+.74*smoothstep(-.9,.45,vStroke.y),step(.5,vStroke.x));
        gl_FragColor=vec4(vTint, vAlpha*core*tail);
        #include <colorspace_fragment>
      }`});
    const mesh=new THREE.InstancedMesh(geo,mat,this.instanceCapacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.count=0;mesh.visible=false;
    mesh.frustumCulled=false;mesh.name="Avatar · Crimson/Violet Echoes & Twin-Weave Seal";
    // Initialize instanceColor before first shader compilation.
    mesh.setColorAt(0,colors[0]!);mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
    this.group?.add(mesh);this.mesh=mesh;return mesh;
  }
  /** This is called after the existing budget reservation and validated
   * native visible pair; duplicate sources in the same native tick cannot
   * acquire extra artwork. New confirmed event replaces previous source cue. */
  admit(tick:number,source:SnapshotEntity,target:Body,at:Point,gone:boolean):boolean {
    if(!Number.isSafeInteger(tick)||tick<0||!clear(source)||!finitePoint(at)||!Number.isFinite(source.facing)||!Number.isFinite(source.posX+source.posY))return false;
    const old=this.pool.find(e=>e.active&&e.source.slot===source.slot);
    if(old&&tick<=old.tick)return false;
    let e=old??this.pool.find(e=>!e.active);
    if(!e){if(this.pool.length>=this.capacity)return false;e={active:false,tick,source,target,at,gone,targetIsBuilding:"tileX" in target};this.pool.push(e);}
    Object.assign(e,{active:true,tick,source,target,at,gone,targetIsBuilding:"tileX" in target});
    this.admitted++;this.drawBatch();return true;
  }
  /** Consume only raw, already-filtered, native visible rows. If either
   * identity disappears, moves materially away, changes facing, or is
   * concealed, remove the remaining decoration. A known lethal contact can
   * finish at its already-observed point, never follow an unseen actor. */
  observe(snap:RenderSnapshot,actors:ReadonlyMap<number,SnapshotEntity>,sites:ReadonlyMap<number,SnapshotBuilding>):void {
    const tick=snap.tick;if(this.tick===tick)return;
    if(this.tick>=0&&(tick<=this.tick||tick-this.tick>4)){this.reset();}
    this.tick=tick;
    for(const e of this.pool){
      if(!e.active)continue;
      const source=actors.get(e.source.slot);
      if(!clear(source)||!sameTarget(e.source,source)||
        (source.animBits!==undefined&&!!(source.animBits&ANIM_BIT_MOVING))||
        Math.hypot(source.posX-e.source.posX,source.posY-e.source.posY)>.45*SCALE||
        !sameFacing(source.facing,e.source.facing)) {e.active=false;continue;}
      const t=e.targetIsBuilding?sites.get(e.target.slot):actors.get(e.target.slot);
      if(!t){
        if(!e.gone && !(e.targetIsBuilding?snap.destroyedBuildings?.has(e.target.slot):snap.confirmedDeaths?.has(e.target.slot)))e.active=false;
        else e.gone=true;
        continue;
      }
      if(e.gone||!sameTarget(t,e.target)||("posX" in t&&(!clear(t)||!("posX" in e.target)||Math.hypot(t.posX-e.target.posX,t.posY-e.target.posY)>.74*SCALE))||
        ("tileX" in t&&(!("tileX" in e.target)||t.tileX!==e.target.tileX||t.tileY!==e.target.tileY)))e.active=false;
    }
  }
  private oval(mesh:THREE.InstancedMesh,point:Point,color:number,opacity:number,width:number,length:number,dir?:Point,crystal=false):void{
    if(mesh.count>=this.instanceCapacity||opacity<=.008||!finitePoint(point))return;
    const i=mesh.count++,d=this.dummy;
    d.position.set(point.x,point.y,point.z);
    if(dir){this.delta.set(dir.x,dir.y,dir.z);if(this.delta.lengthSq()<.00001){d.quaternion.identity();}else d.quaternion.setFromUnitVectors(up,this.delta.normalize());}
    else d.quaternion.identity();
    d.scale.set(width,length,width);d.updateMatrix();mesh.setMatrixAt(i,d.matrix);mesh.setColorAt(i,colors[color]!);this.alpha!.setX(i,Math.min(1,opacity));this.shape!.setX(i,crystal?1:0);
  }
  private stroke(mesh:THREE.InstancedMesh,a:Point,b:Point,color:number,opacity:number,width:number):void{
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,len=Math.hypot(dx,dy,dz);
    if(len<.007)return;
    this.oval(mesh,{x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,z:(a.z+b.z)*.5},color,opacity,width,len*.55,{x:dx,y:dy,z:dz},true);
  }
  /** A continuous native display clock maintains the exact visual rhythm
   * at any graphics refresh rate. No timers, wall-clock scheduling or
   * additional game events. The sequence stops naturally at its own fade. */
  step(frame:number):void {
    const mesh=this.mesh;if(!mesh)return;
    mesh.count=0;
    for(const e of this.pool){
      if(!e.active)continue;
      const age=frame-e.tick;
      if(age>=END){e.active=false;this.completed++;continue;}
      if(!Number.isFinite(age)||age<0)continue;
      const at=e.at;
      for(let j=0;j<AVATAR_CREST_TICKS.length;j++){
        const d=age-AVATAR_CREST_TICKS[j]!,hue=j&1;
        // Tight local palm glint, not an additional contact.
        if(d>-.8&&d<1.05){
          const u=(d+.8)/1.85,f=Math.sin(Math.PI*u),a=avatarEchoHand(e.source,j,age);
          this.oval(mesh,a,hue,.65*f,.14+.055*f,.15+.055*f);
          this.oval(mesh,a,hue+2,.72*f,.055,.073);
        }
        // Short luminous streak across one already-observed cosmetic
        // contact. Its endpoints are the original hand envelope and
        // original visible contact; never follow simulation or world state.
        if(d>-.45&&d<1.65){
          const u=ease((d+.45)/2.1),a=avatarEchoHand(e.source,j,AVATAR_CREST_TICKS[j]!);
          const f=Math.sin(Math.PI*(d+.45)/2.1);
          const lerp=(p:number)=>({x:a.x+(at.x-a.x)*p,y:a.y+(at.y-a.y)*p,z:a.z+(at.z-a.z)*p});
          const h=lerp(u),t=lerp(Math.max(0,u-.29));
          // The colored luminous shard carries the visual identity;
          // a fine inner pearl filament is shorter and never overwhelms
          // the crimson or violet silhouette.
          this.stroke(mesh,t,h,hue,.94*f,.098+.028*f);
          this.stroke(mesh,lerp(Math.max(0,u-.18)),h,hue+2,.78*f,.022);
          if(u>.15)this.stroke(mesh,lerp(Math.max(0,u-.39)),t,hue,.36*f,.023);
        }
        // Six separate small visual bloom windows at the same native
        // observed contact. They are NOT six damage/release events.
        const b=d-.95;
        if(b>=0&&b<1.55){
          const u=b/1.55,f=Math.pow(1-u,2),r=.11+.22*ease(u);
          this.oval(mesh,at,hue,.66*f,r*.84,r*.79);
          this.oval(mesh,at,hue+2,.70*f,.067+.04*u,.085+.04*u);
          if(f>.16){
            const q=.11+.37*u,theta=j*1.72;
            for(let k=0;k<3;k++){
              const a=theta+k*Math.PI*2/3;
              this.stroke(mesh,at,{x:at.x+Math.cos(a)*q,y:at.y+q*(k===0?.85:.30),z:at.z+Math.sin(a)*q},k===0?hue+2:hue,.78*f,.033);
            }
          }
        }
      }
      // Twin-Weave Seal: the last alternating echoes meet as a tiny,
      // interlaced crimson/violet diamond in real world-space at the
      // confirmed contact. The two halves are on slightly opposed planes,
      // so the motif reads around camera yaw without a floor decal.
      if(age>=15.85){
        const u=(age-15.85)/(END-15.85),f=Math.sin(Math.PI*Math.min(1,u+.10)),r=.31*(.65+.35*ease(u));
        const dx=at.x-e.source.posX/SCALE,dz=at.z-e.source.posY/SCALE,dist=Math.hypot(dx,dz)||1;
        const sx=dz/dist,sz=-dx/dist;
        const put=(i:number,x:number,y:number,depth:number)=>this.pts[i]!.set(at.x+sx*x+dx/dist*depth,at.y+y,at.z+sz*x+dz/dist*depth);
        put(0,0,r,.028);put(1,r*.82,0,-.045);put(2,0,-r,.028);put(3,-r*.82,0,.045);
        // The last two hues briefly interlace. Reveal paired opposite
        // edges in a staggered sequence before the whole sigil dissolves.
        for(let i=0;i<4;i++){
          const a=this.pts[i]!,b=this.pts[(i+1)&3]!;
          const q=ease((u-(i&1)*.12)/.40);
          this.stroke(mesh,a,{x:a.x+(b.x-a.x)*q,y:a.y+(b.y-a.y)*q,z:a.z+(b.z-a.z)*q},i&1,.91*f,.022);
        }
        if(u>.22&&u<.72){
          const a=this.pts[1]!,b=this.pts[3]!,cross=Math.sin(Math.PI*(u-.22)/.50);
          this.stroke(mesh,a,{x:at.x,y:at.y,z:at.z},0,.46*cross,.012);
          this.stroke(mesh,b,{x:at.x,y:at.y,z:at.z},1,.46*cross,.012);
          this.oval(mesh,at,2,.56*cross,.027,.027);
        }
      }
    }
    mesh.visible=mesh.count>0;
    if(mesh.count){
      const size=mesh.count;
      mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,16*size);mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor!.clearUpdateRanges();mesh.instanceColor!.addUpdateRange(0,3*size);mesh.instanceColor!.needsUpdate=true;
      this.alpha!.clearUpdateRanges();this.alpha!.addUpdateRange(0,size);this.alpha!.needsUpdate=true;
      this.shape!.clearUpdateRanges();this.shape!.addUpdateRange(0,size);this.shape!.needsUpdate=true;
    }
  }
  reset():void{this.tick=-1;for(const e of this.pool)e.active=false;if(this.mesh){this.mesh.count=0;this.mesh.visible=false;}}
  dispose():void{this.reset();if(this.mesh){this.mesh.removeFromParent();this.mesh.geometry.dispose();(this.mesh.material as THREE.Material).dispose();this.mesh.dispose();this.mesh=undefined;this.alpha=undefined;this.shape=undefined;}}
}
