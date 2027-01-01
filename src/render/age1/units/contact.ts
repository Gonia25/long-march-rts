import * as THREE from "three";
import { TEAM_COLOR_COUNT, teamColorRgb } from "../../teamColors";
import { INITIAL_INSTANCES, instanceData, reserveInstance } from "./instanceBuffers";

const inks = Array.from({length: TEAM_COLOR_COUNT}, (_,owner) => teamColorRgb(owner));

// Local distance to each boot axis. Four-footed walkers use the widest
// two stances. Tripods and hovercraft keep their continuous footprint.
export const walkerStance:Readonly<Record<string,number>>={
  combat_walker:.34, stellar_siege_titan:.45, singularity_colossus:.48,
  swarm_titan:.43, siege_walker:.73, laser_aa_walker:.71, aa_mech:.25,
};

// One pair of triangles per actor supplies a contact shadow and a team ring.
// Sharing this pass avoids drawing every animated vertex into a second,
// unanimated shadow silhouette. Transparent outer edges survive zooming.
export class GroundContacts {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private tintChanged=false;
  private originChanged=false;
  private poseChanged=false;
  private previousCount=0;
  private origin: THREE.InstancedBufferAttribute;
  private tint: THREE.InstancedBufferAttribute;
  private pose: THREE.InstancedBufferAttribute;
  constructor(private readonly capacity: number) {
    const initial = Math.min(capacity, INITIAL_INSTANCES);
    const geo = new THREE.PlaneGeometry(2.84, 2.48);
    geo.rotateX(-Math.PI / 2).translate(.58,0,-.32);
    this.origin = instanceData(3, initial);
    geo.setAttribute("instanceOrigin", this.origin);
    this.pose = instanceData(4, initial);
    geo.setAttribute("instanceShadowPose", this.pose);
    this.tint = instanceData(3, initial);
    geo.setAttribute("instanceTeamColor", this.tint);
    const mat = new THREE.ShaderMaterial({
      vertexShader: `
        attribute vec3 instanceOrigin;
        attribute vec3 instanceTeamColor;
        attribute vec4 instanceShadowPose;
        varying vec3 vTeam;
        varying vec4 vPose;
        varying vec2 vPoint;
        void main(){
          vPose = instanceShadowPose;
          vec3 p = position;
          if(vPose.w>=0. && vPose.w<.5) {
            // A real shadow needs just the foot contact. Crop either
            // rectangle before rasterization, keeping room for the widest
            // stride and the penumbra at maximum camera distance.
            vec2 corner = p.xz - vec2(.58,-.32);
            p.xz = vPose.w>.15 ? corner*vec2(.50,.55) :
                   corner*vec2(.83,.74) + vec2(.45,-.19);
          }
          // Fit both mineral lobes. Include the west edge of the
          // ground ellipse and trim unused pixels on the sun side.
          if(vPose.w==-2.) p.xz=mix(vec2(-1.,-.94),vec2(1.37,.86),step(vec2(0.),p.xz));
          if(vPose.w>.5) {
            // A cart bed reaches .97/.79 tiles in either direction.
            // The old fixed sun offset clipped it when the long axis
            // pointed west or south. Include the cast capsule and its
            // soft edge only when the shadow map is off.
            vec2 lo=vec2(-1.27), hi=vec2(1.27);
            if(vPose.w>1.3 && vPose.z>.6) {
              // At oblique angles the four pads can extend beyond the
              // regular chassis. Fit their projected footprint and the
              // stationary contact, keeping the ring at the old centre.
              vec2 shift=vec2(viewMatrix[0].z,viewMatrix[2].z)*(.091/max(.4,viewMatrix[1].z));
              vec2 radius=.347+.796*abs(vPose.xy)+vPose.z*abs(vPose.yx);
              lo=min(vec2(-1.09),shift-radius);
              hi=max(vec2(1.09),shift+radius);
            } else if(vPose.w<1.15){
              vec2 sun=.41*vec2(1.18,-.606);
              vec2 reach=.709+.69*abs(vPose.xy);
              lo=min(lo,sun-reach);
              hi=max(hi,sun+reach);
            }
            p.xz=mix(lo,hi,step(vec2(0.),p.xz));
          }
          // The ring floats above the terrain to prevent z-fighting.
          // Keep the occlusion under the sole (or the running gear) at
          // low camera inclinations. A shadowed actor does not need
          // a stride component in this pass.
          if(vPose.w>.3 && vPose.w<.5) {
            vPose.z=(.105-vPose.z)/max(.4,viewMatrix[1].z);
            vec2 shift=vec2(.06,-.017)+vPose.z*vec2(viewMatrix[0].z,viewMatrix[2].z);
            p.xz+=clamp(shift,vec2(-.165),vec2(.165));
          }
          vPoint = p.xz;
          // Linear dyed pigment, with indigo held below the sky highlights.
          vTeam = instanceTeamColor*instanceTeamColor*vec3(.55,.52,.33);
          gl_Position = projectionMatrix * (modelViewMatrix * vec4(p+instanceOrigin,1.));
        }`,
      uniforms:{uShowTeam:{value:1},uFoot:{value:.036}},
      fragmentShader: `
        uniform float uShowTeam;
        uniform float uFoot;
        varying vec3 vTeam;
        varying vec4 vPose;
        varying vec2 vPoint;
        float capsule(vec2 p, vec2 a, vec2 b, float radius) {
          vec2 ba=b-a;
          float w=clamp(dot(p-a,ba)/max(.001,dot(ba,ba)),0.,1.);
          return length(p-a-ba*w)-radius;
        }
        void main(){
          vec2 forward=vPose.xy, side=vec2(-forward.y,forward.x);
          if(vPose.w< -2.5) {
            vec2 p = vPoint - vec2(.58,-.32);
            float d = capsule(p, -forward, forward, vPose.w < -3.5 ? .42 : .18);
            gl_FragColor = vec4(vec3(.005,.004,.003)+uFoot, .58 * vPose.z * (1.-smoothstep(-.06,.25,d)));
            #include <colorspace_fragment>
            return;
          }
          if(vPose.w< -1.5){
            float ground=length(vPoint*vec2(.94,1.1));
            float castDistance=length((vPoint-vec2(.38,-.16))*vec2(.96,1.22));
            gl_FragColor=vec4(vec3(.005,.004,.003)+uFoot,max(.70*(1.-smoothstep(.38,.93,ground)),.39*(1.-smoothstep(.58,.93,castDistance))));
            #include <colorspace_fragment>
            return;
          }
          if(vPose.w<-.5){
            float ground=length(vec2(dot(vPoint,forward)*1.02,dot(vPoint,side)*1.81));
            vec2 castPoint=vPoint-vec2(.55,-.28)*(1.-.77*vPose.z);
            float projected=length(vec2(dot(castPoint,forward)*1.12,dot(castPoint,side)*1.76));
            gl_FragColor=vec4(vec3(.005,.004,.003)+uFoot,max(.71*(1.-smoothstep(.03,.88,ground)),(vPose.w < -.8 ? .43 : 0.)*(1.-smoothstep(.41,.89,projected))));
            #include <colorspace_fragment>
            return;
          }
          bool ram=vPose.w>.5;
          float r=length(vPoint)/(ram?1.84:1.);
          float aa=max(.005,fwidth(r)*.56);
          float band=abs(r-.416);
          float ring=1.-smoothstep(.015,.015+aa,band);
          ring*=uShowTeam;
          bool grounded=fract(vPose.w)>.32;
          vec2 centre=vec2(.06,-.017);
          if(grounded && !ram) {
            centre+=vPose.z*vec2(viewMatrix[0].z,viewMatrix[2].z);
          }
          float d=length((vPoint-centre)*vec2(.92,1.14));
          float shade=.70*(1.-smoothstep(.03,ram?.94:.56,d));
          if(ram) {
            vec2 p=grounded?vPoint-centre:vPoint;
            vec2 bed=vec2(dot(p,forward)*.79,dot(p,side)*1.64);
            if(grounded && vPose.z!=0.) {
              // One soft pad under each boot, or four under a crawler.
              // The real animated silhouette supplies moving toe detail.
              // The stance and the team ring share one plane, .105
              // above ground. Project from the bottom of the boot to
              // that plane so the pad meets it at shallow view angles.
              float rise=vPose.z<0.?.037:.091;
              p=vPoint-vec2(viewMatrix[0].z,viewMatrix[2].z)*(rise/max(.4,viewMatrix[1].z));
              float lateral=dot(p,side);
              float along=dot(p,forward)-.111;
              if(vPose.z>.6) along=abs(along)-.512;
              else if(vPose.z>0.) along+=.079*sign(lateral);
              float across=abs(lateral)-abs(vPose.z);
              // A crawler has short pads. Longer sabatons need
              // contact at the front corners as well as the heel.
              float run=vPose.z<0.?.079:vPose.z>.6?.172:.376;
              float gap=length(vec2(max(0.,abs(along)-run),across));
              float edge=vPose.z<0.?.231:.346;
              shade=max(.37*shade,.78*(1.-smoothstep(.075,edge,gap)));
            } else {
              shade=max(shade, (grounded?.53:.68)*(1.-smoothstep(grounded?.37:.24,.97,length(bed))));
            }
          }
          // The projected silhouette follows the ground-plane component of the
          // sun. The lower legs respond to the same phase as the walk cycle.
          if(fract(vPose.w)<.15) {
            vec2 sun=vec2(1.18,-.606);
            float silhouette;
            if(ram) {
              silhouette=capsule(vPoint,.41*sun-forward*.69,.41*sun+forward*.69,.43);
            } else {
              vec2 stride=forward*vPose.z+side*.122;
              silhouette=min(capsule(vPoint,stride,.52*sun,.077),capsule(vPoint,-stride,.52*sun,.077));
              silhouette=min(silhouette,capsule(vPoint,.48*sun,.84*sun,.19));
              silhouette=min(silhouette,length(vPoint-sun)-.133);
              silhouette=min(silhouette,capsule(vPoint,.79*sun-side*.21,.79*sun+side*.21,.114));
            }
            float softness=.034+.073*min(1.,d)+aa;
            shade=max(shade,.48*(1.-smoothstep(-softness,softness,silhouette)));
          }
          float facing=dot(vPoint,vec2(-.89,.46))/(ram?1.84:1.);
          float glint=smoothstep(.11,.42,facing);
          vec3 team=vTeam*(.79+.33*glint) + vec3(.123,.083,.037)*glint*glint;
          float lip=(1.-smoothstep(.016,.031+aa,band))*uShowTeam;
          float bounce=grounded ? uFoot*(1.-(ram?.88:1.19)*shade*(1.-ring)) : uFoot;
          gl_FragColor = vec4(mix(vec3(.005,.004,.003), team, ring)+bounce, max(shade,.32*lip+.6*ring));
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, initial);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
  }
  private reserve(): boolean {
    if (this.mesh.count >= this.capacity) return false;
    if (this.mesh.count < this.tint.count) return true;
    if (!reserveInstance(this.mesh)) return false;
    this.origin = this.mesh.geometry.getAttribute("instanceOrigin") as THREE.InstancedBufferAttribute;
    this.tint = this.mesh.geometry.getAttribute("instanceTeamColor") as THREE.InstancedBufferAttribute;
    this.pose = this.mesh.geometry.getAttribute("instanceShadowPose") as THREE.InstancedBufferAttribute;
    return true;
  }
  // All contacts are translations. Keep Three's CPU transform for bounds
  // and sorting, but stream only the three varying components to WebGL.
  private place(i:number, x:number, y:number, z:number):void {
    // Three initializes each matrix to identity. reserveInstance grows
    // with zeroed rows, so initialize a newly used diagonal once.
    const m=this.mesh.instanceMatrix.array, k=i*16;
    if(!m[k+15])m[k]=m[k+5]=m[k+10]=m[k+15]=1;
    if(m[k+12]===Math.fround(x) && m[k+13]===Math.fround(y) && m[k+14]===Math.fround(z))return;
    m[k+12]=x; m[k+13]=y; m[k+14]=z;
    this.origin.setXYZ(i, x, y, z);
    this.originChanged=true;
  }
  private shape(i:number,x:number,y:number,stride:number,mode:number):void {
    const a=this.pose.array, j=4*i;
    if(a[j]===Math.fround(x) && a[j+1]===Math.fround(y) &&
      a[j+2]===Math.fround(stride) && a[j+3]===mode)return;
    this.pose.setXYZW(i,x,y,stride,mode);
    this.poseChanged=true;
  }
  add(x: number, z: number, owner: number, facing=0, stride=0, cart=false, animal=false, projected=false, fitted=false): void {
    this.addAligned(x,z,owner,Math.cos(facing),Math.sin(facing),stride,cart,animal,projected,fitted);
  }
  /** Later kits already have this exact body direction in the yaw matrix. */
  addAligned(x:number,z:number,owner:number,c:number,s:number,stride:number,cart:boolean,animal:boolean,projected:boolean,fitted=false,soleOffset?:number):void {
    const i = this.mesh.count;
    if (!this.reserve()) return;
    this.place(i, x, .105, z);
    const { r, g, b } = inks[owner] ?? teamColorRgb(owner);
    const k=i*3, a=this.tint.array;
    if(a[k]!==Math.fround(r) || a[k+1]!==Math.fround(g) || a[k+2]!==Math.fround(b)){
      this.tint.setXYZ(i,r,g,b);
      this.tintChanged=true;
    }
    // Fractional flag keeps both kinds of shadow in the same batch.
    // Footfalls already travel in the depth pass on shadowed actors.
    // Only an elongated contact needs the facing in that case.
    if(projected && !animal){
      // With a projected shadow the stride slot is free. A narrow
      // contact stores sole height, a broad one stores half-stance.
      const sole=cart?soleOffset??0:soleOffset===undefined?.006:.068;
      this.shape(i,cart?c:0,cart?s:0,fitted?sole:0,(cart?1:0)+(fitted?.375:.25));
    }
    else this.shape(i,c,s,stride,(animal?-1:cart?1:0)+(projected ? .25 : 0));
    this.mesh.count++;
  }
  // Remnants and mineral shadows have no owner. Clear reused actor
  // slots once, without resending the team colours of the whole crowd.
  private unowned(i:number):void {
    const a=this.tint.array, k=3*i;
    if(a[k] || a[k+1] || a[k+2]){
      this.tint.setXYZ(i,0,0,0);
      this.tintChanged=true;
    }
  }
  addFallen(x:number, z:number, facing:number, phase:number, fade:number, cart:boolean):void {
    if (!this.reserve()) return;
    const i = this.mesh.count++;
    const progress = THREE.MathUtils.smoothstep(phase, .06, .69);
    const length = cart ? .48 : .12 + .439 * progress;
    const center = cart ? 0 : .57 * progress;
    const c = Math.cos(facing), s = Math.sin(facing);
    this.place(i,x - center*c - .58,.095,z - center*s + .32);
    this.unowned(i);
    this.shape(i,c*length,s*length,fade,cart ? -4 : -3);
  }
  addOutcrop(x:number,z:number):void {
    const i=this.mesh.count;
    if (!this.reserve()) return;
    this.place(i,x,.095,z);
    this.unowned(i);
    this.shape(i,0,0,0,-2);
    this.mesh.count++;
  }
  flush(): void {
    if (!this.mesh.count) return;
    if(this.tintChanged){
      const end=Math.max(this.mesh.count*3,this.tint.updateRanges[0]?.count??0);
      this.tint.clearUpdateRanges();
      this.tint.addUpdateRange(0,end);
      this.tint.needsUpdate=true;
      this.tintChanged=false;
    }
    // The camera can redraw between snapshots. A smaller intervening
    // write may have superseded a longer one before WebGL consumed it.
    const grew=this.mesh.count>this.previousCount;
    if(this.originChanged || grew)this.upload(this.origin);
    if(this.poseChanged || grew)this.upload(this.pose);
    this.previousCount=this.mesh.count;
    this.originChanged=this.poseChanged=false;
  }
  private upload(attr:THREE.InstancedBufferAttribute):void {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,this.mesh.count*attr.itemSize);
    attr.needsUpdate=true;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
