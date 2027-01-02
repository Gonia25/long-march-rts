import type { PlayerCommand } from "../sim/types";
import type { InputWorldView, PickAdapter, ScreenPoint } from "../input/types";
import { SCALE } from "../sim/math/fixed";
import { parseFootprint } from "../sim/world/dataAccess";
import type { DataRegistry } from "../sim/data/registry";
import "./battlePlan.css";

/** Each gesture (including a crew or a wall line) is a single undo step.
 * There is no separate AI or clock for planning. On release the normal
 * command validator decides which orders the settlement can afford. */
export class PlanOrders {
  private batches:PlayerCommand[][]=[];
  readonly queue:PlayerCommand[]=[];
  get count(){return this.batches.length;}
  add(commands:PlayerCommand[]){
    if(!commands.length)return true;
    if(this.queue.length+commands.length>256)return false;
    this.batches.push(commands);
    this.queue.push(...commands);
    return true;
  }
  undo(){
    const last=this.batches.pop();
    if(last)this.queue.length-=last.length;
  }
  take(){
    this.batches=[];
    return this.queue.splice(0);
  }
  reserved(){
    const assigned=new Set<number>();
    for(const c of this.queue)if("entityIds" in c)for(const slot of c.entityIds)assigned.add(slot);
    return assigned;
  }
}

export function battlePlan(host:HTMLElement,reconcile:(slots:ReadonlySet<number>)=>void, onChange:(active:boolean)=>void){
  const doc=host.ownerDocument;
  const actions=new PlanOrders();
  const bar=doc.createElement("div");
  bar.className="lm-plan";
  bar.style.pointerEvents="auto";
  bar.dataset.testid="plan";
  bar.hidden=true;
  const caption=doc.createElement("span");
  caption.setAttribute("role","status");
  const button=(id:string,label:string,fn:()=>void)=>{
    const b=doc.createElement("button");
    b.type="button";b.dataset.testid="plan-"+id;b.textContent=label;
    b.addEventListener("click",fn);
    return b;
  };
  const undo=button("undo","Undo",()=>{
    if(!actions.count)return;
    actions.undo();reconcile(actions.reserved());paint();
  });
  const run=button("run","Resume",()=>toggle());
  const paint=(full=false)=>{
    undo.disabled=!actions.count;
    const n=actions.queue.length;
    caption.textContent=full?"Plan full":n?("Paused · "+n+(n===1?" order":" orders")):"Paused · Give orders";
    run.textContent=n?"Execute":"Resume";
  };
  const toggle=()=>{
    bar.hidden=!bar.hidden;
    onChange(!bar.hidden);
    host.classList.toggle("lm-planning",!bar.hidden);
    paint();
  };
  bar.append(caption,undo,run);host.append(bar);
  return {
    toggle,
    get active(){return !bar.hidden;},
    get queue(){return actions.queue;},
    add(batch:PlayerCommand[]){
      const ok=actions.add(batch);
      reconcile(actions.reserved());
      paint(!ok);
    },
    take(){return actions.take();},
    hide(hidden:boolean){bar.classList.toggle("lm-hidden",hidden);},
    remove(){bar.remove();host.classList.remove("lm-planning");},
  };
}

/** A goal line denotes an order, not a predicted route through fog. */
export function drawPlan(ctx:CanvasRenderingContext2D,orders:readonly PlayerCommand[],
    world:InputWorldView,pick:PickAdapter,registry:DataRegistry){
  const units=new Map(world.entities.map(u=>[u.slot,u]));
  const sites=new Map(world.resources.map(s=>[s.slot,s]));
  const buildings=new Map(world.buildings.map(b=>[b.slot,b]));
  const building=(slot:number)=>{
    const b=buildings.get(slot);
    if(!b)return;
    const fp=parseFootprint(registry.buildingsById.get(b.typeId)?.footprint??"1x1");
    return {x:b.tileX+fp.w*.5,y:b.tileY+fp.h*.5};
  };
  ctx.save();
  ctx.font="600 12px system-ui";
  ctx.textAlign="center";ctx.textBaseline="middle";
  const labels=new Map<string,{p:ScreenPoint;label:string;color:string;count:number}>();
  for(const order of orders){
    let target,from,color="#f7cf80",label="";
    if("entityIds" in order){
      let x=0,y=0,n=0;
      for(const slot of order.entityIds){
        const u=units.get(slot);
        if(u){x+=u.x;y+=u.y;n++;}
      }
      if(n)from={x:x/n,y:y/n};
    }else if("buildingSlot" in order)from=building(order.buildingSlot);
    if("x" in order){
      target={x:order.x/SCALE,y:order.y/SCALE};
      if(order.type==="build"){
        const fp=parseFootprint(registry.buildingsById.get(order.buildingId)?.footprint??"1x1");
        target.x+=fp.w*.5;target.y+=fp.h*.5;label="Build";
        const points=[[0,0],[fp.w,0],[fp.w,fp.h],[0,fp.h]] as const;
        ctx.beginPath();
        for(const [x,y] of points){
          const p=pick.project(order.x/SCALE+x,order.y/SCALE+y);
          ctx.lineTo(p.x,p.y);
        }
        ctx.closePath();ctx.fillStyle="#f1ca7e38";ctx.fill();
        ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.stroke();
      }
      if(order.type==="attackMove"){color="#ff995f";label="Advance";}
      if(order.type==="patrol"){color="#a9dce6";label="Patrol";}
      if(order.type==="rally")label="Rally";
    }else if(order.type==="attack"){
      target=order.targetKind==="building"?building(order.targetId):units.get(order.targetId);
      color="#ff865b";label="Attack";
    }else if(order.type==="gather"){
      const site=sites.get(order.siteId);
      if(site)target={x:site.tileX+.5,y:site.tileY+.5};
      color="#c5f8a6";
    }else if("buildingSlot" in order){
      target=building(order.buildingSlot);
      label=order.type==="train"?registry.unitsById.get(order.unitId)?.name??"Train":
        order.type==="research"?"Research":order.type==="cancelLast"?"Cancel":order.type==="populate"?"Settle":
        order.type==="autoGather"?(order.enabled?"Auto work ON":"Auto work OFF"):
        order.type==="clearRally"?"Clear Rally":order.type==="releaseResidents"?"Ungarrison":
        order.type==="repair"?"Repair":"Deliver";
    }else if(from) {
      target=from;
      label=order.type==="holdPosition"?"Hold":order.type==="stance"?"Stance":"Stop";
    }
    if(!target)continue;
    const p=pick.project(target.x,target.y);
    if(from){
      const o=pick.project(from.x,from.y);
      ctx.beginPath();ctx.moveTo(o.x,o.y);ctx.lineTo(p.x,p.y);
      ctx.setLineDash([6,5]);
      ctx.strokeStyle="#100a05cb";ctx.lineWidth=3.5;ctx.stroke();
      ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.stroke();ctx.setLineDash([]);
    }
    const key=p.x+"/"+p.y;
    const prev=labels.get(key);
    labels.set(key,{p,label,color,count:prev?.label===label?prev.count+1:1});
  }
  for(const {p,label,color,count} of labels.values()){
    const text=label+(count>1?" ×"+count:"");
    const width=Math.max(9,ctx.measureText(text).width+7),height=text?19:10;
    const y=p.y-(text?14:0);
    ctx.beginPath();ctx.roundRect(p.x-width/2,y-height/2,width,height,4);
    ctx.fillStyle="#1a1008ed";ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=1.2;ctx.stroke();
    if(text){ctx.fillStyle=color;ctx.fillText(text,p.x,y);}
  }
  ctx.restore();
}
