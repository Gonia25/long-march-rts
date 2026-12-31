import type { IsometricRenderer } from "../render/IsometricRenderer";
import type { LightPreset } from "../render/lighting/skylight";
import { duelCamera } from "./duelCamera";
import "./photo.css";

type Location={x:number; z:number; yaw:number; pitch:number; zoom:number};
const presets:Record<LightPreset,string>={noon:"Daylight",amber:"Sunset",blue:"Blue hour"};

/** The game is paused throughout. Keep fog and explored buildings from the
 * last player snapshot. There is no second world, camera or WebGL context. */
export function openPhoto(root:HTMLElement,renderer:IsometricRenderer,scale:number,tick:number):void{
  if(root.querySelector(".lm-photo"))return;
  const cam=renderer.cameraController;
  const read=():Location=>({...cam.getTarget(),yaw:cam.getYawDeg(),pitch:cam.getPitchDeg(),zoom:cam.getZoomTiles()});
  const old=read();
  const box=document.createElement("dialog");
  box.className="lm-photo";box.setAttribute("aria-label","Photo mode");box.dataset.testid="photo";
  const surface=document.createElement("div");
  surface.dataset.testid="photo-view";
  const toolbar=document.createElement("div");
  toolbar.className="lm-photo-tools";
  const controls=document.createElement("div");
  controls.className="lm-photo-angles";
  const message=document.createElement("output");
  message.setAttribute("aria-live","polite");
  const button=(host:HTMLElement,id:string,label:string,hint:string,fn:()=>void)=>{
    const b=document.createElement("button");
    b.type="button";b.title=hint;b.setAttribute("aria-label",hint);
    b.textContent=label;b.dataset.testid="photo-"+id;
    b.addEventListener("click",fn);host.append(b);
    return b;
  };
  let signs=false,light:LightPreset="noon";
  let active=true,queued=0,nonce=0;
  const abort=new AbortController(),signal=abort.signal;
  const schedule=()=>{
    if(!active||queued)return;
    queued=requestAnimationFrame(()=>{
      queued=0;
      renderer.setPortrait(true,light,signs);
      renderer.render(0);
    });
  };
  const hints=()=>{
    const stamp=++nonce;
    message.textContent="Drag to frame · Pinch to zoom · Twist to turn";
    window.setTimeout(()=>{if(stamp===nonce)message.textContent="";},3500);
  };
  const restore=()=>{
    cam.portraitPitch(old.pitch);cam.jumpToWorld(old.x,old.z);cam.setYawDeg(old.yaw);cam.setZoomTiles(old.zoom);
    light="noon";signs=false;update();
  };
  const rotate=(yaw:number)=>{cam.rotateBy(yaw);schedule();};
  const tilt=(pitch:number)=>{cam.portraitPitch(cam.getPitchDeg()+pitch);schedule();};
  const zoom=(factor:number)=>{cam.setZoomTiles(cam.getZoomTiles()*factor);schedule();};
  const exit=button(toolbar,"exit","Back",root.matches(".lm-replay")?"Back to replay":"Back to pause menu",()=>box.close());
  const mood=button(toolbar,"light","Daylight","Change the light",()=>{
    light=light==="noon"?"amber":light==="amber"?"blue":"noon";update();
  });
  if(!renderer.hasLightingPresets)mood.hidden=true;
  const marks=button(toolbar,"signs","Markers","Show team markers",()=>{signs=!signs;update();});
  const update=()=>{
    mood.textContent=presets[light];
    marks.setAttribute("aria-pressed",String(signs));
    schedule();
  };
  button(toolbar,"reset","Reset","Return to the original view",restore);
  let link="";
  const photo=document.createElement("a");
  photo.download="Long-March-Hearth-"+tick+".png";
  photo.dataset.testid="photo-download";
  photo.textContent="Download PNG";photo.hidden=true;
  const capture=button(toolbar,"save","Save PNG","Save the current view as a PNG",()=>{
    capture.disabled=true;
    const stamp=++nonce;
    message.textContent="Capturing…";
    renderer.setPortrait(true,light,signs);
    void renderer.photograph().then(blob=>{
      if(!active)return;
      if(link)URL.revokeObjectURL(link);
      photo.href=link=URL.createObjectURL(blob);
      photo.hidden=false;
      photo.click();
      message.textContent="Photo ready";
      window.setTimeout(()=>{if(stamp===nonce)message.textContent="";},2200);
    }).catch(()=>{message.textContent="Unable to save. Try hiding the controls and taking a screenshot.";})
      .finally(()=>{capture.disabled=false;});
  });
  const clean=(hidden:boolean)=>{
    box.classList.toggle("lm-photo-clean",hidden);
    if(!hidden)hints();
  };
  button(controls,"left","↶","Turn left",()=>rotate(-15));
  button(controls,"right","↷","Turn right",()=>rotate(15));
  button(controls,"lower","Lower","Lower the camera",()=>tilt(-5));
  button(controls,"raise","Raise","Raise the camera",()=>tilt(5));
  button(controls,"out","−","Zoom out",()=>zoom(1.25));
  button(controls,"in","+","Zoom in",()=>zoom(.8));
  button(controls,"hide","Hide","Hide controls. Tap to restore.",()=>clean(true));
  const images=document.createElement("div");
  images.className="lm-photo-files";images.append(message,photo);
  box.append(surface,toolbar,controls,images);
  root.append(box);
  duelCamera(surface,cam,scale,schedule,signal);
  surface.onclick=()=>{if(box.classList.contains("lm-photo-clean"))clean(false);};
  window.addEventListener("keydown",ev=>{
    if(ev.metaKey||ev.ctrlKey||ev.altKey)return;
    const keys:Record<string,()=>void>={
      Escape:()=>box.close(),h:()=>clean(!box.classList.contains("lm-photo-clean")),
      ArrowLeft:()=>rotate(-10),ArrowRight:()=>rotate(10),ArrowUp:()=>tilt(4),ArrowDown:()=>tilt(-4),
      "+":()=>zoom(.88),"=":()=>zoom(.88),"-":()=>zoom(1.15),Home:restore,
    };
    const fn=keys[ev.key];
    if(fn){ev.preventDefault();ev.stopPropagation();fn();}
  },{signal,capture:true});
  window.addEventListener("resize",schedule,{signal});
  box.onclose=()=>{
    active=false;abort.abort();cancelAnimationFrame(queued);
    if(link){const oldLink=link;window.setTimeout(()=>URL.revokeObjectURL(oldLink),30000);}
    renderer.setPortrait(false);
    cam.portraitPitch();cam.setZoomTiles(old.zoom);cam.jumpToWorld(old.x,old.z);cam.setYawDeg(old.yaw);
    renderer.render(0);
    root.classList.remove("lm-framing");
    box.remove();
    root.querySelector<HTMLButtonElement>('[data-testid="pause-photo"],[data-testid="replay-photo"]')?.focus({preventScroll:true});
  };
  root.classList.add("lm-framing");
  box.showModal();
  cam.portraitPitch(old.pitch);
  exit.focus();hints();update();
}
