/** Brief civic celebration on a continuously observed home's completed age
 * advance. No extra simulation events, sound, visibility or gameplay rules.
 * Nothing is drawn in steady state; at most eight homes celebrate together. */
import * as THREE from "three";
import { SCALE } from "../../sim/math/fixed";
import type { RenderSnapshot, RenderCatalog, SnapshotBuilding } from "../types";

const MAX_HOMES = 8, DURATION = 3.8, MOTES = 16;
const PALETTE = [0xffc88b, 0xffd69a, 0xffbd76, 0xffe6b4, 0x9be7ff, 0xb9a9ff];
interface Home {
  slot:number; owner:number; age:number; x:number; z:number;
}
interface Show {
  origin:Home; time:number; radius:number;
  group:THREE.Group; ring:THREE.Mesh<THREE.RingGeometry,THREE.MeshBasicMaterial>;
  halo:THREE.Mesh<THREE.RingGeometry,THREE.MeshBasicMaterial>;
  motes:THREE.InstancedMesh<THREE.OctahedronGeometry,THREE.MeshBasicMaterial>;
}

export class AgeCelebration {
  readonly group = new THREE.Group();
  private tick=-1;
  private seen = new Map<number,Home>();
  private spare = new Map<number,Home>();
  private readonly active:Show[]=[];
  private readonly idle:Show[]=[];
  private readonly dummy = new THREE.Object3D();
  private ringGeometry?:THREE.RingGeometry;
  private haloGeometry?:THREE.RingGeometry;
  private moteGeometry?:THREE.OctahedronGeometry;
  private readonly homeIndex:number;
  private readonly radius:number;
  private readonly centerX:number;
  private readonly centerZ:number;

  constructor(catalog:RenderCatalog){
    this.homeIndex=catalog.buildingIdByTypeIndex.indexOf("home_base");
    const home=catalog.buildings.find(b=>b.id==="home_base");
    this.centerX=(home?.footprintW??4)*.5;
    this.centerZ=(home?.footprintH??4)*.5;
    this.radius=Math.hypot(this.centerX,this.centerZ)+.24;
    this.group.name="Civic age celebrations";
  }
  get count():number {return this.active.length;}

  private home(b:SnapshotBuilding):Home {
    return {slot:b.slot,owner:b.owner,age:b.ownerAge||1,x:b.tileX,z:b.tileY};
  }
  observe(frame:RenderSnapshot):void {
    if(this.homeIndex<0 || frame.tick===this.tick)return;
    // Replays, skipped ticks and loaded late-age matches must never invent
    // a celebration or leak transitions occurring in previously hidden fog.
    if(this.tick>=0 && frame.tick!==this.tick+1)this.reset();
    this.tick=frame.tick;
    const next=this.spare;
    next.clear();
    let celebrated=0;
    for(const b of frame.buildings){
      if(b.typeIndex!==this.homeIndex || b.hp<=0 || b.buildProgress<SCALE)continue;
      const current=this.home(b),before=this.seen.get(b.slot);
      next.set(b.slot,current);
      if(before && before.owner===current.owner && before.x===current.x && before.z===current.z &&
          current.age===before.age+1 && current.age<=18 && current.owner>=0 && current.owner<8 && !(celebrated&(1<<current.owner))){
        celebrated|=1<<current.owner;
        this.start(current);
      }
    }
    for(let i=this.active.length-1;i>=0;i--){
      const old=this.active[i]!.origin,visible=next.get(old.slot);
      if(!visible || visible.owner!==old.owner || visible.x!==old.x || visible.z!==old.z)this.retire(i);
    }
    // Swap map storage to avoid copying all buildings on every simulation tick.
    const previous=this.seen;this.seen=next; this.spare=previous;
  }

  private start(origin:Home):void {
    if(this.active.length>=MAX_HOMES)return;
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
    // Anchor is the home center, never a camera or remembered enemy marker.
    show.group.position.set(origin.x+this.centerX,0,origin.z+this.centerZ);
    const tint=PALETTE[Math.floor((origin.age-1)/3)]!;
    show.ring.material.color.setHex(tint);show.halo.material.color.setHex(tint);show.motes.material.color.setHex(tint);
    show.group.visible=true;this.active.push(show);this.animate(show,0);
  }
  private animate(s:Show,t:number):void {
    // A soft expanding halo first, followed by a narrower crest and ascending
    // glints. No screen flash, camera jump, fog reveal or selection change.
    const p=Math.min(1,t/DURATION),fade=(1-p)**1.5,enter=Math.min(1,t/.35);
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
