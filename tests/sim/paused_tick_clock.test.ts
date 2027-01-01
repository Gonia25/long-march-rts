import {afterEach,describe,expect,it,vi} from 'vitest';
import {PausedTickClock} from '../../src/sim/pausedTickClock';
afterEach(()=>vi.useRealTimers());
describe('local worker tick clock',()=>{
 it('maintains original interval phase, never catches up and removes all paused timers',()=>{
   vi.useFakeTimers();vi.setSystemTime(0);const times:number[]=[];
   const clock=new PausedTickClock(()=>times.push(Date.now()),()=>Date.now());
   clock.configure(50,true);vi.advanceTimersByTime(126);expect(times).toEqual([50,100]);
   clock.setActive(false);expect(vi.getTimerCount()).toBe(0);
   vi.advanceTimersByTime(2000);expect(times).toEqual([50,100]);
   clock.setActive(true);clock.setActive(true);expect(vi.getTimerCount()).toBe(1);
   vi.advanceTimersByTime(23);expect(times).toHaveLength(2);
   vi.advanceTimersByTime(1);expect(times).toEqual([50,100,2150]);
   vi.advanceTimersByTime(100);expect(times).toEqual([50,100,2150,2200,2250]);
   clock.setActive(false);expect(vi.getTimerCount()).toBe(0);
 });
 it('stays dormant before display and when the match ends on the first resumed tick',()=>{
   vi.useFakeTimers();vi.setSystemTime(0);let n=0;
   const clock=new PausedTickClock(()=>{n++;clock.setActive(false);},()=>Date.now());
   clock.configure(25,false);vi.advanceTimersByTime(200);expect(n).toBe(0);expect(vi.getTimerCount()).toBe(0);
   clock.setActive(true);vi.advanceTimersByTime(25);expect(n).toBe(1);expect(vi.getTimerCount()).toBe(0);
   vi.advanceTimersByTime(1000);expect(n).toBe(1);
   clock.configure(100,true);vi.advanceTimersByTime(99);expect(n).toBe(1);vi.advanceTimersByTime(1);expect(n).toBe(2);expect(vi.getTimerCount()).toBe(0);
 });
 it('cancels the pending first resumed callback when an immediate second pause arrives',()=>{
   vi.useFakeTimers();vi.setSystemTime(0);const tick=vi.fn();const clock=new PausedTickClock(tick,()=>Date.now());
   clock.configure(50,false);vi.advanceTimersByTime(27);clock.setActive(true);clock.setActive(false);
   vi.advanceTimersByTime(83);expect(tick).not.toHaveBeenCalled();expect(vi.getTimerCount()).toBe(0);
   clock.setActive(true);vi.advanceTimersByTime(40);expect(tick).toHaveBeenCalledTimes(1);clock.setActive(false);
 });
});

import {readFileSync} from 'node:fs';
import {startWorkerLoop} from '../../src/sim/simWorker';
it('real solo worker protocol keeps save and resume live with zero paused timer callbacks',async()=>{
 vi.useFakeTimers();vi.setSystemTime(0);
 const fetcher=vi.fn(async (url:string)=>({ok:true,json:async()=>JSON.parse(readFileSync(url.replace(/^\//,''),'utf8'))}));
 vi.stubGlobal('fetch',fetcher);
 const messages:{type:string;tick?:number;paused?:boolean;save?:ArrayBuffer;message?:string}[]=[];
 const port:Parameters<typeof startWorkerLoop>[0]={onmessage:null,postMessage:m=>messages.push(m as typeof messages[number])};
 const send=(data:unknown)=>port.onmessage?.({data} as MessageEvent);
 const snapshots=()=>messages.filter(m=>m.type==='snapshot');
 try{
   startWorkerLoop(port);send({type:'init',seed:6546,baseUrl:'/',playerCount:2,mapSize:'tiny',waitForDisplay:true,practice:true});
   await vi.advanceTimersByTimeAsync(0);
   expect(messages.filter(m=>m.type==='error')).toEqual([]);expect(snapshots()).toHaveLength(1);const boot=snapshots()[0]!.tick!;expect(vi.getTimerCount()).toBe(0);
   vi.advanceTimersByTime(2000);expect(snapshots()).toHaveLength(1);
   send({type:'save',recovery:true});expect(messages.at(-1)?.type).toBe('saved');expect(messages.at(-1)?.tick).toBe(boot);
   send({type:'resume'});send({type:'resume'});expect(vi.getTimerCount()).toBe(1);
   vi.advanceTimersByTime(100);expect(snapshots().map(m=>m.tick)).toEqual([boot,boot+1,boot+2]);
   send({type:'pause'});expect(vi.getTimerCount()).toBe(0);vi.advanceTimersByTime(500);expect(snapshots()).toHaveLength(3);
   send({type:'save',recovery:true});expect(messages.at(-1)?.tick).toBe(boot+2);
   send({type:'resume'});vi.advanceTimersByTime(50);expect(snapshots().at(-1)?.tick).toBe(boot+3);
   send({type:'surrender'});expect(messages.at(-1)?.type).toBe('resigned');expect(vi.getTimerCount()).toBe(0);
   vi.advanceTimersByTime(1000);expect(snapshots()).toHaveLength(4);
 }finally{vi.unstubAllGlobals();}
},15000);
