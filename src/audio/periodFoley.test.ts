import { describe,it,expect,vi } from "vitest";
import { cueFromSelection,cuesFromCommands,cuesFromSnapshots,type AudioCue } from "./observer";
import type { RenderSnapshot,SnapshotEntity } from "../render/types";
import type { EraProfile } from "../sim/data/presentation";
import { CombatFoley } from "./combat";
import { PeriodFoley } from "./periodFoley";
import type { HearthMix } from "./mix";

const era:EraProfile={age:10,machine:true,travel:"track",strike:"shell",range:8};
const camera={x:5,y:4,zoom:20,yaw:0};
const tank:SnapshotEntity={slot:1,typeIndex:0,owner:0,hp:100,hpMax:100,flags:1,posX:5*65536,posY:4*65536,facing:0,cooldownTicks:0};
function snapshot(tick:number,entities:SnapshotEntity[]):RenderSnapshot{
  return {tick,entities,playerCivIndex:[0,1],buildings:[],resources:[]};
}
const catalog={unitIdByTypeIndex:["landship_tank"],resourceIdByIndex:[],eraProfiles:new Map([["landship_tank",era]])};
function studio(){
  const ctx={currentTime:1,createBuffer:vi.fn((_:number,size:number)=>{
    const data=new Float32Array(size);
    return {getChannelData:()=>data};
  })};
  const playBuffer=vi.fn(),start=vi.fn();
  const mix={ctx,playBuffer,start} as unknown as HearthMix;
  return {mix,ctx,playBuffer,start};
}
describe("Later equipment stays on the game effects bus",()=>{
  it("acknowledges orders as a crew but never borrows a ram strike, honors fog and retains actual alerts",()=>{
    expect(cueFromSelection(["landship_tank"],[1],catalog)).toMatchObject({sfx:"ui_click",era,voiceClass:"ram",voiceKind:"select"});
    const order=cuesFromCommands([{type:"stop",tick:1,playerId:0,entityIds:[1]}],new Map([[1,"landship_tank"]]),undefined,catalog);
    expect(order[0]).toMatchObject({voiceClass:"ram",voiceKind:"command",action:"hold",era});
    const before=snapshot(1,[tank]);
    const cues=cuesFromSnapshots(before,snapshot(2,[{...tank,hp:75,cooldownTicks:25}]),catalog,0);
    expect(cues.map(c=>c.group??c.sfx)).toEqual(["hit","impact","under_attack_horn"]);
    const {mix,playBuffer,start}=studio();
    new CombatFoley().play(mix,cues,camera,2,true,true);
    expect(start).not.toHaveBeenCalled();
    expect(playBuffer).not.toHaveBeenCalled();
    expect(cuesFromSnapshots(before,{...snapshot(2,[]),confirmedDeaths:new Set()},catalog,0)).toEqual([]);
    expect(cuesFromSnapshots(before,{...snapshot(2,[]),confirmedDeaths:new Set([1])},catalog,0)[0]).toMatchObject({era,group:"fall"});
  });
  it("provides bounded mechanical footfalls and ranks a real conflict ahead of travel",()=>{
    const {mix,ctx,playBuffer}=studio();
    const foley=new PeriodFoley();
    const steps:AudioCue[]=[
      {group:"step",era:{...era,travel:"foot"},at:{x:5,y:4}},
      {group:"step",era:{...era,travel:"track"},at:{x:5,y:4}},
      {group:"step",era:{...era,travel:"hover"},at:{x:5,y:4}},
      {group:"step",era:{...era,travel:"horse"},at:{x:5,y:4}},
    ];
    expect(foley.play(mix,[steps[0]!],camera)).toBe("period:servo");
    ctx.currentTime+=1;
    foley.play(mix,[...steps,{group:"impact",era,at:{x:14,y:4}}],camera);
    const newest=playBuffer.mock.calls.slice(1);
    expect(newest).toHaveLength(3);
    const strike=newest[0]![0].getChannelData(0);
    expect(strike.length).toBe(Math.floor(.62*22050)); // shell wins despite distance.
    expect(newest.every(([buffer])=>buffer.getChannelData(0).every((v:number)=>Math.abs(v)<.95))).toBe(true);
  });

  it("caps 1,200 overlapping shots, reuses each clip, rejects distant sources and bounds every sample",()=>{
    const {mix,ctx,playBuffer}=studio();
    const foley=new PeriodFoley();
    const fire:AudioCue={group:"impact",era,at:{x:6,y:4}};
    foley.play(mix,[{...fire,at:{x:400,y:250}}],camera);
    expect(playBuffer).not.toHaveBeenCalled();
    const mass=Array.from({length:1200},()=>fire);
    foley.play(mix,mass,camera);
    foley.play(mix,mass,camera);
    expect(playBuffer).toHaveBeenCalledTimes(1);
    ctx.currentTime++;
    foley.play(mix,mass,camera);
    expect(ctx.createBuffer).toHaveBeenCalledTimes(1);
    expect(playBuffer).toHaveBeenCalledTimes(2);
    const kinds=["bow","blade","siege","rifle","shell","pulse","beam"] as const;
    const strike=kinds.map(strike=>({...fire,era:{...era,strike}}));
    const travel=(["wheel","fly","horse","wake"] as const).map(travel=>({...fire,group:"step" as const,era:{...era,travel}}));
    for(const cue of [...strike,...travel,{...fire,group:"hit" as const},{...fire,group:"fall" as const}]){
      ctx.currentTime++;
      foley.play(mix,[cue],camera);
    }
    expect(ctx.createBuffer).toHaveBeenCalledTimes(13);
    for(const [clip,bus,params] of playBuffer.mock.calls){
      expect(bus).toBe("sfx");
      const data:Float32Array=clip.getChannelData(0);
      expect(data.every(x=>Math.abs(x)<.95)).toBe(true);
      expect(data.some(x=>Math.abs(x)>.05)).toBe(true);
      expect(params.pan).toBeGreaterThan(0);
    }
  });
});
