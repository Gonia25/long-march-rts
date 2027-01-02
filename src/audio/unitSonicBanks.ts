import {SONIC_BANK_META,SONIC_BANK_SLICES} from "./unitSonicBankIndex";
import {SONIC_SAMPLE_RATE,type SonicRecipe} from "./unitSonicSynth";
import type {Slice} from "./mix";
export interface SonicSlice {buffer:AudioBuffer;slice:Slice;padding:number}
const LIMIT=20*1024*1024;
const COMMON="common";
type Entry=readonly [string,number,number];
type Loaded={buffer:AudioBuffer;padding:number;bytes:number};
function sliceKey(r:SonicRecipe):string {
 if(r.id==="civilian"&&(r.stage==="recovery"||r.stage==="role")&&r.resource)return `civilian|${r.stage}|${r.resource}|${(r.workAge??1)>=13?13:(r.workAge??1)>=9?9:1}`;
 if((r.stage==="contact"||r.stage==="fall")&&r.surface&&(r.structure||!SONIC_BANK_SLICES[r.id+"|"+r.stage]))return `surface|${r.surface}|${r.stage}`;
 return r.id+"|"+r.stage;
}
/** Only the required age packs are decoded. LRU limits resident decoded
 * PCM; network/decode runs asynchronously, never in the render tick. */
export class SonicBank {
 private readonly loaded=new Map<string,Loaded>();
 private readonly loading=new Set<string>();
 private readonly queued=new Set<string>();
 private readonly failed=new Map<string,number>();
 private bytes=0;
 get decodedBytes():number{return this.bytes;}
 private request(ctx:AudioContext,name:string):void {
  if(this.loaded.has(name)||this.loading.has(name)||this.queued.has(name)||(this.failed.get(name)??0)>Date.now())return;
  this.queued.add(name);this.pump(ctx);
 }
 private pump(ctx:AudioContext):void {
  if(this.loading.size>=1)return;
  const name=this.queued.values().next().value as string|undefined;if(!name)return;
  this.queued.delete(name);this.loading.add(name);
  void this.load(ctx,name).finally(()=>{this.loading.delete(name);this.pump(ctx);});
 }
 private async load(ctx:AudioContext,name:string):Promise<void> {
  const d=SONIC_BANK_META[name];if(!d)return;
  const abort=new AbortController();const timeout=setTimeout(()=>abort.abort(),15000);
  try{
   const response=await fetch(import.meta.env.BASE_URL+`assets/age1/audio/hearth/unit-sonic-v2-${name}.mp3`,{signal:abort.signal});
   if(!response.ok)throw Error("unit audio unavailable");
   const encoded=await response.arrayBuffer();
   let buffer:AudioBuffer;
   try{buffer=await new OfflineAudioContext(1,1,SONIC_SAMPLE_RATE).decodeAudioData(encoded.slice(0));}
   catch{buffer=await ctx.decodeAudioData(encoded);}
   const bytes=buffer.length*buffer.numberOfChannels*4;
   if(bytes>LIMIT)return;
   while(this.bytes+bytes>LIMIT&&this.loaded.size){
    const first=[...this.loaded].find(([key])=>key!==COMMON)??this.loaded.entries().next().value!;
    this.loaded.delete(first[0]);this.bytes-=first[1].bytes;
   }
   const padding=Math.abs(buffer.duration-d[1])<.003?1105/SONIC_SAMPLE_RATE:0;
   this.loaded.set(name,{buffer,padding,bytes});this.bytes+=bytes;
   this.failed.delete(name);
  }catch{this.failed.set(name,Date.now()+15000);}
  finally{clearTimeout(timeout);}
 }
 prepare(ctx:AudioContext,ids:readonly string[]):void {
  this.request(ctx,COMMON);
  // One request per age bucket, not one per actor.
  for(const id of new Set(ids)){const s=SONIC_BANK_SLICES[id+"|travel"];if(s)this.request(ctx,s[0]);}
 }
 private entry(r:SonicRecipe):Entry|undefined {
  const key=sliceKey(r);
  return SONIC_BANK_SLICES[key]??SONIC_BANK_SLICES[r.id+"|"+r.stage]??((r.stage==="contact"||r.stage==="fall")&&r.surface?SONIC_BANK_SLICES["surface|"+r.surface+"|"+r.stage]:undefined);
 }
 prepareRecipe(ctx:AudioContext,r:SonicRecipe):void {const e=this.entry(r);if(e)this.request(ctx,e[0]);}
 has(r:SonicRecipe):boolean {const e=this.entry(r);return !!e&&this.loaded.has(e[0]);}
 slice(ctx:AudioContext,r:SonicRecipe):SonicSlice|undefined {
  const e=this.entry(r);if(!e)return;const [name,start,duration]=e;
  const b=this.loaded.get(name);
  if(!b){this.request(ctx,name);return;}
  this.loaded.delete(name);this.loaded.set(name,b);
  return {buffer:b.buffer,padding:b.padding,slice:[start,duration]};
 }
}
/** At most one background render and a finite queue. A missed or late
 * variant is never replayed as a new event; only future native events use it. */
export class SonicRecipeQueue {
 private worker:Worker|undefined;
 private failed=false;
 private active:string|undefined;
 private readonly pending=new Map<string,SonicRecipe>();
 constructor(private readonly deliver:(key:string,data:Float32Array)=>void){}
 request(key:string,recipe:SonicRecipe):void {
  if(this.failed||this.active===key||this.pending.has(key)||this.pending.size>=48)return;
  this.pending.set(key,recipe);this.pump();
 }
 private pump():void {
  if(this.failed||this.active||!this.pending.size)return;
  if(!this.worker){
   try{
    const w=new Worker(new URL("./unitSonicWorker.ts",import.meta.url),{type:"module"});
    w.onmessage=(event:MessageEvent<{key:string;samples?:Float32Array}>)=>{
      if(event.data.key!==this.active)return;
      this.active=undefined;
      if(event.data.samples)this.deliver(event.data.key,event.data.samples);
      this.pump();
    };
    w.onerror=()=>{this.failed=true;this.dispose();};this.worker=w;
   }catch{this.failed=true;this.pending.clear();return;}
  }
  const next=this.pending.entries().next().value!;this.pending.delete(next[0]);this.active=next[0];
  this.worker.postMessage({key:next[0],recipe:next[1]});
 }
 dispose():void {this.worker?.terminate();this.worker=undefined;this.active=undefined;this.pending.clear();}
}
