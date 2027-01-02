import type {TerminalContactSide} from "./terminalContactSide";
import {machineDeathProfile} from "./deathMachineProfiles";
import {additionalDeathProfileD} from "./deathAdditionalProfilesD";
import {additionalDeathProfileE} from "./deathAdditionalProfilesE";
import {ADDITIONAL_BAKED_DEATH_PROFILES,ADDITIONAL_RAM_DEATH_PROFILE} from "./age1/units/additionalDeathBakeProfiles";
import {additionalDeathProfileC} from "./deathAdditionalProfilesC";
import {additionalDeathProfileB} from "./deathAdditionalProfilesB";
import {additionalDeathProfile} from "./deathAdditionalProfiles";
/** Renderer-only authored death cadence. Never infer a cause from appearance. */
export const DEATH_SIGNATURES = {
  clubman: {code:0,duration:1.55,turn:.24},
  trail_scout: {code:0,duration:1.26,turn:-.35},
  bastion_swordsman: {code:1,duration:1.65,turn:0},
  copper_war_cart: {code:2,duration:1.42,turn:0},
} as const;
export interface DeathSignature {readonly code:number;readonly duration:number;readonly turn:number;}
export function deathSignature(id:string|undefined):DeathSignature|undefined {
  return id && Object.prototype.hasOwnProperty.call(DEATH_SIGNATURES,id) ? DEATH_SIGNATURES[id as keyof typeof DEATH_SIGNATURES] : additionalDeathProfile(id)??additionalDeathProfileB(id)??additionalDeathProfileC(id)??additionalDeathProfileD(id)??additionalDeathProfileE(id)??machineDeathProfile(id)??bakedSignature(id);
}
function bakedSignature(id:string|undefined):DeathSignature|undefined {
 const p=id===ADDITIONAL_RAM_DEATH_PROFILE.id?ADDITIONAL_RAM_DEATH_PROFILE:id&&Object.hasOwn(ADDITIONAL_BAKED_DEATH_PROFILES,id)?ADDITIONAL_BAKED_DEATH_PROFILES[id as keyof typeof ADDITIONAL_BAKED_DEATH_PROFILES]:undefined;
 return p?{code:0,duration:p.duration,turn:p.turn}:undefined;
}
// Eight existing rig kinds occupy [0,16); the high band is only marked on
// a confirmed visible retained fall. No added instance attributes or draws.
export function deathMarchState(kind:number,phase:number,code:number,lod=0,side:TerminalContactSide=0):number {
  return -1-2*kind-Math.max(0,Math.min(1,phase))-16*code-(code>2?4096*lod+16384*side:0);
}
export function updateDeathLod(state:number,lod:number):number {
  const code=Math.floor(((-1-state)%4096)/16);return state<0&&code>2?-1-((-1-state)%4096)-4096*lod-16384*Math.floor((-1-state)/16384):state;
}
export function corpseVisible(fog:Uint8Array|undefined,width:number,x:number,z:number):boolean {
  const tx=Math.floor(x),tz=Math.floor(z);
  return !!fog&&width>0&&tx>=0&&tx<width&&tz>=0&&fog[tz*width+tx]===2;
}
