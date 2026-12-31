import { fxToTiles } from "../render/snapshot";
import type { RenderSnapshot } from "../render/types";
import { ANIM_BIT_ATTACKING, ANIM_BIT_HIT } from "../sim/world/siteDisplay";

export type Centre={x:number; z:number};
type Event=Centre & {tick:number; power:number};
type Crowd=Centre & {weight:number};
const range=(a:Centre,b:Centre)=>(a.x-b.x)**2+(a.z-b.z)**2;

/** Hold a fight in frame. A distant, stray hit shouldn't pull the camera
 * away from the massed troops. The clock here is the recording's tick. */
export class BattleFocus {
  private hits:Event[]=[];
  private cut=-100;
  point:Centre|undefined;

  reset(anchor?:Centre){
    this.hits.length=0;
    this.point=anchor;
    this.cut=-100;
  }

  inspect(frame:RenderSnapshot,old?:RenderSnapshot){
    const tick=frame.tick;
    const buildings=new Map(old?.buildings.map(b=>[b.slot,b]));
    for(const b of frame.buildings){
      const last=buildings.get(b.slot);
      if(last && last.hp>b.hp)this.hit({x:b.tileX+1,z:b.tileY+1},tick,2);
      buildings.delete(b.slot);
    }
    for(const b of buildings.values())this.hit({x:b.tileX+1,z:b.tileY+1},tick,3);
    const previous=new Map(old?.entities.map(u=>[u.slot,u]));
    for(const u of frame.entities){
      const last=previous.get(u.slot);
      if(last?last.hp>u.hp:!old&&((u.animBits??0)&(ANIM_BIT_HIT|ANIM_BIT_ATTACKING))) {
        this.hit({x:fxToTiles(u.posX),z:fxToTiles(u.posY)},tick,1);
      }
      previous.delete(u.slot);
    }
    for(const u of previous.values())this.hit({x:fxToTiles(u.posX),z:fxToTiles(u.posY)},tick,1);
    return this.centre(tick);
  }

  hit(where:Centre,tick:number,power=1){
    this.hits.push({...where,tick,power});
  }

  centre(tick:number):Centre|undefined{
    if(!this.hits.length)return;
    const clips: Crowd[]=[];
    this.hits=this.hits.filter(h=>h.tick>tick-44).slice(-180);
    let primary:Crowd|undefined,score=0;
    for(const h of this.hits){
      const weight=h.power*(1-(tick-h.tick)/44);
      let c=clips.find(near=>range(near,h)<49);
      if(!c){c={x:h.x,z:h.z,weight:0};clips.push(c);}
      c.weight+=weight;
      c.x+=(h.x-c.x)*weight/c.weight;
      c.z+=(h.z-c.z)*weight/c.weight;
    }
    for(const c of clips){
      const same=this.point&&range(this.point,c)<100;
      const s=c.weight*(same?1.55:1);
      if(s>score && (same||tick-this.cut>29)){score=s;primary=c;}
    }
    if(!primary)return;
    if(!this.point || range(primary,this.point)>100)this.cut=tick;
    this.point={x:primary.x,z:primary.z};
    return this.point;
  }
}
