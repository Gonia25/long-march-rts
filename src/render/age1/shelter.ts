/** Direction-independent shelter for an instanced building. Sample a tiny
 * overhead height field once per kit. The byte travels with the timbers,
 * including when a hut leans or the sun's shadow map is off. */
import type { Box3, BufferGeometry, Frustum, InstancedMesh, Vector3 } from "three";
import type { LodTier } from "../types";
import { Age1AtlasTile as T } from "./atlas";

export function shelter(geometry:BufferGeometry, finish:Uint8Array):void {
  const bounds=geometry.boundingBox!;
  const pos=geometry.getAttribute("position").array;
  const faces=geometry.index!.array;
  const span=Math.max(bounds.max.x-bounds.min.x,bounds.max.z-bounds.min.z,.5);
  const size=32;
  const scale=(size-4)/span;
  const x0=bounds.min.x-1.5/scale, z0=bounds.min.z-1.5/scale;
  const roof=new Float32Array(size*size);
  const offsets=new Uint16Array(finish.length/2);
  for(let i=0;i<offsets.length;i++){
    const q=Math.round((pos[3*i]!-x0)*scale)+size*Math.round((pos[3*i+2]!-z0)*scale);
    offsets[i]=q;
    roof[q]=Math.max(roof[q]!,pos[3*i+1]!);
  }
  // Rasterize the large surfaces too. Vertex samples alone would leave
  // the centre of a plank, roof slope or awning apparently open to the sky.
  const detail:number[]=[];
  let end=0;
  for(let i=0;i<faces.length;i+=3){
    const a=faces[i]!, b=faces[i+1]!, c=faces[i+2]!;
    const x=pos[3*a]!, y=pos[3*a+1]!, z=pos[3*a+2]!;
    const u=pos[3*b]!-x, v=pos[3*b+1]!-y, w=pos[3*b+2]!-z;
    const p=pos[3*c]!-x, q=pos[3*c+1]!-y, r=pos[3*c+2]!-z;
    const det=u*r-w*p;
    if(Math.abs(det)*scale*scale>1){
      const ox=(x-x0)*scale, oz=(z-z0)*scale;
      const left=Math.ceil(ox+Math.min(0,u,p)*scale), top=Math.ceil(oz+Math.min(0,w,r)*scale);
      const right=ox+Math.max(0,u,p)*scale, bottom=oz+Math.max(0,w,r)*scale;
      for(let row=top;row<=bottom;row++) for(let col=left;col<=right;col++){
        const s=((col-ox)*r-(row-oz)*p)/(det*scale);
        const t=((row-oz)*u-(col-ox)*w)/(det*scale);
        if(s>=0 && t>=0 && s+t<=1){
          const k=row*size+col;
          roof[k]=Math.max(roof[k]!,y+v*s+q*t);
        }
      }
    }
    // First draw the load-bearing silhouette. Keep lashings, chips, trim
    // and small hearth stones for the colour pass only. One index buffer,
    // no duplicate vertices, index uploads or geometry swaps during shadows.
    // The masonry sheet packs a rigid-motion code above its five tile bits.
    const raw=finish[a*2]!;
    const tile=raw>=64?raw&31:raw;
    const area4=(v*r-w*q)**2+det*det+(u*q-v*p)**2;
    if(tile===T.Rope || tile===T.Fire || (area4<.000085 && tile!==T.Banner)) {
      detail.push(a,b,c);
    } else {
      faces[end++]=a;faces[end++]=b;faces[end++]=c;
    }
  }
  faces.set(detail,end);
  geometry.userData.shadowCount=end;
  const bias=.043+1.1/scale;
  const covered=(n:number,base:number)=>Math.min(1,Math.max(0,(roof[n]!-base)*2.2));
  for(let i=0;i<offsets.length;i++){
    const k=offsets[i]!, base=pos[3*i+1]!+bias;
    const over=2*covered(k,base)+covered(k-1,base)+covered(k+1,base)
      +covered(k-size,base)+covered(k+size,base);
    finish[2*i+1]=255-Math.round(over*11);
  }
}

/** Three reads drawRange after onBeforeShadow, and reuses this geometry
 * in the colour pass. All structural batches use the entire range there. */
export function shelterShadows(mesh:InstancedMesh):void {
  mesh.onBeforeShadow=()=>{
    mesh.geometry.setDrawRange(0,mesh.geometry.userData.shadowCount ?? Infinity);
  };
  mesh.onAfterShadow=()=>{
    mesh.geometry.setDrawRange(0,Infinity);
  };
}

/** Use the complete combat silhouette when the finest joinery occupies
 * less than one device pixel. Hysteresis guards against DPR oscillation.
 * This never changes the camera's tier or enables billboard replacements. */
export function structuralTier(tier:LodTier, pixelsPerTile:number, previous:LodTier):LodTier {
  if (tier!=="close") return tier;
  return pixelsPerTile < (previous==="close" ? 29 : 33) ? "combat" : "close";
}


/** Reject a building only when its entire box and its cast shadow fall
 * outside the same frustum plane. A roof can cast across the screen edge.
 * Account for cloth movement, ground cuts, normal bias and the PCF margin. */
export function structureInView(view:Frustum, box:Box3, sun:Vector3|null):boolean {
  const {min,max}=box;
  for (const plane of view.planes) {
    const {x,y,z}=plane.normal;
    const extent=plane.constant + x*(x>0?max.x:min.x) + z*(z>0?max.z:min.z);
    if (extent + y*(y>0?max.y:min.y) >= -.24) continue;
    if (!sun) return false;
    const slope=-(x*sun.x+z*sun.z)/sun.y;
    // At ground height the extreme is either directly under the base
    // or at the far end of a ray from the highest point of the roof.
    if (extent - .28*y + Math.max(0,slope*(max.y+.28)) < -.24) return false;
  }
  return true;
}


// Actor bounds already encompass every heading. Evaluate their translation
// directly in the same arithmetic order as structureInView. Only test the
// ground projection when the actor itself is outside one of the planes.
export function translatedStructureInView(view:Frustum, box:Box3, tx:number,tz:number,sun:Vector3|null=null):boolean {
  const {min,max}=box;
  for(let i=0;i<view.planes.length;i++){
    const plane=view.planes[i]!,{x,y,z}=plane.normal;
    const extent=plane.constant+x*((x>0?max.x:min.x)+tx)+z*((z>0?max.z:min.z)+tz);
    if(extent+y*(y>0?max.y:min.y)>=-.24)continue;
    if(!sun)return false;
    const slope=-(x*sun.x+z*sun.z)/sun.y;
    if(extent-.28*y+Math.max(0,slope*(max.y+.28))<-.24)return false;
  }
  return true;
}
