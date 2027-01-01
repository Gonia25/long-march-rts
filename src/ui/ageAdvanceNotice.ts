import type {DataRegistry} from "../sim/data/registry";
import {createAgeEmblem} from "./hud/icons";
import {createEraBanner,themeEraFromAge} from "./theme/index";

/** A local, non-modal age completion cue. A late start, save restore or
 * initial snapshot only establishes the baseline. Nothing captures input. */
export class AgeAdvanceNotice {
  private age:number|undefined;
  private banner:HTMLElement|undefined;
  private timer:number|undefined;
  constructor(private readonly root:HTMLElement,private readonly registry:DataRegistry){}
  observe(age:number):void {
    const before=this.age;this.age=age;
    if(before===undefined || age!==before+1)return;
    const def=this.registry.agesById.get(age);
    if(!def)return;
    this.clear();
    const doc=this.root.ownerDocument;
    const banner=createEraBanner(doc,themeEraFromAge(age,this.registry.ages),def.name,def.era);
    banner.classList.add("lm-age-advance-notice");
    banner.dataset.testid="age-advance-celebration";
    banner.setAttribute("role","status");banner.setAttribute("aria-live","polite");
    const label=doc.createElement("span");label.className="lm-age-advance-label";
    label.textContent=`Age advanced · ${age} / ${this.registry.ages.length}`;
    const emblem=createAgeEmblem(doc,age);emblem.setAttribute("aria-hidden","true");
    banner.prepend(emblem,label);this.root.append(banner);this.banner=banner;
    this.timer=doc.defaultView?.setTimeout(()=>this.clear(),4400);
  }
  clear():void {
    if(this.timer!==undefined)this.root.ownerDocument.defaultView?.clearTimeout(this.timer);
    this.timer=undefined;this.banner?.remove();this.banner=undefined;
  }
}
