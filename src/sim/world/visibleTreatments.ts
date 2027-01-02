import {EntityFlag,type SimWorld} from "../worldState";
import {concealedFrom} from "./visibility";
import {embarked} from "./navalOrders";
/** Exact existing successful treatment source/recipient, on the completed
 * native step. Render-only WeakMap: no save, hash, RNG or simulation input. */
interface Frame{tick:number;pairs:Int32Array;used:number}
const frames=new WeakMap<SimWorld,Frame>();const empty=new Int32Array(0);
const MAX_PAIRS=2048;
export function recordTreatment(world:SimWorld,source:number,recipient:number):void{
 if(source===recipient||source<0||recipient<0)return;
 let frame=frames.get(world);const tick=world.tick+1;
 if(!frame){frame={tick,pairs:new Int32Array(64),used:0};frames.set(world,frame);}
 else if(frame.tick!==tick){frame.tick=tick;frame.used=0;}
 if(frame.used>=MAX_PAIRS*2)return;
 if(frame.used===frame.pairs.length){const b=new Int32Array(Math.min(MAX_PAIRS*2,frame.used*2));b.set(frame.pairs);frame.pairs=b;}
 frame.pairs[frame.used++]=source;frame.pairs[frame.used++]=recipient;
}
function visible(world:SimWorld,observer:number,fog:Uint8Array,slot:number):boolean{
 const e=world.entities;
 if(slot>=e.count||!e.alive[slot]||e.hp[slot]!<=0||embarked(e,slot)||((e.stateFlags[slot]??0)&(EntityFlag.Stealthed|EntityFlag.Garrisoned|EntityFlag.HomeResident)))return false;
 return e.owner[slot]===observer||(!concealedFrom(world,observer,slot)&&fog[(e.posY[slot]!>>16)*world.match.mapWidth+(e.posX[slot]!>>16)]===2);
}
/** Filter BOTH actual participants before worker delivery. Never leak a
 * hidden ID in a partially filtered backing buffer. Empty means this exact
 * native packet has no eligible treatment, not an unknown old packet. */
export function visibleTreatments(world:SimWorld,observer:number,fog:Uint8Array):Int32Array{
 const f=frames.get(world);if(!f||f.tick!==world.tick)return empty;
 let out:Int32Array|undefined,used=0;
 for(let i=0;i<f.used;i+=2){const source=f.pairs[i]!,recipient=f.pairs[i+1]!;if(!visible(world,observer,fog,source)||!visible(world,observer,fog,recipient))continue;(out??=new Int32Array(f.used))[used++]=source;out[used++]=recipient;}
 return out?(out.length===used?out:out.slice(0,used)):empty;
}
export function clearTreatments(world:SimWorld):void{frames.delete(world);}
