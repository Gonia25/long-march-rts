import * as THREE from "three";
import { ANIM_BIT_ATTACKING, ANIM_BIT_MOVING } from "../sim/world/siteDisplay";
import { NavalOrder } from "../sim/world/navalOrders";
import { ORDER_ATTACK, ORDER_ATTACK_MOVE } from "../sim/pathing/session";
import { SIM_TICK_HZ } from "../sim/world/clock";
import { MARCH_LIFT, MARCH_VERTEX } from "./eraUnits/motion";
import { SWATCH_BYTES, swatches } from "./eraUnits/surfaces";
import { sunFilter } from "./lighting/sunFilter";
import { STEALTH_ALPHA } from "./teamColors";
import type { SnapshotEntity } from "./types";

// The same directional shadows and linear daylight as the Hearth. Work out
// sky fill, edge light and owner dye at the vertices of the coloured rings.
// One small shared surface sample over the colour pass, no separate pose draw.
const vertexShader = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
attribute vec3 instanceTeamColor;
attribute vec4 instanceMarch;
#ifdef MARCH_PLANAR
attribute vec4 instancePlanar;
#endif
attribute vec3 marchMotion;
attribute float teamMask;
uniform float uMarchTime;
uniform vec3 uSunDir;
varying vec3 vSky;
varying vec3 vSun;
varying vec2 vDetail;
void main(){
  vDetail=uv;
  vec3 transformed = position;
  vec3 posedNormal = normal;
  ${MARCH_VERTEX}
  #ifdef MARCH_PLANAR
    vec4 t = instancePlanar;
    mat4 placement = mat4(vec4(t.x,0.,-t.y,0.),vec4(0.,1.,0.,0.),
                          vec4(t.y,0.,t.x,0.),vec4(t.z,${MARCH_LIFT},t.w,1.));
  #else
    mat4 placement = instanceMatrix;
  #endif
  vec4 worldPosition = modelMatrix * placement * vec4(transformed,1.);
  vec3 n = normalize(mat3(placement)*posedNormal);
  vec3 transformedNormal = mat3(viewMatrix)*n;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
  #include <shadowmap_vertex>
  vec3 viewDir = vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
  vec3 dye = instanceTeamColor * instanceTeamColor;
  vec3 paint = color * color;
  float value = dot(paint, vec3(.28,.56,.16));
  vec3 base = mix(paint, dye * (.27 + value*.61), teamMask*teamMask);
  float ao = .49 + .51*smoothstep(.01,.56,transformed.y);
  vec3 sky = mix(vec3(.23,.165,.119),vec3(.48,.55,.67),n.y*.5+.5);
  float rim = 1.-clamp(dot(n,viewDir),0.,1.);
  float spec = max(0.,dot(n,normalize(uSunDir+viewDir)));
  spec *= spec; spec *= spec; spec *= spec;
  float light = max(0.,.09+.91*dot(n,uSunDir));
  vSky = base*sky*ao + vec3(.018,.023,.033)*rim*rim;
  vSun = (base*light + (.023+value*.108)*spec*spec)*vec3(1.25,1.082,.834)*ao;
}
`;
const fragmentShader = /* glsl */ `
#include <common>
#include <packing>
uniform bool receiveShadow;
${sunFilter}
#include <shadowmask_pars_fragment>
uniform float uOpacity;
uniform float uShadowLift;
uniform sampler2D uSurface;
varying vec3 vSky;
varying vec3 vSun;
varying vec2 vDetail;
void main() {
  float shade = getShadowMask();
  float grain = texture2D(uSurface,vDetail).r;
  float value = .052 + 2.11 * grain * grain;
  gl_FragColor = vec4((vSky*(.78+.22*shade)+vSun*shade)*value+uShadowLift, uOpacity);
  #include <colorspace_fragment>
}
`;

// Opaque and concealed batches belong to the same renderer. Their first
// visible draw creates one sheet. In a Hearth-only match it never exists.
interface Livery {
  value: THREE.DataTexture | null;
  users: number;
}
const sheets = new WeakMap<THREE.ShaderMaterial,Livery>();

export function marchSheetBytes(material:THREE.ShaderMaterial):number {
  return material.uniforms.uSurface?.value ? SWATCH_BYTES : 0;
}

export function marchMaterial(hearth: THREE.ShaderMaterial, stealth: boolean, planar = false): THREE.ShaderMaterial {
  const sheet = sheets.get(hearth) ?? {value:null, users:0};
  sheet.users++;
  sheets.set(hearth,sheet);
  const material = new THREE.ShaderMaterial({
    defines: planar ? { MARCH_PLANAR: 1 } : {},
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      uMarchTime: {value: 0},
      uSurface: sheet,
      uSunDir: hearth.uniforms.uSunDir!,
      uShadowLift: hearth.uniforms.uShadowLift!,
      uOpacity: {value: stealth ? STEALTH_ALPHA : 1},
    },
    vertexShader, fragmentShader, lights: true, vertexColors: true,
    transparent: stealth, depthWrite: !stealth, toneMapped: false,
  });
  const ready=material.onBeforeRender;
  material.onBeforeRender=()=>{
    sheet.value ??= swatches();
    material.onBeforeRender=ready;
  };
  const release=()=>{
    material.removeEventListener("dispose",release);
    if (--sheet.users===0) {
      sheet.value?.dispose();
      sheet.value=null;
      sheets.delete(hearth);
    }
  };
  material.addEventListener("dispose",release);
  material.name = stealth ? "March · concealed" : "March · daylight";
  return material;
}

/** Yaw-only specialization of Three's Euler → quaternion → Matrix4.compose.
 * Keep the CPU matrix (bounds, picking, shadow pass). In the absence of a
 * depth pass, the colour shader needs just four of its original floats. */
export function writeMarchTransform(mesh: THREE.InstancedMesh, i:number, x:number, z:number, facing:number): void {
  const half = (Math.PI/2-facing)*.5;
  const s = Math.sin(half), c = Math.cos(half);
  const xx = 1 - s*(s+s), xz = c*(s+s);
  const a = mesh.instanceMatrix.array, k = 16*i;
  a[k] = xx;    a[k+1] = 0; a[k+2] = -xz; a[k+3] = 0;
  a[k+4] = 0;   a[k+5] = 1; a[k+6] = 0;   a[k+7] = 0;
  a[k+8] = xz;  a[k+9] = 0; a[k+10] = xx; a[k+11] = 0;
  a[k+12] = x;  a[k+13] = MARCH_LIFT; a[k+14] = z; a[k+15] = 1;
  mesh.geometry.getAttribute("instancePlanar")?.setXYZW(i,xx,xz,x,z);
}

interface Pose { type:number; owner:number; tick:number; cooldown:number; contact:number; period:number;hp:number;hpMax:number;hit:number;carry:number;work:number }
export type MarchActionStyle="legacy"|"melee"|"ranged"|"work"|"support";

/** Cooldown resets mark actual attacks, independently of the frame rate.
 * Forget units that left the view. Reappearing in fog never implies a hit. */
export class MarchPoses {
  // Native slots are bounded uint16 indices. Dense direct indexing avoids
  // hash-map lookup overhead on each observed tick and interpolated paint.
  private readonly live:(Pose|undefined)[]=[];
  private tick = -1;
  private priorTick=-1;

  begin(tick:number):void {
    if (tick === this.tick) return;
    if (tick < this.tick) {this.live.length=0;this.priorTick=-1;}
    else this.priorTick=this.tick;
    if (tick % SIM_TICK_HZ === 0) {
      for(let id=0;id<this.live.length;id++){const p=this.live[id];if(p&&p.tick<tick-SIM_TICK_HZ)this.live[id]=undefined;}
    }
    this.tick = tick;
  }

  /** Observe the authoritative filtered tick, including packets not painted.
   * A missing previous visible tick is not proof of contact after fog/rewind. */
  observe(input:SnapshotEntity):Pose {
    const {slot,typeIndex,owner,cooldownTicks=0,animBits=0}=input;
    let pose=this.live[slot];
    if(!pose||pose.type!==typeIndex||pose.owner!==owner||this.tick-pose.tick>4||pose.tick<this.priorTick){
      pose={type:typeIndex,owner,tick:this.tick,cooldown:cooldownTicks,contact:-100,period:0,hp:input.hp,hpMax:input.hpMax,hit:-100,carry:input.carryAmount??0,work:-100};
      this.live[slot]=pose;
    }else if(pose.tick!==this.tick){
      if(cooldownTicks>pose.cooldown&&(animBits&ANIM_BIT_ATTACKING)){
        pose.contact=this.tick;pose.period=cooldownTicks;
      }
      if(input.hpMax===pose.hpMax&&input.hp<pose.hp)pose.hit=this.tick;
      pose.hp=input.hp;pose.hpMax=input.hpMax;
      const carry=input.carryAmount??0;
      if(input.orderType===NavalOrder.Fishing && carry>pose.carry && !(animBits&ANIM_BIT_MOVING))pose.work=this.tick;
      pose.carry=carry;
      pose.cooldown=cooldownTicks;pose.tick=this.tick;
    }
    return pose;
  }

  write(input:SnapshotEntity, frame:number, attr:THREE.BufferAttribute, index:number,style:MarchActionStyle="legacy",flinch=false,supportPulse=0):number {
    const {slot,cooldownTicks=0,animBits=0}=input;
    const known=this.live[slot];
    const pose=known&&known.tick===this.tick&&known.type===input.typeIndex&&known.owner===input.owner?known:this.observe(input);
    const moving = (animBits & ANIM_BIT_MOVING) ? 1 : 0;
    const phase = ((Math.imul(slot+17,0x9e3779b1)>>>16)/65536) * 2*Math.PI;
    const elapsed=Math.max(0,frame-pose.contact);
    const recovery = Math.max(0, 1-elapsed/6);
    let action=recovery*recovery;
    if(style!=="legacy"){
      const duration=Math.max(3,Math.min(style==="melee"?11:8,pose.period*.7));
      const t=elapsed/duration;
      if(pose.period>0 && t<1){
        // Native contact is immediately readable, peak follows within 1–2
        // displayed ticks, then eased follow-through and recovery.
        const p=Math.max(0,(t-.15)/.85);
        action=t<.15?.82+.18*t/.15:1-p*p*(3-2*p);
      }else{
        const repeating=pose.period>0&&elapsed<=pose.period+1&&cooldownTicks>0&&cooldownTicks<=5&&
          !moving&&(input.orderType===ORDER_ATTACK||input.orderType===ORDER_ATTACK_MOVE);
        action=style==="melee"&&repeating?-.62*(1-cooldownTicks/6):0;
      }
    }
    // Evaluate the gait once. Feet, torso and contact shading use precisely
    // the same step. A negative phase flags breathing at rest.
    if(style==="work"&&!moving&&input.orderType===NavalOrder.Fishing&&frame-pose.work<14){
      action=Math.max(action,.32+.65*Math.sin(Math.PI*Math.min(1,Math.max(0,frame-pose.work)/14)));
    }
    if(style==="support"&&!moving)action=Math.max(action,supportPulse);
    const wave = Math.sin(frame/SIM_TICK_HZ*(moving ? 9.4 : 2.6)+phase);
    const hit=flinch?Math.max(0,1-Math.max(0,frame-pose.hit)/5):0;
    if(attr.itemSize>=4)attr.setXYZW(index,wave,moving?phase:-1-phase,action,hit*hit);
    else attr.setXYZ(index, wave, moving ? phase : -1-phase, action);
    return moving ? .18*wave : 0;
  }
}
