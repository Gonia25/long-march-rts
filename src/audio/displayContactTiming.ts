import type {AudioCue} from "./observer";
/** Structural subset of the renderer's optional, display-only notice. A
 * notice never creates a sound by itself; only one previously observed native
 * contact cue can be consumed by its matching renderer arrival. */
export interface DisplayContactAudioNotice {
  phase:"admitted"|"arrived"|"discarded"|"fallback"|"sling-source";
  tick:number; source:number; recipient:number; sourceId:string;
  sourceOwner:number; recipientOwner:number; x:number; y:number; z:number;
}
const LIMIT=96;
const MAX_NATIVE_AGE=100;
interface Pending{notice:DisplayContactAudioNotice;cue?:AudioCue}
const eventKey=(tick:number,source:number,recipient:number,id:string,sourceOwner:number,recipientOwner:number)=>`${tick}/${source}/${recipient}/${id}/${sourceOwner}/${recipientOwner}`;
const key=(n:DisplayContactAudioNotice)=>eventKey(n.tick,n.source,n.recipient,n.sourceId,n.sourceOwner,n.recipientOwner);
export class DisplayContactAudioTiming {
  private readonly pending=new Map<string,Pending>();
  clear():void{this.pending.clear();}
  expire(tick:number):void{
    for(const [k,p] of this.pending)if(tick-p.notice.tick>MAX_NATIVE_AGE||(!p.cue&&tick>p.notice.tick))this.pending.delete(k);
  }
  notice(n:DisplayContactAudioNotice,enabled:boolean):AudioCue|undefined {
    const k=key(n);
    if(n.phase==="admitted"){
      if(enabled&&!this.pending.has(k)&&this.pending.size<LIMIT)this.pending.set(k,{notice:n});
      return;
    }
    const p=this.pending.get(k);
    this.pending.delete(k);
    if(n.phase!=="arrived"||!enabled||!p?.cue)return;
    // Renderer validated the fixed world endpoint and current visible actor
    // continuity before reporting the arrival. Never infer a new contact.
    return {...p.cue,at:{x:n.x,y:n.z}};
  }
  defer(cues:readonly AudioCue[],tick:number,prewarm:(c:AudioCue)=>void):readonly AudioCue[]{
    this.expire(tick);
    if(!this.pending.size)return cues;
    const immediate:AudioCue[]=[];
    for(const c of cues){
      const p=c.group==="hit"&&!c.confirmedLoss&&c.slot!==undefined&&c.displaySourceSlot!==undefined&&c.displaySourceOwner!==undefined&&c.displayRecipientOwner!==undefined&&c.sourceUnitId
        ?this.pending.get(eventKey(tick,c.displaySourceSlot,c.structure?~c.slot:c.slot,c.sourceUnitId,c.displaySourceOwner,c.displayRecipientOwner)):undefined;
      if(p&&!p.cue){p.cue=c;prewarm(c);}else immediate.push(c);
    }
    return immediate;
  }
}

/** The already verified render-only delayed sling source can only enrich an
 * existing same-tick unknown-source hit. It cannot emit sound by itself. */
export class SlingSourceContactTiming {
 private readonly pending=new Map<number,DisplayContactAudioNotice>();
 private tick=-1;
 clear():void{this.pending.clear();this.tick=-1;}
 notice(notice:DisplayContactAudioNotice):void{
  if(notice.phase!=="sling-source"||notice.sourceId!=="rock_slinger")return;
  if(this.tick!==notice.tick){this.clear();this.tick=notice.tick;}
  if(this.pending.size<96&&!this.pending.has(notice.recipient))this.pending.set(notice.recipient,notice);
 }
 color(cues:readonly AudioCue[],tick:number):readonly AudioCue[]{
  if(tick!==this.tick){this.clear();return cues;}
  if(!this.pending.size)return cues;
  const result=cues.map(c=>{
   if(c.group!=="hit"||c.confirmedLoss||c.sourceUnitId||c.slot===undefined)return c;
   const key=c.structure?~c.slot:c.slot,n=this.pending.get(key);
   if(!n||c.displayRecipientOwner!==n.recipientOwner)return c;
   this.pending.delete(key);
   return {...c,sourceUnitId:n.sourceId,soundSourceSlot:n.source,soundSourceOwner:n.sourceOwner,contact:"stone" as const};
  });
  this.clear();return result;
 }
}
