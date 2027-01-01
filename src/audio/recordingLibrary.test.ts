import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BANKS } from "./catalog";
import { RecordingLibrary } from "./mix";
const key=(url:string)=>url.match(/([^/]+)\.mp3/)![1]!;
const decoded=(data:ArrayBuffer)=>({duration:new Uint8Array(data)[0]}) as AudioBuffer;
const response=(n=1)=>({ok:true,arrayBuffer:async()=>new Uint8Array([n]).buffer}) as Response;
describe("recording bank recovery",()=>{
 beforeEach(()=>{vi.useFakeTimers();vi.stubGlobal("OfflineAudioContext",class {async decodeAudioData(data:ArrayBuffer){return decoded(data);}});});
 afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});
 it("retries missing core banks without refetching healthy banks or duplicating concurrent preload",async()=>{
  const counts=new Map<string,number>(), ready=vi.fn();
  const fetch=vi.fn(async(url:string)=>{const id=key(url), n=(counts.get(id)??0)+1;counts.set(id,n);return ["voices","effects"].includes(id)&&n===1?{ok:false}:response();});
  vi.stubGlobal("fetch",fetch);
  const library=new RecordingLibrary(),task=library.preload(ready,()=>undefined);
  expect(library.preload(ready,()=>undefined)).toBe(task);
  await vi.runAllTimersAsync();await task;
  expect(library.buffers.size).toBe(BANKS.length);expect(ready).toHaveBeenCalledTimes(BANKS.length);
  for(const id of BANKS)expect(counts.get(id)).toBe(["voices","effects"].includes(id)?2:1);
  await library.preload(ready,()=>undefined);expect(fetch).toHaveBeenCalledTimes(BANKS.length+2);
 });
 it("bounds a persistent outage and recovers the missing bank when the connection returns",async()=>{
  let available=false;const fetch=vi.fn(async(url:string)=>key(url)==="voices"&&!available?{ok:false}:response());
  vi.stubGlobal("fetch",fetch);const library=new RecordingLibrary(), ready=vi.fn(),task=library.preload(ready,()=>undefined);
  await vi.runAllTimersAsync();await task;expect(library.buffers.has("voices")).toBe(false);expect(fetch).toHaveBeenCalledTimes(BANKS.length+2);
  await library.preload(ready,()=>undefined);expect(fetch).toHaveBeenCalledTimes(BANKS.length+2);
  available=true; library.allowRetry();await library.preload(ready,()=>undefined);expect(library.buffers.size).toBe(BANKS.length);expect(fetch).toHaveBeenCalledTimes(BANKS.length+3);
 });
 it("timed-out requests release both workers and permit healthy banks to decode",async()=>{
  const fetch=vi.fn((url:string,options:RequestInit)=>["voices","effects"].includes(key(url))?
   new Promise((_resolve,reject)=>options.signal!.addEventListener("abort",()=>reject(Error("timeout")),{once:true})):Promise.resolve(response()));
  vi.stubGlobal("fetch",fetch);const library=new RecordingLibrary(),task=library.preload(()=>{},()=>undefined);
  await vi.advanceTimersByTimeAsync(15001);expect(library.buffers.size).toBe(BANKS.length-2);await vi.runAllTimersAsync();await task;
  expect(fetch).toHaveBeenCalledTimes(BANKS.length+4);
 });
 it("does not fetch already downloaded data during live deferred decoding",async()=>{
  vi.stubGlobal("OfflineAudioContext",class {async decodeAudioData(){throw Error("offline unsupported");}});
  const fetch=vi.fn(async()=>response());vi.stubGlobal("fetch",fetch);const library=new RecordingLibrary();
  await library.preload(()=>{},()=>undefined);expect(library.buffers.size).toBe(0);
  const ctx={decodeAudioData:(data:ArrayBuffer)=>new Promise(resolve=>setTimeout(()=>resolve(decoded(data)),100))} as unknown as AudioContext;
  const task=library.resumeDecoding(ctx,()=>{});await library.preload(()=>{},()=>ctx);await vi.runAllTimersAsync();await task;
  expect(library.buffers.size).toBe(BANKS.length);expect(fetch).toHaveBeenCalledTimes(BANKS.length);
 });
 it("recovers regional recording and ignores stale responses when returning to an earlier tradition",async()=>{
  let flint=0;vi.stubGlobal("fetch",vi.fn(async(url:string)=>{if(key(url)==="flint"){flint++;if(flint===1)return {ok:false};if(flint===2){await new Promise(r=>setTimeout(r,3000));return response(2);}return response(4);}return response(3);}));
  const library=new RecordingLibrary(),ctx={} as AudioContext,ready=vi.fn(),old=library.loadRegion("flint",ctx,ready);
  await vi.advanceTimersByTimeAsync(800);await library.loadRegion("plains",ctx,ready);await library.loadRegion("flint",ctx,ready);
  expect(library.buffers.get("elders")?.duration).toBe(4);await vi.runAllTimersAsync();await old;expect(library.buffers.get("elders")?.duration).toBe(4);expect(ready).toHaveBeenCalledTimes(2);
 });
});
