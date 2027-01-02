import * as THREE from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { SCALE } from "../sim/math/fixed";
import { buildingSurface, type StructureSurface } from "./combatArt";
import type { RenderCatalog, RenderSnapshot } from "./types";

interface Known {
  slot:number; owner:number; type:number; age:number; x:number; z:number; w:number; d:number;
  complete:boolean; seen:number;
}
interface Piece { x:number; z:number; y:number; sx:number; sy:number; sz:number; yaw:number; pitch:number; roll:number; color:number; phase:number }
interface Remnant {
  x:number; z:number; w:number; d:number; born:number; tick:number;
  life:number; pieces:Piece[];
}
const MAX_SITES=28,MAX_PIECES=336;
const palettes:Record<Exclude<StructureSurface,"energy">,readonly number[]>={
  wood:[0x583a26,0x765135,0xb18a5c,0x483a30,0x8c6b45],
  stone:[0x838078,0xa69b85,0x727169,0x9c9484,0xc0b29b],
  concrete:[0x858780,0xb2b1a3,0x9f9e96,0x777a76,0xbdb9ae],
  armor:[0x41444e,0x70696b,0x777e84,0x39464d,0x9d8b73],
  earth:[0x68513a,0x94734e,0xbca16c,0x816143,0x5c4936],
};
function piecesFor(b:Known,surface:Exclude<StructureSurface,"energy">):Piece[]{
  let n=(b.slot*2654435761^Math.imul(b.x+17,374761393)^Math.imul(b.z+47,668265263))>>>0;
  const random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
  const number=Math.min(13,Math.max(4,Math.round(4+b.w*b.d*.58)));
  const out:Piece[]=[];
  for(let i=0;i<number;i++){
    const angle=i*2.399963+random()*.35,spread=.14+.26*random(),x=Math.cos(angle)*b.w*spread,z=Math.sin(angle)*b.d*spread;
    const r=random(),w=Math.min(b.w,b.d),wide=Math.min(.46,w*.22);
    let sx:number,sy:number,sz:number;
    if(surface==="wood"){
      // Long rough rafters and shorter charred planks, no stone-like cubes.
      sx=Math.min(w*.8,.30+r*.66);sy=.07+.055*random();sz=.085+.10*random();
    }else if(surface==="stone"){
      sx=.16+wide*r;sy=.11+wide*.67*random();sz=.14+wide*.90*random();
    }else if(surface==="concrete"){
      sx=.13+wide*r;sy=.06+wide*.55*random();sz=.19+wide*random();
    }else if(surface==="armor"){
      // Folded sheet panels, a few narrow exposed ribs. Never a brick heap.
      sx=.18+wide*1.35*r;sy=.035+.045*random();sz=.14+wide*.87*random();
    }else {
      sx=.14+wide*.8*r;sy=.035+.04*random();sz=.13+wide*.8*random();
    }
    out.push({x,z,y:sy*.48+.035,sx,sy,sz,yaw:angle+random()*1.7,pitch:(random()-.5)*.24,
      roll:(random()-.5)*(surface==="armor"?.55:.23),color:palettes[surface][i%palettes[surface].length]!,phase:random()});
  }
  return out;
}
function visible(m:Known|Remnant,fog:Uint8Array|undefined,width:number):boolean {
  if(!fog || width<=0)return false; // no observer proof: no new remnants
  const x="slot" in m?m.x:Math.floor(m.x-m.w*.5),
    z="slot" in m?m.z:Math.floor(m.z-m.d*.5);
  return x>=0&&z>=0&&x<width&&fog[z*width+x]===2;
}
function overlaps(r:Remnant,b:Known):boolean {
  const x=b.x+b.w*.5,z=b.z+b.d*.5;
  return Math.abs(x-r.x)<(r.w+b.w)*.5&&Math.abs(z-r.z)<(r.d+b.d)*.5;
}
function shape():THREE.BufferGeometry {
  // A low irregular faceted shard: stretching the same silhouette makes
  // wood strips, stone fragments, concrete spalls, and thin folded sheet.
  // Single indexed-like instanced draw; no prefab rubble villages.
  return new ConvexGeometry([
    [-.49,-.40,-.44],[.45,-.43,-.44],[.49,-.46,.27],[-.42,-.45,.49],
    [-.38,.20,-.47],[.34,.50,-.27],[.48,.14,.35],[-.24,.37,.45],
    [-.47,.05,.16],[.09,.45,.45],
  ].map(p=>new THREE.Vector3(...p)));
}

/** A minimal settled-site silhouette after a confirmed native removal.
 * The existing collapse bursts remain unchanged. No more smoke, health,
 * hit, collision or resource state. Not a persistent wreck: expiry and
 * fog loss/rebuilding remove the art alone. */
export class BuildingAftermath {
  readonly mesh:THREE.InstancedMesh;
  private readonly known:(Known|undefined)[]=[];
  private priorSlots:number[]=[];
  private nextSlots:number[]=[];
  private readonly sites:Remnant[]=[];
  private readonly model=new THREE.Object3D();
  private readonly color=new THREE.Color();
  private readonly projection=new THREE.Matrix4();
  private readonly frustum=new THREE.Frustum();
  private readonly sphere=new THREE.Sphere(new THREE.Vector3(),3.4);
  private elapsed=0;
  private tick=-1;
  constructor(){
    this.mesh=new THREE.InstancedMesh(shape(),new THREE.MeshLambertMaterial({color:0xffffff,flatShading:true}),MAX_PIECES);
    this.mesh.name="Confirmed native building aftermath";
    this.mesh.visible=false;this.mesh.count=0;this.mesh.frustumCulled=false;
    this.mesh.receiveShadow=true;this.mesh.castShadow=false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  reset():void{this.known.length=0;this.priorSlots.length=0;this.nextSlots.length=0;this.sites.length=0;this.tick=-1;this.elapsed=0;this.mesh.count=0;this.mesh.visible=false;}
  observe(snapshot:RenderSnapshot,catalog:RenderCatalog,fog:Uint8Array|undefined,width:number):void{
    if(snapshot.tick<this.tick)this.reset();
    if(snapshot.tick===this.tick)return;
    const live=snapshot.destroyedBuildings?.size?new Set(snapshot.buildings.map(b=>b.slot)):undefined;
    if(this.tick>=0)for(const slot of snapshot.destroyedBuildings??[]){
      const b=this.known[slot];
      if(!b||!b.complete||live?.has(slot)||!visible(b,fog,width))continue;
      const surface=buildingSurface(catalog.buildingIdByTypeIndex[b.type]??catalog.buildings[b.type]?.id??"",b.age);
      if(surface==="energy")continue;
      this.sites.push({x:b.x+b.w*.5,z:b.z+b.d*.5,w:b.w,d:b.d,born:this.elapsed,tick:snapshot.tick,
        life:surface==="earth"?5.2:surface==="wood"?8.1:surface==="armor"?9.2:10.1,pieces:piecesFor(b,surface)});
      if(this.sites.length>MAX_SITES)this.sites.shift();
    }
    this.tick=snapshot.tick;
    // The observer-visible list has already been fog-filtered. A destroyed
    // site must vanish as soon as its original footprint is no longer seen.
    for(let i=this.sites.length-1;i>=0;i--){
      const r=this.sites[i]!;
      if(!visible(r,fog,width)||(this.tick-r.tick)/20>=r.life)this.sites.splice(i,1);
    }
    this.nextSlots.length=0;
    for(const b of snapshot.buildings){
      const def=catalog.buildings[b.typeIndex];
      // Remember only footprints with explicit observer sight. Raw legacy
      // snapshots lacking fog cannot teach this layer a hidden identity.
      if(!def||!fog||b.tileX<0||b.tileY<0||b.tileX>=width||fog[b.tileY*width+b.tileX]!==2)continue;
      this.nextSlots.push(b.slot);
      let old=this.known[b.slot];
      if(!old||old.owner!==b.owner||old.type!==b.typeIndex||old.x!==b.tileX||old.z!==b.tileY){
        old={slot:b.slot,owner:b.owner,type:b.typeIndex,age:b.ownerAge??def.age,x:b.tileX,z:b.tileY,
          w:def.footprintW,d:def.footprintH,complete:b.buildProgress>=SCALE,seen:this.tick};
        this.known[b.slot]=old;
        // A newly placed foundation owns the actual site immediately.
        // Old decorative rubble never overlays the new building.
        for(let i=this.sites.length-1;i>=0;i--)if(overlaps(this.sites[i]!,old))this.sites.splice(i,1);
      }else{
        old.seen=this.tick;old.complete=b.buildProgress>=SCALE;old.age=b.ownerAge??def.age;
      }
    }
    for(const slot of this.priorSlots)if(this.known[slot]?.seen!==this.tick)this.known[slot]=undefined;
    const prior=this.priorSlots;this.priorSlots=this.nextSlots;this.nextSlots=prior;
  }
  update(dt:number,camera:THREE.Camera):void{
    this.elapsed+=Math.max(0,Math.min(.1,dt));
    if(!this.sites.length){this.mesh.count=0;this.mesh.visible=false;return;}
    this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projection);
    let count=0;
    for(let i=this.sites.length-1;i>=0;i--){
      const r=this.sites[i]!,age=Math.max(this.elapsed-r.born,(this.tick-r.tick)/20);
      if(age>=r.life){this.sites.splice(i,1);continue;}
      // Existing impact/debris already supplies the immediate burst.
      // Grounded afterpieces settle into view, and never occupy the map.
      if(age<.32||count>=MAX_PIECES)continue;
      this.sphere.center.set(r.x,.4,r.z);this.sphere.radius=Math.hypot(r.w,r.d)*.6+.7;
      if(!this.frustum.intersectsSphere(this.sphere))continue;
      const appear=Math.min(1,(age-.32)*3.1),fade=Math.min(1,(r.life-age)*.53);
      for(const f of r.pieces){
        if(count>=MAX_PIECES)break;
        const scale=appear*fade,settle=Math.max(0,1-(age-.32)*1.46);
        this.model.position.set(r.x+f.x,f.y*scale+.12*settle*settle*(.4+f.phase),r.z+f.z);
        this.model.rotation.set(f.pitch,f.yaw,f.roll,"YXZ");
        this.model.scale.set(f.sx*scale,f.sy*scale,f.sz*scale);
        this.model.updateMatrix();this.mesh.setMatrixAt(count,this.model.matrix);
        this.mesh.setColorAt(count++,this.color.setHex(f.color));
      }
    }
    this.mesh.count=count;this.mesh.visible=count>0;
    if(count){
      this.mesh.instanceMatrix.clearUpdateRanges();this.mesh.instanceMatrix.addUpdateRange(0,count*16);this.mesh.instanceMatrix.needsUpdate=true;
      if(this.mesh.instanceColor){this.mesh.instanceColor.clearUpdateRanges();this.mesh.instanceColor.addUpdateRange(0,count*3);this.mesh.instanceColor.needsUpdate=true;}
    }
  }
  drawCalls():number {return this.mesh.count>0?1:0;}
  triangles():number{return this.mesh.count*(this.mesh.geometry.index?.count??this.mesh.geometry.getAttribute("position").count)/3;}
  instanceCount():number{return this.mesh.count;}
  dispose():void{this.reset();this.mesh.removeFromParent();this.mesh.geometry.dispose();(this.mesh.material as THREE.Material).dispose();this.mesh.dispose();}
}
