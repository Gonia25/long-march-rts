import type { IsometricCameraController } from "../render/IsometricCameraController";

type Point={x:number;y:number};
function measure(contacts:Map<number,Point>){
  const [a,b]=contacts.values();
  return !a ? null : !b?{...a,d:0,angle:0}:{
    x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,
    d:Math.hypot(a.x-b.x,a.y-b.y),
    angle:Math.atan2(b.y-a.y,b.x-a.x),
  };
}
export function duelCamera(canvas:HTMLElement,camera:IsometricCameraController,
  scale:number,manual:()=>void,signal:AbortSignal){
  const fingers=new Map<number,Point>();
  const anchor=(p:Point,q:Point,ratio:number,turn=0)=>{
    const hit=camera.pickWorld({x:p.x*2/canvas.clientWidth-1,y:1-p.y*2/canvas.clientHeight});
    if(!hit)return;
    if(ratio!==1)camera.setZoomTiles(camera.getZoomTiles()*ratio);
    if(turn!==0)camera.rotateBy(turn);
    const place=camera.worldToScreen(hit.x,0,hit.z);
    camera.panScreen(q.x*scale-place.x,q.y*scale-place.y);
    manual();
  };
  canvas.addEventListener("pointerdown",e=>{
    if(e.button!==0||fingers.size>=2)return;
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  },{signal});
  canvas.addEventListener("pointermove",e=>{
    if(!fingers.has(e.pointerId))return;
    const prev=measure(fingers);
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const next=measure(fingers);
    if(!prev||!next)return;
    if(prev.d>15&&next.d>15)anchor(prev,next,prev.d/next.d,(next.angle-prev.angle)*180/Math.PI);
    else anchor(prev,next,1);
  },{signal});
  const end=(e:PointerEvent)=>{fingers.delete(e.pointerId);};
  canvas.addEventListener("pointerup",end,{signal});
  canvas.addEventListener("pointercancel",end,{signal});
  canvas.addEventListener("lostpointercapture",end,{signal});
  canvas.addEventListener("wheel",e=>{
    e.preventDefault();
    const p={x:e.clientX,y:e.clientY};
    anchor(p,p,Math.exp(Math.max(-.4,Math.min(.4,e.deltaY*.0012))));
  },{signal,passive:false});
}
