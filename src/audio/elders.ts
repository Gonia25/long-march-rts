import { REGIONAL_LINES } from "./regionalClips";
import type { Slice } from "./mix";

/** A clan's welcome is unique. Calls for routine village events are
 * shared by the civilizations that use the same style of Hearth. */
export type Region = keyof typeof REGIONAL_LINES;
export type ElderCall = "opening" | "home" | "housing" | "insight" | "warning" | "help" | "fire";
export interface VillageReport {
  /** Local authoritative HUD age, optional for old saves/test fixtures. */
  age?:number;
  pop: number;
  popCap: number;
  report?: { learned: readonly string[] };
}
const REST: Record<ElderCall,number> = {
  opening:Infinity, home:24, housing:52, insight:14, warning:42, help:28, fire:30,
};
const PRIORITY: Record<ElderCall,number> = {
  home:1, opening:2, housing:3, insight:4, warning:5, help:6, fire:7,
};
export function regionOf(civId:string):Region|undefined {
  return (Object.keys(REGIONAL_LINES) as Region[]).find(key=>Object.hasOwn(REGIONAL_LINES[key],civId));
}

interface Waiting {
  kind:ElderCall;
  start:number;
  expires:number;
  slice:Slice;
}

/** All scheduling uses the audio clock. A simulation running at high
 * speed or catching up after tab suspension must not flood the mixer. */
export class ElderCalls {
  private lastAt=-Infinity;
  private readonly last = new Map<ElderCall,number>();
  private next: Waiting | undefined;
  private learned: number | undefined;
  private full: boolean | undefined;
  private atHome=false;
  private readonly lines: Partial<Record<string,Slice>>;
  constructor(readonly civId:string,readonly region:Region) {
    this.lines=REGIONAL_LINES[region];
  }

  visit(selected:boolean,now:number) {
    if(selected && !this.atHome)this.offer("home",now);
    this.atHome=selected;
  }

  observe(report:VillageReport,now:number) {
    const full=report.popCap>0 && report.pop>=report.popCap;
    if(full && this.full===false)this.offer("housing",now);
    if(!full && this.next?.kind==="housing")this.next=undefined;
    this.full=full;
    const known=report.report?.learned.length;
    if(known!==undefined) {
      if(this.learned!==undefined && known>this.learned)this.offer("insight",now);
      this.learned=known;
    }
  }

  offer(kind:ElderCall,now:number) {
    const key=kind==="opening"?this.civId:kind;
    const slice=this.lines[key];
    if(!slice || now-(this.last.get(kind)??-Infinity)<REST[kind]) return;
    if(this.next && this.next.expires>now && PRIORITY[this.next.kind]>=PRIORITY[kind])return;
    if(now-this.lastAt<(PRIORITY[kind]>=5?2.45:5))return;
    // Leave time after the opening signal and the attack horn.
    const delay=kind==="opening"?.84:PRIORITY[kind]>=5?.49:.1;
    this.next={kind,start:now+delay,expires:now+(kind==="opening"?5.5:2.55),slice};
  }

  take(now:number,busyUntil:number):Waiting|undefined {
    const cue=this.next;
    if(!cue)return;
    if(now>=cue.expires) {
      this.next=undefined;
      return;
    }
    if(now<cue.start || now<busyUntil+.18)return;
    this.lastAt=now;
    this.last.set(cue.kind,now);
    this.next=undefined;
    return cue;
  }
}
