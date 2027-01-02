import { BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedMesh, ShaderMaterial } from "three";
import { SCALE } from "../../sim/math/fixed";
import type { SnapshotBuilding, SnapshotEntity } from "../types";
import type { ParticlePool } from "./particles";
import type { BuildingDebris } from "./debris";
import type { DisplayArrivalReceipt } from "./displayContact";

export const enum Flight { Arrow, Bolt, Stone, Rocket, Ember, Pulse, Plasma, Swarm, Titan }

interface Path {
  kind:Flight;
  tick:number;
  source:number;
  target:number;
  owner:number;
  type:number;
  x:number; y:number; z:number;
  dx:number; dy:number; dz:number;
  arc:number;
  span:number;
  size:number;
  seed:number;
  bend:number;
  trail:number;
  anchorX:number;
  anchorZ:number;
  /** Optional already-confirmed receiver art. No game state or target order. */
  receipt:DisplayArrivalReceipt|undefined;
  receiptHp:number;
  receiptHpMax:number;
}

function blank():Path {
  return {kind:0,tick:0,source:0,target:0,owner:0,type:0,x:0,y:0,z:0,dx:0,dy:0,dz:0,arc:0,span:0,
    size:1,seed:0,bend:0,trail:0,anchorX:0,anchorZ:0,receipt:undefined,receiptHp:0,receiptHpMax:0};
}

// The same seven cross-sections form a feathered shaft, a facet-cut
// cobble, a tapered game rocket or a luminous spindle. One small mesh,
// one material and one draw, even in a mixed historical/future battle.
function spindle():BufferGeometry {
  const data:number[]=[], indices:number[]=[];
  const sides=6;
  for(let i=0;i<7;i++){
    for(let s=0;s<sides;s++){
      const a=s*2*Math.PI/sides;
      data.push(Math.cos(a),Math.sin(a),i);
      if(i===0) continue;
      const v=i*sides+s, w=i*sides+(s+1)%sides;
      indices.push(v-sides,w-sides,v,w-sides,w,v);
    }
  }
  const g=new BufferGeometry();
  g.setAttribute("position",new Float32BufferAttribute(data,3));
  g.setIndex(indices);
  return g;
}

const vertexShader=/* glsl */`
varying vec3 vPoint;
varying vec3 vTint;
varying float vGlow;
void main() {
  float kind=instanceMatrix[0].w;
  float scale=instanceMatrix[1].w;
  float roll=instanceMatrix[2].w;
  float i=position.z;
  float along=i/6.;
  float radius;
  vec2 xy=position.xy;
  float extent;
  // Preserve close inspection size and normalize fine detail when the
  // isometric lens gets wide enough to reduce it to subpixel coverage.
  // This is geometry shading only: the existing centre and timing stay
  // untouched, and the same fixed-size batch contains the same objects.
  float wide=smoothstep(28.,69.,2./max(.001,abs(projectionMatrix[0][0])));
  vGlow=0.;
  if(kind<1.5) {
    // Two thin vanes, a warm shaft and a cool, glinting head.
    along=i<.5?0.:i<1.5?.035:i<2.5?.21:i<3.5?.24:i<4.5?.78:i<5.5?.81:1.;
    extent=kind<.5?.81:.59;
    radius=i<.5||i>5.5?0.:i<2.5?.061:i>4.5?.069:.025;
    if(i<2.5) xy.x*=.38;
    radius*=1.+.58*wide;
    // Keep the shaded shaft earthy, with a warmer daylight edge at distance.
    vTint=i<2.5?vec3(.91,.72,.46):i<4.5?mix(vec3(.28,.127,.039),vec3(.44,.26,.12),wide):vec3(.61,.68,.76);
  } else if(kind<2.5) {
    // Stagger the rings so the turning stone has uneven facets.
    vec2 q=xy;
    if(mod(i,2.)>.5)xy=vec2(.866*q.x-.50*q.y,.50*q.x+.866*q.y);
    radius=.219*sin(along*3.14159)*(.964+.077*xy.x-.046*xy.y);
    extent=.412*(1.+.12*wide);
    radius*=1.+.12*wide;
    vTint=mix(vec3(.335,.286,.23),vec3(.42,.38,.32),wide)*(1.+xy.y*.24);
  } else if(kind<3.5) {
    along=i<.5?0.:i<1.5?.12:i<2.5?.2:i<3.5?.29:i<4.5?.67:i<5.5?.82:1.;
    extent=.64;
    radius=i<.5||i>5.5?0.:i<1.5?.062:i<2.5?.109:i<4.5?.077:.061;
    vTint=i<1.5?vec3(2.9,1.29,.28):i<2.5?vec3(.16,.135,.11):i<4.5?vec3(.61,.58,.49):vec3(.69,.145,.046);
    vGlow=i<1.5?1.:0.;
  } else if (kind>7.5) {
    // The Titan's emitter carries a broad, spinning aquamarine collar.
    // Its dark rim and narrow leading tip stay distinct from plasma.
    along=i<.5?0.:i<1.5?.31:i<2.5?.42:i<3.5?.49:i<4.5?.55:i<5.5?.72:1.;
    extent=.82;
    radius=i<.5||i>5.5?0.:i<1.5?.095:i<2.5?.227:i<3.5?.203:i<4.5?.107:.083;
    if(i>1.5 && i<3.5)xy.y*=.81;
    vTint=i<1.5?vec3(.014,.26,.46):i<2.5?vec3(.034,1.58,1.33):
          i<3.5?vec3(.004,.135,.208):i<4.5?vec3(.01,.88,1.34):vec3(.66,1.75,2.41);
    vGlow=1.;
  } else {
    radius=sin(along*3.14159)*(kind<4.5?.112:kind<5.5?.096:kind<6.5?.223:.069);
    extent=kind<4.5?.31:kind<5.5?.62:kind<6.5?.49:.30;
    vTint=kind<4.5?vec3(2.65,1.55,.42):kind<5.5?vec3(.184,1.68,2.57):
          kind<6.5?mix(vec3(.395,.057,1.26),vec3(1.7,.72,2.4),along):vec3(.36,2.03,1.37);
    vGlow=1.;
  }
  float s=sin(roll), c=cos(roll);
  vec3 local=vec3(mat2(c,s,-s,c)*xy*radius,(along-.5)*extent);
  vec3 pos=mat3(instanceMatrix)*local*scale+instanceMatrix[3].xyz;
  vPoint=pos;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
}
`;
const fragmentShader=/* glsl */`
varying vec3 vPoint;
varying vec3 vTint;
varying float vGlow;
void main(){
  vec3 n=normalize(cross(dFdx(vPoint),dFdy(vPoint)));
  float light=.41+.86*max(dot(n,vec3(-.44,.79,.425)),0.);
  gl_FragColor=vec4(mix(vTint*light,vTint+.075*abs(n.y),vGlow),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** A short moving exposure of a contact already resolved by the game.
 * Never tracks a future position or publishes a second hit. The contact
 * health change, sound and native outcome are immediate. Opted historical
 * surviving contacts may attach a purely decorative receiver receipt to the
 * already-existing visual arrival. Terminal events stay immediate. */
export class FlightBatch {
  readonly mesh:InstancedMesh<BufferGeometry,ShaderMaterial>;
  private readonly pool:Path[];
  active=0;
  launched=0;

  constructor(private readonly particles:ParticlePool, private readonly debris:BuildingDebris,
              private readonly low:boolean, group?:Group) {
    const limit=low?48:112;
    this.pool=Array.from({length:limit},blank);
    this.mesh=new InstancedMesh(spindle(),new ShaderMaterial({vertexShader,fragmentShader}),limit);
    this.mesh.name="Contact flights";
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled=false;
    this.mesh.visible=false;
    this.mesh.count=0;
    group?.add(this.mesh);
  }

  launch(kind:Flight, tick:number, source:number, handle:number, target:SnapshotEntity|SnapshotBuilding,
    x:number,y:number,z:number,X:number,Y:number,Z:number,seed:number,count=1,size=1,receipt?:DisplayArrivalReceipt):boolean {
    if(this.active+count>this.pool.length)return false;
    const dx=X-x,dz=Z-z,distance=Math.sqrt(dx*dx+dz*dz);
    if(distance<.36 && Math.abs(y-Y)<.68)return false;
    const arc=kind===Flight.Stone?Math.min(3.13,.45+distance*.23):
      kind===Flight.Arrow?Math.min(.99,.13+distance*.09):
      kind===Flight.Bolt?Math.min(.48,.1+distance*.047):
      kind===Flight.Rocket?Math.min(1.18,.17+.084*distance):
      kind===Flight.Plasma?Math.min(1.53,.16+.11*distance):kind===Flight.Titan?.295:.09;
    const ticks=kind===Flight.Stone?Math.min(8,3.8+distance*.39):
      kind===Flight.Arrow?Math.min(5,2.1+distance*.39):
      kind===Flight.Rocket||kind===Flight.Plasma?Math.min(6,2.4+distance*.32):
      kind===Flight.Titan?Math.min(4.6,2.13+distance*.29):
      kind===Flight.Bolt?Math.min(3.4,1.62+distance*.215):Math.min(3,1.27+distance*.21);
    for(let i=0;i<count;i++){
      const p=this.pool[this.active++]!;
      const lane=i-.5*(count-1);
      p.kind=kind; p.tick=tick; p.source=source; p.target=handle;
      p.owner=target.owner; p.type=target.typeIndex;
      p.anchorX="tileX" in target?target.tileX:target.posX;
      p.anchorZ="tileY" in target?target.tileY:target.posY;
      const offset=kind===Flight.Rocket && distance>0 ? lane*.276/distance : 0;
      p.x=x+dz*offset; p.y=y; p.z=z-dx*offset;
      p.dx=X-p.x; p.dy=Y-y; p.dz=Z-p.z;
      p.seed=seed+i*97; p.arc=arc*(1+lane*.19);
      p.span=ticks+lane*.38; p.bend=-lane*.17; p.trail=0; p.size=size;
      // At most one receiver depiction for this native paired event.
      p.receipt=i===0?receipt:undefined;p.receiptHp=target.hp;p.receiptHpMax=target.hpMax;
    }
    this.launched+=count;
    return true;
  }

  private retire(i:number):void {
    const gone=this.pool[i]!,receipt=gone.receipt;
    gone.receipt=undefined;receipt?.discard();
    this.pool[i]=this.pool[--this.active]!;
    this.pool[this.active]=gone;
  }

  observe(units:ReadonlyMap<number,SnapshotEntity>, buildings:ReadonlyMap<number,SnapshotBuilding>,
      removed?:ReadonlySet<number>,destroyed?:ReadonlySet<number>):void {
    for(let i=this.active-1;i>=0;i--){
      const p=this.pool[i]!;
      const t=p.target<0?buildings.get(~p.target):units.get(p.target);
      if(!t || t.owner!==p.owner || t.typeIndex!==p.type ||
        ("tileX" in t ? t.tileX!==p.anchorX || t.tileY!==p.anchorZ :
         Math.abs(t.posX-p.anchorX)>SCALE || Math.abs(t.posY-p.anchorZ)>SCALE)){
        this.retire(i);continue;
      }
      if(p.receipt){
        // The illustration has a fixed old endpoint. If recipient continuity
        // cannot be established, discard only the optional receiver receipt.
        // This does not retarget, change or remove the existing visual flight.
        // No generation handle exists in legacy snapshots; unexpected HP gain
        // is conservatively rejected (including a genuine intervening heal).
        if((p.target<0?destroyed?.has(~p.target):removed?.has(p.target)) ||
           t.hpMax!==p.receiptHpMax || t.hp>p.receiptHp ||
           ("posX" in t&&Math.hypot(t.posX-p.anchorX,t.posY-p.anchorZ)>SCALE*.35)){
          const receipt=p.receipt;p.receipt=undefined;receipt.discard();
        }else p.receiptHp=t.hp;
      }
    }
  }

  step(frame:number):void {
    const mesh=this.mesh, matrix=mesh.instanceMatrix.array;
    let count=0;
    for(let i=this.active-1;i>=0;i--){
      const p=this.pool[i]!;
      // The first interpolation interval still belongs to the lifting arm
      // or the nocked shaft. At its end the confirmed pose is at .9 and
      // the shaft has left the bow. Start there, keeping the original
      // end time. A slow frame may already be partway through the arc.
      const handoff=p.kind<=Flight.Stone ? 1 : 0;
      const age=frame-p.tick+1-handoff;
      if(age<0)continue;
      const t=age/(p.span-handoff);
      if(t>=1){
        // Existing display-arrival moment. Native outcome is already final;
        // optional receiver art is consumed once and never creates another
        // event. Skip stale jumps or an illustration that was never drawn.
        const receipt=p.receipt;p.receipt=undefined;
        if(receipt){if(t<1.55&&p.trail>0)receipt.arrive();else receipt.discard();}
        if(p.kind===Flight.Stone && t<1.55 && p.trail>0){
          const distance=Math.sqrt(p.dx*p.dx+p.dz*p.dz)||1;
          this.debris.chips(p.x+p.dx,p.y+p.dy,p.z+p.dz,-p.dx/distance,-p.dz/distance,this.low?3:6,p.seed,"stone");
        }
        this.retire(i);
        continue;
      }
      if(handoff && p.trail===0){
        if(t<.37){
          const norm=Math.sqrt(p.dx*p.dx+p.dz*p.dz)||1;
          const stone=p.kind===Flight.Stone;
          this.particles.scatter(stone?"powder":"fleck",p.x,p.y,p.z,p.dx/norm,p.dz/norm,1,p.seed,stone?.65:.46);
        }
        // A repeated zero-progress draw must not repeat the release.
        p.trail=Number.EPSILON;
      }
      const k=4*t*(1-t), bend=p.bend*k;
      const planar=Math.sqrt(p.dx*p.dx+p.dz*p.dz);
      const nx=planar>.001?p.dx/planar:1,nz=planar>.001?p.dz/planar:0;
      const x=p.x+t*p.dx-nz*bend, y=p.y+t*p.dy+k*p.arc, z=p.z+t*p.dz+nx*bend;
      const slope=p.dy+4*p.arc*(1-2*t);
      const len=Math.sqrt(planar*planar+slope*slope)||1;
      const up=slope/len, run=planar/len;
      const o=count++*16;
      matrix[o]=nz;matrix[o+1]=0;matrix[o+2]=-nx;matrix[o+3]=p.kind;
      matrix[o+4]=-nx*up;matrix[o+5]=run;matrix[o+6]=-nz*up;matrix[o+7]=p.size;
      matrix[o+8]=nx*run;matrix[o+9]=up;matrix[o+10]=nz*run;
      matrix[o+11]=p.kind===Flight.Stone?5.7*t+p.seed%7:p.kind===Flight.Titan?3.89*t:.5;
      matrix[o+12]=x;matrix[o+13]=y;matrix[o+14]=z;matrix[o+15]=1;
      // Emit short adjoining trail sections at fixed fractions of this
      // exposure, irrespective of the number of browser paints per tick.
      if(t>=p.trail+.123 || t>.92 && p.trail<.92){
        const a=p.trail,h=4*a*(1-a);
        if(this.particles.liveCount()<this.particles.capacity*.80 && p.kind>=Flight.Rocket){
          const rocket=p.kind===Flight.Rocket;
          this.particles.ribbon(rocket?"exhaust":p.kind===Flight.Plasma?"violet":p.kind===Flight.Ember?"streak":"pulse",
            p.x+p.dx*a-nz*h*p.bend,p.y+p.dy*a+h*p.arc,p.z+p.dz*a+nx*h*p.bend,
            x,y,z,rocket?1.12:p.kind===Flight.Plasma?1.29:p.kind===Flight.Titan?1.53:.67);
        }
        p.trail=t;
      }
    }
    mesh.count=count;mesh.visible=count>0;
    if(count){
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0,count*16);
      mesh.instanceMatrix.needsUpdate=true;
    }
  }

  reset():void {
    for(let i=0;i<this.active;i++){
      const p=this.pool[i]!,receipt=p.receipt;p.receipt=undefined;receipt?.discard();
    }
    this.active=this.launched=this.mesh.count=0;
    this.mesh.visible=false;
  }

  dispose():void {
    this.reset();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
