import {SCALE} from '../sim/math/fixed';
import type {SnapshotEntity} from './types';
import type {DisplaySurfacePoint} from './vfx/visualContactSurface';
/** Presentation orientation only, based on the already-displayed authored
 * surface of an observer-visible terminal receipt. Not an anatomical hit,
 * gameplay collision or claim that this receipt is the exclusive cause. */
export type TerminalContactSide=0|1|2|3|4;
export function terminalContactSide(actor:SnapshotEntity,point:DisplaySurfacePoint|undefined,heading:number):TerminalContactSide {
 if(!point||!Number.isFinite(point.x+point.y+point.z+heading))return 0;
 const dx=point.x-actor.posX/SCALE,dz=point.z-actor.posY/SCALE;
 const x=Math.sin(heading)*dx-Math.cos(heading)*dz,z=Math.cos(heading)*dx+Math.sin(heading)*dz;
 // A center/diagonal contact does not justify a particular side. A small
 // threshold excludes numerical geometry noise; no fallback to source bearing.
 if(Math.max(Math.abs(x),Math.abs(z))<.075)return 0;
 if(Math.abs(x)>1.2*Math.abs(z))return x>0?1:2;
 if(Math.abs(z)>1.2*Math.abs(x))return z>0?3:4;
 return 0;
}
export function visibleTerminalPairCounts(pairs:ArrayLike<number>|undefined,removed:ReadonlySet<number>|undefined):Map<number,number>{
 const counts=new Map<number,number>();if(!pairs||!removed)return counts;
 for(let i=1;i<pairs.length;i+=2){const slot=pairs[i]!;if(slot>=0&&removed.has(slot))counts.set(slot,(counts.get(slot)??0)+1);}
 return counts;
}
