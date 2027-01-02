import {SOURCE_POLISH7_BANK_NAME,SOURCE_POLISH7_BANK_META,SOURCE_POLISH7_SLICES} from "./sourcePolish7BankIndex";
import {SOURCE_POLISH7_ART,sourcePolish7Enabled} from "./sourcePolish7Art";
import {SOURCE_POLISH6_BANK_NAME,SOURCE_POLISH6_BANK_META,SOURCE_POLISH6_SLICES} from "./sourcePolish6BankIndex";
import {SOURCE_POLISH6_ART,sourcePolish6Enabled} from "./sourcePolish6Art";
import {SOURCE_POLISH5_BANK_NAME,SOURCE_POLISH5_BANK_META,SOURCE_POLISH5_SLICES} from "./sourcePolish5BankIndex";
import {SOURCE_POLISH5_ART,sourcePolish5Enabled} from "./sourcePolish5Art";
import {SOURCE_POLISH4_BANK_NAME,SOURCE_POLISH4_BANK_META,SOURCE_POLISH4_SLICES} from "./sourcePolish4BankIndex";
import {SOURCE_POLISH4_ART,sourcePolish4Enabled} from "./sourcePolish4Art";
import {DEATH_POLISH17_BANK_NAME,DEATH_POLISH17_BANK_META,DEATH_POLISH17_SLICES} from "./deathPolish17BankIndex";
import {DEATH_POLISH16_BANK_NAME,DEATH_POLISH16_BANK_META,DEATH_POLISH16_SLICES} from "./deathPolish16BankIndex";
import {DEATH_POLISH15_BANK_NAME,DEATH_POLISH15_BANK_META,DEATH_POLISH15_SLICES} from "./deathPolish15BankIndex";
import {DEATH_POLISH14_BANK_NAME,DEATH_POLISH14_BANK_META,DEATH_POLISH14_SLICES} from "./deathPolish14BankIndex";
import {DEATH_POLISH13_BANK_NAME,DEATH_POLISH13_BANK_META,DEATH_POLISH13_SLICES} from "./deathPolish13BankIndex";
import {DEATH_POLISH12_BANK_NAME,DEATH_POLISH12_BANK_META,DEATH_POLISH12_SLICES} from "./deathPolish12BankIndex";
import {DEATH_POLISH11_BANK_NAME,DEATH_POLISH11_BANK_META,DEATH_POLISH11_SLICES} from "./deathPolish11BankIndex";
import {DEATH_POLISH10_BANK_NAME,DEATH_POLISH10_BANK_META,DEATH_POLISH10_SLICES} from "./deathPolish10BankIndex";
import {DEATH_POLISH9_BANK_NAME,DEATH_POLISH9_BANK_META,DEATH_POLISH9_SLICES} from "./deathPolish9BankIndex";
import {DEATH_POLISH8_BANK_NAME,DEATH_POLISH8_BANK_META,DEATH_POLISH8_SLICES} from "./deathPolish8BankIndex";
import {DEATH_POLISH7_BANK_NAME,DEATH_POLISH7_BANK_META,DEATH_POLISH7_SLICES} from "./deathPolish7BankIndex";
import {DEATH_POLISH6_BANK_NAME,DEATH_POLISH6_BANK_META,DEATH_POLISH6_SLICES} from "./deathPolish6BankIndex";
import {DEATH_POLISH5_BANK_NAME,DEATH_POLISH5_BANK_META,DEATH_POLISH5_SLICES} from "./deathPolish5BankIndex";
import {DEATH_POLISH4_BANK_NAME,DEATH_POLISH4_BANK_META,DEATH_POLISH4_SLICES} from "./deathPolish4BankIndex";
import {DEATH_POLISH3_BANK_NAME,DEATH_POLISH3_BANK_META,DEATH_POLISH3_SLICES} from "./deathPolish3BankIndex";
import {DEATH_POLISH2_BANK_NAME,DEATH_POLISH2_BANK_META,DEATH_POLISH2_SLICES} from "./deathPolish2BankIndex";
import {SOURCE_POLISH3_BANK_NAME,SOURCE_POLISH3_BANK_META,SOURCE_POLISH3_SLICES} from "./sourcePolish3BankIndex";
import {SOURCE_POLISH3_ART,sourcePolish3Enabled} from "./sourcePolish3Art";
import {SOURCE_POLISH2_BANK_NAME,SOURCE_POLISH2_BANK_META,SOURCE_POLISH2_SLICES} from "./sourcePolish2BankIndex";
import {SOURCE_POLISH2_ART,sourcePolish2Enabled} from "./sourcePolish2Art";
import {SOURCE_POLISH_BANK_NAME,SOURCE_POLISH_BANK_META,SOURCE_POLISH_SLICES} from "./sourcePolishBankIndex";
import {SOURCE_POLISH_ART,sourcePolishEnabled} from "./sourcePolishArt";
import {DEATH_POLISH_BANK_NAME,DEATH_POLISH_BANK_META,DEATH_POLISH_SLICES} from "./deathPolishBankIndex";
import {SONIC_BANK_META,SONIC_BANK_SLICES} from "./unitSonicBankIndex";
import {SONIC_SAMPLE_RATE,type SonicRecipe} from "./unitSonicSynth";
import type {Slice} from "./mix";
export interface SonicSlice {buffer:AudioBuffer;slice:Slice;padding:number;sourceCanonicalContact?:boolean}
const LIMIT=20*1024*1024;
const COMMON="common";
type Entry=readonly [string,number,number];
type Loaded={buffer:AudioBuffer;padding:number;bytes:number};
export function sonicBankSliceKey(r:SonicRecipe):string {
 if(sourcePolish7Enabled(r)&&SOURCE_POLISH7_SLICES[r.id+"|"+r.stage+"-polish"])return r.id+"|"+r.stage+"-polish";
 if(sourcePolish6Enabled(r)&&SOURCE_POLISH6_SLICES[r.id+"|"+r.stage+"-polish"])return r.id+"|"+r.stage+"-polish";
 if(sourcePolish5Enabled(r)&&SOURCE_POLISH5_SLICES[r.id+"|"+r.stage+"-polish"])return r.id+"|"+r.stage+"-polish";
 if(sourcePolish4Enabled(r)&&SOURCE_POLISH4_SLICES[r.id+"|"+r.stage+"-polish"])return r.id+"|"+r.stage+"-polish";
 if(sourcePolish3Enabled(r)&&SOURCE_POLISH3_SLICES[r.id+"|"+r.stage+"-polish"])return r.id+"|"+r.stage+"-polish";
 if(sourcePolish2Enabled(r)&&SOURCE_POLISH2_SLICES[r.id+"|"+r.stage+"-polish"])return r.id+"|"+r.stage+"-polish";
 if(sourcePolishEnabled(r)&&SOURCE_POLISH_SLICES[r.id+"|"+r.stage+"-polish"])return r.id+"|"+r.stage+"-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH17_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH16_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH15_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH14_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH13_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH12_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH11_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH10_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH9_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH8_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH7_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH6_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH5_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH4_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH3_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH2_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.stage==="death"&&r.deathVersion!=="v2"&&DEATH_POLISH_SLICES[r.id+"|death-polish"])return r.id+"|death-polish";
 if(r.id==="civilian"&&(r.stage==="recovery"||r.stage==="role")&&r.resource)return `civilian|${r.stage}|${r.resource}|${(r.workAge??1)>=13?13:(r.workAge??1)>=9?9:1}`;
 // Exact source identity first, including structural receiver contacts.
 // Only source-less contacts retain receiver/material fallback.
 if(r.stage==="contact"&&r.sourceId&&SONIC_BANK_SLICES[r.sourceId+"|contact"])return r.sourceId+"|contact";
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
  const d=name===DEATH_POLISH17_BANK_NAME?DEATH_POLISH17_BANK_META:name===DEATH_POLISH16_BANK_NAME?DEATH_POLISH16_BANK_META:name===DEATH_POLISH15_BANK_NAME?DEATH_POLISH15_BANK_META:name===DEATH_POLISH14_BANK_NAME?DEATH_POLISH14_BANK_META:name===DEATH_POLISH13_BANK_NAME?DEATH_POLISH13_BANK_META:name===DEATH_POLISH12_BANK_NAME?DEATH_POLISH12_BANK_META:name===DEATH_POLISH11_BANK_NAME?DEATH_POLISH11_BANK_META:name===DEATH_POLISH10_BANK_NAME?DEATH_POLISH10_BANK_META:name===DEATH_POLISH9_BANK_NAME?DEATH_POLISH9_BANK_META:name===DEATH_POLISH8_BANK_NAME?DEATH_POLISH8_BANK_META:name===DEATH_POLISH7_BANK_NAME?DEATH_POLISH7_BANK_META:name===DEATH_POLISH6_BANK_NAME?DEATH_POLISH6_BANK_META:name===DEATH_POLISH5_BANK_NAME?DEATH_POLISH5_BANK_META:name===DEATH_POLISH4_BANK_NAME?DEATH_POLISH4_BANK_META:name===DEATH_POLISH3_BANK_NAME?DEATH_POLISH3_BANK_META:name===DEATH_POLISH2_BANK_NAME?DEATH_POLISH2_BANK_META:name===DEATH_POLISH_BANK_NAME?DEATH_POLISH_BANK_META:name===SOURCE_POLISH_BANK_NAME?SOURCE_POLISH_BANK_META:name===SOURCE_POLISH2_BANK_NAME?SOURCE_POLISH2_BANK_META:name===SOURCE_POLISH7_BANK_NAME?SOURCE_POLISH7_BANK_META:name===SOURCE_POLISH6_BANK_NAME?SOURCE_POLISH6_BANK_META:name===SOURCE_POLISH5_BANK_NAME?SOURCE_POLISH5_BANK_META:name===SOURCE_POLISH4_BANK_NAME?SOURCE_POLISH4_BANK_META:name===SOURCE_POLISH3_BANK_NAME?SOURCE_POLISH3_BANK_META:SONIC_BANK_META[name];if(!d)return;
  const abort=new AbortController();const timeout=setTimeout(()=>abort.abort(),15000);
  try{
   const path=name===DEATH_POLISH17_BANK_NAME?"unit-sonic-death-polish-v17.mp3":name===DEATH_POLISH16_BANK_NAME?"unit-sonic-death-polish-v16.mp3":name===DEATH_POLISH15_BANK_NAME?"unit-sonic-death-polish-v15.mp3":name===DEATH_POLISH14_BANK_NAME?"unit-sonic-death-polish-v14.mp3":name===DEATH_POLISH13_BANK_NAME?"unit-sonic-death-polish-v13.mp3":name===DEATH_POLISH12_BANK_NAME?"unit-sonic-death-polish-v12.mp3":name===DEATH_POLISH11_BANK_NAME?"unit-sonic-death-polish-v11.mp3":name===DEATH_POLISH10_BANK_NAME?"unit-sonic-death-polish-v10.mp3":name===DEATH_POLISH9_BANK_NAME?"unit-sonic-death-polish-v9.mp3":name===DEATH_POLISH8_BANK_NAME?"unit-sonic-death-polish-v8.mp3":name===DEATH_POLISH7_BANK_NAME?"unit-sonic-death-polish-v7.mp3":name===DEATH_POLISH6_BANK_NAME?"unit-sonic-death-polish-v6.mp3":name===DEATH_POLISH5_BANK_NAME?"unit-sonic-death-polish-v5.mp3":name===DEATH_POLISH4_BANK_NAME?"unit-sonic-death-polish-v4.mp3":name===DEATH_POLISH3_BANK_NAME?"unit-sonic-death-polish-v3.mp3":name===DEATH_POLISH2_BANK_NAME?"unit-sonic-death-polish-v2.mp3":name===DEATH_POLISH_BANK_NAME?"unit-sonic-death-polish-v1.mp3":name===SOURCE_POLISH_BANK_NAME?"unit-sonic-source-polish-v1.mp3":name===SOURCE_POLISH2_BANK_NAME?"unit-sonic-source-polish-v2.mp3":name===SOURCE_POLISH7_BANK_NAME?"unit-sonic-source-polish-v7.mp3":name===SOURCE_POLISH6_BANK_NAME?"unit-sonic-source-polish-v6.mp3":name===SOURCE_POLISH5_BANK_NAME?"unit-sonic-source-polish-v5.mp3":name===SOURCE_POLISH4_BANK_NAME?"unit-sonic-source-polish-v4.mp3":name===SOURCE_POLISH3_BANK_NAME?"unit-sonic-source-polish-v3.mp3":`unit-sonic-v2-${name}.mp3`;
   const response=await fetch(import.meta.env.BASE_URL+`assets/age1/audio/hearth/${path}`,{signal:abort.signal});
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
  // One optional 61KB compressed bank only when a revised identity has
  // actually become visible. Same asynchronous loader and 20MiB LRU, no
  // extra resident-cache budget. Existing v1/v2 assets remain immutable.
  if(ids.some(id=>DEATH_POLISH_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH17_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH17_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH16_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH16_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH15_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH15_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH14_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH14_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH13_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH13_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH12_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH12_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH11_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH11_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH10_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH10_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH9_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH9_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH8_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH8_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH7_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH7_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH6_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH6_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH5_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH5_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH4_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH4_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH3_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH3_BANK_NAME);
  if(ids.some(id=>DEATH_POLISH2_SLICES[id+"|death-polish"]))this.request(ctx,DEATH_POLISH2_BANK_NAME);
  if(ids.some(id=>SOURCE_POLISH_ART[id]))this.request(ctx,SOURCE_POLISH_BANK_NAME);
  if(ids.some(id=>SOURCE_POLISH2_ART[id]))this.request(ctx,SOURCE_POLISH2_BANK_NAME);
  if(ids.some(id=>SOURCE_POLISH7_ART[id]))this.request(ctx,SOURCE_POLISH7_BANK_NAME);
  if(ids.some(id=>SOURCE_POLISH6_ART[id]))this.request(ctx,SOURCE_POLISH6_BANK_NAME);
  if(ids.some(id=>SOURCE_POLISH5_ART[id]))this.request(ctx,SOURCE_POLISH5_BANK_NAME);
  if(ids.some(id=>SOURCE_POLISH4_ART[id]))this.request(ctx,SOURCE_POLISH4_BANK_NAME);
  if(ids.some(id=>SOURCE_POLISH3_ART[id]))this.request(ctx,SOURCE_POLISH3_BANK_NAME);
  // One request per age bucket, not one per actor.
  for(const id of new Set(ids)){const s=SONIC_BANK_SLICES[id+"|travel"];if(s)this.request(ctx,s[0]);}
 }
 private entry(r:SonicRecipe):Entry|undefined {
  const key=sonicBankSliceKey(r);
  return SOURCE_POLISH7_SLICES[key]??SOURCE_POLISH6_SLICES[key]??SOURCE_POLISH5_SLICES[key]??SOURCE_POLISH4_SLICES[key]??SOURCE_POLISH3_SLICES[key]??SOURCE_POLISH2_SLICES[key]??SOURCE_POLISH_SLICES[key]??DEATH_POLISH17_SLICES[key]??DEATH_POLISH16_SLICES[key]??DEATH_POLISH15_SLICES[key]??DEATH_POLISH14_SLICES[key]??DEATH_POLISH13_SLICES[key]??DEATH_POLISH12_SLICES[key]??DEATH_POLISH11_SLICES[key]??DEATH_POLISH10_SLICES[key]??DEATH_POLISH9_SLICES[key]??DEATH_POLISH8_SLICES[key]??DEATH_POLISH7_SLICES[key]??DEATH_POLISH6_SLICES[key]??DEATH_POLISH5_SLICES[key]??DEATH_POLISH4_SLICES[key]??DEATH_POLISH3_SLICES[key]??DEATH_POLISH2_SLICES[key]??DEATH_POLISH_SLICES[key]??SONIC_BANK_SLICES[key]??SONIC_BANK_SLICES[r.id+"|"+r.stage]??((r.stage==="contact"||r.stage==="fall")&&r.surface?SONIC_BANK_SLICES["surface|"+r.surface+"|"+r.stage]:undefined);
 }
 prepareRecipe(ctx:AudioContext,r:SonicRecipe):void {const e=this.entry(r);if(e)this.request(ctx,e[0]);}
 /** A release is not a delayed contact. While the optional new pack loads,
  * preserve the exact source’s original release instead of dropping a sound
  * that the old bank could already play. No generic substitution. */
 private releaseFallback(r:SonicRecipe):Entry|undefined{return r.stage==="release"&&(sourcePolishEnabled(r)||sourcePolish2Enabled(r)||sourcePolish3Enabled(r)||sourcePolish4Enabled(r)||sourcePolish5Enabled(r)||sourcePolish6Enabled(r)||sourcePolish7Enabled(r))?SONIC_BANK_SLICES[r.id+"|release"]:undefined;}
 has(r:SonicRecipe):boolean {const e=this.entry(r);if(e&&this.loaded.has(e[0]))return true;const fallback=this.releaseFallback(r);return !!fallback&&this.loaded.has(fallback[0]);}
 slice(ctx:AudioContext,r:SonicRecipe):SonicSlice|undefined {
  let e=this.entry(r);if(!e)return;
  if(!this.loaded.has(e[0])){this.request(ctx,e[0]);const fallback=this.releaseFallback(r);if(!fallback||!this.loaded.has(fallback[0]))return;e=fallback;}
  const [name,start,duration]=e;const b=this.loaded.get(name)!;
  this.loaded.delete(name);this.loaded.set(name,b);
  return {buffer:b.buffer,padding:b.padding,slice:[start,duration],...(r.stage==="contact"&&r.sourceId?{sourceCanonicalContact:true}:{})};
 }
}
/** At most one background render and a finite queue. Late variants never
 * create another native event: the caller may use the same confirmed loss
 * within its short audio grace, otherwise only future observed events. */
export class SonicRecipeQueue {
 private worker:Worker|undefined;
 private failed=false;
 private active:string|undefined;
 private readonly pending=new Map<string,SonicRecipe>();
 constructor(private readonly deliver:(key:string,data:Float32Array)=>void){}
 request(key:string,recipe:SonicRecipe,urgent=false):void {
  if(this.failed||this.active===key)return;
  if(!urgent&&(this.pending.has(key)||this.pending.size>=48))return;
  // An actually observed native loss receives precedence over speculative
  // cache warming. One active worker, the same finite 48-slot queue.
  if(urgent){
   this.pending.delete(key);
   if(this.pending.size>=48)this.pending.delete([...this.pending.keys()].at(-1)!);
   const old=[...this.pending];this.pending.clear();this.pending.set(key,recipe);
   for(const [k,r] of old)this.pending.set(k,r);
  }else this.pending.set(key,recipe);
  this.pump();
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
