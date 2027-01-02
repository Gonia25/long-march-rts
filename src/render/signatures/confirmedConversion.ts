import type {SnapshotEntity} from "../types";
import {observedSignatureContinuity} from "./observedSignals";
/** The native completed conversion pair has already been filtered to visible
 * participants. Confirm previous/current identities and actual owner change;
 * no guessed source, conversion attempt, hidden actor or extra state. */
export function confirmedVisibleConversion(oldSource:SnapshotEntity|undefined,source:SnapshotEntity|undefined,
    oldRecipient:SnapshotEntity|undefined,recipient:SnapshotEntity|undefined,previousTick:number,tick:number):boolean{
  if(!oldSource||!source||!oldRecipient||!recipient||source.slot===recipient.slot||tick!==previousTick+1||
    oldRecipient.owner===recipient.owner||recipient.owner!==source.owner||oldRecipient.hp!==recipient.hp)return false;
  return observedSignatureContinuity(oldSource,source,previousTick,tick)&&
    observedSignatureContinuity({...oldRecipient,owner:recipient.owner},recipient,previousTick,tick);
}
