import {ADDITIONAL_BAKED_DEATH_PROFILES,ADDITIONAL_RAM_DEATH_PROFILE,type BakedDeathProfile} from "./additionalDeathBakeProfiles";
import * as THREE from 'three';
/** A second skinned clip for confirmed deaths only. Authored bind, rig,
 * linked equipment and original pose are retained; gravity is art direction,
 * not native collision or fabricated reasons for the loss. */
export function signatureDeathClip(source:THREE.AnimationClip,role:string):THREE.AnimationClip|undefined {
  if(role!=='clubman'&&role!=='trail_scout')return additionalBakedClip(source,role);
  const clip=source.clone();clip.name='confirmed_death_signature';
  const club=role==='clubman',q=new THREE.Quaternion(),offset=new THREE.Quaternion(),e=new THREE.Euler();
  const s=(a:number,b:number,t:number)=>THREE.MathUtils.smoothstep(t,a,b);
  for(const track of clip.tracks){
    const bone=track.name.split('.')[0],len=track.times.length;
    if(!track.name.endsWith('.quaternion')||len<2)continue;
    const first=track.times[0]!,span=track.times[len-1]!-first;if(span<=0)continue;
    for(let i=1;i<len;i++){
      const t=(track.times[i]!-first)/span,release=s(.04,.31,t),knee=s(.09,.38,t),roll=s(.27,.75,t),settle=s(.59,.87,t);
      const lag=Math.sin(Math.PI*s(.53,.95,t))*(1-settle*.35);
      e.set(0,0,0,'YXZ');
      if(bone==='Hips')e.set((club?.10:-.14)*roll,(club?.14:-.20)*roll,(club?.34:-.29)*roll);
      else if(bone==='Chest')e.set((club?.16:.23)*knee,(club?.12:-.17)*roll,(club?.15:-.14)*roll);
      else if(bone==='Head')e.set((club?.13:.30)*release,(club?-.13:.14)*roll,(club?.11:-.09)*settle);
      else if(bone==='ThighL')e.set((club?.47:.21)*knee*(1-.46*roll),0,.10*knee);
      else if(bone==='ShinL')e.set(-(club?.64:.29)*knee*(1-.30*roll),0,0);
      else if(bone==='ThighR')e.set((club?.12:.29)*s(.23,.48,t),0,-.08*knee);
      else if(bone==='ShinR')e.set(-(club?.20:.41)*s(.23,.48,t),0,0);
      else if(bone==='UpperArmR')e.set((club?.32:.19)*release,.07*roll,-(club?.24:.12)*release);
      else if(bone==='ForearmR')e.set((club?.23:.12)*release,0,.08*lag);
      else if(bone==='UpperArmL')e.set((club?.17:.11)*roll,0,(club?.22:.18)*s(.13,.41,t));
      else if(bone==='ForearmL')e.set(.12*roll,0,-.06*lag);
      else if(club&&bone==='WarClub')e.set(.16*release+.10*lag,0,.08*lag);
      else continue;
      q.fromArray(track.values,i*4).premultiply(offset.setFromEuler(e)).normalize().toArray(track.values,i*4);
    }
  }
  return clip;
}

/** Existing attached art channels only, independently authored easing. */
function additionalBakedClip(source:THREE.AnimationClip,role:string):THREE.AnimationClip|undefined {
  const ram=role===ADDITIONAL_RAM_DEATH_PROFILE.id;
  const profile:BakedDeathProfile|undefined=Object.hasOwn(ADDITIONAL_BAKED_DEATH_PROFILES,role)?ADDITIONAL_BAKED_DEATH_PROFILES[role as keyof typeof ADDITIONAL_BAKED_DEATH_PROFILES]:undefined;
  if(!ram&&!profile)return undefined;
  const clip=source.clone();clip.name='confirmed_death_signature';
  const q=new THREE.Quaternion(),offset=new THREE.Quaternion(),e=new THREE.Euler();
  for(const track of clip.tracks){
    const len=track.times.length;if(len<2)continue;
    const first=track.times[0]!,span=track.times[len-1]!-first;if(span<=0)continue;
    if(ram){
      const channel=ADDITIONAL_RAM_DEATH_PROFILE.channels.find(c=>c.track===track.name);if(!channel||track.getValueSize()!==1)continue;
      for(let i=1;i<len-1;i++){const t=(track.times[i]!-first)/span,weight=Math.sin(Math.PI*THREE.MathUtils.smoothstep(t,channel.window[0],channel.window[1]));track.values[i]!+=channel.offset*weight;}
    }else if(profile&&track.name.endsWith('.quaternion')){
      const channel=profile.bones.find(c=>c.bone===track.name.split('.')[0]);if(!channel)continue;
      for(let i=1;i<len;i++){
        const t=(track.times[i]!-first)/span,weight=THREE.MathUtils.smoothstep(t,channel.window[0],channel.window[1]),returnWave=(channel.rebound??0)*Math.sin(Math.PI*weight)*(1-weight);
        e.set(...channel.euler.map(a=>a*(weight+returnWave)) as [number,number,number],'YXZ');
        q.fromArray(track.values,i*4).premultiply(offset.setFromEuler(e)).normalize().toArray(track.values,i*4);
      }
    }
  }
  return clip;
}
