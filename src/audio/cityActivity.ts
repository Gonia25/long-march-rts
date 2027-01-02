import type {AudioCue,ObserverCatalog} from "./observer";
import type {RenderSnapshot,SnapshotEntity,SnapshotBuilding} from "../render/types";
import {OrderKind} from "../sim/world/session";
import {NavalOrder} from "../sim/world/navalOrders";
import {SCALE} from "../sim/math/fixed";
import {place,audibleRadius,type Listener,type Placement} from "./soundscape";
import type {HearthMix,Playing} from "./mix";
import {CITY_RATE,type CityColor} from "./cityActivitySynth";
import {CITY_BANK_SECONDS,CITY_HEADROOM,CITY_PADDED_SECONDS,CITY_SLICES} from "./cityActivityIndex";
const MARK_LIMIT=96;
interface Mark {slot:number;building:boolean;owner:number;type:number;age:number;until:number}
export interface CityActivity extends Placement {color:CityColor;workers:number}
function colorFor(age:number):CityColor {return age<=3?"hearth":age<=8?"courtyard":age<=12?"workshop":"future";}
function activeUnit(u:SnapshotEntity):boolean {
 return u.orderType===OrderKind.Gather||u.orderType===OrderKind.Dropoff||u.orderType===OrderKind.Build||
  u.orderType===OrderKind.Populate||u.orderType===NavalOrder.Fishing||u.orderType===NavalOrder.FishDropoff;
}
/** Only already observed real job activity creates a mark. Visible
 * identities and existing current orders are rechecked on every bed
 * update. No idle, hidden or speculative jobs produce city sound. */
export class CityActivityObserver {
 private readonly marks=new Map<number,Mark>();
 get size():number{return this.marks.size;}
 observe(cues:readonly AudioCue[],snapshot:RenderSnapshot,time:number,camera:Listener|undefined):void {
  if(!camera||!cues.length)return;
  const reach=audibleRadius(camera)**2;
  const wanted=new Map<number,AudioCue>();
  for(const cue of cues){
   if(cue.activitySlot===undefined||!cue.at)continue;
   if(cue.group!=="work"&&cue.group!=="deposit"&&cue.group!=="build"&&!(cue.group==="step"&&cue.unitId==="civilian"&&cue.resource))continue;
   if((cue.at.x-camera.x)**2+(cue.at.y-camera.y)**2>=reach)continue;
   wanted.set(cue.structure?~cue.activitySlot:cue.activitySlot,cue);
  }
  if(!wanted.size)return;
  const mark=(key:number,row:SnapshotEntity|SnapshotBuilding,cue:AudioCue,building:boolean)=>{
   this.marks.delete(key);
   this.marks.set(key,{slot:row.slot,owner:row.owner,type:row.typeIndex,building,age:cue.workAge??("ownerAge" in row?row.ownerAge:undefined)??1,until:time+4.0});
   if(this.marks.size>MARK_LIMIT)this.marks.delete(this.marks.keys().next().value!);
  };
  for(const u of snapshot.entities){const c=wanted.get(u.slot);if(c&&activeUnit(u))mark(u.slot,u,c,false);}
  for(const b of snapshot.buildings){const c=wanted.get(~b.slot);if(c)mark(~b.slot,b,c,true);}
 }
 scene(snapshot:RenderSnapshot,catalog:ObserverCatalog,camera:Listener,time:number):CityActivity|undefined {
  if(!this.marks.size)return;
  const groups=new Map<CityColor,{sum:number;pan:number;n:number}>();
  const seen=new Set<number>();
  const add=(key:number,row:SnapshotEntity|SnapshotBuilding)=>{
   const m=this.marks.get(key);if(!m)return;
   seen.add(key);
   if(m.until<time||row.owner!==m.owner||row.typeIndex!==m.type||
    (!m.building&&!activeUnit(row as SnapshotEntity))){this.marks.delete(key);return;}
   const b=m.building?row as SnapshotBuilding:undefined,u=!m.building?row as SnapshotEntity:undefined;
   const size=b?catalog.buildings?.[b.typeIndex]:undefined;
   const at=b?{x:b.tileX+(size?.footprintW??2)/2,y:b.tileY+(size?.footprintH??2)/2}:{x:u!.posX/SCALE,y:u!.posY/SCALE};
   const p=place(camera,at);
   if(p.gain<.12)return;
   const color=colorFor(m.age),g=groups.get(color)??{sum:0,pan:0,n:0};
   const freshness=Math.min(1,Math.max(0,(m.until-time)/1.5));
   const w=p.gain*freshness;g.sum+=w;g.pan+=p.pan*w;g.n++;groups.set(color,g);
  };
  for(const u of snapshot.entities)if(this.marks.has(u.slot))add(u.slot,u);
  for(const b of snapshot.buildings)if(this.marks.has(~b.slot))add(~b.slot,b);
  for(const key of this.marks.keys())if(!seen.has(key))this.marks.delete(key);
  let best:CityActivity|undefined;
  for(const [color,g] of groups){
   // A single real worker has its own foley. The bed is the diffuse sound
   // of a genuinely active district, not a fictional sound for one task.
   if(g.n<2||g.sum<.65)continue;
   const gain=Math.min(.14,.021+g.sum*.018);
   const p={color,workers:g.n,gain,pan:g.pan/Math.max(.001,g.sum)};
   if(!best||p.gain>best.gain)best=p;
  }
  return best;
 }
 reset():void {this.marks.clear();}
}
/** At most one loop, one brief fade-out during an age-color transition.
 * Decoded asynchronously only after real audible activity, never in the
 * render tick. It follows the existing SFX/landscape and pause sliders. */
export class CityAmbience {
 readonly activity=new CityActivityObserver();
 private buffer:AudioBuffer|undefined;
 private padding=0;
 private loaded=false;
 private retry=0;
 private bed:Playing|undefined;
 private color:CityColor|undefined;
 private switchAt=0;
 private nextAt=-Infinity;
 constructor(buffer?:AudioBuffer){if(buffer)this.attach(buffer);}
 private attach(buffer:AudioBuffer):void{this.buffer=buffer;this.padding=Math.abs(buffer.duration-CITY_PADDED_SECONDS)<.003?1105/CITY_RATE:0;}
 private load(mix:HearthMix):void {
  if(this.loaded||this.buffer||this.retry>Date.now()||typeof window==="undefined")return;
  this.loaded=true;
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),15000);
  void(async()=>{
   try{
    const r=await fetch(import.meta.env.BASE_URL+"assets/age1/audio/hearth/city-activity-v1.mp3",{signal:abort.signal});
    if(!r.ok)throw Error("city ambience unavailable");const encoded=await r.arrayBuffer();
    let b:AudioBuffer;
    try{b=await new OfflineAudioContext(1,1,CITY_RATE).decodeAudioData(encoded.slice(0));}
    catch{b=await mix.ctx.decodeAudioData(encoded);}
    if(Math.abs(b.duration-CITY_BANK_SECONDS)>.12)throw Error("city ambience length mismatch");this.attach(b);
   }catch{this.retry=Date.now()+15000;}
   finally{clearTimeout(timer);this.loaded=false;}
  })();
 }
 observe(cues:readonly AudioCue[],snapshot:RenderSnapshot,time:number,camera:Listener|undefined):void {
  this.activity.observe(cues,snapshot,time,camera);
 }
 update(mix:HearthMix,camera:Listener,snapshot:RenderSnapshot,catalog:ObserverCatalog,time:number,fighting:boolean,enabled:boolean):void {
  const now=mix.ctx.currentTime;
  if(now<this.nextAt)return;this.nextAt=now+.25;
  const scene=enabled?this.activity.scene(snapshot,catalog,camera,time):undefined;
  const level=scene?scene.gain*(fighting ? .33 : 1):0;
  if(!scene||level<.004){if(this.bed){mix.stop(this.bed,.52);this.bed=undefined;this.color=undefined;}return;}
  if(!this.buffer){this.load(mix);return;}
  if(this.bed&&this.color===scene.color){mix.set(this.bed,level/CITY_HEADROOM,.40,scene.pan);return;}
  if(this.bed&&now<this.switchAt){mix.set(this.bed,level*.62/CITY_HEADROOM,.55,scene.pan);return;}
  const slice=CITY_SLICES[scene.color]!;if(this.bed)mix.stop(this.bed,.62);
  this.bed=mix.playBuffer(this.buffer,"landscape",{loop:slice,offset:slice[0],gain:level/CITY_HEADROOM,pan:scene.pan,fade:.65},this.padding);
  this.color=scene.color;this.switchAt=now+3.0;
 }
 reset():void {this.activity.reset();this.bed=undefined;this.color=undefined;this.nextAt=-Infinity;this.switchAt=0;}
}
