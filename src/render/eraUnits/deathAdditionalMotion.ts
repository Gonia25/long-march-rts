import {TERMINAL_CONTACT_GROUND} from "../terminalContactGround";
import {machineDeathSurfaceRecipe} from "../deathMachineSurfaceRecipes";
import {machineDeathLightRecipe} from "../deathMachineLightRecipes";
import {MACHINE_DEATH_PROFILES} from "../deathMachineProfiles";
import {DEATH_GROUND_SETTLE} from "../deathGroundSettle";
import {ADDITIONAL_DEATH_PROFILES_D} from "../deathAdditionalProfilesD";
import {ADDITIONAL_DEATH_PROFILES_E} from "../deathAdditionalProfilesE";
import {ADDITIONAL_DEATH_PROFILES} from '../deathAdditionalProfiles';
import {ADDITIONAL_DEATH_PROFILES_B} from '../deathAdditionalProfilesB';
import {ADDITIONAL_DEATH_PROFILES_C} from '../deathAdditionalProfilesC';
import * as THREE from 'three';
export const DEATH_PROGRAMS={...ADDITIONAL_DEATH_PROFILES,...ADDITIONAL_DEATH_PROFILES_B,...ADDITIONAL_DEATH_PROFILES_C,...ADDITIONAL_DEATH_PROFILES_D,...ADDITIONAL_DEATH_PROFILES_E,...MACHINE_DEATH_PROFILES};
// One small immutable palette shared by all March colour/depth materials.
// A living vertex never enters the texture-sampling branch. Up to 3 local
// presentation channels, each 2 exact mesh tags, retain the actual rig.
export const DEATH_TABLE_WIDTH=14, DEATH_TABLE_HEIGHT=162;
export const DEATH_TABLE_BYTES=DEATH_TABLE_WIDTH*DEATH_TABLE_HEIGHT*4*4;
export function packDeathTable():Float32Array {
 const packed=new Float32Array(DEATH_TABLE_BYTES/4);
 const write=(code:number,col:number,v:readonly number[])=>packed.set(v,4*(code*DEATH_TABLE_WIDTH+col));
 for(const [id,row] of Object.entries(DEATH_PROGRAMS)){
  const [roll,pitch,drop,pivot]=row.body,[forward,lower,bias]=row.knee;
  if(row.code<3||row.code>=DEATH_TABLE_HEIGHT||row.local.length>3)throw new Error('Unsupported authored death profile');
  write(row.code,0,[row.kind,roll,pitch,drop]);write(row.code,1,[pivot,forward,lower,bias]);
  write(row.code,2,[...row.release,...row.fold]);write(row.code,3,[...row.settle,row.rebound,row.local.length]);
  row.local.forEach((c,i)=>{
   if(c.tags.length>2)throw new Error('Too many linked death tags');
   const mode=(c as {mode?:string}).mode;
   write(row.code,4+i,[c.tags[0]??999,c.tags[1]??999,mode==="front"?1:mode==="pivot"?2:mode==="cloth"?3:mode==="petalFold"?4:0,0]);
   write(row.code,7+i,[c.amount,c.side,...c.window]);
  });
  const correction=DEATH_GROUND_SETTLE[id]??[0,0,0];
  const mirrored=TERMINAL_CONTACT_GROUND[id];if(mirrored){write(row.code,12,mirrored[0]);write(row.code,13,mirrored[1]);}
  for(let lod=0;lod<3;lod++)packed[4*(row.code*DEATH_TABLE_WIDTH+4+lod)+3]=correction[lod]!;
  const light=machineDeathLightRecipe(id),surface=machineDeathSurfaceRecipe(id),cue=light??surface;
  if(cue){write(row.code,10,[cue.tags[0]??999,cue.tags[1]??999,...cue.window]);write(row.code,11,[surface?-cue.floor:cue.floor,cue.pulse,cue.settle,cue.stagger]);}
 }
 return packed;
}
export function createDeathTable():THREE.DataTexture {
 const tex=new THREE.DataTexture(packDeathTable(),DEATH_TABLE_WIDTH,DEATH_TABLE_HEIGHT,THREE.RGBAFormat,THREE.FloatType);
 tex.minFilter=tex.magFilter=THREE.NearestFilter;tex.generateMipmaps=false;tex.flipY=false;tex.needsUpdate=true;return tex;
}
export const DEATH_TABLE_HELPERS=/* glsl */`
uniform sampler2D uDeathTable;
vec4 deathProgram(float code,float col){return texture2D(uDeathTable,vec2((col+.5)/${DEATH_TABLE_WIDTH}.,(code+.5)/${DEATH_TABLE_HEIGHT}.));}
// Multiplier for existing authored emissive ornament contribution only.
float confirmedMachineFinish(float state,float tag,bool reflective){
  if(state>=0.)return 1.;
  float raw=mod(-1.-state,4096.);
  float code=floor(raw/16.);
  if(code<111. || code>=${DEATH_TABLE_HEIGHT}.)return 1.;
  vec4 light=deathProgram(code,10.);
  if(light.w<=light.z || (tag!=light.x && tag!=light.y))return 1.;
  vec4 cue=deathProgram(code,11.);
  if(reflective!=(cue.x<0.))return 1.;
  float floorLight=abs(cue.x);
  float phase=clamp(mod(raw,2.)+(tag==light.y?cue.w:0.),0.,1.);
  float dim=mix(1.,floorLight,smoothstep(light.z,light.w,phase));
  float pulse=sin(3.14159265*smoothstep(light.z,cue.z,phase))*cue.y*(1.-smoothstep(light.w,cue.z,phase));
  return clamp(dim+pulse,floorLight,1.);
}
`;
/** Constant-size vertex branch for every authored profile, with explicit
 * channels only. The table cannot carry any native gameplay state. */
export const ADDITIONAL_DEATH_MOTION=/* glsl */`
if(deathCode>=3. && deathCode<${DEATH_TABLE_HEIGHT}. && deathProgram(deathCode,0.).x==kind){
    vec4 body=deathProgram(deathCode,0.);
    vec4 knee=deathProgram(deathCode,1.);
    vec4 windows=deathProgram(deathCode,2.);
    vec4 rest=deathProgram(deathCode,3.);
    float release=smoothstep(windows.x,windows.y,progress);
    float fold=smoothstep(windows.z,windows.w,progress);
    float settle=smoothstep(rest.x,rest.y,progress);
    float recoil=rest.z*sin(3.14159265*settle)*(1.-settle);
    if(kind<=2.){
      float limb=1.-smoothstep(.20,.80,position.y);
      transformed.z+=knee.y*limb*release;
      transformed.x+=knee.w*limb*release;
      transformed.y-=knee.z*smoothstep(.18,.95,position.y)*release;
    }
    for(int channel=0;channel<3;channel++){
      if(float(channel)>=rest.w)break;
      vec4 tags=deathProgram(deathCode,4.+float(channel));
      if(tag!=tags.x && tag!=tags.y)continue;
      vec4 localPose=deathProgram(deathCode,7.+float(channel));
      if(localPose.y!=0. && sign(position.x)!=localPose.y)continue;
      float amount=localPose.x*smoothstep(localPose.z,localPose.w,progress);
      if(tags.z==4.) {
        // Exactly two large existing decorative deck rosettes on the
        // carrier share packed XZ centres. The separate tray is excluded.
        // This terminal-only local fold does not create or release an actor.
        if(deathCode==142. && tag==-124.) {
          float lag=travel.y<-.3?.13:0.;
          float close=smoothstep(localPose.z+lag,localPose.w+lag,progress);
          vec2 leaf=position.xz-travel;
          float radial=cos(localPose.x*close);
          transformed.xz+=leaf*(radial-1.);
          transformed.y+=length(leaf)*.29*sin(3.14159265*close);
          posedNormal.xz/=max(.4,radial);
        }
      } else if(tags.z==1.) {
        mat2 slack=marchTurn(amount);
        transformed.xy+=slack*travel-travel;
        posedNormal.xy=slack*posedNormal.xy;
      } else if(tags.z==3. || (tags.z==0. && tag<0.)) {
        transformed.xyz+=vec3(.16*amount*travel.x,-.4*amount*abs(travel.y),.24*amount*travel.x);
      } else {
        mat2 slack=marchTurn(amount);
        transformed.yz+=slack*travel-travel;
        posedNormal.yz=slack*posedNormal.yz;
      }
    }
    vec3 displaced=transformed;
    displaced.y-=knee.x;
    // The same authored balance release and attached component program
    // precede the terminal body direction. Only a genuinely observed,
    // unambiguous fitted display contact can select the opposite axis.
    vec4 mirrorRoll=deathProgram(deathCode,12.);
    vec4 mirrorPitch=deathProgram(deathCode,13.);
    bool rollFlip=mirrorRoll.w>0. && ((terminalSide==1.&&body.y<0.)||(terminalSide==2.&&body.y>0.));
    bool pitchFlip=mirrorPitch.w>0. && ((terminalSide==3.&&body.z>0.)||(terminalSide==4.&&body.z<0.));
    float rollSign=rollFlip?-1.:1.,pitchSign=pitchFlip?-1.:1.;
    mat2 roll=marchTurn(rollSign*(body.y*fold+recoil));
    mat2 pitch=marchTurn(pitchSign*(body.z*(.28*release+.72*fold)-.45*recoil));
    displaced.xy=roll*displaced.xy;
    displaced.yz=pitch*displaced.yz;
    posedNormal.xy=roll*posedNormal.xy;
    posedNormal.yz=pitch*posedNormal.yz;
    displaced.y+=knee.x-body.w*fold;
    float support=deathProgram(deathCode,4.+deathLod).w;
    vec4 alternative=rollFlip?mirrorRoll:mirrorPitch;
    if(rollFlip||pitchFlip)support=deathLod<.5?alternative.x:deathLod<1.5?alternative.y:alternative.z;
    displaced.y+=support*smoothstep(.35,.77,progress);
    transformed=displaced;
  }`;
