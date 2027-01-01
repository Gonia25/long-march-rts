import type { InputController } from "../input/InputController";
import type { InputWorldView } from "../input/types";
import { objectivePoint, objectiveReadout } from "./objective";
import "./objectiveRibbon.css";

/** Mount only when a custom Hearth objective is present. The HUD owns
 * the update loop, so the clock naturally freezes in menus and on pause. */
export class ObjectiveRibbon {
  private readonly badge: HTMLElement;
  private readonly title: HTMLElement;
  private readonly detail: HTMLElement;
  private lastTick = -1;
  private index = 0;

  constructor(
    host: HTMLElement,
    controller: InputController,
    getWorld: () => InputWorldView,
  ) {
    const doc=host.ownerDocument;
    const world=getWorld();
    const interactive=world.gameModeId!=="deathmatch" && !(world.endAge!==1&&world.gameModeId==="territory_river");
    this.badge=doc.createElement(interactive?"button":"aside");
    this.badge.className="lm-objective";
    this.badge.dataset.testid="match-objective";
    this.title=doc.createElement("strong");
    this.detail=doc.createElement("span");
    if(interactive){
      this.badge.setAttribute("type","button");
      this.badge.addEventListener("click",()=>{
        const view=getWorld();
        const p=objectivePoint(view,this.index);
        if(!p || !view.mapWidth || !view.mapHeight)return;
        this.index++;
        controller.hudAction({type:"minimapTap",nx:p.x/view.mapWidth,ny:p.y/view.mapHeight});
      });
    }
    this.badge.append(this.title,this.detail);
    host.append(this.badge);
    this.update(world);
  }

  update(world: InputWorldView): void {
    if(this.lastTick===world.tick)return;
    this.lastTick=world.tick;
    const state=objectiveReadout(world);
    if(!state){
      this.badge.hidden=true;
      return;
    }
    if(this.badge.hidden)this.badge.hidden=false;
    if(this.title.textContent!==state.heading)this.title.textContent=state.heading;
    if(this.detail.textContent!==state.line)this.detail.textContent=state.line;
    if(this.badge.title!==state.hint) {
      this.badge.title=state.hint;
      this.badge.setAttribute("aria-description",state.hint);
    }
    if(this.badge.dataset.side!==state.side)this.badge.dataset.side=state.side;
    const progress=Math.round(Math.max(0,Math.min(1,state.progress))*100)+"%";
    if(this.badge.style.getPropertyValue("--held")!==progress)this.badge.style.setProperty("--held",progress);
  }
}
