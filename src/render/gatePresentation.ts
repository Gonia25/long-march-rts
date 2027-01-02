import {SCALE} from "../sim/math/fixed";
import {BuildingActivity} from "../sim/world/buildingActivity";
import type {RenderCatalog,RenderSnapshot} from "./types";
export const GATE_SECONDS=.27;
export const GATE_SHIFT=.64;
export type GatePose=readonly [number,number,number];
const CLOSED:GatePose=[0,0,0];
export function gateOpenness(p:GatePose,t:number):number {
 const a=Math.max(0,Math.min(1,(t-p[2])/GATE_SECONDS));return p[0]+(p[1]-p[0])*a*a*(3-2*a);
}
export const GATE_DECL="attribute float gateLeafSide; attribute vec3 instanceGatePose;\n";
export const GATE_MOTION=`if(abs(gateLeafSide)>.5){float k=smoothstep(0.,${GATE_SECONDS},uTime-instanceGatePose.z); local.x+=gateLeafSide*${GATE_SHIFT}*mix(instanceGatePose.x,instanceGatePose.y,k);}`;
interface GateState {identity:string;seen:number;pose:GatePose}
export class GatePresentation {
 private tick=-1;
 private rows=new Map<number,GateState>();
 readonly dirty=new Set<number>();
 reset():void{this.tick=-1;this.rows.clear();this.dirty.clear();}
 observe(s:RenderSnapshot,c:RenderCatalog,time:number):void{
  if(s.tick<this.tick)this.reset();if(s.tick===this.tick)return;const priorTick=this.tick;this.tick=s.tick;
  const open=new Set<number>(),stream=s.buildingActivity;
  for(let i=0;stream && i+2<stream.length;i+=3)if(stream[i+1]!&BuildingActivity.GateOpen)open.add(stream[i]!);
  const gateType=c.buildingIdByTypeIndex.indexOf("wall_gate");
  for(const b of s.buildings){
   if(b.typeIndex!==gateType||b.buildProgress<SCALE||b.hp<=0)continue;
   const identity=`${b.owner}/${b.typeIndex}/${b.ownerAge??0}/${b.tileX}/${b.tileY}`;
   const target=stream&&open.has(b.slot)?1:0,old=this.rows.get(b.slot);
   if(!old||old.identity!==identity||old.seen!==priorTick||s.tick!==priorTick+1){
    const pose:GatePose=[target,target,time];this.rows.set(b.slot,{identity,seen:this.tick,pose});this.dirty.add(b.slot);
   }else{
    old.seen=this.tick;
    if(!stream&&old.pose[1]!==0){old.pose=[0,0,time];this.dirty.add(b.slot);}
    else if(old.pose[1]!==target){old.pose=[gateOpenness(old.pose,time),target,time];this.dirty.add(b.slot);}
   }
  }
  for(const [slot,a]of this.rows)if(a.seen!==this.tick){this.rows.delete(slot);this.dirty.add(slot);}
 }
 pose(slot:number):GatePose{return this.rows.get(slot)?.pose??CLOSED;}
}
