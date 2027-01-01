import { SCALE } from "../../sim/math/fixed";
import { Age1AtlasTile as T } from "./atlas";
import { box, type Age1Detail, type Age1Part } from "./geometry";
import type { SnapshotBuilding } from "../types";

/** The integer is the banner cell + 1. Put up to half a unit of weathering in
 * its fraction. Legacy RGB-only batches read w=1, with no battle damage. */
export function buildingFinish(b:SnapshotBuilding,emblem:number):number {
  if(b.buildProgress<SCALE || b.hpMax<=0)return emblem;
  return emblem + Math.min(.5,Math.max(0,.5-.5*b.hp/b.hpMax));
}

/** The high bits of the instance finish select a local fire source.
 * The low four bits still select the seal. No separate light or draw. */
export function buildingLight(b:SnapshotBuilding,id:string|undefined):number {
  if(b.buildProgress<SCALE) return 0;
  if(id==="home_base" && (b.ownerAge??1)<4) return 16;
  if(id==="sanctuary" && (b.ownerAge??1)<4 && (b.hpMax<=0 || b.hp/b.hpMax>.64)) return 32;
  return 0;
}

/** The upper frame has fallen in on one side. Displace every layer by the
 * same local-space curve, including the raised cords and roof ornaments.
 * The foundation, entrance, collision box and navigation stay put. */
export function damagedFrame(parts: Age1Part[],w:number,d:number,detail:Age1Detail,round=false):Age1Part[] {
  const damaged=parts.map((part,index)=>{
    const g=part.geometry;
    const pos=g.getAttribute("position");
    let changed=false;
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
      if (y<.32)continue;
      // Lashings hold the smoke collar together. Settle its entire rim
      // as a unit, then blend into the displaced rafters below.
      const u=x/w, v=z/d;
      const t=round ? Math.max(0,Math.min(1,(Math.hypot(u,v)-.126)/.144)) : 1;
      const slack=t*t*(3-2*t);
      const ridge=Math.max(0,1.08-((u*slack+.23)**2+(v*slack-.14)**2)*4.65);
      const dip=(y-.32)*ridge*ridge;
      if(dip<=0)continue;
      pos.setXYZ(i,x-.044*dip,y-.34*dip,z+.025*dip);
      changed=true;
    }
    if(changed)g.computeVertexNormals();
    if(part.tile===T.Timber || part.tile===T.Logs) {
      return index%4===0 ? {...part,tile:T.Char} : {...part,color:0xbb9277};
    }
    return part;
  });
  const count=detail==="close"?7:3;
  for(let i=0;i<count;i++){
    const side=i%2===0 ? 1 : -1;
    const x=(i/count-.5)*w*.78,z=side*d*.447;
    const beam=box(Math.min(w*.46,.34+.21*(i%3)),.074,.095,x,.104+.028*(i%3),z,0,i*1.711,.19*side);
    damaged.push({geometry:beam,tile:i%3===0?T.Timber:T.Char});
  }
  return damaged;
}
