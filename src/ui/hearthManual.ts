import { lookupStats } from "../sim/pathing/rules";
import { SCALE } from "../sim/math/fixed";
import { availableMercenaries } from "../sim/data/mercenaryRoster";
import { tetherTime,advancedStats,trainingQuote,trainingFlags,constructionSeconds,buildingHealthPct } from "../sim/data/advances";
import { hearthUnitStats, hearthBuildingStats } from "../sim/data/hearthBonuses";
import { SIM_TICK_HZ } from "../sim/world/clock";
import type { DataRegistry } from "../sim/data/registry";
import type { InputWorldView } from "../input/types";
import { costLine, hearthOwner, shownStat } from "./hearth";
import { createCommandIcon } from "./hud/icons";

export type ManualSection="First moves"|"Units"|"Buildings"|"Research"|"Controls";
export interface ManualEntry {
  icon:string;
  name:string;
  description:string;
  numbers?:string;
  price?:string;
  shortage?:string;
}

const uses:Record<string,string>={
  civilian:"Collect resources, build and repair. Choose a worker and tap a damaged friendly structure to repair it.",
  clubman:"Close the distance against slingers. Keep a few near your own ranged units to intercept raiders.",
  rock_slinger:"Throw from behind the front line. Shoot downhill for extra reach.",
  spiked_ram_cart:"Break a defended entrance. The first strike delivers a charge. Bring an escort.",
  trail_scout:"Explore beyond the woods. Use its speed to find safe crossings and the enemy settlement.",
  hearth_shaman:"Each shaman tends one wounded ally at a time for 10 HP/s. Keep them behind your fighters.",
  hero_a1:"Lead a group of clubmen. Every third strike weakens the target’s armor.",
  home_base:"Train civilians and your hero. All six resources can be delivered here. Residents improve deliveries from within 4 tiles. Bonuses round to whole supplies.",
  dwelling:"Raise the population limit and help the morale of troops defending your Hearth.",
  supply_outpost:"Shorten long trips back to the Hearth. Accepts all six resources. Settle 10 workers for a 25% bonus.",
  timber_yard:"Place at the edge of a forest and research better axes. Settle 6 workers for a 25% wood bonus.",
  granary_silo:"Receive food and support up to eight nearby farm plots. Settle 8 workers for a 25% food bonus.",
  farm_plot:"Build beside a finished Granary Silo. Assign one civilian to work each plot.",
  war_camp:"Train clubmen. Keep the entrance open and rally the new arrivals to your defensive line.",
  sling_grounds:"Train slingers and scouts. Scouts can spot the enemy while slingers engage from behind cover.",
  cartwright_pit:"Train ram carts and research harder spikes before assaulting a settlement.",
  sanctuary:"Train Hearth Shamans. Keep them close enough to heal the front line.",
  palisade_wall:"Drag a line to close an approach. Leave an opening for your own workers and carts.",
};
const sections:ManualSection[]=["First moves","Units","Buildings","Research","Controls"];

const opening:ManualEntry[]=[
  {icon:"civilian",name:"Feed the village",description:"Tap population, then Send idle workers for two on berries, two on wood and one each on water and stone. To assign one at a time, tap a resource counter and choose + Idle worker."},
  {icon:"home_base",name:"Keep training",description:"Tap the age emblem to return to the Hearth. Train civilians, then tap a deposit to send new workers there. A second tap on the same resource counter cycles to the next source."},
  {icon:"war_camp",name:"Train together",description:"Double-tap (or double-click) a completed production building to select all matching completed buildings you own. Each Train tap queues one unit per eligible selected building, subject to normal supplies, population and queue limits. Rally applies to the selected buildings; research stays primary. Refund in a group cancels one visible refundable order per eligible selected queue. Older saved matches allow only Primal refunds; age-up never refunds. When supplies are limited, the least busy producers get priority."},
  {icon:"timber_yard",name:"Shorten the trip",description:"Build a Timber Yard at the edge of the grove. Put a Supply Outpost near several distant deposits. The top bar counts deliveries in the last minute."},
  {icon:"war_camp",name:"Prepare for a raid",description:"Build a War Camp and train clubmen early. Guard the approach to your workers. Add a Dwelling before you run out of space."},
  {icon:"trail_scout",name:"Find a crossing",description:"Train a scout at the Sling Grounds. Look for pale shallows where your army can cross. Scout for copper and gold to fund research."},
  {icon:"spiked_ram_cart",name:"Win a Primal Age duel",description:"Defeat the opposing force and destroy the buildings that can still field troops. Send clubmen ahead, slingers behind, and a ram to bring down the Hearth."},
];

const controls:ManualEntry[]=[
  {icon:"guard",name:"Plan a battle",description:"In a Primal Age skirmish, tap the clock or press P to pause. Choose groups and give orders. Undo removes the last batch. Execute sends them together. A saved plan runs on load. The usual costs and limits apply."},
  {icon:"war_camp",name:"Field map",description:"Tap the folded map beside group 5 or press M. Look moves the camera. With units selected, choose Move or Advance, then tap a destination. With a training building selected, choose Rally. Right-clicking the minimap issues a direct order."},
  {icon:"trail_scout",name:"Look around",description:"Drag empty ground to pan; pinch or twist with two fingers. Turn on Lasso to draw around units. Tap or drag the minimap to travel. The white outline marks your view. On desktop use the wheel to zoom, Q or E to turn and Home to reset."},
  {icon:"civilian",name:"Select and direct",description:"Tap a unit, double-tap its type, or turn on Lasso to draw around several. Desktop drag selection still works. Tap the ground to move, a resource to work, or an enemy to attack. Tap a portrait in a mixed group to keep just that type. With no troops selected, tap a visible rival to inspect its health and range."},
  {icon:"trail_scout",name:"Desktop orders",description:"Arrows pan. Shift-click toggles a unit. Shift-drag adds a group. B finds a builder. Hold Shift and press Q W E R, A S D F, or Z X C V for the first 12 command buttons in order. Hover to see the key. Right-click the field to cancel placement or an armed advance."},
  {icon:"civilian",name:"Keyboard groups",description:"Ctrl + 1–9 saves a group. Press its number twice to center. Tab cycles idle workers and Shift + Tab cycles idle troops."},
  {icon:"clubman",name:"Keep control groups",description:"Hold a numbered button to save your selection. Tap to recall it, or double tap to center the view. Control groups return with a saved game."},
  {icon:"guard",name:"Engage on your terms",description:"Advance engages enemies on the way. Patrol in supported solo games sends troops back and forth between their position and a tapped destination until given another order. Hold keeps troops in position. Guard limits how far they look for opponents. Tap Guarding to restore full pursuit."},
  {icon:"dwelling",name:"Build and inspect",description:"Select a civilian. Hold a command to read its details without buying. Tap a building icon to place it. Drag a wall line or turn on Multi to plan several foundations."},
  {icon:"timber_yard",name:"Return a load",description:"When a civilian has gathered supplies, tap Deliver on the portrait to return early and resume work. You can also right-click a compatible drop-off building."},
  {icon:"civilian",name:"Village overview",description:"Tap the population count to see the last minute of deliveries. Tap a worker count to find a person on that job. If the Hearth falls, the age badge finds a surviving builder."},
  {icon:"home_base",name:"Skirmish objectives",description:"In a Primal Age skirmish, hold the hill or over 60% of the marked hubs for eight uninterrupted minutes. Tap the banner or a flag number on the field map. Blue means yours, amber neutral and red enemy."},
  {icon:"rock_slinger",name:"Watch a duel",description:"After a Primal Age duel, choose Watch replay on the results screen. Watch last duel on the main menu opens the latest completed recording on this device. Choose a banner to visit a village, or follow the fighting and change playback speed."},
  {icon:"home_base",name:"Settle workers",description:"Select a drop-off building and tap Settle twice. One idle worker moves in. In supported solo games, Ungarrison at the Home Base releases stationed civilians to available exits; other settlements are permanent. Settled workers still use population space. Clear Rally removes the manual point for subsequent recruits. Auto Work, when enabled, assigns newly paid Home Base civilians only if no manual rally overrides it and reachable work exists. The delivery bonus applies to resource sites within 4 tiles."},
];

export function manualEntries(registry:DataRegistry,section:ManualSection,world?:InputWorldView):ManualEntry[]{
  const price=(cost:Parameters<typeof costLine>[0])=>{
    const missing=world?costLine(cost,world.stocks):"";
    return {price:costLine(cost),shortage:missing?"Short by "+missing:""};
  };
  if(section==="First moves")return opening;
  if(section==="Controls")return controls;
  const civ=hearthOwner(world);
  const learned=world?.report?.learned;
  const discounts=trainingFlags(learned);
  const age=world?.age??1;
  if(section==="Units")return [...registry.units.filter(u=>u.age<=age).map(u=>{
    const base=hearthUnitStats(registry,civ,u);
    const effective=learned?.length ? advancedStats(registry,learned,lookupStats(registry,u.id)) : undefined;
    const hp=base.hp+(effective?effective.hp-u.hp:0);
    const attack=base.attack+(effective?effective.attack-u.attack:0);
    const range=base.range+(effective?(effective.rangeFx-u.rangeTilesFx)/SCALE:0);
    const quote=trainingQuote(registry,civ,u,discounts);
    return {
      icon:u.id,name:u.name,description:uses[u.id]??[u.role,...u.special_abilities].join(" "),
      numbers:[registry.buildingsById.get(u.building_id)?.name,shownStat(quote.ticks*tetherTime(registry,u,!!world?.era?.tether)/SIM_TICK_HZ)+"s",u.pop+" pop",hp+" HP",
        attack?shownStat(attack)+" attack":(age===1?"Healer":"No attack"),shownStat(range)+" range",u.vision_tiles+" sight"].join(" · "),
      ...price(quote.cost),
    };
  }),...availableMercenaries(registry,"mercenary_guild",age).map(m=>{
    const quote=trainingQuote(registry,civ,m,discounts);
    return {
      icon:m.id,name:m.name,description:m.stealth_mechanic||m.line,
      numbers:[registry.buildingsById.get("mercenary_guild")?.name,shownStat(quote.ticks/SIM_TICK_HZ)+"s",m.pop+" pop",m.hp+" HP",shownStat(m.attack)+" attack",shownStat(m.range_tiles)+" range",m.vision_tiles+" sight"].join(" · "),
      ...price(quote.cost),
    };
  })];
  if(section==="Buildings")return registry.buildings.filter(b=>b.age<=age && (world?.wonders!==false||b.category!=="wonder")).map(b=>{
    const base=hearthBuildingStats(registry,civ,b);
    const hp=base.hp+Math.round(b.hp*buildingHealthPct(registry,learned,b)/100);
    const seconds=constructionSeconds(registry,learned,b.id,base.seconds);
    return {
      icon:b.id,name:b.name,description:uses[b.id]??b.function,
      numbers:[shownStat(seconds)+"s",b.footprint.replace("x"," × ")+" tiles",hp+" HP",
        ...(b.pop_provide?["+"+b.pop_provide+" pop"]:[])].join(" · "),...price(b.cost),
    };
  });
  return registry.technologies.filter(t=>t.age<=age).map(t=>{
    const learned=world?.report?.learned.includes(t.id);
    const queued=Object.values(world?.report?.workshops??{}).some(w=>w.queue.some(q=>q.id===t.id));
    return {icon:t.id,name:t.name,description:t.effect,
      numbers:registry.buildingsById.get(t.building_id)?.name+" · "+t.research_time_s+"s",
      ...(learned||queued?{price:learned?"Researched":"In queue"}:price(t.cost))};
  });
}

function line(parent:HTMLElement,tag:string,text:string,css:string):HTMLElement{
  const el=parent.ownerDocument.createElement(tag);
  el.textContent=text;
  el.className=css;
  parent.append(el);
  return el;
}

export function paintEntry(parent:HTMLElement,entry:ManualEntry):void{
  const doc=parent.ownerDocument;
  const item=doc.createElement("article");
  item.className="lm-note";
  item.append(createCommandIcon(doc,entry.icon,entry.name));
  const body=doc.createElement("div");
  line(body,"h3",entry.name,"lm-note-title");
  if(entry.numbers)line(body,"div",entry.numbers,"lm-note-data");
  line(body,"p",entry.description,"lm-note-copy");
  if(entry.price)line(body,"div",entry.price,"lm-note-price");
  if(entry.shortage)line(body,"div",entry.shortage,"lm-note-shortage");
  item.append(body);
  parent.append(item);
}

export function openManual(parent:HTMLElement,registry:DataRegistry,world:InputWorldView):void{
  const doc=parent.ownerDocument;
  if(parent.querySelector(".lm-manual"))return;
  const dialog=doc.createElement("dialog");
  dialog.className="lm-manual";
  dialog.dataset.testid="field-guide";
  const title=(registry.agesById.get(world.age)?.name??"18,000")+" field guide";
  dialog.setAttribute("aria-label",title);
  const head=doc.createElement("header");
  line(head,"h2",title,"lm-display");
  const close=doc.createElement("button");
  close.type="button";
  close.textContent="Back";
  close.dataset.testid="manual-back";
  close.addEventListener("click",()=>dialog.close());
  head.append(close);
  const links=doc.createElement("nav"),pages=doc.createElement("div");
  pages.className="lm-manual-pages";
  const show=(section:ManualSection)=>{
    for(const button of links.querySelectorAll("button"))button.setAttribute("aria-pressed",String(button.textContent===section));
    pages.replaceChildren();
    for(const entry of manualEntries(registry,section,world))paintEntry(pages,entry);
    pages.scrollTop=0;
  };
  for(const section of sections){
    const button=doc.createElement("button");
    button.type="button";
    button.textContent=section;
    button.addEventListener("click",()=>show(section));
    links.append(button);
  }
  dialog.append(head,links,pages);
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  // Keep the match paused if Escape is used to dismiss the reference.
  dialog.addEventListener("keydown",ev=>ev.stopPropagation());
  parent.append(dialog);
  show(world.age>1?"Units":sections[0]!);
  dialog.showModal();
}
