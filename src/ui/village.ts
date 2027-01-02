import { planCrew,crewPreview,idleWorkKey,smartCrewPreview,validIdleWork } from "../input/crews";
import { isCivilianType } from "../input/classify";
import type { InputController } from "../input/InputController";
import type { InputWorldView } from "../input/types";
import type { DataRegistry } from "../sim/data/registry";
import { costLine } from "./hearth";
import type {IdleWorkJob,IdleWorkPreview} from "../sim/systems/autoGather";
export interface IdleWorkTransport {request:()=>number;read:()=>IdleWorkPreview|undefined}

/** Reconstruct the local workforce without consulting hidden map sites. A unit
 * returning a full load is still assigned to the resource it will return to. */
export function villageReport(registry:DataRegistry, world:InputWorldView) {
  const teams=new Map<string,number[]>();
  const cargo: Record<string,number>={};
  const add=(id:string,slot:number)=>{
    const list=teams.get(id);
    if(list) list.push(slot);
    else teams.set(id,[slot]);
  };
  let employed=0;
  for(const u of world.entities) {
    if(!u.alive || u.owner!==world.playerId) continue;
    if(!isCivilianType(registry,u.typeId)){add("army",u.slot);continue;}
    add("workers",u.slot);
    const load=registry.resources.types[u.carryResource??-1];
    if(load && u.carryAmount) cargo[load.id]=(cargo[load.id]??0)+u.carryAmount;
    const resource=registry.resources.types[world.report?.jobs?.[u.slot]??-1];
    if(u.idle) add("idle",u.slot);
    else if(resource){add(resource.id,u.slot);employed++;}
    else if(u.orderType===11) add("builders",u.slot);
  }
  const count=(key:string)=>teams.get(key)?.length??0;
  const workshops=Object.values(world.report?.workshops??{});
  const residents=workshops.reduce((n,w)=>n+w.occupants,0);
  const reserved=workshops.reduce((pop,w)=>pop+w.queue.reduce((n,q)=>{
    if(q.kind!=="unit")return n;
    return n+(registry.unitsById.get(q.id)?.pop??registry.mercenariesById.get(q.id)?.pop??0);
  },0),0);
  const home=world.buildings.find(b=>b.owner===world.playerId && b.alive && b.typeId==="home_base");
  let tip="";
  if(!home){
    const needed=costLine(registry.buildingsById.get("home_base")?.cost??{},world.stocks);
    tip=count("workers") ? "Tap the age badge for a builder. "+(needed?"A Hearth needs "+needed+" more.":"You can build a Hearth.")
      : "Hearth lost. Surviving troops can keep fighting.";
  } else if(world.report?.workshops[home.slot]?.ready===false) tip="Finish the Hearth to open its training queue.";
  else if(world.pop+reserved>=world.popCap) tip="Housing full. Build a Dwelling for more training space.";
  else if(count("idle")) tip="Tap a resource to find a source, then send an idle worker.";
  else tip="Tap a worker count to find someone on that job.";
  return {teams,count,residents,employed,reserved,tip,cargo};
}

/** A live view of this settlement. Keep every touch target mounted while stock
 * and production change. Looking at a team never issues an order. */
export function openVillage(root:HTMLElement,registry:DataRegistry,controller:InputController,
  getWorld:()=>InputWorldView,idleWork?:IdleWorkTransport): (world:InputWorldView)=>boolean {
  const doc=root.ownerDocument;
  const shade=doc.createElement("div");
  shade.className="lm-village-shade";
  const card=doc.createElement("section");
  card.setAttribute("role","dialog");
  card.setAttribute("aria-label","Village overview");
  card.dataset.testid="village";
  shade.append(card);
  const close=()=>shade.remove();
  shade.addEventListener("click",ev=>{if(ev.target===shade)close();});
  const button=(id:string, label:string,action:()=>void)=>{
    const b=doc.createElement("button");
    b.type="button";b.dataset.testid="village-"+id;b.textContent=label;
    b.addEventListener("click",action);
    return b;
  };
  const head=doc.createElement("header");
  const title=doc.createElement("strong");
  title.textContent="Village";
  const pop=doc.createElement("span");
  head.append(title,pop,button("close","Done",close));
  const team=(id:string)=>{
    const b=button(id,"",()=>{
      const slots=villageReport(registry,getWorld()).teams.get(id);
      if(!slots?.length) return;
      const selected=controller.getState().selectedUnits[0]??-1;
      const slot=slots[(slots.indexOf(selected)+1)%slots.length]!;
      controller.hudAction({type:"focusUnit",slot});
      close();
    });
    return b;
  };
  const crew=doc.createElement("nav");
  const groups=["workers","idle","builders","army"].map(id=>({id,b:team(id)}));
  for(const g of groups) crew.append(g.b);
  const subtitle=doc.createElement("p");
  const table=doc.createElement("div");
  table.className="lm-village-table";
  for(const text of ["Find source","Workers","Carried","Last 60s","Stock"]){
    const label=doc.createElement("small");label.textContent=text;table.append(label);
  }
  const rows=registry.resources.types.map(({id,name})=>{
    const site=button("find-"+id,name,()=>{
      controller.hudAction({type:"locate",resourceId:id});
      close();
    });
    const icon=doc.createElement("img");
    icon.src=import.meta.env.BASE_URL+"assets/age1/portraits/"+id+".webp";
    icon.alt="";icon.draggable=false;
    site.prepend(icon);
    const workers=team(id);
    workers.setAttribute("aria-label","Find a "+name.toLowerCase()+" worker");
    const load=doc.createElement("span"), income=doc.createElement("em"), stock=doc.createElement("b");
    table.append(site,workers,load,income,stock);
    return {id,site,workers,load,income,stock};
  });
  const tip=doc.createElement("footer");
  // Only fresh-capability solo views receive this local query transport.
  // Never send work simply because a plan arrived or the village was opened.
  let shown:IdleWorkJob[]|undefined,waiting:number|undefined,confirming:string|undefined;
  let requestedAt=0,changed=false;
  const ask=(key?:string)=>{
    if(!idleWork)return;
    confirming=key; waiting=idleWork.request(); requestedAt=performance.now();
  };
  const emit=(jobs:readonly Pick<IdleWorkJob,"workerSlot"|"siteId">[])=>{
    for(const {workerSlot,siteId} of jobs)controller.hudAction({type:"assignIdle",workerSlot,siteId});
    close();
  };
  const send=button("dispatch","",()=>{
    if(send.disabled)return;
    const world=getWorld();
    if(idleWork){
      // A stale proposal is never silently replaced after the user's tap.
      // Ask the native world again; only the identical exact pairs may run.
      ask(shown?.length&&validIdleWork(registry,world,shown)?idleWorkKey(shown):undefined);
      send.disabled=true;return;
    }
    const jobs=planCrew(registry,world,villageReport(registry,world).count);
    if(!jobs.length||crewPreview(jobs)!==preview.textContent)return;
    send.disabled=true;
    emit(jobs);
  });
  const preview=doc.createElement("span");
  const order=doc.createElement("b");
  send.append(order,preview);
  const hint=doc.createElement("span");
  tip.append(send,hint);
  card.append(head,crew,subtitle,table,tip);
  root.append(shade);
  head.querySelector("button")?.focus({preventScroll:true});
  const set=(el:HTMLElement,text:string)=>{if(el.textContent!==text)el.textContent=text;};
  let tick=-1;
  const refresh=(world:InputWorldView)=>{
    if(!shade.parentNode)return false;
    const response=idleWork?.read();
    const arrived=response!==undefined&&response.requestId===waiting&&response.tick<=world.tick;
    const timedOut=waiting!==undefined&&performance.now()-requestedAt>5000;
    if(world.tick===tick&&!arrived&&!timedOut)return true;
    tick=world.tick;
    const report=villageReport(registry,world);
    const visible=new Set(world.resources.filter(r=>r.alive && r.remaining>0).map(r=>r.resourceId));
    set(pop,world.pop+" / "+world.popCap+" housing");
    set(subtitle,report.employed+" gathering  ·  "+report.residents+" settled  ·  "+report.reserved+" population queued");
    for(const {id,b} of groups){
      set(b,id[0]!.toUpperCase()+id.slice(1)+" "+report.count(id));
      b.disabled=!report.count(id);
    }
    for(const row of rows){
      const id=row.id;
      row.site.disabled=!visible.has(id);
      row.workers.disabled=!report.count(id);
      set(row.workers,String(report.count(id)));
      set(row.load,String(report.cargo[id]??0));
      set(row.income,"+"+(world.incomePerMin[id]??0));
      set(row.stock,String(world.stocks[id]??0));
    }
    if(idleWork){
      const idles=report.count("idle");
      if(arrived&&response){
        waiting=undefined;
        const valid=validIdleWork(registry,world,response.jobs);
        if(confirming!==undefined&&valid&&response.jobs.length&&idleWorkKey(response.jobs)===confirming){
          confirming=undefined;emit(response.jobs);return false;
        }
        changed=confirming!==undefined||!valid;
        confirming=undefined;
        shown=valid?response.jobs:[];
      }else if(timedOut){
        waiting=undefined;confirming=undefined;shown=[];changed=true;
      }
      if(!idles){shown=undefined;confirming=undefined;}
      else if(waiting===undefined&&shown===undefined)ask();
      else if(waiting===undefined&&shown?.length&&!validIdleWork(registry,world,shown)){
        shown=[];changed=true;
      }
      const jobs=shown??[];
      send.hidden=!idles;
      send.disabled=waiting!==undefined;
      hint.hidden=waiting!==undefined||(!changed&&jobs.length>0);
      set(hint,!idles?report.tip:changed?"Work changed. Review or check again.":"No safe reachable work nearby.");
      set(order,waiting!==undefined?"Checking nearby work…":jobs.length===1?"Send 1 idle worker":jobs.length?"Send "+jobs.length+" idle workers":"Check for work again");
      const remainder=Math.max(0,idles-jobs.length);
      set(preview,smartCrewPreview(registry,jobs)+(remainder&&jobs.length?" · "+remainder+" remain idle":""));
      return true;
    }
    const jobs=report.count("idle")?planCrew(registry,world,report.count):[];
    send.hidden=!jobs.length;
    hint.hidden=!!jobs.length;
    set(hint,report.tip);
    set(order,jobs.length===1?"Send idle worker":"Send idle workers");
    set(preview,crewPreview(jobs));
    return true;
  };
  refresh(getWorld());
  return refresh;
}
