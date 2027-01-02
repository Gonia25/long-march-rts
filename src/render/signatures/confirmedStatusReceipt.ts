import {EntityFlag} from "../../sim/worldState";
import type {SnapshotEntity} from "../types";
import {observedSignatureContinuity} from "./observedSignals";
/** Exact owner-only native status application pair. Source may be translucent
 * to its own observer; no concealed opponent source is exposed. Never infer
 * later HP changes, ongoing status, hidden participant or missing old row. */
export function confirmedStatusReceipt(oldSource:SnapshotEntity|undefined,source:SnapshotEntity|undefined,
    oldRecipient:SnapshotEntity|undefined,recipient:SnapshotEntity|undefined,previousTick:number,tick:number,observer:number):boolean{
 if(!oldSource||!source||!oldRecipient||!recipient||source.owner!==observer||source.owner===recipient.owner||
    source.slot===recipient.slot||tick!==previousTick+1)return false;
 return observedSignatureContinuity({...oldSource,flags:oldSource.flags&~EntityFlag.Stealthed},
   {...source,flags:source.flags&~EntityFlag.Stealthed},previousTick,tick)&&
   observedSignatureContinuity(oldRecipient,recipient,previousTick,tick);
}
