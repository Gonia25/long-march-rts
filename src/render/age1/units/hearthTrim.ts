import * as THREE from "three";
import type { Sample } from "./skin";

/**
 * Gentle counter-movements on the existing, local clip keys. These never
 * write a root, leg, hand socket, contact frame or duration. Shared glTF
 * accessors are copied before the first change to a track.
 */
export function dressBearing(clips:readonly THREE.AnimationClip[],role:string):void {
  const worker=role.startsWith("civilian"), scout=role==="trail_scout", elder=role==="hearth_shaman";
  const q=new THREE.Quaternion(), delta=new THREE.Quaternion(), euler=new THREE.Euler();
  for(const clip of clips){
    const idle=clip.name==="idle", walk=clip.name==="walk" || clip.name==="run";
    const heal=elder && clip.name==="heal", build=worker && clip.name==="build";
    if(!idle && !walk && !heal && !build)continue;
    for(const track of clip.tracks) {
      const head=track.name==="Head.quaternion", chest=track.name==="Chest.quaternion";
      const elbow=track.name==="ForearmL.quaternion", club=track.name==="WarClub.quaternion";
      const freeMantle=role==="hero_a1" && idle && elbow;
      if(!(idle && head || idle && chest || freeMantle || heal && head ||
          club && (idle || walk) || scout && walk && head || build && head))continue;
      if(track.times.length<2)continue;
      track.values=track.values.slice();
      for(let i=1;i<track.times.length-1;i++) {
        const t=i/(track.times.length-1), a=t*2*Math.PI;
        const breath=Math.sin(a), arc=Math.sin(t*Math.PI)**2;
        const glance=Math.sin(2*a)*arc;
        if(club) {
          euler.set(walk?.093*breath:.073*glance,idle?.227*arc:.066*breath,idle?-.112*arc:.033*breath);
        } else if(freeMantle) {
          euler.set(-.031*arc,.015*glance,-.02*arc);
        } else if(chest) {
          euler.set(.019*breath,(worker?.061:.027)*arc,(worker?.069:.022)*glance);
        } else if(heal || build) {
          euler.set((heal?.144:.067)*arc,build?.107*glance:0,.019*breath);
        } else if(idle) {
          euler.set(elder?.113*arc:.038*breath,(scout?.31:worker?.133:.092)*glance,.026*breath);
        } else {
          euler.set(-.037*arc,.042*glance,0);
        }
        q.fromArray(track.values,i*4).premultiply(delta.setFromEuler(euler)).normalize().toArray(track.values,i*4);
      }
    }
  }
}

const enum Detail { Train, Collar, Throw, Feather, Sash, Bead }
interface Weight { id:number; detail:Detail; influence:number; side:number }

/** Locate only moving details. Coordinates are those of the authored
 * inset tiles or the original named prop. Share both portrait cuts. */
export function trimWeights(samples:Sample[],variants:Map<number,number>,role?:string):Weight[]{
  const weights:Weight[]=[];
  if(!role || role.startsWith("civilian"))return weights;
  const king=role==="hero_a1", elder=role==="hearth_shaman";
  for(let id=0;id<samples.length;id++){
    const {part,index}=samples[id]!;
    if(!(part instanceof THREE.Mesh))continue;
    const g=part.geometry;
    const p=g.getAttribute("position"), x=p.getX(index), y=p.getY(index);
    let detail:Detail, influence:number;
    if(part.name==="CastStone"){
      detail=Detail.Throw;
      influence=1;
    } else if(part.name==="Portrait" && role==="trail_scout" && x<-.075 && y>.225) {
      detail=Detail.Feather;
      influence=Math.min(1,(y-.225)/.168);
    } else if(part.name==="Fitted"){
      const uv=g.getAttribute("uv");
      if(!uv)continue;
      const v=uv.getY(index)*1024;
      const mask=g.getAttribute("_dye")?.getX(index);
      if(mask===-.75) {
        detail=Detail.Train;
        influence=THREE.MathUtils.clamp((v-790)/144,0,1);
      } else if(mask===-.5) {
        detail=Detail.Bead;
        influence=1;
      } else if(uv.getX(index)*1024>780 && v<750) {
        if(king && v>=258 && v<500) {
          detail=Detail.Train;
          influence=THREE.MathUtils.clamp((v-262)/224,0,1);
        } else {
          detail=elder || king && v>=500 ? Detail.Collar : Detail.Sash;
          influence=THREE.MathUtils.clamp((v-(v>=500?518:v>=250?262:8))/224,0,1);
        }
      } else continue;
    } else continue;
    if(influence<.01)continue;
    weights.push({id,detail,influence,side:x});
    const alt=variants.get(id);
    if(alt!==undefined)weights.push({id:alt,detail,influence,side:x});
  }
  return weights;
}

/** Fold the movement directly into the same animation texture as the
 * surrounding skin. The staggered response is baked once, so a group
 * of workers or a row of slingers does not add a per-frame CPU job. */
export function bakeTrim(weights:Weight[],clip:string,phase:number,scale:number,
  pos:Uint16Array,heights:Float32Array,base:number):void {
  if(!weights.length || clip==="death" || phase<=0 || phase>=1)return;
  const a=phase*Math.PI*2;
  const slow=Math.sin(a), fast=Math.sin(2*a), swell=1-Math.cos(a);
  const walking=clip==="walk" || clip==="run";
  const force=walking?1.38:clip==="idle"?.71:1.04;
  const release=clip==="attack" || clip==="heal" || clip==="throw" ? Math.sin(a*.5)**4 : 0;
  const toss=clip==="idle" && phase>.28 && phase<.68 ? Math.sin((phase-.28)*Math.PI/.4)**2 : 0;
  for(const knot of weights){
    const {detail,id,side}=knot;
    const weight=knot.influence*scale*force;
    const roll=slow*.71+fast*.29+side*swell;
    let x=0,y=0,z=0;
    switch(detail) {
      case Detail.Train:
        x=.106*roll+.049*release;
        z=-.078*swell-.056*release;
        y=.032*swell;
        break;
      case Detail.Sash:
        x=.036*roll;
        y=.017*swell;
        z=.024*fast;
        break;
      case Detail.Collar:
        x=.008*roll;
        y=.009*slow;
        z=.011*swell;
        break;
      case Detail.Bead:
        x=.019*roll;
        y=.012*fast;
        z=.023*slow;
        break;
      case Detail.Feather:
        x=.054*roll;
        z=-.036*swell;
        break;
      case Detail.Throw:
        y=.158*toss;
        x=.047*toss*slow;
        break;
    }
    const i=base+id*4;
    pos[i]=THREE.DataUtils.toHalfFloat(THREE.DataUtils.fromHalfFloat(pos[i]!)+weight*x);
    heights[id]=heights[id]!+weight*y;
    pos[i+2]=THREE.DataUtils.toHalfFloat(THREE.DataUtils.fromHalfFloat(pos[i+2]!)+weight*z);
  }
}
