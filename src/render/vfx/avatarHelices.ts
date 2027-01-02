import * as THREE from "three";
import { avatarConductorPalmLocal, AVATAR_SHOULDER_X, AVATAR_SHOULDER_Y, AVATAR_SHOULDER_Z } from "../eraUnits/avatarRhythm";
import { EntityFlag } from "../../sim/worldState";
import { MARCH_LIFT } from "../eraUnits/motion";

/** A purely decorative two-color living ribbon on the rendered Avatar.
 * It uses the actual local pose and displayed root only; no targets, events,
 * gameplay state, extra hits or information beyond the visible model. */
const UP=new THREE.Vector3(0,1,0);
const COLORS=[new THREE.Color(0xff3564),new THREE.Color(0xa765ff)] as const;
const smooth=(a:number,b:number,x:number)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
export const AVATAR_HELIX_NAME="Avatar · Living Dual Helix";
export const AVATAR_HELIX_ACTOR_LIMIT=7;
export const AVATAR_HELIX_LOW_LIMIT=3;
export function visibleAvatarHelix(isAvatar:boolean,flags:number,hp:number,inView:boolean):boolean {
  return isAvatar&&inView&&hp>0&&!!(flags&EntityFlag.Alive)&&!(flags&(EntityFlag.Stealthed|EntityFlag.Garrisoned|EntityFlag.HomeResident));
}
export interface AvatarHelixPose {
  seconds:number; x:number; z:number; facing:number;
  packedDrive:number; bank:number; gesture:number; state:number;
  left:number; right:number;
}

/** Match the same visible hover model lean, pitch and bob. These are
 * render-only joint poses copied from the authored Avatar animation rig. */
function hoverPoint(v:THREE.Vector3,p:AvatarHelixPose,phase:number,drive:number):void {
  const swell=Math.sin(p.seconds*2.1+phase),bank=.38*p.bank+.016*swell;
  const prep=Math.max(0,-p.gesture),action=Math.max(0,p.gesture);
  const pitch=.056*drive+.036*prep-.046*action+.02*swell,hit=p.state%2;
  v.y+=.058*swell-.081*hit-.91;
  const bx=Math.cos(bank)*v.x-Math.sin(bank)*v.y,by=Math.sin(bank)*v.x+Math.cos(bank)*v.y;
  const py=Math.cos(pitch)*by-Math.sin(pitch)*v.z,pz=Math.sin(pitch)*by+Math.cos(pitch)*v.z;
  const yaw=Math.PI/2-p.facing,c=Math.cos(yaw),s=Math.sin(yaw);
  v.set(p.x+c*bx+s*pz,py+.91+MARCH_LIFT,p.z-s*bx+c*pz);
}

/** One gracefully tapering, continuously twisting 3D ribbon. The same thin
 * geometry serves both colors; unlike a solid glowing ring, it leaves the
 * actual articulated forearm and glove fully readable. */
function geometry():THREE.BufferGeometry {
  const length=36,sections=4,positions:number[]=[],indices:number[]=[];
  for(let i=0;i<=length;i++)for(let j=0;j<sections;j++)positions.push(i/length,j/sections*Math.PI*2,0);
  for(let i=0;i<length;i++)for(let j=0;j<sections;j++){
    const a=i*sections+j,b=i*sections+(j+1)%sections,c=(i+1)*sections+j,d=(i+1)*sections+(j+1)%sections;
    indices.push(a,b,c,b,d,c);
  }
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);return g;
}

export class AvatarHelices {
  private mesh:THREE.InstancedMesh|undefined;
  private style:THREE.InstancedBufferAttribute|undefined;
  private readonly start=new THREE.Vector3();
  private readonly end=new THREE.Vector3();
  private readonly axis=new THREE.Vector3();
  private readonly dummy=new THREE.Object3D();
  private count=0;
  private limit=AVATAR_HELIX_ACTOR_LIMIT;
  constructor(private readonly scene:THREE.Scene|THREE.Group){}
  get drawnArms():number{return this.count;}
  private allocate():THREE.InstancedMesh {
    if(this.mesh)return this.mesh;
    const g=geometry();this.style=new THREE.InstancedBufferAttribute(new Float32Array(2*AVATAR_HELIX_ACTOR_LIMIT*4),4).setUsage(THREE.DynamicDrawUsage);g.setAttribute("ribbonStyle",this.style);
    const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,toneMapped:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,vertexShader:`
      attribute vec4 ribbonStyle;
      varying vec3 vTint; varying float vAlpha; varying float vEdge;
      void main(){
        float t=position.x,phi=position.y;
        float unravel=ribbonStyle.z;
        // During the handoff the helix literally straightens, narrows and
        // pulls toward the moving palm. It reforms on that same arm.
        float turn=ribbonStyle.x+ribbonStyle.y*6.2831853*t*mix(1.13,.14,unravel);
        float taper=pow(max(0.,sin(3.14159265*t)),.61);
        float radius=mix(.135,.021,unravel)*(.87+.16*sin(3.14159265*t));
        float width=(.007+.026*taper)*(1.-.53*unravel);
        vec3 local=vec3(cos(turn)*(radius+width*cos(phi)),mix(t,.68+.32*t,unravel)+width*.52*sin(phi),sin(turn)*(radius+width*cos(phi)));
        vTint=instanceColor;vAlpha=ribbonStyle.w*(.14+.86*taper);vEdge=abs(cos(phi));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(local,1.);
      }`,fragmentShader:`
      varying vec3 vTint; varying float vAlpha; varying float vEdge;
      void main(){
        gl_FragColor=vec4(mix(vTint,vec3(1.),.18*vEdge),vAlpha*(.52+.48*vEdge));
        #include <colorspace_fragment>
      }`});
    const mesh=new THREE.InstancedMesh(g,material,2*AVATAR_HELIX_ACTOR_LIMIT);mesh.name=AVATAR_HELIX_NAME;mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.setColorAt(0,COLORS[0]);mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(mesh);this.mesh=mesh;return mesh;
  }
  /** Begin once for the real draw list. Non-Avatar frames never allocate
   * new geometry, buffers, material or a draw call. */
  begin(low:boolean):void{this.count=0;this.limit=low?AVATAR_HELIX_LOW_LIMIT:AVATAR_HELIX_ACTOR_LIMIT;}
  add(p:AvatarHelixPose):void {
    if(this.count>=this.limit*2||p.state<0||![p.seconds,p.x,p.z,p.facing,p.packedDrive,p.bank,p.gesture,p.state,p.left,p.right].every(Number.isFinite))return;
    const packed=p.packedDrive%2048,phase=Math.floor(packed/2),drive=packed-2*phase;
    for(const side of [1,-1] as const){
      const own=side>0?p.left:p.right,other=side>0?p.right:p.left;
      const climax=smooth(.08,.84,own);
      const palm=avatarConductorPalmLocal(side,p.seconds,phase,own,other,drive);
      this.end.set(...palm);
      this.start.set(side*AVATAR_SHOULDER_X,AVATAR_SHOULDER_Y,AVATAR_SHOULDER_Z);
      this.start.lerp(this.end,.37);
      // A slight wrist extension lets the luminous ending run to the hand.
      this.end.addScaledVector(this.axis.subVectors(this.end,this.start),.10);
      hoverPoint(this.start,p,phase,drive);hoverPoint(this.end,p,phase,drive);
      this.axis.subVectors(this.end,this.start);const extent=this.axis.length();if(extent<.03)continue;
      const mesh=this.allocate(),i=this.count++;
      this.dummy.position.copy(this.start);this.dummy.quaternion.setFromUnitVectors(UP,this.axis.normalize());this.dummy.scale.set(1,extent,1);this.dummy.updateMatrix();
      mesh.setMatrixAt(i,this.dummy.matrix);mesh.setColorAt(i,COLORS[side>0?0:1]);
      this.style!.setXYZW(i,p.seconds*side*3.4+phase*.14,side,climax,.81-.70*climax);
    }
  }
  flush():void{
    const mesh=this.mesh;if(!mesh)return;
    mesh.count=this.count;mesh.visible=this.count>0;
    if(!this.count)return;
    mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,16*this.count);mesh.instanceMatrix.needsUpdate=true;
    mesh.instanceColor!.clearUpdateRanges();mesh.instanceColor!.addUpdateRange(0,3*this.count);mesh.instanceColor!.needsUpdate=true;
    this.style!.clearUpdateRanges();this.style!.addUpdateRange(0,4*this.count);this.style!.needsUpdate=true;
  }
  reset():void{this.count=0;this.flush();}
  dispose():void{this.reset();if(this.mesh){this.mesh.removeFromParent();this.mesh.geometry.dispose();(this.mesh.material as THREE.Material).dispose();this.mesh.dispose();this.mesh=undefined;this.style=undefined;}}
}
