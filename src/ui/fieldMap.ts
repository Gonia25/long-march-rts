import { trainsHere } from "../sim/data/forts";
import { availableMercenaries } from "../sim/data/mercenaryRoster";
import type { DataRegistry } from "../sim/data/registry";
import type { InputController } from "../input/InputController";
import type { InputHudState, InputWorldView } from "../input/types";
import { drawMinimap, minimapNormFromEvent } from "./minimap";
import { mapRelationDescription, mapRelationLegend } from "./hud/mapRelationColors";
import { emblemIcon } from "../render/age1/emblems";
import { hearthOwner } from "./hearth";
import { objectivePoint } from "./objective";
import { objectiveMap } from "./objectiveMap";

type Intent="look"|"move"|"attackMove"|"patrol"|"rally";
const CAPTION:Record<Intent,string>={look:"Look",move:"Move",attackMove:"Advance",patrol:"Patrol",rally:"Rally"};
const HINT:Record<Intent,string>={
  look:"Tap to travel or drag to survey",
  move:"Tap to send your selection",
  attackMove:"Tap to advance and engage",
  patrol:"Tap to set a patrol destination",
  rally:"Tap to set a rally point",
};

export interface FieldMap {
  close():void;
  update(world:InputWorldView,state:InputHudState):void;
}

/** A larger view of the same visible-world cache. It never consults the
 * worker for units, buildings, wildlife or deposits hidden behind fog. */
export function openFieldMap(root:HTMLElement,registry:DataRegistry,controller:InputController,
  getWorld:()=>InputWorldView,feedback:(message:string)=>void):FieldMap {
  const doc=root.ownerDocument;
  const shade=doc.createElement("div");
  shade.dataset.testid="field-map";
  shade.className="lm-survey";
  const card=doc.createElement("section");
  card.setAttribute("role","dialog");
  card.setAttribute("aria-label","Field map");
  card.setAttribute("aria-modal","true");
  const side=doc.createElement("aside");
  const header=doc.createElement("header");
  const label=doc.createElement("strong");
  label.textContent="Field map";
  const home=registry.civilizations[hearthOwner(getWorld())];
  if(home)header.append(emblemIcon(doc,home.id));
  const done=doc.createElement("button");
  done.type="button";done.textContent="Done";done.dataset.testid="map-close";
  header.append(label,done);
  const close=()=>{
    if(!shade.isConnected)return;
    shade.remove();
    root.querySelector<HTMLButtonElement>('[data-testid="map-expand"]')?.focus({preventScroll:true});
  };
  done.onclick=close;
  shade.addEventListener("pointerdown",e=>{if(e.target===shade)close();});
  const selection=doc.createElement("div");
  selection.className="lm-map-party";
  const actions=doc.createElement("nav");
  const note=doc.createElement("p");
  const key=doc.createElement("footer");
  key.dataset.testid="map-legend";
  key.setAttribute("aria-label","Map legend");
  const sheet=doc.createElement("canvas");
  sheet.dataset.testid="map-sheet";
  let legendSignature="";
  const updateLegend=(world:InputWorldView)=>{
    const description=mapRelationDescription(world);
    if(description===legendSignature)return;
    legendSignature=description;
    sheet.setAttribute("aria-label","Live terrain and visible forces · "+description);
    const markers=mapRelationLegend(world).map(mark=>[mark.label,mark.legend] as const);
    key.replaceChildren();
    for(const [text,ink] of [...markers,...[["Food","#ff6751"],["Water","#75dfff"],["Wood","#73934b"],["Stone","#eeeae0"],["Gold","#ffda46"],["Copper","#ff9355"]] as const]){
      const tag=doc.createElement("span");tag.textContent=text;tag.style.setProperty("--pin",ink);key.append(tag);
    }
  };
  updateLegend(getWorld());
  let intent:Intent="look";
  const buttons=new Map<Intent,HTMLButtonElement>();
  const choose=(action:Intent)=>{
    intent=action;
    for(const [k,b] of buttons)b.setAttribute("aria-pressed",String(k===action));
    note.textContent=HINT[intent];
    sheet.dataset.intent=action;
  };
  for(const action of Object.keys(CAPTION) as Intent[]) {
    if(action==="patrol"&&!(getWorld().gameplayRulesVersion===2&&getWorld().patrolAvailable))continue;
    const b=doc.createElement("button");
    b.type="button";b.dataset.testid="map-"+action;
    b.textContent=CAPTION[action];
    b.onclick=()=>choose(action);
    buttons.set(action,b);
    actions.append(b);
  }
  choose(controller.getState().patrolArmed?"patrol":controller.getState().attackMoveArmed?"attackMove":"look");
  const order=(x:number,y:number)=>{
    if(intent==="look")controller.hudAction({type:"minimapTap",nx:x,ny:y});
    else {
      if(buttons.get(intent)?.disabled)return;
      controller.hudAction({type:"mapOrder",order:intent,nx:x,ny:y});
      feedback(intent==="rally"?"Rally point set":intent==="move"?"Moving to map point":intent==="patrol"?"Patrol destination set":"Advancing to map point");
    }
    close();
  };
  const hubs=objectiveMap(doc,getWorld(),index=>{
    const view=getWorld();
    const target=objectivePoint(view,index);
    if(target)order(target.x/view.mapWidth,target.y/view.mapHeight);
  });
  side.append(header,selection,actions,note);
  if(hubs)side.append(hubs.host);
  side.append(key);
  card.append(sheet,side);shade.append(card);root.append(shade);
  done.focus({preventScroll:true});
  let id:number|undefined;
  let start={x:0,y:0};
  let moved=false;
  const point=(e:PointerEvent)=>minimapNormFromEvent(sheet,e);
  const place=(e:PointerEvent)=>{
    const {x,y}=point(e);
    const grid=String.fromCharCode(65+Math.min(7,Math.floor(x*8)))+(1+Math.min(7,Math.floor(y*8)));
    note.textContent=HINT[intent]+" · "+grid;
  };
  sheet.onpointerleave=()=>{note.textContent=HINT[intent];};
  const pan=(e:PointerEvent)=>{
    const {x,y}=point(e);
    controller.hudAction({type:"minimapDrag",nx:x,ny:y});
  };
  sheet.onpointerdown=e=>{
    if(id!==undefined||e.button!==0)return;
    e.preventDefault();
    id=e.pointerId;
    start={x:e.clientX,y:e.clientY};moved=false;
    sheet.setPointerCapture(id);
  };
  sheet.onpointermove=e=>{
    place(e);
    if(id!==e.pointerId)return;
    if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>6)moved=true;
    if(moved && intent==="look")pan(e);
  };
  sheet.onpointerup=e=>{
    if(id!==e.pointerId)return;
    id=undefined;
    if(intent==="look") {
      pan(e);
      if(!moved)close();
      return;
    }
    const {x,y}=point(e);
    if(moved || Math.hypot(e.clientX-start.x,e.clientY-start.y)>8)return;
    order(x,y);
  };
  sheet.onlostpointercapture=sheet.onpointercancel=e=>{if(e.pointerId===id)id=undefined;};
  let lastTick=-1,lastSize=0,lastText="";
  let lastCamera:InputWorldView["viewport"];
  let lastRelations:InputWorldView["playerRelations"];
  return {
    close,
    update(world,state) {
      if(!shade.isConnected||state.pausedMenu)return close();
      const size=sheet.clientWidth;
      if(!size || (lastTick===world.tick && lastCamera===world.viewport && lastRelations===world.playerRelations && size===lastSize))return;
      if(size!==lastSize){
        const dpr=Math.min(2,doc.defaultView?.devicePixelRatio??1);
        sheet.width=sheet.height=Math.round(size*dpr);
        lastSize=size;
      }
      lastCamera=world.viewport;
      lastTick=world.tick;
      lastRelations=world.playerRelations;
      updateLegend(world);
      hubs?.update(world);
      const selected=new Set(state.selectedBuildings);
      const buildings=world.buildings.filter(b=>selected.has(b.slot)&&b.alive&&b.owner===world.playerId);
      const rallyBuildings=buildings.filter(b=>world.report?.workshops[b.slot]?.ready!==false &&
        (registry.units.some(u=>trainsHere(registry,b.typeId,u,world.age))||availableMercenaries(registry,b.typeId,world.age).length>0));
      const b=buildings.find(b=>b.slot===state.selectedBuildings[0])??buildings[0];
      const n=state.selectedUnits.length;
      const canMove=n>0 && !state.placement;
      const canRally=rallyBuildings.length>0 && !state.placement;
      const text=state.placement?"Placing a building":n?n+" selected":
        buildings.length>1?buildings.length+" buildings · "+rallyBuildings.length+" rally-ready":
        b?registry.buildingsById.get(b.typeId)?.name??"Building":"No selection";
      if(text!==lastText){selection.textContent=text;lastText=text;}
      for(const [k,btn] of buttons) {
        const disabled=k==="rally"?!canRally:k!=="look"&&!canMove;
        if(btn.disabled!==disabled)btn.disabled=disabled;
        const hidden=k==="rally"?!b:!!b&&k!=="look";
        if(btn.hidden!==hidden)btn.hidden=hidden;
      }
      if(buttons.get(intent)?.disabled)choose("look");
      const ctx=sheet.getContext("2d");
      if(!ctx)return;
      drawMinimap(ctx,sheet.width,sheet.height,world,registry);
      const dx=sheet.width/world.mapWidth,dy=sheet.height/world.mapHeight;
      const chosen=new Set(state.selectedUnits);
      ctx.strokeStyle="#fff6bb";ctx.lineWidth=2*sheet.width/size;
      for(const u of world.entities) {
        if(!u.alive||u.owner!==world.playerId||!chosen.has(u.slot))continue;
        ctx.beginPath();ctx.arc(u.x*dx,u.y*dy,6*sheet.width/size,0,Math.PI*2);ctx.stroke();
      }
      for(const b of buildings){
      const fp=registry.buildingsById.get(b.typeId)?.footprint.split("x");
      const x=(b.tileX+Number(fp?.[0]??1)/2)*dx,y=(b.tileY+Number(fp?.[1]??1)/2)*dy;
      const r=world.report?.workshops[b.slot]?.rally;
      ctx.beginPath();ctx.arc(x,y,10*sheet.width/size,0,Math.PI*2);ctx.stroke();
      if(r){
        ctx.save();
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(r.x*dx,r.y*dy);ctx.setLineDash([6,5]);ctx.stroke();
        ctx.translate(r.x*dx,r.y*dy);ctx.scale(sheet.width/size,sheet.width/size);
        ctx.fillStyle="#fff0b0";ctx.fillRect(-1,-18,2,18);
        ctx.beginPath();ctx.moveTo(0,-18);ctx.lineTo(12,-14);ctx.lineTo(0,-10);ctx.fill();
        ctx.restore();
      }
      }
    },
  };
}
