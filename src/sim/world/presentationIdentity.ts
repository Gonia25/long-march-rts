import type {SimWorld} from "../worldState";
/** Lifetime tokens exist only for actors actually referred to by a pending
 * presentation receipt. Never saved, hashed, used for simulation or restored. */
const tokens=new WeakMap<SimWorld,Map<number,object>>();
export function presentationIdentity(world:SimWorld,handle:number):object{
 let map=tokens.get(world);if(!map){map=new Map();tokens.set(world,map);}
 let token=map.get(handle);if(!token){token={};map.set(handle,token);}
 return token;
}
export function samePresentationIdentity(world:SimWorld,handle:number,token:object):boolean{return tokens.get(world)?.get(handle)===token;}
export function invalidatePresentationIdentity(world:SimWorld,handle:number):void{tokens.get(world)?.delete(handle);}
export function clearPresentationIdentities(world:SimWorld):void{tokens.delete(world);}
