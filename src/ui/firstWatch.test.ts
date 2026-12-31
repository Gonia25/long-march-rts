import { afterEach, describe, expect, it, vi } from "vitest";
import { watchClock, bestWatch, watchGoals } from "./firstWatch";
import { PROLOGUE_RAIDS, PROLOGUE_DEADLINE, type PrologueStatus } from "../sim/world/hearthPrologue";

const village:PrologueStatus={
  launched:0,repelled:0,remaining:0,nextTick:PROLOGUE_RAIDS[0],deadline:PROLOGUE_DEADLINE,
  hearthHp:1201,hearthMax:2400,water:59,walls:3,ram:false,
};
describe("First Watch readouts",()=>{
  afterEach(()=>vi.unstubAllGlobals());
  it("counts from the simulation tick and never rounds a pending raid down to zero",()=>{
    expect(watchClock(village,1)).toMatchObject({title:"First Watch",detail:"Raid 1 in 2:30",integrity:51});
    expect(watchClock(village,2999).detail).toBe("Raid 1 in 0:01");
    const {nextTick,...current}=village;
    expect(watchClock({...current,launched:1,nextTick:PROLOGUE_RAIDS[1],remaining:1},nextTick!))
      .toMatchObject({title:"1 raider left",detail:"Raid 2 in 2:00"});
    expect(watchClock({...current,launched:2,repelled:1,remaining:7},5400))
      .toMatchObject({title:"7 raiders left",detail:"Hold for 1:30"});
    expect(watchClock({...current,launched:2},7201).detail).toBe("Hold for 0:00");
  });
  it("counts only reached goals and stores a high score across completed defences",()=>{
    const earned=(s:PrologueStatus)=>watchGoals(s).filter(a=>a.value>=a.goal).length;
    expect(earned(village)).toBe(1);
    expect(earned({...village,water:60,ram:true})).toBe(3);
    const store=new Map<string,string>();
    vi.stubGlobal("localStorage",{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v)});
    expect(bestWatch()).toBe(-1);
    expect(bestWatch(0)).toBe(0);
    bestWatch(2);
    bestWatch(1);
    expect(bestWatch()).toBe(2);
    vi.stubGlobal("localStorage",{getItem:()=>{throw Error("No storage");}});
    expect(bestWatch(3)).toBe(3);
    expect(bestWatch()).toBe(-1);
  });
});
