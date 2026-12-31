import { openingFor } from "../../sim/ai/hearthPace";
import { emblemIcon } from "../../render/age1/emblems";
import { parseLobbySettings } from "../../sim/serialization/lobbySettings";
import { createButton } from "../theme/widgets";
import { benefits, COUNSEL, hearthDuel, type HearthCouncil } from "./hearthDuel";
import "./council.css";

/** Runs entirely in the title screen, before creating a WebGL context. */
export function openCouncil(host: HTMLElement, council: HearthCouncil): void {
  if (host.querySelector(".lm-council[open]")) return;
  const doc = host.ownerDocument;
  const {registry} = council;
  const {civilizations: civs} = registry;
  const match = hearthDuel(registry);
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, name = "", text = "") => {
    const node = doc.createElement(tag);
    if (name) node.className = name;
    if (text) node.textContent = text;
    return node;
  };
  const dialog = el("dialog", "lm-council");
  dialog.dataset.testid = "hearth-council";
  dialog.setAttribute("aria-label","Choose civilization");
  const content = el("div", "lm-council-page");
  const banner = el("div","lm-council-banner");
  const title = el("h2","lm-display","Choose civilization");
  const back = createButton(doc, "Back", {testId:"council-back"});
  back.addEventListener("click", () => dialog.close());
  banner.append(title,back);
  const body=el("div","lm-council-body");
  const profile=el("section","lm-clan");
  const painting=el("div","lm-clan-scene");
  const hall=el("img");
  hall.alt="";
  hall.draggable=false;
  const crest=el("span","lm-clan-standard");
  const details=el("div","lm-clan-details");
  details.setAttribute("aria-live","polite");
  const tribe=el("h3");
  tribe.dataset.testid="clan-title";
  const tip=el("p","lm-clan-tip");
  const perks=el("dl","lm-clan-perks");
  perks.dataset.testid="clan-perks";
  details.append(tribe,tip,perks);
  painting.append(hall,crest);
  profile.append(painting,details);
  const choices=el("div","lm-council-choices");
  const grid=el("div","lm-clan-grid");
  grid.setAttribute("role","group");
  grid.setAttribute("aria-label","Your civilization");
  const tabs: HTMLButtonElement[]=[];
  let selected=0;
  let lastPreview=-Infinity;
  function show(index:number, sound=true) {
    const civ=civs[index];
    if (!civ) return;
    selected=index;
    tabs.forEach((b,i)=>b.setAttribute("aria-pressed",String(index===i)));
    crest.replaceChildren(emblemIcon(doc,civ.id));
    hall.src=import.meta.env.BASE_URL+"assets/age1/regions/"+civ.id+".webp";
    tribe.textContent=civ.name;
    tip.textContent=COUNSEL[civ.id]??"";
    perks.replaceChildren();
    for(const {stat,value} of benefits(registry,index)) {
      perks.append(el("dt","",stat),el("dd","",value));
    }
    const now=performance.now();
    if (sound && now-lastPreview>380) {
      lastPreview=now;
      council.preview(index);
    }
  }
  civs.forEach((civ,i)=>{
    const choice=el("button","lm-clan-choice");
    choice.type="button";
    choice.title=civ.name;
    choice.setAttribute("aria-label",civ.name);
    choice.dataset.testid="choose-"+civ.id;
    choice.append(emblemIcon(doc,civ.id),el("span","",civ.name.split(" ")[0]));
    choice.addEventListener("click",()=>show(i));
    tabs.push(choice);
    grid.append(choice);
  });
  const settings=el("div","lm-duel-settings");
  const field=(title:string,id:string,items:[string,string][],initial:string)=>{
    const label=el("label");
    label.append(el("span","",title));
    const select=el("select");
    select.dataset.testid="duel-"+id;
    for(const [key,name] of items) {
      const opt=el("option","",name);
      opt.value=key;
      select.append(opt);
    }
    select.value=initial;
    label.append(select);
    settings.append(label);
    return select;
  };
  const ai=match.slots[1]!;
  const opponent=field("Opponent","opponent",civs.map(c=>[c.id,c.name]),ai.civId);
  const difficulty=field("Difficulty","difficulty",parseLobbySettings(registry).aiDifficulties.map(d=>[d,d.split(" (")[0]??d]),ai.aiDifficulty);
  const map=field("Battlefield","map",registry.maps.types.map(m=>[m.id,m.name.replace("Mediterranean / ","")]),match.mapTypeId);
  const roll=el("button","lm-duel-roll");
  roll.dataset.testid="duel-seed";
  roll.type="button";
  let seed=match.seed;
  const report=el("p","lm-duel-report");
  report.dataset.testid="enemy-scout";
  report.setAttribute("aria-live","polite");
  function describeOpponent() {
    const index=civs.findIndex(c=>c.id===opponent.value);
    const plan=openingFor(seed,1,index);
    const tactics={
      raiders:["Raiders","Expect early attacks on exposed workers."],
      settlers:["Settlers","Watch for new camps and a growing workforce."],
      vanguard:["Vanguard","Expect clubmen at the front and raids on your flanks."],
    } as const satisfies Record<string,readonly [string,string]>;
    const [label,detail]=tactics[plan];
    report.replaceChildren(el("strong","",label+"  ·  "),doc.createTextNode(detail));
  }
  opponent.addEventListener("change",describeOpponent);
  function rollLabel() {
    describeOpponent();
    roll.textContent="Shuffle map · "+seed;
    roll.title="Change terrain layout. The number identifies the layout for this battlefield.";
  }
  roll.addEventListener("click",()=>{
    const result=1+Math.floor(Math.random()*999999);
    seed=result===seed ? 1+result%999999 : result;
    rollLabel();
  });
  rollLabel();
  settings.append(roll);
  const go=createButton(doc,"Play Hearth Age",{primary:true,testId:"council-play"});
  go.addEventListener("click",()=>{
    dialog.close();
    council.play({player:civs[selected]!.id,opponent:opponent.value,difficulty:difficulty.value,map:map.value,seed});
  });
  choices.append(grid,settings,report,go);
  body.append(profile,choices);
  content.append(banner,body);
  dialog.append(content);
  host.append(dialog);
  show(0,false);
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  dialog.showModal();
  tabs[0]?.focus({preventScroll:true});
}
