import type { InputWorldView } from "../input/types";
import { controlObjective, objectiveReadout } from "./objective";

/** Finger-sized equivalents of the public, numbered standards. The map
 * supplies the current action so these work with Look, Move, Advance and Rally. */
export function objectiveMap(
  doc:Document, world:InputWorldView, choose:(index:number)=>void,
) {
  const objective=controlObjective(world);
  if(!objective?.targets.length)return;
  const host=doc.createElement("div");
  host.className="lm-hubs";
  host.setAttribute("role","group");
  const hill=objective.mode==="king_of_the_hill";
  const label=doc.createElement("div");
  const name=hill ? "King of the Hill" : "Hold "+objective.required+" of "+objective.targets.length+" hubs";
  label.textContent=name;
  host.setAttribute("aria-label",name);
  host.append(label);
  const buttons=objective.targets.map((point,index)=>{
    const b=doc.createElement("button");
    b.type="button";
    b.dataset.testid="map-target-"+(index+1);
    b.textContent=hill?"Hill":String(index+1);
    const status=doc.createElement("span");
    b.append(status);
    b.onclick=()=>choose(index);
    host.append(b);
    const name=point.kind==="hill"?"Central hill":(point.kind==="water"?"Water":"Gold")+" hub "+(index+1);
    return {b,status,name};
  });
  let tick=-1;
  return {
    host,
    update(view:InputWorldView){
      if(tick===view.tick)return;
      tick=view.tick;
      const current=controlObjective(view);
      if(!current)return;
      const heading=current.leader===undefined?name:objectiveReadout(view)?.line??name;
      if(label.textContent!==heading)label.textContent=heading;
      current.targets.forEach(({owner},index)=>{
        const entry=buttons[index];
        if(!entry)return;
        const {b,status,name}=entry;
        const side=owner===undefined?"neutral":owner===view.playerId?"own":"other";
        const text=owner===undefined?"Neutral":owner===view.playerId?"Yours":"P"+(owner+1);
        if(status.textContent===text)return;
        status.textContent=text;
        b.dataset.side=side;
        b.title=name+" · "+(owner!==undefined && side==="other"?"Player "+(owner+1):text);
        b.setAttribute("aria-label",b.title);
      });
    },
  };
}
