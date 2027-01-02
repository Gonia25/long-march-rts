import type { Surface } from "../combatArt";
/** Read-only, renderer-local timing receipt for an already-confirmed native
 * paired contact. This is not a new game event, collision, hit or trajectory.
 * Native tick and signed source/recipient handles identify the original pair. */
export interface DisplayContactNotice {
  phase:"admitted"|"arrived"|"discarded"|"fallback"|"sling-source";
  tick:number;
  source:number;
  recipient:number;
  sourceId:string;
  sourceOwner:number;
  recipientOwner:number;
  x:number;y:number;z:number;
  surface:Surface;
}
/** At most one optional cosmetic receipt per existing illustrative path. */
export interface DisplayArrivalReceipt {
  arrive:()=>void;
  discard:()=>void;
}
