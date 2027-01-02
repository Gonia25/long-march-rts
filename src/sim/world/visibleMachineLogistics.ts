import {EntityFlag,type SimWorld} from "../worldState";
/** Exact existing owner-visible logistics receipt art metadata. Never saved,
 * hashed, fed into commands or exposed to enemy observers. No passenger IDs. */
export const MachineLogisticsKind=Object.freeze({Board:1,Unload:2,Harvest:3,Deposit:4} as const);
export type MachineLogisticsKindValue=typeof MachineLogisticsKind[keyof typeof MachineLogisticsKind];
export const MACHINE_LOGISTICS_ROW=5; // [sourceSlot,kind,dockSlot or -1,xFx,zFx]
interface Frame{tick:number;rows:Int32Array;used:number;seen:Set<number>}
const frames=new WeakMap<SimWorld,Frame>(),empty=new Int32Array(0),MAX_ROWS=256;
export function recordMachineLogistics(world:SimWorld,source:number,kind:MachineLogisticsKindValue,dock:number,x:number,z:number):void {
 if(source<0||!Number.isSafeInteger(x)||!Number.isSafeInteger(z)||x<0||z<0)return;
 let frame=frames.get(world);const tick=world.tick+1;
 if(!frame){frame={tick,rows:new Int32Array(40),used:0,seen:new Set()};frames.set(world,frame);}else if(frame.tick!==tick){frame.tick=tick;frame.used=0;frame.seen.clear();}
 // At most one visual receipt per source and event class per native tick.
 // Multiple genuine passengers cause one actual local art cue, not fake IDs.
 const key=source*5+kind;if(frame.seen.has(key)||frame.used>=MAX_ROWS*MACHINE_LOGISTICS_ROW)return;
 frame.seen.add(key);
 if(frame.used===frame.rows.length){const next=new Int32Array(Math.min(MAX_ROWS*MACHINE_LOGISTICS_ROW,frame.used*2));next.set(frame.rows);frame.rows=next;}
 frame.rows[frame.used++]=source;frame.rows[frame.used++]=kind;frame.rows[frame.used++]=dock;frame.rows[frame.used++]=x;frame.rows[frame.used++]=z;
}
export function visibleMachineLogistics(world:SimWorld,observer:number,fog:Uint8Array):Int32Array {
 const frame=frames.get(world);if(!frame||frame.tick!==world.tick)return empty;
 const e=world.entities,b=world.buildings,W=world.match.mapWidth,H=world.match.mapHeight,hide=EntityFlag.Stealthed|EntityFlag.Garrisoned|EntityFlag.HomeResident;
 let out:Int32Array|undefined,n=0;
 for(let i=0;i<frame.used;i+=MACHINE_LOGISTICS_ROW){const source=frame.rows[i]!,kind=frame.rows[i+1]!,dock=frame.rows[i+2]!,x=frame.rows[i+3]!>>16,z=frame.rows[i+4]!>>16;
  if(source>=e.count||!e.alive[source]||e.hp[source]!<=0||e.owner[source]!==observer||(e.stateFlags[source]!&hide)||x<0||z<0||x>=W||z>=H||fog[z*W+x]!==2)continue;
  if(kind===MachineLogisticsKind.Deposit){if(dock<0||dock>=b.count||!b.alive[dock]||b.owner[dock]!==observer)continue;}else if(dock!==-1)continue;
  (out??=new Int32Array(frame.used)).set(frame.rows.subarray(i,i+MACHINE_LOGISTICS_ROW),n);n+=MACHINE_LOGISTICS_ROW;
 }
 return out?(n===out.length?out:out.slice(0,n)):empty;
}
export function clearMachineLogistics(world:SimWorld):void{frames.delete(world);}
