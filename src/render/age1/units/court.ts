import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { dataTexture } from "./bake";
import type { Sample } from "./skin";

/** Share the joint palette across the tactical and portrait meshes.
 * Reserve a vertex-animation column only for a ground probe on either
 * boot, the regional clasp or one of the tiny formation silhouettes.
 * The original vertex order is unchanged on both sides of a zoom cut.
 */
export function courtBindings(geo:THREE.BufferGeometry, ids:readonly number[], samples:readonly Sample[]) {
  const rig=new Uint8Array(4*ids.length);
  const lookup=geo.getAttribute("vertexIndex");
  const compact:Sample[]=[];
  for(let i=0;i<ids.length;i++){
    const sample=samples[ids[i]!]!;
    const {part,index}=sample;
    const g=part.geometry;
    lookup.setXY(i,0,0);
    const flex=g.getAttribute("_flex")?.getX(index)??0;
    rig[i*4+3]=128+Math.round(127*flex);
    if(part instanceof THREE.SkinnedMesh) {
      const joints=g.getAttribute("skinIndex");
      const weights=g.getAttribute("skinWeight");
      rig[i*4]=1+joints.getX(index);
      rig[i*4+1]=1+joints.getY(index);
      rig[i*4+2]=Math.round(255*weights.getY(index));
      // Ground the lower sole over the complete stride, including turns.
      if(g.getAttribute("position").getY(index)>.16)continue;
    } else if(part instanceof THREE.Mesh && (part.name==="Portrait" || part.name==="Weapon")) {
      rig[i*4]=rig[i*4+1]=part.name==="Portrait"?20:21;
      continue;
    }
    lookup.setXY(i,compact.length,compact.length);
    compact.push(sample);
  }
  geo.setAttribute("regalia",new THREE.BufferAttribute(rig,4));
  return compact;
}

export interface Drape {
  time:number;
  direction:number;
  turn:number;
  lift:number;
}

/** Keep the mantle moving through transitions. Decay on the render clock,
 * independent of locomotion keys, so stopping never delays the next order.
 * The fractional part carries the lift. Negative fractions of the decoded
 * lift also suppress wind as a fallen figure comes to rest. */
export function drapeKey(pose:Drape, elapsed:number, facing:number, moving:boolean) {
  const dt=elapsed-pose.time;
  if(dt>0) {
    const change=facing-pose.direction;
    const yaw=dt<.35?Math.atan2(Math.sin(change),Math.cos(change)):0;
    pose.turn=THREE.MathUtils.clamp(pose.turn*Math.exp(-dt*6.6)+yaw*.65,-1,1);
    pose.lift+=((moving?1:0)-pose.lift)*(1-Math.exp(-dt*(moving?8:4.9)));
    pose.direction=facing;
    pose.time=elapsed;
  }
  return packDrape(pose,1);
}

export function packDrape(pose:Drape|undefined, weight:number) {
  return Math.round(64*(pose?.turn??0)*weight)+.1+.4*weight*(1+(pose?.lift??0));
}

/**
 * The king's inspection mesh is mostly rigid metalwork and portrait detail.
 * Baking a second texture column for every sculpted vertex would make this
 * one character larger than a squad. Instead, store the 19 existing joints
 * and two local sockets in three RGBA16F texels per transform, per pose.
 * Sampling at the same fractional row as the tactical figure interpolates
 * the same affine transforms. No AnimationMixer runs during gameplay.
 */
export function courtPalette(body:THREE.SkinnedMesh, head:THREE.Object3D, hand:THREE.Object3D, rows:number) {
  const {bones,boneInverses}=body.skeleton;
  const nodes=[...bones,head,hand];
  const width=3*nodes.length;
  const values=new Uint16Array(rows*width*4);
  const texture=dataTexture(values,width,rows,THREE.HalfFloatType);
  texture.magFilter=texture.minFilter=THREE.LinearFilter;
  const transform=new THREE.Matrix4();
  const half=THREE.DataUtils.toHalfFloat;
  return {
    texture,
    bake(row:number,scale:number,ground:number) {
      let i=row*width*4;
      for(let b=0;b<nodes.length;b++){
        transform.copy(nodes[b]!.matrixWorld);
        if(b<bones.length) transform.multiply(boneInverses[b]!);
        const e=transform.elements;
        for(let axis=0;axis<3;axis++){
          values[i++]=half(e[axis]!*scale);
          values[i++]=half(e[4+axis]!*scale);
          values[i++]=half(e[8+axis]!*scale);
          values[i++]=half(e[12+axis]!*scale-(axis===1?ground:0));
        }
      }
    },
  };
}

const url=import.meta.env.BASE_URL+"assets/age1/units/hearth_scorpion_court.glb?v=9";

/**
 * Retain the old vertex prefix. The projected shadow can still borrow the
 * tiny moving formation silhouette, and the same eight-triangle regional
 * pin remains fastened to the original chest joint. Only the near buffers
 * grow. The three tactical cuts and crowd outlines never bind this data.
 */
export async function courtSculpt(original:THREE.BufferGeometry) {
  const {scene}=await new GLTFLoader().loadAsync(url);
  const mesh=scene.getObjectByName("Court");
  if(!(mesh instanceof THREE.Mesh))throw Error("Missing royal detail");
  const sculpt:THREE.BufferGeometry=mesh.geometry;
  const first=original.getAttribute("position").count;
  const length=sculpt.getAttribute("position").count;
  const result=new THREE.BufferGeometry();
  if(!sculpt.index || !original.index || first+length>65535)throw Error("Invalid royal detail layout");
  for(const [key,from] of Object.entries(original.attributes)) {
    const n=from.itemSize;
    const data=new (from.array.constructor as {new(length:number):THREE.TypedArray})((first+length)*n);
    data.set(from.array);
    if(key!=="vertexIndex") {
      const attr=key==="regalia"?"_regalia":key==="teamMask"?"_dye":key==="surface"?"_surface":key;
      const extra=sculpt.getAttribute(attr);
      if(!extra || extra.count!==length || extra.itemSize!==n)throw Error("Invalid royal "+attr);
      if(extra instanceof THREE.BufferAttribute && extra.normalized===from.normalized && extra.array.constructor===data.constructor){
        data.set(extra.array,first*n);
      } else {
        // glTF stores the painted albedo as normalized bytes. The existing
        // game stream is linear float RGB. Honour interleaved GLB strides.
        const out=new THREE.BufferAttribute(data,n,from.normalized);
        for(let i=0;i<length;i++)for(let k=0;k<n;k++)out.setComponent(first+i,k,extra.getComponent(i,k));
      }
    }
    result.setAttribute(key,new THREE.BufferAttribute(data,n,from.normalized));
  }
  const ink=original.getAttribute("teamMask");
  const pin=original.index.array.filter(k=>ink.getX(k)>1.5);
  const indices=new Uint16Array(sculpt.index.count+pin.length);
  for(let i=0;i<sculpt.index.count;i++)indices[i]=first+sculpt.index.getX(i);
  indices.set(pin,sculpt.index.count);
  result.setIndex(new THREE.BufferAttribute(indices,1));
  const near=atob(mesh.userData.nearIndices);
  if(!near.length || near.length%6)throw Error("Invalid royal near cut");
  const small=new Uint16Array(near.length/2+pin.length);
  for(let i=0;i<near.length;i+=2) {
    const k=near.charCodeAt(i)|(near.charCodeAt(i+1)<<8);
    if(k>=length)throw Error("Invalid royal near index");
    small[i/2]=first+k;
  }
  small.set(pin,near.length/2);
  result.userData.near=small;
  sculpt.dispose();
  for(const material of [mesh.material].flat())material.dispose();
  return result;
}

export interface CourtCuts { full:THREE.BufferAttribute; near:THREE.BufferAttribute }

/** Reuse all instance attributes, including the currently blended pose. */
export function installCourt(mesh:THREE.InstancedMesh, detail:THREE.BufferGeometry) {
  const g=mesh.geometry;
  g.dispose();
  for(const [key,attr] of Object.entries(detail.attributes)){
    g.setAttribute(key,new THREE.BufferAttribute(attr.array,attr.itemSize,attr.normalized));
  }
  const index=new THREE.BufferAttribute(detail.index!.array,1);
  g.setIndex(index);
  return {full:index,near:new THREE.BufferAttribute(detail.userData.near as Uint16Array,1)};
}
