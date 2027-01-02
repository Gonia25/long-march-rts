import {describe,it,expect,vi} from "vitest";
import {SCALE} from "../sim/math/fixed";
import {OrderKind} from "../sim/world/economyOrders";
import type {RenderSnapshot,SnapshotEntity} from "../render/types";
import {cuesFromSnapshots,type AudioCue,type ObserverCatalog} from "./observer";
import {CityActivityObserver,CityAmbience} from "./cityActivity";
import {CITY_BANK_SECONDS,CITY_SLICES} from "./cityActivityIndex";
import {CITY_COLORS,renderCityColor} from "./cityActivitySynth";
import {naturalRoleCue,VillageFoley} from "./village";
import {HearthScore} from "./score";
import {buttonFeedback,uiFeedback} from "./uiFeedback";
import {SonicWindowBudget} from "./unitSonicAudio";
import type {HearthMix,Playing} from "./mix";
const catalog:ObserverCatalog={unitIdByTypeIndex:["civilian","clubman"],resourceIdByIndex:["food","wood"],buildingIdByTypeIndex:["home_base"],buildings:[{footprintW:4,footprintH:4}]};
const camera={x:6,y:6,zoom:24,yaw:45};
const worker=(slot:number,patch:Partial<SnapshotEntity>={}):SnapshotEntity=>({slot,owner:0,typeIndex:0,posX:(6+slot%3)*SCALE,posY:6*SCALE,hp:100,hpMax:100,flags:1,facing:0,orderType:OrderKind.Gather,animBits:0,carryResource:1,carryAmount:0,...patch});
const frame=(tick:number,entities:SnapshotEntity[]):RenderSnapshot=>({tick,entities,buildings:[],resources:[],playerCivIndex:[0]});
function studio(){
 const ctx={currentTime:1};
 const active={source:{buffer:{duration:45}}} as Playing;
 const start=vi.fn((_bank:string,_bus:string,_p:unknown)=>active),playBuffer=vi.fn((_b:AudioBuffer,_bus:string,_p:unknown)=>active),stop=vi.fn(),set=vi.fn(),tone=vi.fn();
 const mix={ctx,start,playBuffer,stop,set,tone} as unknown as HearthMix;
 return {ctx,start,playBuffer,stop,set,tone,mix};
}
describe("peaceful work, city atmosphere and original score transitions",()=>{
 it("selects richer natural role sample only for actual civilian/fishing jobs and reserves capacity for nearby individual cues",()=>{
  expect(naturalRoleCue({unitId:"civilian",group:"work",resource:"wood"})).toBe(true);
  expect(naturalRoleCue({unitId:"civilian",group:"step"})).toBe(true);
  expect(naturalRoleCue({unitId:"steam_trawler",group:"deposit",resource:"fish"})).toBe(true);
  expect(naturalRoleCue({unitId:"singularity_avatar",group:"step"})).toBe(false);
  expect(naturalRoleCue({unitId:"civilian",group:"impact"})).toBe(false);
  const {mix,start,ctx}=studio(),budget=new SonicWindowBudget(),foley=new VillageFoley();
  const cues:AudioCue[]=[{unitId:"civilian",group:"work",resource:"wood",at:camera,workAge:1},
    {unitId:"civilian",group:"work",resource:"water",at:camera,workAge:1},
    {unitId:"civilian",group:"step",at:camera}];
  expect(foley.play(mix,cues,camera,false,false,()=>false,budget,1)).toBeTruthy();
  expect(start).toHaveBeenCalledTimes(2);
  expect(budget.available(ctx.currentTime)).toBe(1);
 });
 it("marks only real observed jobs, checks current visibility and source identity, expires without further work",()=>{
  const obs=new CityActivityObserver(),u=worker(1),v=worker(2);
  const before=frame(1,[u,v]),current=frame(2,[{...u,carryAmount:2},{...v,carryAmount:2}]);
  const cues=cuesFromSnapshots(before,current,catalog,0);
  expect(cues.filter(c=>c.group==="work").map(c=>c.activitySlot)).toEqual([1,2]);
  expect(obs.scene(current,catalog,camera,0)).toBeUndefined();
  obs.observe(cues,current,0,camera);
  expect(obs.scene(current,catalog,camera,.1)).toMatchObject({color:"hearth",workers:2});
  const idle=frame(3,[{...u,orderType:OrderKind.None},current.entities[1]!]);
  expect(obs.scene(idle,catalog,camera,.2)).toBeUndefined();
  obs.observe(cues,current,0,camera);
  expect(obs.scene(frame(3,[current.entities[1]!]),catalog,camera,.2)).toBeUndefined();
  obs.observe(cues,current,0,camera);
  expect(obs.scene(frame(3,[{...current.entities[0]!,typeIndex:1},current.entities[1]!]),catalog,camera,.2)).toBeUndefined();
  obs.observe(cues,current,0,camera);
  expect(obs.scene(current,catalog,camera,4.2)).toBeUndefined();
  expect(obs.size).toBe(0);
 });
 it("blends only one quiet actual city bed per age and fades it when the district stops or leaves sight",()=>{
  const {mix,playBuffer,stop,set,ctx}=studio();
  const city=new CityAmbience({duration:CITY_BANK_SECONDS} as AudioBuffer);
  const current=frame(1,[worker(1),worker(2)]);
  const cues:AudioCue[]=current.entities.map(e=>({group:"work",unitId:"civilian",activitySlot:e.slot,owner:0,workAge:14,resource:"wood",at:camera}));
  city.observe(cues,current,1,camera);
  city.update(mix,camera,current,catalog,1,false,true);
  expect(playBuffer).toHaveBeenCalledOnce();
  expect(playBuffer.mock.calls[0]?.[2]).toMatchObject({loop:CITY_SLICES.future});
  ctx.currentTime=1.5;city.update(mix,camera,current,catalog,1.5,true,true);
  expect(set).toHaveBeenCalled();expect(playBuffer).toHaveBeenCalledOnce();
  ctx.currentTime=2;city.update(mix,camera,frame(2,[]),catalog,2,false,true);
  expect(stop).toHaveBeenCalledOnce();
  for(const color of CITY_COLORS){
   const a=renderCityColor(color);expect(a.every(x=>Number.isFinite(x)&&Math.abs(x)<.90)).toBe(true);
   expect(a.some(x=>Math.abs(x)>.08)).toBe(true);
  }
 });
 it("colors the same original calm track after real age advancement and crossfades smoothly to war and back",()=>{
  const {mix,start,stop,tone,ctx}=studio(),score=new HearthScore();
  score.observeAge(1,0);score.sync(mix,0,0);
  const music=()=>start.mock.calls.filter(c=>c[1]==="music");
  expect(music().map(c=>c[0])).toEqual(["river"]);
  ctx.currentTime=3;score.observeAge(10,3);score.sync(mix,3,0);
  expect(music().map(c=>c[0])).toEqual(["river"]);expect(tone).toHaveBeenCalled();
  ctx.currentTime=4;score.battle.observe(4,2,false);score.sync(mix,4,0);
  expect(music().map(c=>c[0])).toEqual(["river","war"]);
  expect(music()[1]?.[2]).toMatchObject({loop:[6,32],fade:.09});
  ctx.currentTime=5;score.battle.observe(5,5,false);score.sync(mix,5,0);
  expect(music().filter(c=>c[0]==="war")).toHaveLength(1);
  ctx.currentTime=18;score.sync(mix,18,0);
  expect(music().at(-1)?.[0]).toBe("journey");expect(stop).toHaveBeenCalled();
 });
 it("distinguishes actual local cancel/confirm from hover and duplicate click without fake acceptance",()=>{
  expect(buttonFeedback("cancel-deselect",false,null)).toBe("cancel");
  expect(buttonFeedback("multi-build-cancel",false,null)).toBe("cancel");
  expect(buttonFeedback("cmd-stop",false,null)).toBe("click");
  expect(buttonFeedback("cmd-stop",true,null)).toBeUndefined();
  expect(buttonFeedback("cmd-stop",false,"true")).toBeUndefined();
  expect(uiFeedback("click","click",.01)).toBeUndefined();
  expect(uiFeedback("confirm","click",.01)).toEqual({gain:.24,delay:.018});
  expect(uiFeedback("click","confirm",.01)).toBeUndefined();
  expect(uiFeedback("cancel","hover",.01)).toBeTruthy();
 });
});
