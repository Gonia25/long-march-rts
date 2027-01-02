import {expect,it,vi} from 'vitest';
import {AudioEngine} from './audioEngine';
import {SCALE} from '../sim/math/fixed';
it('resolves actor types only on changed visible selection; cues match eager observer',()=>{
 vi.stubGlobal('window',{addEventListener:vi.fn()});vi.stubGlobal('document',{addEventListener:vi.fn()});
 try{
 const eager=new AudioEngine(),lazy=new AudioEngine();
 const a=vi.fn(),b=vi.fn();Object.assign(eager,{feedback:a});Object.assign(lazy,{feedback:b});
 const snapshot={tick:1,entities:Array.from({length:12},(_,slot)=>({slot,owner:0,typeIndex:0,posX:SCALE,posY:SCALE,hp:50,hpMax:50,flags:0,facing:0,cooldownTicks:0})),buildings:[],resources:[],playerCivIndex:[0]};
 Object.assign(eager,{lastSnapshot:snapshot});Object.assign(lazy,{lastSnapshot:snapshot});
 const resolve=vi.fn((slots:readonly number[])=>slots.map(slot=>slot%2?'slinger':'clubman'));
 const same=Array.from({length:10},(_,i)=>i);
 function frame(slots:readonly number[]){eager.observeSelection(slots.map(slot=>slot%2?'slinger':'clubman'),slots);lazy.observeSlotSelection(slots,()=>resolve(slots));expect(b.mock.calls).toEqual(a.mock.calls);}
 frame(same);expect(resolve).toHaveBeenCalledTimes(1);for(let f=0;f<120;f++)frame([...same]);expect(resolve).toHaveBeenCalledTimes(1);
 frame([4,3]);expect(resolve).toHaveBeenCalledTimes(2);
 frame([4,99]);expect(resolve).toHaveBeenCalledTimes(2); // hidden participant suppresses cue, unchanged from original
 frame([]);frame([]);expect(resolve).toHaveBeenCalledTimes(3);
 frame(same);expect(resolve).toHaveBeenCalledTimes(4);
 }finally{vi.unstubAllGlobals();}
});
