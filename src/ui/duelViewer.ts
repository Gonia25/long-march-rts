import {visibleTreatments,visibleConversions} from "../sim/world/visibleTreatments";
import {visibleMachineLogistics} from "../sim/world/visibleMachineLogistics";
import { fordCheckpoint } from "./riverBattle";
import type { LocalMatch } from "./singlePlayer";
import { hearthUnitStats } from "../sim/data/hearthBonuses";
import { IsometricRenderer, catalogFromRegistry } from "../render/index";
import { resetAge1Spread, tickAge1Spread } from "../render/age1/units/spread";
import { emblemIcon } from "../render/age1/emblems";
import { decodeRenderSnapshot } from "../render/snapshot";
import { visibleContacts,visibleStatusContacts } from "../sim/world/visibleContacts";
import { visibleBuildingActivity } from "../sim/world/buildingActivity";
import { getModernSim } from "../sim/systems/powerGrid";
import { friendlySupportMasks } from "../sim/world/friendlySupport";
import { interpolateSnapshots, applyFogToSnapshot } from "../render/visibleSnapshot";
import type { GraphicsQualityPreset, RenderSnapshot } from "../render/types";
import { encodeLmr1Snapshot, stepDawnRuntime, restoreDawnGame } from "../sim/simWorker";
import { createDuelPlaybackRuntime } from "./duelPlayback";
import { SIM_TICK_HZ } from "../sim/world/clock";
import { DuelReader, readDuel, duelFingerprint, type DuelTape } from "../sim/serialization/duelTape";
import { ObservedTiles } from "../sim/world/siteDisplay";
import type { DataRegistry } from "../sim/data/registry";
import type { AudioEngine } from "../audio/audioEngine";
import { duelCamera } from "./duelCamera";
import { BattleFocus } from "./duelFocus";
import { openPhoto } from "./photo";
import { resolveTerrainTheme } from "../terrainThemes";
import { applyGraphicsDisplaySettings } from "./playerSettings";
import "./duelViewer.css";

const clock=(ticks:number)=>{
  const seconds=Math.floor(ticks/SIM_TICK_HZ);
  return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
};
/** Deliberately isolated from live input, worker, checkpoint and victory code.
 * The only input to the simulator is the sequence of accepted orders. */
export async function watchDuel(root:HTMLElement,registry:DataRegistry,tape:DuelTape,
    audio:AudioEngine,quality:GraphicsQualityPreset,join?:(state:LocalMatch)=>void):Promise<void> {
  if(root.querySelector(".lm-replay"))return;
  const box=document.createElement("dialog");
  box.className="lm-replay";
  box.dataset.testid="duel-replay";
  box.setAttribute("aria-label","Duel replay");
  const canvas=document.createElement("canvas");
  canvas.dataset.testid="replay-canvas";
  const bar=document.createElement("header");
  const title=document.createElement("strong");
  title.textContent=join?"River Valley":"Replay";
  bar.append(title);
  const tray=document.createElement("footer");
  const message=document.createElement("span");
  message.setAttribute("role","status");
  message.textContent="Preparing the replay…";
  const button=(host:HTMLElement,id:string,name:string,fn:()=>void)=>{
    const b=document.createElement("button");
    b.type="button";b.dataset.testid="replay-"+id;b.textContent=name;
    b.addEventListener("click",fn);host.append(b);
    return b;
  };
  const exit=button(bar,"exit","Exit",()=>box.close());
  box.append(canvas,bar,tray,message);
  root.append(box);
  const abort=new AbortController(),signal=abort.signal;
  let alive=true,raf=0,renderer:IsometricRenderer|undefined;
  const close=()=>{
    if(!alive)return;
    alive=false;
    cancelAnimationFrame(raf);
    abort.abort();
    audio.resetMatch();
    resetAge1Spread();
    renderer?.dispose();
    box.remove();
  };
  box.onclose=close;
  box.showModal();
  // Give Safari a frame to show the status and Exit button before baking kits.
  await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
  if(!alive)return;
  try{
    const recording=readDuel(tape);
    const {header}=recording;
    const {durationTicks:total,lobby}=header;
    if(!lobby||!tape.finalState)throw Error("Missing match details");
    const catalog=catalogFromRegistry(registry);
    const start=()=>createDuelPlaybackRuntime(registry,tape,header);
    const checkpoint=join ? await fordCheckpoint().catch(()=>undefined) : undefined;
    if(!alive)return;
    let game=start();
    if(checkpoint)restoreDawnGame(game,checkpoint.binary,checkpoint.history);
    const scale=navigator.webdriver?.5:1;
    const w=()=>Math.max(1,Math.floor(canvas.clientWidth*scale)),h=()=>Math.max(1,Math.floor(canvas.clientHeight*scale));
    let width=w(),height=h();
    const r=renderer=new IsometricRenderer({canvas,registry,catalog,quality,width,height,hearthOnly:true,
      mapWidthTiles:game.mapWidth,mapHeightTiles:game.mapHeight});
    audio.connectDisplayContactRenderer(r);
    applyGraphicsDisplaySettings(r);
    r.setTerrainTheme(resolveTerrainTheme(lobby.terrainTheme,lobby.startAge));
    const camera=r.cameraController;
    r.setMapSize(game.mapWidth,game.mapHeight);
    const revealed=new Uint8Array(game.mapWidth*game.mapHeight).fill(2);
    const terrain=()=>{
      const {tiles,occupied,elevation}=game.world.match;
      r.setWorldTerrain({width:game.mapWidth,height:game.mapHeight,tiles:tiles.slice(),occupied:occupied.slice(),elevation:elevation.slice()});
      return new ObservedTiles(game.world.match);
    };
    let observed=terrain();
    let reader=new DuelReader(recording,tape.late);
    if(checkpoint)reader.resumeAt(checkpoint.tick);
    const decode=(old?:RenderSnapshot)=>{
      const frame=decodeRenderSnapshot(encodeLmr1Snapshot(game.world));
      frame.friendlySupportMasks=friendlySupportMasks(game.world);
      frame.buildingActivity=visibleBuildingActivity(game.world,0,revealed,
        registry.buildings.findIndex(b=>b.id==="power_plant"),getModernSim(game.world)?.powerGenerated[0]??0);
      frame.slingReleases=game.slingReleases;
      frame.contacts=visibleContacts(game.world,0,revealed);
      frame.statusPairs=visibleStatusContacts(game.world,0,revealed);
      frame.treatmentPairs=visibleTreatments(game.world,0,revealed);
      frame.machineLogistics=visibleMachineLogistics(game.world,0,revealed);
      frame.conversionPairs=visibleConversions(game.world,0,revealed);
      return applyFogToSnapshot(frame,revealed,game.mapWidth,0,old);
    };
    let previous:RenderSnapshot|undefined,current=decode();
    const camps=[0,1].map(index=>{
      const b=current.buildings.find(o=>o.owner===index && catalog.buildingIdByTypeIndex[o.typeIndex]==="home_base");
      return b?{x:b.tileX+2.6,z:b.tileY+2.6}:{x:game.mapWidth*.5,z:game.mapHeight*.5};
    });
    const lens=new BattleFocus();
    let following=false;
    const track=button(bar,"follow","Follow battle",()=>{
      follow(!following);
      if(following&&lens.point)camera.jumpToWorld(lens.point.x,lens.point.z);
    });
    const follow=(value:boolean)=>{following=value;track.setAttribute("aria-pressed",String(value));};
    const look=(index:number)=>{
      follow(false);
      const base=camps[index]!;
      camera.jumpToWorld(base.x,base.z);
    };
    camps.forEach((_,index)=>{
      const civ=registry.civilizations.find(c=>c.id===lobby.slots[index]?.civId);
      const b=button(bar,"home-"+index,"",()=>look(index));
      const tag=document.createElement("span");
      tag.textContent=civ?.name.split(" ")[0]??"Camp "+(index+1);
      const label=civ?.name??tag.textContent;
      b.title=label;b.setAttribute("aria-label","Visit "+label);
      if(civ)b.append(emblemIcon(document,civ.id));
      b.append(tag);bar.insertBefore(b,track);
    });
    if(join && checkpoint){
      const take=button(bar,"join","Take command",()=>{
        if(!alive)return;
        box.close();
        close();
        join(checkpoint);
      });
      take.title="Fight as Valen at 4:33. The nine raiders are in group 1.";
    }
    const photo=button(bar,"photo","Photo",()=>{
      if(search>=0||scrubbing||!box.dataset.ready)return;
      play(false);
      openPhoto(box,r,scale,game.world.tick);
    });
    photo.title="Pause to compose a photograph";
    bar.append(exit);
    let running=true,speed=1;
    const toggle=button(tray,"play","Pause",()=>{
      if(game.world.tick>=total)seek(0,true);
      else play(!running);
    });
    const rate=button(tray,"speed","1×",()=>{
      speed=speed===8?1:speed*2;
      rate.textContent=speed+"×";
    });
    rate.title="Playback speed";
    const slider=document.createElement("input");
    slider.type="range";slider.min="0";slider.max=String(total);slider.step="1";slider.value="0";
    slider.setAttribute("aria-label","Replay time");slider.dataset.testid="replay-time";
    const counter=document.createElement("output");counter.dataset.testid="replay-clock";
    tray.append(slider,counter);
    if(tape.firstClash)button(tray,"clash","First clash",()=>{
      follow(true);
      seek(Math.max(0,tape.firstClash!-14),true);
    });
    button(tray,"wider","−",()=>camera.setZoomTiles(camera.getZoomTiles()+5)).title="Zoom out";
    button(tray,"closer","+",()=>camera.setZoomTiles(camera.getZoomTiles()-5)).title="Zoom in";
    let then=performance.now(),carry=0;
    let scrubbing=false,priorPlay=true,search=-1;
    const play=(active:boolean)=>{
      running=active;
      toggle.textContent=active?"Pause":game.world.tick===total?"Replay":"Play";
      audio.setPaused(!active);
      then=performance.now();
    };
    const healer=registry.unitsById.get("hearth_shaman");
    const resetSound=()=>{
      audio.resetMatch();
      audio.setCatalog({buildings:catalog.buildings,unitIdByTypeIndex:catalog.unitIdByTypeIndex,
        hearthCivilizations:registry.civilizations.map(c=>c.id),
        healingRanges:registry.civilizations.map((_,i)=>healer?hearthUnitStats(registry,i,healer).range:6),
        buildingIdByTypeIndex:catalog.buildingIdByTypeIndex,resourceIdByIndex:catalog.resources.map(x=>x.id)});
    };
    const seek=(tick:number,resume:boolean)=>{
      scrubbing=false;
      search=Math.max(0,Math.min(tick,total));
      priorPlay=resume;
      play(false);
      carry=0;
      message.textContent="Moving to "+clock(search)+"…";
      delete box.dataset.verified;
      lens.reset();
      if(checkpoint && search>=checkpoint.tick && (game.world.tick>search||game.world.tick<checkpoint.tick)) {
        game=start();
        restoreDawnGame(game,checkpoint.binary,checkpoint.history);
        reader=new DuelReader(recording,tape.late);
        reader.resumeAt(checkpoint.tick);
        observed=terrain();
      }else if(game.world.tick>search) {
        game=start();
        reader=new DuelReader(recording,tape.late);
        observed=terrain();

      }
    };
    slider.oninput=()=>{
      if(!scrubbing){priorPlay=running;play(false);}
      scrubbing=true;
      counter.textContent=clock(+slider.value)+" / "+clock(total);
    };
    slider.onchange=()=>seek(+slider.value,priorPlay);
    slider.onpointercancel=()=>{scrubbing=false;play(priorPlay);};
    document.addEventListener("visibilitychange",()=>{
      if(document.hidden){play(false);priorPlay=false;}
    },{signal});
    window.addEventListener("keydown",ev=>{
      if(box.classList.contains("lm-framing"))return;
      if(ev.key==="Escape"){ev.preventDefault();box.close();return;}
      if(ev.target===slider||ev.altKey||ev.ctrlKey||ev.metaKey)return;
      if(ev.key===" "&&ev.target instanceof HTMLButtonElement)return;
      if(ev.key===" "){ev.preventDefault();if(!ev.repeat)toggle.click();}
      if(ev.key==="ArrowRight"||ev.key==="ArrowLeft"){
        ev.preventDefault();seek(game.world.tick+(ev.key==="ArrowRight"?200:-200),running);
      }
    },{signal});
    duelCamera(canvas,camera,scale,()=>follow(false),signal);
    look(0);
    camera.setZoomTiles(width>height?28:20);
    const atFord=()=>{
      if(!checkpoint)return;
      follow(true);
      const location={x:checkpoint.camera.x,z:checkpoint.camera.z};
      lens.reset(location);
      camera.jumpToWorld(location.x,location.z);
      camera.setZoomTiles(width>height?19:16);
    };
    if(checkpoint) {
      atFord();
      button(tray,"ford","The raid",()=>{seek(checkpoint.tick,true);atFord();});
    }
    const advance=()=>{
      reader.enqueue(game.world);
      stepDawnRuntime(game,"none");
    };
    const renderSound=()=>{
      const target=camera.getTarget();
      audio.startMatchAudio();
      audio.updateAmbience(target.x,target.z,camera.getZoomTiles(),current,camera.getYawDeg());
    };
    const finished=()=>{
      const synced=duelFingerprint(game.world)===tape.finalState;
      message.textContent=synced?(tape.surrender?"Surrender · Replay complete":"Replay complete"):
        "This recording differs from the current rules.";
      box.dataset.verified=String(synced);
      play(false);
    };
    const nowTime=()=>{
      if(scrubbing)return;
      slider.value=String(game.world.tick);
      counter.textContent=clock(game.world.tick)+" / "+clock(total);
    };
    const fail=()=>{
      play(false);
      message.textContent="Unable to play this recording on this version.";
      box.dataset.verified="false";
    };
    let paint=true;
    const frame=(now:number)=>{
      if(!alive)return;
      try{
        const elapsed=Math.max(0,Math.min(150,now-then));
        then=now;
        if(width!==w() || height!==h()){width=w();height=h();r.resize(width,height);paint=true;}
        if(box.classList.contains("lm-framing")){
          paint=true;
          raf=requestAnimationFrame(frame);
          return;
        }
        if(search>=0) {
          const until=performance.now()+13;
          while(game.world.tick<search && performance.now()<until)advance();
          nowTime();
          if(game.world.tick<search){raf=requestAnimationFrame(frame);return;}
          previous=undefined;current=decode();
          r.resetPlayback();
          if(!lens.point) {
            const focus=lens.inspect(current);
            if(following&&focus)camera.jumpToWorld(focus.x,focus.z);
          }
          r.updateTiles(observed.changes(game.world.match,revealed));
          r.observeTick(current,revealed);
          search=-1;
          resetSound();
          audio.observeSnapshot(current,0);
          message.textContent="";
          delete box.dataset.verified;
          if(game.world.tick===total)finished();
          else play(priorPlay&&!document.hidden);
          if(running)renderSound();
          paint=true;
        }else if(running) {
          carry+=elapsed*speed*SIM_TICK_HZ/1000;
          let advanced=false;
          const until=performance.now()+15;
          while(carry>=1&&game.world.tick<total) {
            advance();
            carry-=1;
            advanced=true;
            previous=current;
            current=decode(previous);
            // A frame may span several ticks. Observe each visible release
            // and HP change once, even if a slower renderer skips its pose.
            const incident=lens.inspect(current,previous);
            if(incident&&following){
              const centre=camera.getTarget();
              if(Math.hypot(centre.x-incident.x,centre.z-incident.z)>camera.getZoomTiles()*.8)
                camera.jumpToWorld(incident.x,incident.z);
            }
            if(current.tick%4===0)r.updateTiles(observed.changes(game.world.match,revealed));
            r.observeTick(current,revealed);
            audio.observeSnapshot(current,0);
            if(performance.now()>until)break;
          }
          carry=Math.min(25,carry);
          if(advanced){
            renderSound();
            nowTime();
            if(game.world.tick===total)finished();
          }
          const focus=lens.point;
          if(following && focus){
            const at=camera.getTarget();
            const f=1-Math.exp(-elapsed*.006);
            camera.pan((focus.x-at.x)*f,(focus.z-at.z)*f);
          }
          paint=true;
        }
        const target=camera.getTarget();
        const view=[target.x,target.z,camera.getYawDeg(),camera.getZoomTiles()].join("/");
        if(paint || lastView!==view) {
          const delta=running?Math.min(elapsed*speed,150):0;
          tickAge1Spread(delta/1000);
          r.applySnapshot(interpolateSnapshots(previous,current,running?Math.min(1,carry):1),true);
          r.render(delta);
          lastView=view;paint=false;
        }
        raf=requestAnimationFrame(frame);
      }catch{fail();}
    };
    let lastView="";
    await Promise.race([r.prepareOpening(),new Promise(resolve=>window.setTimeout(resolve,3800))]);
    if(!alive)return;
    resetSound();resetAge1Spread();
    r.observeTick(current,revealed);
    audio.observeSnapshot(current,0);
    running=!document.hidden;
    play(running);nowTime();message.textContent="";
    if(running)renderSound();
    box.dataset.ready="true";
    if(checkpoint) {
      const hint=document.createElement("aside");
      hint.className="lm-replay-hint";
      hint.textContent="Take command starts at 4:33 with the blue army selected.";
      box.append(hint);
      window.setTimeout(()=>hint.remove(),6000);
    }
    raf=requestAnimationFrame(frame);
  }catch{
    box.dataset.verified="false";
    message.textContent="Unable to open this recording. Your saved game is unchanged.";
  }
}
