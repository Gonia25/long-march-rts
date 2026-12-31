import { idleCivilians } from "./classify";
import type { InputWorldView } from "./types";
import type { DataRegistry } from "../sim/data/registry";
import { SiteKind } from "../sim/world/session";

const tasks=[
  {resource:"food",weight:2,sites:[SiteKind.Forage]},
  {resource:"wood",weight:2,sites:[SiteKind.Wood]},
  {resource:"water",weight:1,sites:[SiteKind.Spring,SiteKind.RiverbankWater]},
  {resource:"stone",weight:1,sites:[SiteKind.Stone]},
] as const;
type Job={workerSlot:number;siteId:number;resource:string};

/** One local work detail, issued only after a player asks for it. Never take
 * a builder, hunter, returning carrier, explorer or a worker at another base.
 * All inputs come from the human player's ordinary visible HUD. */
export function planCrew(registry:DataRegistry, world:InputWorldView, count:(id:string)=>number):Job[] {
  if(world.age!==1||world.endAge!==1)return [];
  const hearth=world.buildings.find(b=>b.owner===world.playerId&&b.alive&&b.typeId==="home_base"&&
      (b.progress??1)>=1&&world.report?.workshops[b.slot]?.ready!==false);
  if(!hearth)return [];
  const radius=(x:number,y:number)=>(hearth.tileX+2.5-x)**2+(hearth.tileY+2.5-y)**2;
  const idle=idleCivilians(registry,world).filter(u=>!u.carryAmount&&radius(u.x,u.y)<=144);
  if(!idle.length)return [];
  const jobs:Job[]=[];
  const options=tasks.map(({resource,weight,sites})=>{
    const cap=registry.resources.types.find(t=>t.id===resource)?.max_civilians_per_site||Infinity;
    const available=world.resources.flatMap(s=>{
      if(!s.alive||s.resourceId!==resource||s.remaining<=0||(s.workers??0)>=cap||
         !sites.some(k=>k===s.siteKind))return [];
      const x=s.tileX+.5,y=s.tileY+.5,d=radius(x,y);
      return d>196?[]:[{site:s.slot,x,y,d,load:s.workers??0}];
    });
    return {resource,weight,cap,active:count(resource),available};
  });
  // Fill the least staffed role relative to its share, then choose the nearest
  // free worker and a short delivery route. Spread woodcutters across the stand.
  while(idle.length&&jobs.length<6){
    let task:typeof options[number]|undefined;
    for(const t of options){
      if(!t.available.some(a=>a.load<t.cap))continue;
      if(!task||t.active*task.weight<task.active*t.weight)task=t;
    }
    if(!task)break;
    let best=Infinity,index=0,target:typeof task.available[number]|undefined;
    for(const a of task.available){
      if(a.load>=task.cap)continue;
      for(let i=0;i<idle.length;i++){
        const w=idle[i]!;
        const cost=(a.x-w.x)**2+(a.y-w.y)**2+a.d*.7+a.load*(task.resource==="wood"?24:3);
        if(cost<best){best=cost;target=a;index=i;}
      }
    }
    if(!target)break;
    jobs.push({workerSlot:idle[index]!.slot,siteId:target.site,resource:task.resource});
    idle.splice(index,1);
    task.active++;
    target.load++;
  }
  return jobs;
}

export function crewPreview(jobs:Job[]){
  return tasks.flatMap(({resource})=>{
    const n=jobs.filter(j=>j.resource===resource).length;
    return n?[n+" "+resource]:[];
  }).join(" · ");
}
