import {readFileSync} from "node:fs";
import {describe,expect,it,vi} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {SCALE} from "../../sim/math/fixed";
import {catalogFromRegistry} from "../renderConfig";
import type {RenderSnapshot,SnapshotEntity} from "../types";
import {VfxLayer} from "./vfxLayer";
import type {EraEffects} from "./eraEffects";
import {ParticlePool} from "./particles";
import * as art from "./primalContactArt";
import {paintPrimalContacts} from "./primalContactReceipts";
import {SlingSourceContactTiming} from "../../audio/displayContactTiming";
import {recipeForCue} from "../../audio/unitSonicAudio";
import {sonicBankSliceKey} from "../../audio/unitSonicBanks";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const cat=catalogFromRegistry(registry);
const actor=(id:string,slot:number,x:number,owner=0):SnapshotEntity=>({slot,owner,typeIndex:cat.unitIdByTypeIndex.indexOf(id),flags:1,posX:x*SCALE,posY:6*SCALE,hp:100,hpMax:100,facing:0,cooldownTicks:0});
const frame=(tick:number,entities:SnapshotEntity[],contacts:number[]=[],removed:number[]=[]):RenderSnapshot=>({
  tick,entities,buildings:[],contacts:Int32Array.from(contacts),confirmedDeaths:new Set(removed),destroyedBuildings:new Set(),playerCivIndex:[0,1],resources:[],slingReleases:[],
});
const map=(rows:SnapshotEntity[])=>new Map(rows.map(r=>[r.slot,r]));
describe("Primal receiver-only contact art",()=>{
  it.each([false,true])("five independently authored shape/settlement pairs, bounded and non-gory low=%s",low=>{
    const pool=new ParticlePool(128),ribbon=vi.spyOn(pool,"ribbon"),scatter=vi.spyOn(pool,"scatter"),traces=[];
    try{
      for(const id of Object.keys(art.PRIMAL_RECEIPT_SIGNATURES) as art.PrimalReceiptId[]){
        art.paintPrimalReceipt(pool,low,id,"guard",3,.88,6,1,0,.7,false,19);
        expect(ribbon.mock.calls.length).toBeGreaterThan(0);expect(scatter.mock.calls.length).toBe(low&&id==="rock_slinger"?2:3);
        expect(pool.liveCount()).toBeLessThanOrEqual(low?4:8);
        expect(scatter.mock.calls.map(c=>c[0])).not.toContain("blood");
        traces.push(JSON.stringify({r:ribbon.mock.calls,s:scatter.mock.calls}));ribbon.mockClear();scatter.mockClear();pool.step(2);
      }
      expect(new Set(traces).size).toBe(5);expect(new Set(Object.values(art.PRIMAL_RECEIPT_SIGNATURES).flat()).size).toBe(10);
    }finally{ribbon.mockRestore();scatter.mockRestore();pool.dispose();}
  });
  it.each(["cloth","guard","armor","wood","stone","water","earth"] as const)("Slinger thumbprint remains a separate compact silhouette on %s at either tier",surface=>{
    const pool=new ParticlePool(128),ribbon=vi.spyOn(pool,"ribbon"),scatter=vi.spyOn(pool,"scatter");
    try{for(const low of [true,false])for(const removed of [false,true])for(const [nx,nz] of [[1,0],[0,-1]]){
      art.paintPrimalReceipt(pool,low,"rock_slinger",surface,3,.8,6,nx!,nz!,.7,removed,19);
      expect(ribbon.mock.calls).toHaveLength(low?2:4);expect(scatter.mock.calls).toHaveLength(low?2:3);expect(pool.liveCount()).toBeLessThanOrEqual(low?4:8);
      const [a,b]=ribbon.mock.calls;expect(a![2]).toBeGreaterThan(b![2]);expect(a![5]).toBeGreaterThan(b![5]);
      pool.step(3);ribbon.mockClear();scatter.mockClear();
    }}finally{ribbon.mockRestore();scatter.mockRestore();pool.dispose();}
  });
  it("only visible native pair and confirmed recipient outcome, fitted exterior; duplicate pairs and concealed removal do not emit",()=>{
    const layer=new VfxLayer(false),pool=new ParticlePool(128),paint=vi.spyOn(art,"paintPrimalReceipt");
    layer.setCatalog(cat);layer.setProfiles(presentation(registry));const era=(layer as unknown as {era:EraEffects}).era;
    const a=actor("clubman",1,2),b=actor("clubman",2,3,1),before=frame(1,[a,b]);
    const show=(curr:RenderSnapshot)=>{era.beginTick();paintPrimalContacts(before,curr,cat,era,pool,false,map(before.entities),map(curr.entities),new Map(),new Map(),new Map());};
    try{
      show(frame(2,[a,{...b,hp:80}]));expect(paint).not.toHaveBeenCalled();
      show(frame(2,[a,b],[1,2]));expect(paint).not.toHaveBeenCalled();
      show(frame(2,[a],[1,2]));expect(paint).not.toHaveBeenCalled();
      show(frame(3,[a,{...b,hp:80}],[1,2]));expect(paint).not.toHaveBeenCalled();
      show(frame(2,[a,{...b,hp:80}],[1,2,1,2]));expect(paint).toHaveBeenCalledTimes(1);
      expect(paint.mock.calls[0]![4]).toBeLessThan(3);expect(paint.mock.calls[0]![10]).toBe(false);
      show(frame(2,[a],[1,2],[2]));expect(paint).toHaveBeenCalledTimes(2);expect(paint.mock.calls[1]![10]).toBe(true);
    }finally{paint.mockRestore();layer.dispose();pool.dispose();}
  });
  it("sling receipt is strictly gated by matching existing native observed arrival identity and actual recipient contact",()=>{
    const layer=new VfxLayer(false),pool=new ParticlePool(128),paint=vi.spyOn(art,"paintPrimalReceipt");
    layer.setCatalog(cat);layer.setProfiles(presentation(registry));const era=(layer as unknown as {era:EraEffects}).era;
    const a=actor("rock_slinger",1,2),b=actor("clubman",2,7,1),before=frame(1,[a,b]),after=frame(2,[a,{...b,hp:72}],[]);
    const notice=vi.fn(),timing=new SlingSourceContactTiming();
    const show=(source?:number,ambiguous=false,competing=false,hp=100)=>{era.beginTick();const sample=competing?{...after,contacts:Int32Array.from([99,2])}:after;paintPrimalContacts(before,sample,cat,era,pool,false,map(before.entities),map(sample.entities),new Map(),new Map(),
      source===undefined?new Map():new Map([[2,{source,x:2,z:6,identity:{sourceOwner:0,recipientOwner:1,recipientType:b.typeIndex,recipientMax:100,due:2,hp},ambiguous}]]),n=>{notice(n);timing.notice(n);});};
    try{show();show(8);show(1,true);show(1,false,true);show(1,false,false,99);expect(paint).not.toHaveBeenCalled();expect(notice).not.toHaveBeenCalled();show(1);expect(paint).toHaveBeenCalledTimes(1);expect(paint.mock.calls[0]![2]).toBe("rock_slinger");
      expect(notice).toHaveBeenCalledTimes(1);expect(notice.mock.calls[0]![0]).toMatchObject({phase:"sling-source",tick:2,sourceId:"rock_slinger",source:1,recipient:2});
      const existing={group:"hit" as const,slot:2,unitId:"clubman",surface:"cloth" as const,displayRecipientOwner:1,soundRecipientType:b.typeIndex,at:{x:7,y:6}};
      const c=timing.color([existing],2);expect(c).toHaveLength(1);expect(c[0]).toMatchObject({sourceUnitId:"rock_slinger",surface:"cloth",contact:"stone"});expect(sonicBankSliceKey(recipeForCue(c[0]!,0)!)).toBe("rock_slinger|contact-polish");expect(timing.color([existing],2)).toEqual([existing]);}
    finally{paint.mockRestore();layer.dispose();pool.dispose();}
  });
});
