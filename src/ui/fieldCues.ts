import { fortCapacity } from "../sim/data/forts";
import { SCALE } from "../sim/math/fixed";
import { drawPlan } from "./battlePlan";
import { hearthUnitStats } from "../sim/data/hearthBonuses";
import { hearthOwner } from "./hearth";
import { controlObjective } from "./objective";
import { drawControlZones, nearObjective } from "./objectiveMarkers";
import type { DataRegistry } from "../sim/data/registry";
import { parseFootprint } from "../sim/world/dataAccess";
import { pathIsCurving } from "../input/geometry";
import type { InputHudState, InputWorldView, PickAdapter, PlayerCommand, ScreenPoint } from "../input/types";

type Pulse={x:number;y:number;age:number;color:string;text:string;
  attack?:{slot:number;owner:number;typeId:string;building:boolean}};

/** Project the same map coordinates used for actual placement and gathering.
 * The canvas has no event handlers and remains hidden until a cue is needed. */
export class FieldCues {
  private readonly canvas:HTMLCanvasElement;
  private readonly ctx:CanvasRenderingContext2D | null;
  private pulses:Pulse[]=[];
  private lastDelivery=-1;
  private zoneView:InputWorldView["viewport"];
  private zoneOwners="";

  constructor(host:HTMLElement,private readonly registry:DataRegistry,private readonly pick:PickAdapter){
    const canvas=this.canvas=host.ownerDocument.createElement("canvas");
    canvas.style.cssText="position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none";
    canvas.setAttribute("aria-hidden","true");
    canvas.dataset.testid="field-cues";
    canvas.hidden=true;
    host.append(canvas);
    this.ctx=canvas.getContext("2d");
  }

  private center(world:InputWorldView,slot:number){
    const b=world.buildings.find(b=>b.slot===slot);
    if(!b) return;
    const fp=parseFootprint(this.registry.buildingsById.get(b.typeId)?.footprint??"1x1");
    return {x:b.tileX+fp.w*.5,y:b.tileY+fp.h*.5};
  }

  private command(world:InputWorldView,c:PlayerCommand){
    if(c.type==="attack"){
      const building=c.targetKind==="building";
      const target=(building?world.buildings:world.entities).find(u=>u.slot===c.targetId);
      if(!target)return;
      // A repeated order on one target refreshes its brackets. No stack of
      // rings, and no marker left behind on the empty tile of a runner.
      this.pulses=this.pulses.filter(p=>!p.attack);
      this.pulses.push({x:0,y:0,age:0,color:"#ffa66c",text:"",
        attack:{slot:target.slot,owner:target.owner,typeId:target.typeId,building}});
    }else if(c.type==="repair" || c.type==="populate" || c.type==="deliver"){
      const b=this.center(world,c.buildingSlot);
      const fort=c.type==="populate" && fortCapacity(this.registry,world.buildings.find(t=>t.slot===c.buildingSlot)?.typeId??"");
      if(b) this.pulses.push({...b,age:0,color:"#ffe5a7",text:c.type==="repair"?"Repair":c.type==="deliver"?"Deliver":
        fort?(c.entityIds.length?"Garrison":"Deploy"):"Settle"});
    }else if(c.type==="embark"){
      const ship=world.entities.find(u=>u.slot===c.transport);
      if(ship)this.pulses.push({x:ship.x,y:ship.y,age:0,color:"#aee4ee",text:"Board"});
    }else if(c.type==="patrol"){
      this.pulses.push({x:c.x/SCALE,y:c.y/SCALE,age:0,color:"#a9dce6",text:"Patrol"});
    }else if(c.type==="land"){
      this.pulses.push({x:c.x/SCALE,y:c.y/SCALE,age:0,color:"#aee4ee",text:"Land"});
    }else if(c.type==="gather"){
      const s=world.resources.find(r=>r.slot===c.siteId);
      if(s) this.pulses.push({x:s.tileX+.5,y:s.tileY+.5,age:0,color:"#e1f4ad",text:""});
    }
  }

  draw(dt:number,world:InputWorldView,state:InputHudState,commands:readonly PlayerCommand[],
    herd:readonly {slot:number;x:number;z:number}[],planned:readonly PlayerCommand[]=[]):void {
    const ctx=this.ctx;
    if(!ctx) return;
    for (const c of commands) this.command(world,c);
    const delivery=world.report?.lastDelivery;
    if (delivery && delivery.tick>this.lastDelivery) {
      this.lastDelivery=delivery.tick;
      const b=delivery.building===undefined?undefined:this.center(world,delivery.building);
      const r=this.registry.resources.types[delivery.index];
      if (b && r && world.tick-delivery.tick<4) {
        this.pulses.push({...b,age:0,color:"#ebf8b2",text:"+"+delivery.amount+" "+r.name});
      }
    }
    const path=state.dragPath;
    const drag=path && path.length>1;
    const slot=state.selectedBuildings[0];
    const rally=slot===undefined?undefined:world.report?.workshops[slot]?.rally;
    const placing=state.placement;
    const site=state.selectedSite==null?undefined:world.resources.find(r=>r.slot===state.selectedSite);
    const focus=state.observed?.kind==="unit"?state.observed.slot:state.selectedUnits.length===1?state.selectedUnits[0]:undefined;
    const single=focus===undefined?undefined:world.entities.find(e=>e.slot===focus);
    const targeting=single && state.armedAction && this.registry.unitsById.get(single.typeId)?.calamities?.some(c=>c.id===state.armedAction);
    const ranged=single && (targeting || single.typeId==="rock_slinger" || single.typeId==="hearth_shaman") ? single:undefined;
    const threats=world.era?.danger;
    const objective=controlObjective(world);
    const zones=objective && nearObjective(world,objective);
    const pressed=state.pressedUnit==null ? undefined : world.entities.find(u=>u.slot===state.pressedUnit);
    const transient=!!(threats?.length || pressed || planned.length || drag || rally || site || ranged || placing?.tiles.length || this.pulses.length);
    const active=!!(zones || transient);
    if(!zones || transient)this.zoneView=undefined;
    if(this.canvas.hidden===active) this.canvas.hidden=!active;
    if(!active) return;
    const size=this.pick.viewport();
    const scale=Math.min(1.5,window.devicePixelRatio || 1);
    const w=Math.round(size.width*scale),h=Math.round(size.height*scale);
    if(this.canvas.width!==w || this.canvas.height!==h) {
      this.canvas.width=w;
      this.canvas.height=h;
      ctx.setTransform(scale,0,0,scale,0,0);
      this.zoneView=undefined;
    }
    // The camera reuses its footprint until it moves. Keep a static zone on
    // the canvas without clearing and uploading the full surface each frame.
    if(zones && !transient && world.viewport) {
      const owners=objective.targets.map(t=>t.owner).join(",");
      if(this.zoneView===world.viewport && this.zoneOwners===owners)return;
      this.zoneView=world.viewport;
      this.zoneOwners=owners;
    }
    ctx.clearRect(0,0,size.width,size.height);
    ctx.save();
    ctx.lineJoin="round";
    ctx.lineCap="round";
    if(zones)drawControlZones(ctx,objective,world.playerId,this.pick);
    // An incoming strike is public. This ground footprint gives the
    // advertised warning without revealing a launch site or combatants.
    if(threats)for(const {x,y,radius,remaining} of threats){
      const p=this.pick.project(x,y);
      const u=this.pick.project(x+radius,y),v=this.pick.project(x,y+radius);
      const span=Math.hypot(u.x-p.x,v.x-p.x);
      if(p.x < -span || p.x>size.width+span || p.y < -span || p.y>size.height+span)continue;
      ctx.save();
      ctx.beginPath();
      for(let j=0;j<=64;j++){
        const a=j*Math.PI/32;
        ctx.lineTo(p.x+(u.x-p.x)*Math.cos(a)+(v.x-p.x)*Math.sin(a),p.y+(u.y-p.y)*Math.cos(a)+(v.y-p.y)*Math.sin(a));
      }
      ctx.strokeStyle="#39160b";ctx.lineWidth=4;ctx.stroke();
      ctx.setLineDash([10,6]);ctx.strokeStyle=remaining<=5?"#ffeb9a":"#ff7853";ctx.lineWidth=2.5;ctx.stroke();
      ctx.fillStyle=remaining<=5?"#fb361b2b":"#fb361b12";ctx.fill();
      ctx.restore();
    }
    if(ranged) {
      // Project the horizontal disc using the two actual ground axes, so it
      // remains accurate under rotation, zoom and different aspect ratios.
      const def=this.registry.unitsById.get(ranged.typeId);
      const radius=def?hearthUnitStats(this.registry,hearthOwner(world,ranged.owner),def).range:0;
      const p=this.pick.project(ranged.x,ranged.y);
      const u=this.pick.project(ranged.x+radius,ranged.y);
      const v=this.pick.project(ranged.x,ranged.y+radius);
      ctx.save();
      ctx.beginPath();
      for(let j=0;j<=60;j++){
        const a=j*Math.PI/30, c=Math.cos(a),s=Math.sin(a);
        ctx.lineTo(p.x+(u.x-p.x)*c+(v.x-p.x)*s,p.y+(u.y-p.y)*c+(v.y-p.y)*s);
      }
      ctx.setLineDash([6,7]);
      ctx.strokeStyle="#17110985";ctx.lineWidth=3.5;ctx.stroke();
      ctx.strokeStyle=state.observed?"#ffa786df":ranged.typeId==="hearth_shaman"?"#9bffc8c2":"#fff1c5bf";
      ctx.lineWidth=1.5;ctx.stroke();
      ctx.restore();
    }
    if(planned.length)drawPlan(ctx,planned,world,this.pick,this.registry);
    if(drag){
      const a=path[0]!,b=path[path.length-1]!;
      ctx.beginPath();
      if(state.lassoMode || pathIsCurving(path)){
        for(const p of path)ctx.lineTo(p.x,p.y);
        ctx.closePath();
      }else ctx.rect(a.x,a.y,b.x-a.x,b.y-a.y);
      ctx.fillStyle="rgba(125,190,255,.13)";
      ctx.strokeStyle="#fff6d8";
      ctx.lineWidth=1.5;
      ctx.fill();ctx.stroke();
    }
    if (placing) {
      for (let i=0;i<placing.tiles.length;i++) {
        const t=placing.tiles[i]!;
        const id=state.queuedFoundations[i]?.buildingId??placing.buildingId;
        const fp=parseFootprint(this.registry.buildingsById.get(id)?.footprint??"1x1");
        const good=placing.valid[i];
        this.foundation(ctx,t.tileX,t.tileY,fp.w,fp.h,!!good);
      }
    }
    if (rally && slot!==undefined) {
      const origin=this.center(world,slot);
      if(origin){
        const from=this.pick.project(origin.x,origin.y);
        const p=this.pick.project(rally.x,rally.y);
        ctx.strokeStyle="#f5d399";
        ctx.lineWidth=1.4;
        ctx.setLineDash([3,5]);
        ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(p.x,p.y);ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x,p.y-37);
        ctx.lineWidth=3.6;ctx.strokeStyle="#291807";ctx.stroke();
        ctx.lineWidth=1.7;ctx.strokeStyle="#ffe5a3";ctx.stroke();
        ctx.beginPath();ctx.moveTo(p.x,p.y-36);ctx.lineTo(p.x+23,p.y-29);ctx.lineTo(p.x,p.y-21);
        ctx.closePath();ctx.fillStyle="#224eaf";ctx.fill();ctx.stroke();
      }
    }
    const ring=(p:ScreenPoint,radius:number,color:string)=>{
      ctx.beginPath();
      ctx.ellipse(p.x,p.y,radius,radius*.54,0,0,Math.PI*2);
      ctx.strokeStyle="#282315b0";ctx.lineWidth=4;ctx.stroke();
      ctx.strokeStyle=color;ctx.lineWidth=1.8;ctx.stroke();
    };
    const brackets=(p:ScreenPoint,r:number,color:string)=>{
      ctx.beginPath();
      for(let i=0;i<4;i++){
        const a=(i+.5)*Math.PI*.5;
        ctx.moveTo(p.x+Math.cos(a-.41)*r,p.y+Math.sin(a-.41)*r*.63);
        ctx.ellipse(p.x,p.y,r,r*.63,0,a-.41,a+.41);
        ctx.moveTo(p.x+Math.cos(a)*(r+1),p.y+Math.sin(a)*(r+1)*.63);
        ctx.lineTo(p.x+Math.cos(a)*(r+5),p.y+Math.sin(a)*(r+5)*.63);
      }
      ctx.strokeStyle="#301a0dd9";ctx.lineWidth=4;ctx.stroke();
      ctx.strokeStyle=color;ctx.lineWidth=1.85;ctx.stroke();
    };
    if(pressed)brackets(this.pick.project(pressed.x,pressed.y),23,pressed.owner===world.playerId?"#fff1bb":"#ffac75");
    if(site){
      const a=herd.find(a=>a.slot===site.slot);
      const p=this.pick.project(a?.x??site.tileX+.5,a?.z??site.tileY+.5);
      const ref=this.pick.project((a?.x??site.tileX+.5)+1,a?.z??site.tileY+.5);
      const unit=Math.hypot((p.y-ref.y)*1.75,p.x-ref.x);
      ring(p,Math.max(14,unit*(a?.59:site.siteKind===6?1.09:.83)),"#ffdf95");
    }
    for(const pulse of this.pulses) {
      pulse.age+=Math.min(.1,dt);
      if(pulse.attack) {
        const a=pulse.attack;
        const target=(a.building?world.buildings:world.entities).find(t=>t.slot===a.slot && t.owner===a.owner && t.typeId===a.typeId);
        const pos=target && ("x" in target?target:this.center(world,a.slot));
        if(!pos){pulse.age=1;continue;}
        ctx.globalAlpha=Math.min(1,(1-pulse.age)*2.7);
        const p=this.pick.project(pos.x,pos.y);
        const q=this.pick.project(pos.x+1,pos.y);
        const tile=Math.hypot(q.x-p.x,(q.y-p.y)*Math.SQRT2);
        const size=a.building ? Math.min(70,tile*1.2) : Math.min(34,tile*.62);
        brackets(p,Math.max(13,size)+12*Math.max(0,1-pulse.age*4)**2,pulse.color);
        continue;
      }
      const p=this.pick.project(pulse.x,pulse.y);
      ctx.globalAlpha=Math.max(0,Math.min(1,(1-pulse.age)*2));
      if (!pulse.text) ring(p,14+pulse.age*30,pulse.color);
      else {
        ctx.font="bold 14px system-ui";
        ctx.textAlign="center";
        ctx.strokeStyle="#190d07";ctx.lineWidth=3;
        ctx.fillStyle=pulse.color;
        const y=p.y-49-pulse.age*36;
        ctx.strokeText(pulse.text,p.x,y);
        ctx.fillText(pulse.text,p.x,y);
      }
    }
    if(this.pulses.length) this.pulses=this.pulses.filter(p=>p.age<1).slice(-8);
    ctx.restore();
  }

  private foundation(ctx:CanvasRenderingContext2D,x:number,z:number,w:number,h:number,good:boolean){
    const tile=(dx:number,dz:number)=>this.pick.project(x+dx,z+dz);
    const line=(a:ScreenPoint,b:ScreenPoint)=>{ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);};
    ctx.beginPath();
    for(const p of [tile(0,0),tile(w,0),tile(w,h),tile(0,h)]) ctx.lineTo(p.x,p.y);
    ctx.closePath();
    ctx.fillStyle=good?"rgba(144,225,129,.28)":"rgba(244,80,54,.36)";
    ctx.strokeStyle=good?"#baffaa":"#ff896c";
    ctx.lineWidth=2;ctx.fill();ctx.stroke();
    ctx.beginPath();
    if(!good) {
      line(tile(.1,.1),tile(w-.1,h-.1));
      line(tile(w-.1,.1),tile(.1,h-.1));
    } else {
      for(let d=1;d<w;d++) line(tile(d,0),tile(d,h));
      for(let d=1;d<h;d++) line(tile(0,d),tile(w,d));
    }
    ctx.lineWidth=1;ctx.stroke();
  }
}
