/** Brief light on a continuously observed age advance or dedication.
 * No extra simulation events, sound, visibility or gameplay rules.
 * Nothing is drawn in steady state. A wonder shares the existing motes. */
import * as THREE from "three";
import { SCALE } from "../../sim/math/fixed";
import type { RenderSnapshot, RenderCatalog, SnapshotBuilding } from "../types";

const MAX_HOMES = 8, DURATION = 3.8, MOTES = 16;
const PALETTE = [0xffc88b, 0xffd69a, 0xffbd76, 0xffe6b4, 0x9be7ff, 0xb9a9ff];
interface Dedication {
  kind:"spire"|"stars"|"tether"; dx:number; dz:number; color:number;
}
interface Landmark {
  slot:number; owner:number; age:number; x:number; z:number;
  complete:boolean; dedication:Dedication|undefined;
}
interface Show {
  origin:Landmark; time:number; radius:number;
  group:THREE.Group; ring:THREE.Mesh<THREE.RingGeometry,THREE.MeshBasicMaterial>;
  halo:THREE.Mesh<THREE.RingGeometry,THREE.MeshBasicMaterial>;
  motes:THREE.InstancedMesh<THREE.OctahedronGeometry,THREE.MeshBasicMaterial>;
}

export class AgeCelebration {
  readonly group = new THREE.Group();
  private tick=-1;
  private seen = new Map<number,Landmark>();
  private spare = new Map<number,Landmark>();
  private readonly active:Show[]=[];
  private readonly idle:Show[]=[];
  private readonly dummy = new THREE.Object3D();
  private ringGeometry?:THREE.RingGeometry;
  private haloGeometry?:THREE.RingGeometry;
  private moteGeometry?:THREE.OctahedronGeometry;
  private readonly homeIndex:number;
  private readonly dedications:(Dedication|undefined)[];
  private readonly radius:number;
  private readonly centerX:number;
  private readonly centerZ:number;

  constructor(catalog:RenderCatalog){
    this.homeIndex=catalog.buildingIdByTypeIndex.indexOf("home_base");
    this.dedications=catalog.buildingIdByTypeIndex.map(id=>{
      const kind=id==="wonder_iron_spire"?"spire":id==="wonder_world_observatory"?"stars":
        id==="wonder_orbital_elevator"?"tether":undefined;
      if(!kind)return;
      const shape=catalog.buildings.find(b=>b.id===id);
      if(!shape)return;
      return {kind,dx:shape.footprintW*.5,dz:shape.footprintH*.5,
        color:kind==="spire"?0xffb345:kind==="tether"?0x82e9ff:0xffe6aa};
    });
    const home=catalog.buildings.find(b=>b.id==="home_base");
    this.centerX=(home?.footprintW??4)*.5;
    this.centerZ=(home?.footprintH??4)*.5;
    this.radius=Math.hypot(this.centerX,this.centerZ)+.24;
    this.group.name="Civic age celebrations";
  }
  get count():number {return this.active.length;}

  private site(b:SnapshotBuilding,dedication:Dedication|undefined):Landmark {
    return {slot:b.slot,owner:b.owner,age:b.ownerAge||1,x:b.tileX,z:b.tileY,
      complete:b.buildProgress>=SCALE,dedication};
  }
  observe(frame:RenderSnapshot):void {
    if(frame.tick===this.tick)return;
    // Replays, skipped ticks and loaded late-age matches must never invent
    // a celebration or leak transitions occurring in previously hidden fog.
    if(this.tick>=0 && frame.tick!==this.tick+1)this.reset();
    this.tick=frame.tick;
    const next=this.spare;
    next.clear();
    let celebrated=0;
    for(const b of frame.buildings){
      const dedication=this.dedications[b.typeIndex];
      if(!dedication && b.typeIndex!==this.homeIndex)continue;
      if(b.hp<=0 || (!dedication && b.buildProgress<SCALE))continue;
      const current=this.site(b,dedication),before=this.seen.get(b.slot);
      next.set(b.slot,current);
      if(!before || before.owner!==current.owner || before.x!==current.x || before.z!==current.z ||
          before.dedication!==dedication || current.owner<0 || current.owner>=8)continue;
      if(dedication) {
        if(!before.complete && current.complete)this.start(current);
      }else if(current.age===before.age+1 && current.age<=18 && !(celebrated&(1<<current.owner))){
        celebrated|=1<<current.owner;
        this.start(current);
      }
    }
    for(let i=this.active.length-1;i>=0;i--){
      const old=this.active[i]!.origin,visible=next.get(old.slot);
      if(!visible?.complete || visible.owner!==old.owner || visible.x!==old.x || visible.z!==old.z ||
        visible.dedication!==old.dedication)this.retire(i);
    }
    // Swap map storage to avoid copying all buildings on every simulation tick.
    const previous=this.seen;this.seen=next; this.spare=previous;
  }

  private start(origin:Landmark):void {
    const dedication=origin.dedication;
    let used=0;
    for(const show of this.active)if(!!show.origin.dedication===!!dedication)used++;
    if(used>=(dedication?3:MAX_HOMES))return;
    let show=this.idle.pop();
    if(!show){
      this.ringGeometry??=new THREE.RingGeometry(.94,1,64).rotateX(-Math.PI/2);
      this.haloGeometry??=new THREE.RingGeometry(.83,1,64).rotateX(-Math.PI/2);
      this.moteGeometry??=new THREE.OctahedronGeometry(1);
      const material=()=>new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
      const ring=new THREE.Mesh(this.ringGeometry,material()),halo=new THREE.Mesh(this.haloGeometry,material());
      const motes=new THREE.InstancedMesh(this.moteGeometry,material(),MOTES);
      motes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);motes.frustumCulled=false;
      const group=new THREE.Group(); group.add(ring,halo,motes);
      show={origin,time:0,radius:this.radius,group,ring,halo,motes};
      this.group.add(group);
    }
    show.origin=origin;show.time=0;show.radius=this.radius;
    // The light follows the footprint centre. Dedications need one draw
    // and no selection-like marks around the completed monument.
    show.ring.visible=show.halo.visible=!dedication;
    show.group.position.set(origin.x+(dedication?.dx??this.centerX),0,origin.z+(dedication?.dz??this.centerZ));
    const tint=dedication?.color??PALETTE[Math.floor((origin.age-1)/3)]!;
    show.ring.material.color.setHex(tint);show.halo.material.color.setHex(tint);show.motes.material.color.setHex(tint);
    show.group.visible=true;this.active.push(show);this.animate(show,0);
  }
  private animate(s:Show,t:number):void {
    // A soft expanding halo first, followed by a narrower crest and ascending
    // glints. No screen flash, camera jump, fog reveal or selection change.
    const p=Math.min(1,t/DURATION),fade=(1-p)**1.5,enter=Math.min(1,t/.35);
    if(s.origin.dedication){
      this.dedicate(s,s.origin.dedication,p,enter);
      return;
    }
    const outer=s.radius*(1+.86*(1-(1-p)**2));
    s.ring.position.y=.075;s.ring.scale.set(outer,1,outer);
    s.ring.material.opacity=.85*fade*enter;
    const inner=s.radius*(.88+.48*p);
    s.halo.position.y=.045;s.halo.scale.set(inner,1,inner);
    s.halo.material.opacity=.29*fade*enter;
    s.motes.material.opacity=.9*fade*enter;
    for(let i=0;i<MOTES;i++){
      const v=i/MOTES, angle=v*Math.PI*2+.36*p, phase=(i%4)*.09;
      const height=.18+3.1*Math.max(0,Math.min(1,(p-phase)/(1-phase)));
      const r=s.radius*(.81+.38*p+.065*Math.sin(i*9.1));
      const size=(.07+.025*(i%3))*fade*enter;
      this.dummy.position.set(Math.cos(angle)*r,height,Math.sin(angle)*r);
      this.dummy.scale.set(size,size*(2.9+1.5*(i%2)),size);
      this.dummy.rotation.set(0,angle,0);this.dummy.updateMatrix();s.motes.setMatrixAt(i,this.dummy.matrix);
    }
    s.motes.instanceMatrix.needsUpdate=true;
  }
  /** Warm glints climb the ironwork. The observatory's stars fan out
   * above the chart. The tether gathers its lights into a rising column. */
  private dedicate(s:Show,site:Dedication,p:number,enter:number):void {
    const stars=site.kind==="stars",tether=site.kind==="tether";
    const fade=1-p*p;
    s.motes.material.opacity=.95*enter*fade;
    for(let i=0;i<MOTES;i++){
      const a=i*2.39996+p*(stars?1.86:tether?3.02:1.04);
      const delay=(i%5)*.064;
      const t=Math.max(0,(p-delay)/(1-delay));
      const ring=stars?.55+2.49*t:tether?.29+.24*(1-t):1.81-1.42*t;
      const y=stars?2.54+Math.sin(i*3.88)*.91*t+2.1*t:
        tether?.51+7.82*t:.63+4.1*t;
      const width=(stars?.094:tether?.071:.127)*Math.min(1,t*8)*fade;
      this.dummy.position.set(Math.cos(a)*ring,y,Math.sin(a)*ring);
      this.dummy.scale.set(width,width*(stars?1.75:tether?14:3.64),width);
      this.dummy.rotation.set(0,a,stars?.37*Math.sin(i):0);
      this.dummy.updateMatrix();
      s.motes.setMatrixAt(i,this.dummy.matrix);
    }
    s.motes.instanceMatrix.needsUpdate=true;
  }
  update(dtMs:number):void {
    if(!this.active.length)return;
    const dt=Math.max(0,dtMs)/1000;
    for(let i=this.active.length-1;i>=0;i--){
      const show=this.active[i]!;show.time+=dt;
      if(show.time>=DURATION)this.retire(i);else this.animate(show,show.time);
    }
  }
  private retire(i:number):void {
    const [show]=this.active.splice(i,1);if(!show)return;
    show.group.visible=false;this.idle.push(show);
  }
  reset():void {
    this.tick=-1;this.seen.clear();this.spare.clear();
    while(this.active.length)this.retire(this.active.length-1);
  }
  dispose():void {
    this.reset();
    for(const s of this.idle){s.ring.material.dispose();s.halo.material.dispose();s.motes.material.dispose();s.motes.dispose();}
    this.ringGeometry?.dispose();this.haloGeometry?.dispose();this.moteGeometry?.dispose();
    this.idle.length=0;this.group.clear();
  }
}
