import { SIM_TICK_HZ } from "../sim/world/clock";
import { PROLOGUE_RAIDS, PROLOGUE_WALLS, PROLOGUE_WATER, PROLOGUE_DEADLINE, type PrologueStatus } from "../sim/world/hearthPrologue";
import { matchClock } from "./screens/hearthReport";
import "./firstWatch.css";

const bestKey="lm.firstWatch.best.1";
const assets=import.meta.env.BASE_URL+"assets/age1/";
const at=(ticks:number)=>matchClock(Math.ceil(Math.max(0,ticks)/SIM_TICK_HZ));

/** Keep only the best *single* successful defence on this device. Losing
 * an attempt or drawing earned goals from several runs cannot upgrade it. */
export function bestWatch(score?:number):number {
  try {
    const saved=localStorage.getItem(bestKey);
    const previous=saved!==null && /^[0-3]$/.test(saved) ? Number(saved) : -1;
    if(score===undefined || score<=previous)return previous;
    localStorage.setItem(bestKey,String(score));
  } catch { /* Private sessions can still play the mission. */ }
  return score ?? -1;
}

export function watchGoals(status?:PrologueStatus) {
  return [
    {art:"water",name:"Deliver water",value:Math.floor(status?.water??0),goal:PROLOGUE_WATER},
    {art:"palisade_wall",name:"Complete walls",value:status?.walls??0,goal:PROLOGUE_WALLS},
    {art:"spiked_ram_cart",name:"Train a ram",value:Number(status?.ram??false),goal:1},
  ];
}

export function watchClock(status:PrologueStatus,tick:number) {
  const damaged=status.hearthHp<status.hearthMax;
  const title=status.remaining ? status.remaining+" raider"+(status.remaining===1?"":"s")+" left" :
    status.repelled ? "Raid repelled" : "First Watch";
  const detail=status.nextTick!==undefined ?
    "Raid "+(status.launched+1)+" in "+at(status.nextTick-tick) :
    "Hold for "+at(status.deadline-tick);
  const integrity=Math.max(0,Math.min(100,Math.ceil(status.hearthHp*100/Math.max(1,status.hearthMax))));
  return {title,detail,integrity,damaged};
}

function node<K extends keyof HTMLElementTagNameMap>(doc:Document,name:K,value?:string) {
  const el=doc.createElement(name);
  if(value!==undefined)el.textContent=value;
  return el;
}

export function missionCard(doc:Document,play:()=>void) {
  const card=node(doc,"button");
  card.className="lm-first-watch";
  card.type="button";card.dataset.testid="campaign-first-watch";
  card.style.setProperty("--valley",'url("'+assets+'valley.webp?v=5")');
  const best=bestWatch();
  const copy=node(doc,"span");
  copy.append(node(doc,"small","Primal Age   ·   Prologue   ·   "+at(PROLOGUE_DEADLINE)),
    node(doc,"strong","First Watch"),
    node(doc,"span","Hold the Valen river settlement against two Khorvath raids."),
    node(doc,"b",best<0 ? "Play prologue   ›" : "Play again   ·   Best "+best+"/3 honours   ›"));
  card.append(copy);
  card.onclick=play;
  return card;
}

function goalList(doc:Document,status?:PrologueStatus) {
  const list=node(doc,"ul");
  for(const entry of watchGoals(status)){
    const row=node(doc,"li");
    const earned=entry.value>=entry.goal;
    const icon=node(doc,"img");icon.src=assets+"portraits/"+entry.art+".webp";icon.alt="";
    const count=status ? (earned?"✓  ":"")+Math.min(entry.goal,entry.value)+" / "+entry.goal : String(entry.goal);
    row.append(icon,node(doc,"span",entry.name),node(doc,"b",count));
    row.dataset.earned=String(earned);
    list.append(row);
  }
  return list;
}

export function briefWatch(host:HTMLElement,ready:(plan:boolean)=>void) {
  const doc=host.ownerDocument;
  const sheet=node(doc,"dialog");
  sheet.className="lm-raid lm-watch-brief";
  sheet.dataset.testid="watch-briefing";
  sheet.setAttribute("aria-label","First Watch");
  const go=node(doc,"button","Begin watch");
  const plan=node(doc,"button","Plan orders");
  go.type=plan.type="button";go.className="lm-btn lm-btn-primary";plan.className="lm-btn";
  go.dataset.testid="watch-begin";plan.dataset.testid="watch-plan";
  go.onclick=()=>sheet.close();plan.onclick=()=>sheet.close("plan");
  sheet.onclose=()=>{sheet.remove();ready(sheet.returnValue==="plan");};
  const row=node(doc,"footer");row.append(go,plan);
  sheet.append(node(doc,"small","Valen   ·   River Valley"),
    node(doc,"strong","First Watch"),
    node(doc,"p","Khorvath raiders march from the east at "+PROLOGUE_RAIDS.map(at).join(" and ")+". The second band brings a ram. Repel both bands or keep your original Hearth standing until "+at(PROLOGUE_DEADLINE)+"."),
    node(doc,"p","Tap the population count to send out workers. Build a War Camp early and defend the southern ford."),
    node(doc,"small","Optional honours"),goalList(doc),row);
  host.append(sheet);
  sheet.showModal();
}

/** Lives in the HUD so layout rebuilds, pauses and photo mode apply to it. */
export function watchBanner(root:HTMLElement) {
  const doc=root.ownerDocument;
  const button=node(doc,"button");
  button.type="button";button.className="lm-objective lm-watch";
  button.dataset.testid="watch-status";
  const heading=node(doc,"strong"), clock=node(doc,"span"), progress=node(doc,"div");
  let signature="";
  progress.hidden=true;button.setAttribute("aria-expanded","false");
  button.append(heading,clock,progress);
  button.onclick=()=>{
    progress.hidden=!progress.hidden;
    button.setAttribute("aria-expanded",String(!progress.hidden));
  };
  root.append(button);
  return (status:PrologueStatus,tick:number)=>{
    const {title,detail,integrity}=watchClock(status,tick);
    if(heading.textContent!==title)heading.textContent=title;
    if(clock.textContent!==detail)clock.textContent=detail;
    const next=[integrity,status.remaining,status.walls,status.ram,Math.min(PROLOGUE_WATER,status.water),progress.hidden].join("/");
    if(next===signature)return;
    signature=next;
    button.dataset.side=status.remaining?"other":"neutral";
    button.style.setProperty("--held",integrity+"%");
    if(!progress.hidden)progress.replaceChildren(node(doc,"strong","Hearth   ·   "+integrity+"%"),goalList(doc,status));
  };
}

export function watchDebrief(panel:HTMLElement,status:PrologueStatus,won:boolean){
  const doc=panel.ownerDocument;
  const count=watchGoals(status).filter(g=>g.value>=g.goal).length;
  if(won)bestWatch(count);
  panel.classList.add("lm-watch-results");
  panel.dataset.testid="watch-results";
  const copy=node(doc,"div");
  copy.append(node(doc,"h2",won?"First Watch   ·   "+count+"/3 honours":"First Watch   ·   "+status.repelled+"/2 repelled"),
    goalList(doc,status),
    node(doc,"p",won ? "Hearth remaining   ·   "+watchClock(status,status.deadline).integrity+"%" :
      "Screen your slingers with clubmen. Send the clubmen after the ram as soon as it approaches."));
  panel.replaceChildren(copy);
}
