import type {SimWorld} from "../worldState";
import {presentationIdentity,samePresentationIdentity} from "./presentationIdentity";
import {recordContact} from "./visibleContacts";
interface Receipt{source:number;recipient:number;sourceOwner:number;recipientOwner:number;sourceType:number;recipientType:number;sourceToken:object;recipientToken:object}
const stones=new WeakMap<object,Receipt>();
const plants=new WeakMap<SimWorld,Map<number,Receipt>>(),fuses=new WeakMap<SimWorld,Map<number,Receipt>>();
function actor(world:SimWorld,handle:number){const table=handle<0?world.buildings:world.entities,slot=handle<0?~handle:handle;return {table,slot};}
function remember(world:SimWorld,source:number,recipient:number):Receipt|undefined{
 if(source<0||source===recipient)return;
 const a=actor(world,source),b=actor(world,recipient);
 if(!a.table.alive[a.slot]||!b.table.alive[b.slot])return;
 return {source,recipient,sourceOwner:a.table.owner[a.slot]!,recipientOwner:b.table.owner[b.slot]!,
  sourceType:a.table.typeIndex[a.slot]!,recipientType:b.table.typeIndex[b.slot]!,
  sourceToken:presentationIdentity(world,source),recipientToken:presentationIdentity(world,recipient)};
}
function valid(world:SimWorld,r:Receipt,recipient:number):boolean{
 if(recipient!==r.recipient||!samePresentationIdentity(world,r.source,r.sourceToken)||!samePresentationIdentity(world,recipient,r.recipientToken))return false;
 const a=actor(world,r.source),b=actor(world,recipient);
 return !!a.table.alive[a.slot]&&!!b.table.alive[b.slot]&&a.table.owner[a.slot]===r.sourceOwner&&
  b.table.owner[b.slot]===r.recipientOwner&&a.table.typeIndex[a.slot]===r.sourceType&&b.table.typeIndex[b.slot]===r.recipientType&&r.sourceOwner!==r.recipientOwner;
}
/** Called at the existing native release, keyed to its original pending
 * object. Loaded pending records contain no such receipt and are never rebuilt. */
export function rememberSlingReceipt(world:SimWorld,pending:object,source:number,recipient:number):void{
 const r=remember(world,source,recipient);if(r)stones.set(pending,r);
}
export function recordResolvedSlingReceipt(world:SimWorld,pending:object,recipient:number):void{
 const r=stones.get(pending);stones.delete(pending);
 if(r&&valid(world,r,recipient))recordContact(world,r.source,recipient);
}
function lane(store:WeakMap<SimWorld,Map<number,Receipt>>,world:SimWorld):Map<number,Receipt>{
 let map=store.get(world);if(!map){map=new Map();store.set(world,map);}return map;
}
export function rememberPlantReceipt(world:SimWorld,source:number,recipient:number):void{
 const map=lane(plants,world),r=remember(world,source,recipient);
 if(r)map.set(source,r);else map.delete(source);
}
export function advancePlantReceipt(world:SimWorld,source:number,recipient:number):void{
 const map=plants.get(world),r=map?.get(source);map?.delete(source);
 const out=lane(fuses,world);if(r&&valid(world,r,recipient))out.set(source,r);else out.delete(source);
}
export function recordResolvedPlantReceipt(world:SimWorld,source:number,recipient:number):void{
 const map=fuses.get(world),r=map?.get(source);map?.delete(source);
 if(r&&valid(world,r,recipient))recordContact(world,source,recipient);
}
export function clearPlantReceipt(world:SimWorld,source:number):void{fuses.get(world)?.delete(source);}
export function clearDelayedReceipts(world:SimWorld):void{plants.delete(world);fuses.delete(world);}
