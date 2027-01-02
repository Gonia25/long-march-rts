import type { GateRecord } from "../pathing/navgrid";
import type { SimWorld } from "../worldState";
import { SCALE } from "../math/fixed";
import { QueueKindCode, queueOffset } from "./matchState";

/** Presentation-only cues. No queue item/target identity or amounts cross the
 * worker boundary. Private production and stock activity is own-seat only;
 * public gate state is visible only on the same visible building row. */
export const enum BuildingActivity {
  Training=1, Research=2, AgeUp=4, Deposit=8, Power=16, GateOpen=32, FarmWork=64, WellWork=128,
}
interface Deposit { owner:number; type:number; x:number; y:number; resources:number; work:number }
interface DepositFrame { tick:number; rows:Map<number,Deposit> }
const deposits=new WeakMap<SimWorld,DepositFrame>();
const empty=new Int32Array(0);

/** Called only after a real positive resource unload, never for transfers
 * between player accounts, passive income, or predicted trips. */
export function recordBuildingDeposit(world:SimWorld,slot:number,resource:number,amount:number):void {
  if(amount<=0 || resource<0 || resource>=6)return;
  markBuilding(world,slot,1<<resource,0);
}
/** One actual received farm harvest, not a reservation or walking worker. */
export function recordFarmWork(world:SimWorld,slot:number):void { markBuilding(world,slot,0,BuildingActivity.FarmWork); }
/** Native positive water carry, not approach or queue. */
export function recordWellWork(world:SimWorld,slot:number):void { markBuilding(world,slot,0,BuildingActivity.WellWork); }
function markBuilding(world:SimWorld,slot:number,resourceMask:number,work:number):void {
  const b=world.buildings;
  if(!b.alive[slot] ||
    world.players.defeated[b.owner[slot]!] || b.buildProgress[slot]!<SCALE)return;
  const tick=world.tick+1;
  let frame=deposits.get(world);
  if(!frame || frame.tick!==tick){frame={tick,rows:new Map()};deposits.set(world,frame);}
  const owner=b.owner[slot]!,type=b.typeIndex[slot]!,x=b.tileX[slot]!,y=b.tileY[slot]!;
  const old=frame.rows.get(slot);
  const prior=old && old.owner===owner && old.type===type && old.x===x && old.y===y ? old : undefined;
  frame.rows.set(slot,{owner,type,x,y,resources:(prior?.resources??0)|resourceMask,work:work|(prior?.work??0)});
}
export function clearBuildingActivity(world:SimWorld):void { deposits.delete(world); }

/** Sparse sorted triples [slot,cues,actual deposit resource bitset]. Game
 * state is read, never written. The generator is an already-computed
 * native player power total plus catalogue plant type (if available). */
export function visibleBuildingActivity(world:SimWorld,observer:number,fog:Uint8Array,
  plantType=-1, generated=0, nativeGates?:readonly GateRecord[]):Int32Array {
  const {buildings:b,match:m}=world;
  const frame=deposits.get(world), actual=frame?.tick===world.tick ? frame.rows : undefined;
  // The actual public decorative state lives in the native navigation grid.
  // The historical hashed match array is not written by native opening logic.
  const openGates=new Map<number,GateRecord>();
  for(const gate of nativeGates??[])if(gate.open)openGates.set(gate.slot,gate);
  let output:number[]|undefined;
  for(let slot=0;slot<b.count;slot++){
    if(!b.alive[slot] || b.buildProgress[slot]!<SCALE || b.hp[slot]!<=0)continue;
    const owner=b.owner[slot]!, own=owner===observer;
    const seen=own || fog[b.tileY[slot]!*m.mapWidth+b.tileX[slot]!]===2;
    if(!seen)continue;
    const gate=openGates.get(slot);
    const gateOpen=nativeGates===undefined?!!m.gateOpen[slot]:!!gate&&gate.owner===owner&&gate.tiles[0]===b.tileY[slot]!*m.mapWidth+b.tileX[slot]!;
    let cues=gateOpen ? BuildingActivity.GateOpen : 0, resources=0;
    if(own && !world.players.defeated[owner]){
      if(b.queueCount[slot]){
        const off=queueOffset(slot,0), kind=m.queueKind[off];
        // A train queue waiting at zero for spawn/pop space is not working.
        if(m.queueRemainingFx[off]!>0){
          if(kind===QueueKindCode.Unit)cues|=BuildingActivity.Training;
          else if(kind===QueueKindCode.Tech)cues|=BuildingActivity.Research;
          else if(kind===QueueKindCode.Age)cues|=BuildingActivity.AgeUp;
        }
      }
      if(generated>0 && b.typeIndex[slot]===plantType)cues|=BuildingActivity.Power;
      const d=actual?.get(slot);
      if(d && d.owner===owner && d.type===b.typeIndex[slot] && d.x===b.tileX[slot] && d.y===b.tileY[slot]){
        if(d.resources){cues|=BuildingActivity.Deposit;resources=d.resources;}
        if(d.work)cues|=d.work;
      }
    }
    if(cues)(output??=[]).push(slot,cues,resources);
  }
  return output ? Int32Array.from(output) : empty;
}
