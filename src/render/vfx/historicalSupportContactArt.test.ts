import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {describe,it,expect,vi} from "vitest";
import {OrthographicCamera} from "three";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {createDawnRuntime,serializeSnapshot,stepDawnRuntime,encodeFogPlane} from "../../sim/simWorker";
import {defaultSkirmishLobbyConfig} from "../../sim/serialization/lobbySettings";
import {spawnCatalogUnit} from "../../sim/pathing";
import {SCALE,fxFromJsonNumber as fx} from "../../sim/math/fixed";
import {EntityFlag,enqueueCommand,computeSimStateHash64} from "../../sim/worldState";
import {decodeRenderSnapshot} from "../snapshot";
import {applyFogToSnapshot} from "../visibleSnapshot";
import {VfxLayer} from "./vfxLayer";
import {MotifEffects} from "../signatures/motifEffects";
import {ParticlePool} from "./particles";
import {catalogFromRegistry} from "../renderConfig";
import {confirmedVisibleConversion} from "../signatures/confirmedConversion";
import {visibleConversions} from "../../sim/world/visibleTreatments";
import type {DecodedSnapshot} from "../snapshot";
import type {RenderSnapshot,SnapshotEntity} from "../types";
import {HISTORICAL_SUPPORT_ART} from "./historicalSupportContactArt";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const cat=catalogFromRegistry(registry),profiles=presentation(registry);
const out=process.env.SUPPORT_TRACE_OUT; if(out)mkdirSync(out,{recursive:true});
const isBaseline=process.env.HISTORICAL_SUPPORT_BASELINE==="1";
function witness(id:keyof typeof HISTORICAL_SUPPORT_ART,observe:boolean){
  const def=registry.unitsById.get(id)!,lobby=defaultSkirmishLobbyConfig(registry,19);Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:def.age,endAge:def.age});
  for(let i=0;i<2;i++)Object.assign(lobby.slots[i]!,{occupied:true,kind:"human",team:i+1});
  const rt=createDawnRuntime(registry,19,2,{lobby}),w=rt.world,e=w.entities;
  const conversion=id==="field_chaplain",patient=spawnCatalogUnit(rt.session,{owner:conversion?1:0,contentId:"civilian",x:fx(29.5),y:fx(31),facing:0});
  let source:number,enemy=-1;const traces:string[]=[],record=()=>traces.push(String(computeSimStateHash64(w)));
  if(!conversion){
    // Genuine native initial injury from an ordinary staged game interaction.
    // No entity HP, treatment timing or gameplay result is injected.
    enemy=spawnCatalogUnit(rt.session,{owner:1,contentId:"clubman",x:fx(31),y:fx(31),facing:fx(Math.PI)});
    expect(enqueueCommand(w,{type:"attack",tick:w.tick,playerId:1,entityIds:[enemy],targetId:patient,targetKind:"unit"}).ok).toBe(true);
    for(let i=0;i<100&&e.hp[patient]===e.hpMax[patient];i++){stepDawnRuntime(rt,"none");record();}
    expect(e.hp[patient]).toBeLessThan(e.hpMax[patient]!);expect(e.hp[patient]).toBeGreaterThan(0);
    expect(enqueueCommand(w,{type:"move",tick:w.tick,playerId:1,entityIds:[enemy],x:fx(36),y:fx(37)}).ok).toBe(true);
  }
  source=spawnCatalogUnit(rt.session,{owner:0,contentId:id,x:fx(28),y:fx(31),facing:0});
  if(conversion)expect(enqueueCommand(w,{type:"attack",tick:w.tick,playerId:0,entityIds:[source],targetId:patient,targetKind:"unit"}).ok).toBe(true);
  const layer=observe?new VfxLayer(false):undefined,emit=observe?vi.spyOn(MotifEffects.prototype,"emit"):undefined,scatter=observe?vi.spyOn(ParticlePool.prototype,"scatter"):undefined;
  layer?.setCatalog(cat);layer?.setProfiles(profiles);layer?.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));
  const camera=new OrthographicCamera(-12,12,12,-12,.1,80);camera.position.set(29,14,39);camera.lookAt(29,0,31);camera.updateMatrixWorld();
  const receipts:{tick:number;owner:number;hp:number;source:number;recipient:number;pair:boolean;forms:string[];x:number[];z:number[]}[]=[],nativeEvents:{tick:number;hpBefore:number;hpAfter:number;ownerBefore:number;ownerAfter:number}[]=[];
  let previous:RenderSnapshot|undefined,oldHP=e.hp[patient]!,oldOwner=e.owner[patient]!,done=false;
  const collect=()=>{
    const pack=serializeSnapshot(rt),snap=decodeRenderSnapshot(pack.snapshot);snap.treatmentPairs=pack.treatmentPairs??new Int32Array();
    const pairs=conversion?(pack as typeof pack&{conversionPairs?:Int32Array}).conversionPairs??new Int32Array():snap.treatmentPairs;
    // Baseline old snapshot does not contain conversionPairs; leave absent.
    if(!isBaseline)snap.conversionPairs=(pack as typeof pack&{conversionPairs?:Int32Array}).conversionPairs??new Int32Array();
    const fog=new Uint8Array(encodeFogPlane(rt,0)),view=applyFogToSnapshot(snap,fog,rt.mapWidth,0,previous);
    const exact=Array.from(conversion?view.conversionPairs??[]:view.treatmentPairs??[]).some((v,i,a)=>i%2===0&&v===source&&a[i+1]===patient);
    const nowHP=e.hp[patient]!,nowOwner=e.owner[patient]!;
    if(conversion?nowOwner!==oldOwner:nowHP>oldHP){if(conversion&&!isBaseline)expect(visibleConversions(w,1,new Uint8Array(rt.mapWidth*rt.mapHeight))).toHaveLength(0);nativeEvents.push({tick:w.tick,hpBefore:oldHP,hpAfter:nowHP,ownerBefore:oldOwner,ownerAfter:nowOwner});done=true;}
    if(layer&&emit){
      const start=emit.mock.calls.length,parts=scatter?.mock.calls.length??0;layer.ingest(view,false);layer.ingest(view,true);layer.update(50,camera);
      const forms=emit.mock.calls.slice(start).filter(c=>c[0].shapeId.startsWith("historical_support_"+id));
      if(forms.length)receipts.push({tick:w.tick,owner:nowOwner,hp:nowHP,source,recipient:patient,pair:exact,
        forms:forms.map(c=>c[0].shapeId),x:forms.map(c=>c[1]),z:forms.map(c=>c[3])});
      if(scatter){const blessing=scatter.mock.calls.slice(parts).filter(c=>c[0]==="hearthBlessingSilk"||c[0]==="hearthBlessingThread");
        if(id==="hearth_shaman"&&forms.length){expect(exact).toBe(true);expect(blessing.map(c=>c[0])).toEqual(["hearthBlessingSilk","hearthBlessingThread"]);expect(blessing.every(c=>c[1]===forms[0]![1]&&c[3]===forms[0]![3]&&c[6]===1)).toBe(true);}
        else expect(blessing).toHaveLength(0);
      }
      // Exact native visibility/ownership pair itself is never inferred by this test.
      if(exact)expect(Array.from(pairs)).toEqual(expect.arrayContaining([source,patient]));
      const prior=emit.mock.calls.length;layer.ingest(view,true);layer.update(0,camera);expect(emit.mock.calls.length).toBe(prior);
    }
    previous=view;oldHP=nowHP;oldOwner=nowOwner;
  };
  try{collect();for(let i=0;i<400;i++){stepDawnRuntime(rt,"none");record();collect();if(done)break;}}
  finally{layer?.dispose();emit?.mockRestore();scatter?.mockRestore();}
  return{nativeEvents,receipts,traces,finalHash:String(computeSimStateHash64(w)),owner:e.owner[patient],hp:e.hp[patient]};
}
describe("actual successful historical support and allegiance contact",()=>{
  for(const id of Object.keys(HISTORICAL_SUPPORT_ART) as (keyof typeof HISTORICAL_SUPPORT_ART)[])it(id+" exact native receiver and two local motifs",()=>{
    const a=witness(id,false),b=witness(id,!isBaseline);expect(b.traces).toEqual(a.traces);expect(b.finalHash).toBe(a.finalHash);
    expect(b.nativeEvents).toHaveLength(1);
    if(!isBaseline){expect(b.receipts).toHaveLength(1);expect(b.receipts[0]!.pair).toBe(true);
      expect(b.receipts[0]!.forms).toEqual([`historical_support_${id}_1`,`historical_support_${id}_2`]);
      expect(b.receipts[0]!.tick).toBe(b.nativeEvents[0]!.tick);}
    if(out)writeFileSync(out+"/"+id+".json",JSON.stringify(b));
    console.log("HISTORICAL_SUPPORT_NATIVE",JSON.stringify({id,events:b.nativeEvents,receipts:b.receipts,finalHash:b.finalHash}));
  },120000);
  it("only exact continuously visible conversion source/recipient and actual native owner change",()=>{
    const a:SnapshotEntity={slot:1,owner:0,typeIndex:cat.unitIdByTypeIndex.indexOf("field_chaplain"),flags:EntityFlag.Alive,hp:100,hpMax:100,posX:3*SCALE,posY:3*SCALE,facing:0},
      b:SnapshotEntity={...a,slot:2,owner:1,typeIndex:cat.unitIdByTypeIndex.indexOf("civilian"),posX:4*SCALE},
      newB={...b,owner:0};
    expect(confirmedVisibleConversion(a,a,b,newB,1,2)).toBe(true);
    expect(confirmedVisibleConversion(a,a,b,b,1,2)).toBe(false);
    expect(confirmedVisibleConversion(a,{...a,flags:EntityFlag.Alive|EntityFlag.Stealthed},b,newB,1,2)).toBe(false);
    expect(confirmedVisibleConversion(a,a,b,{...newB,typeIndex:a.typeIndex},1,2)).toBe(false);
    expect(confirmedVisibleConversion(a,a,b,newB,1,3)).toBe(false);
    expect(confirmedVisibleConversion(undefined,a,b,newB,1,2)).toBe(false);
    const base=(tick:number,rows:SnapshotEntity[],pairs?:Int32Array):DecodedSnapshot=>({
      tick,entities:rows,buildings:[],resources:[],playerCivIndex:[0,1],version:1,
      ...(pairs?{conversionPairs:pairs}:{}),
    } as DecodedSnapshot);
    const fog=new Uint8Array(64).fill(2),curr=base(2,[a,newB],new Int32Array([1,2]));
    expect(Array.from(applyFogToSnapshot(curr,fog,8,0,base(1,[a,b])).conversionPairs??[])).toEqual([1,2]);
    expect(Array.from(applyFogToSnapshot(curr,fog,8,0,base(1,[a])).conversionPairs??[])).toEqual([]);
    expect(Array.from(applyFogToSnapshot(curr,fog,8,0,base(1,[b])).conversionPairs??[])).toEqual([]);
  });
});
