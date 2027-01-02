import {readFileSync} from "node:fs";
import {describe,it,expect} from "vitest";
import {Group,OrthographicCamera,type InstancedMesh} from "three";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {SCALE,fxFromJsonNumber as fx} from "../../sim/math/fixed";
import {EntityFlag,enqueueCommand} from "../../sim/worldState";
import {ANIM_BIT_MOVING,ANIM_BIT_ATTACKING} from "../../sim/world/siteDisplay";
import {defaultSkirmishLobbyConfig} from "../../sim/serialization/lobbySettings";
import {createDawnRuntime,serializeSnapshot,stepDawnRuntime,encodeFogPlane} from "../../sim/simWorker";
import {spawnCatalogUnit} from "../../sim/pathing";
import {catalogFromRegistry} from "../renderConfig";
import {decodeRenderSnapshot} from "../snapshot";
import {applyFogToSnapshot} from "../visibleSnapshot";
import type {RenderSnapshot,SnapshotEntity} from "../types";
import {AvatarEchoEffects,AVATAR_CREST_TICKS,avatarEchoHand} from "./avatarEchoEffects";
import {VfxLayer} from "./vfxLayer";
import type {EraEffects} from "./eraEffects";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const catalog=catalogFromRegistry(registry),profiles=presentation(registry);
const avatarType=catalog.unitIdByTypeIndex.indexOf("singularity_avatar"),targetType=catalog.unitIdByTypeIndex.indexOf("singularity_colossus");
const type=(id:string)=>catalog.unitIdByTypeIndex.indexOf(id);
const row=(slot:number,typeIndex:number,x:number,owner:number,patch:Partial<SnapshotEntity>={}):SnapshotEntity=>({slot,typeIndex,owner,posX:x*SCALE,posY:40*SCALE,facing:0,hp:100,hpMax:100,flags:EntityFlag.Alive,animBits:0,cooldownTicks:0,...patch});
const left=row(1,avatarType,40,0),right=row(2,targetType,44,1),point={x:43.7,y:1.55,z:40};
const frame=(tick:number,entities:SnapshotEntity[],contacts:number[]=[]):RenderSnapshot=>({tick,entities,buildings:[],contacts:Int32Array.from(contacts),confirmedDeaths:new Set(),destroyedBuildings:new Set(),resources:[],playerCivIndex:[0,1]});
const name="Avatar · Crimson/Violet Echoes & Twin-Weave Seal";
const camera=new OrthographicCamera(-12,12,12,-12,.1,80);camera.position.set(47,5,46);camera.lookAt(42,0,40);camera.updateMatrixWorld();
function layer(){const vfx=new VfxLayer(false);vfx.setCatalog(catalog);vfx.setProfiles(profiles);vfx.setUnitRanges(catalog.unitIdByTypeIndex.map(id=>profiles.get(id)?.range??1));return vfx;}
function draw(vfx:VfxLayer,s:RenderSnapshot,display=s.tick){vfx.ingest(s,false);vfx.ingest({...s,displayTick:display},true);vfx.update(16,camera);}
const era=(layer:VfxLayer)=>(layer as unknown as {era:EraEffects}).era;

describe("Avatar's 3D cosmetic echoes from ONE verified visible native event",()=>{
  it("uses the six distinct alternating local palm crests and contact bloom windows, with bounded real 3D render art",()=>{
    const group=new Group(),batch=new AvatarEchoEffects(group,false);
    expect(batch.activeCount).toBe(0);expect(group.children).toHaveLength(0);
    expect(batch.admit(10,left,right,point,false)).toBe(true);
    expect(batch.admit(10,left,right,point,false)).toBe(false);
    const mesh=group.getObjectByName(name) as InstancedMesh;
    const al=mesh.geometry.getAttribute("echoAlpha");
    const tint=mesh.instanceColor!;
    const peakKinds:number[]=[];
    for(const [j,crest] of AVATAR_CREST_TICKS.entries()){
      batch.step(10+crest);
      expect(mesh.visible).toBe(true);expect(mesh.count).toBeGreaterThan(0);
      expect(mesh.count).toBeLessThanOrEqual(batch.instanceCapacity);
      const hand=avatarEchoHand(left,j,crest);
      // Actual local palm glint is the earliest instance of each single
      // crest, near the correct model hand rather than the chest.
      let found=false;
      for(let i=0;i<mesh.count;i++){
        const a=mesh.instanceMatrix.array,k=i*16;
        expect([...a.slice(k,k+16)].every(Number.isFinite)).toBe(true);
        const t=Math.hypot(a[k+12]!-hand.x,a[k+13]!-hand.y,a[k+14]!-hand.z);
        if(t<.035&&al.getX(i)>.2){
          const rgb=[tint.getX(i),tint.getY(i),tint.getZ(i)];
          if(j%2===0&&rgb[0]!>rgb[2]!*1.6){found=true;peakKinds.push(0);break;}
          if(j%2===1&&rgb[2]!>rgb[0]!*1.3){found=true;peakKinds.push(1);break;}
        }
      }
      expect(found,"crest "+j).toBe(true);
      batch.step(10+crest+1.5);
      let bloom=false;
      for(let i=0;i<mesh.count;i++){
        const a=mesh.instanceMatrix.array,k=i*16;
        if(Math.hypot(a[k+12]!-point.x,a[k+13]!-point.y,a[k+14]!-point.z)<.01&&al.getX(i)>.1)bloom=true;
      }
      expect(bloom,"native point bloom "+j).toBe(true);
    }
    expect(peakKinds).toEqual([0,1,0,1,0,1]);
    batch.step(27.1);expect(mesh.count).toBeGreaterThanOrEqual(4); // final interwoven seal
    batch.step(28.6);expect(batch.activeCount).toBe(0);expect(mesh.visible).toBe(false);
    expect(batch.admitted).toBe(1);expect(batch.completed).toBe(1);
    expect(mesh.geometry.getAttribute("position").array.some((v,i)=>i%3===2&&v!==0)).toBe(true);
    batch.dispose();expect(group.children).toHaveLength(0);
  });
  it("caps concurrent events with no repeat admissions and resets at seek",()=>{
    const group=new Group(),batch=new AvatarEchoEffects(group,true);
    for(let i=0;i<14;i++)batch.admit(10,{...left,slot:i+10},right,point,false);
    expect(batch.activeCount).toBe(batch.capacity);expect(batch.admitted).toBe(batch.capacity);
    batch.step(11.25);const mesh=group.getObjectByName(name) as InstancedMesh;
    expect(mesh.count).toBeLessThanOrEqual(batch.instanceCapacity);
    batch.reset();expect(mesh.count).toBe(0);expect(mesh.visible).toBe(false);
    batch.dispose();
  });
  it("does not begin six echoes on HP alone, cooldown alone, wrong actor, hidden source, reused receiver or nonconsecutive pair",()=>{
    for(const next of [
      frame(11,[{...left,cooldownTicks:20},{...right,hp:90}]),
      frame(11,[{...left,cooldownTicks:20},right],[1,2]),
      frame(11,[{...left,cooldownTicks:20,typeIndex:type("singularity_vanguard")},{...right,hp:90}],[1,2]),
      frame(11,[{...left,cooldownTicks:20,flags:EntityFlag.Alive|EntityFlag.Stealthed},{...right,hp:90}],[1,2]),
      frame(11,[{...left,cooldownTicks:20},{...right,hpMax:90,hp:80}],[1,2]),
      frame(13,[{...left,cooldownTicks:20},{...right,hp:90}],[1,2]),
    ]){
      const f=layer();try{draw(f,frame(10,[left,right]));draw(f,next);expect(era(f).avatarEchoes?.admitted??0).toBe(0);}finally{f.dispose();}
    }
  });
  it("clears a real admitted cue when raw visibility, actor identity, pose continuity or confirmed contact continuity is lost",()=>{
    for(const actors of [
      [right],[left],[{...left,flags:EntityFlag.Alive|EntityFlag.Stealthed},right],
      [{...left,animBits:ANIM_BIT_MOVING},right],[{...left,owner:1},right],
      [left,{...right,posX:right.posX+2*SCALE}],
    ]){
      const f=layer();try{
        draw(f,frame(10,[left,right]));
        const event=frame(11,[{...left,cooldownTicks:20,animBits:ANIM_BIT_ATTACKING},{...right,hp:90}],[1,2]);
        draw(f,event);draw(f,event,12.25);
        expect(era(f).avatarEchoes?.admitted).toBe(1);
        draw(f,frame(12,actors));expect(era(f).avatarEchoes?.activeCount).toBe(0);
      }finally{f.dispose();}
    }
  });
  it("preserves native byte-identical actual results while the paired renderer admits a six-echo event",()=>{
    function setup(){
      const lobby=defaultSkirmishLobbyConfig(registry,19);Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:18,endAge:18});
      const rt=createDawnRuntime(registry,19,2,{lobby}),{session,world}=rt;
      const a=spawnCatalogUnit(session,{owner:0,contentId:"singularity_avatar",x:fx(40),y:fx(40),facing:0});
      const b=spawnCatalogUnit(session,{owner:1,contentId:"singularity_colossus",x:fx(44),y:fx(40),facing:fx(Math.PI)});
      enqueueCommand(world,{type:"attack",tick:world.tick,playerId:0,entityIds:[a],targetId:b,targetKind:"unit"});
      return {rt,a,b};
    }
    const a=setup(),b=setup(),f=layer();let prior:RenderSnapshot|undefined,observed=0,displayed=false,peak=0;
    try{
      for(let n=0;n<100;n++){
        const x=serializeSnapshot(a.rt),y=serializeSnapshot(b.rt);
        expect([x.tick,x.hashLo,x.hashHi]).toEqual([y.tick,y.hashLo,y.hashHi]);
        expect(Buffer.from(x.snapshot).equals(Buffer.from(y.snapshot))).toBe(true);
        expect([...x.contacts]).toEqual([...y.contacts]);
        const source=x.contacts.some((v,i)=>i%2===0&&v===a.a&&x.contacts[i+1]===a.b);
        if(source)observed++;
        const snap=applyFogToSnapshot({...decodeRenderSnapshot(x.snapshot),contacts:x.contacts},new Uint8Array(encodeFogPlane(a.rt)),a.rt.world.match.mapWidth,0,prior);
        prior=snap;draw(f,snap);draw(f,snap,snap.tick+.25);
        const mesh=f.group.getObjectByName(name) as InstancedMesh|undefined;
        peak=Math.max(peak,mesh?.count??0);displayed ||= !!mesh?.visible;
        stepDawnRuntime(a.rt,"none");stepDawnRuntime(b.rt,"none");
      }
      expect(observed).toBeGreaterThan(0);
      expect(era(f).avatarEchoes?.admitted).toBeGreaterThan(0);expect(era(f).avatarEchoes!.admitted).toBeLessThanOrEqual(observed);
      expect(displayed).toBe(true);expect(peak).toBeGreaterThan(2);
      console.log("AVATAR_NATIVE_ECHO",JSON.stringify({ticks:100,observed,admitted:era(f).avatarEchoes!.admitted,peak,displayed}));
    }finally{f.dispose();}
  });
});
