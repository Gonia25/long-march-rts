/**
 * Low-overhead masonry construction for Ages 2–18. Shapes contribute directly
 * to one indexed mesh per kit and tier. Coordinates are in tiles, +Y up, +Z
 * facing the entrance. Centre each kit on its real placement rectangle.
 */
import { BufferAttribute, BufferGeometry, Euler, Matrix4, Quaternion, Vector3 } from "three";
import { localPositions, triangleIndices } from "../modelBuffers";
import { shelter } from "../age1/shelter";
import { compact, Interior } from "./interior";
import type { ArchitectureSetId } from "../types";

// Matches the baker. The structural pipeline reserves 6/7 for details that
// need no shadow pass, and 14 for swaying standards with civilization seals.
export const enum S {
  Shingles, Canvas, Wood, Ashlar, Fieldstone, Metal, Shield, Light,
  Plate, Concrete, Dome, Greenhouse, Furnace, Tin, Banner, Vent, Orb, Thatch, Forge, Glass,
  Cascade, Pool, Nucleus, Current, Stars, Clock, Arcade, Compass, Target, Chevron, Meadow, Lamp,
  Tier, Cycler, Turbine, Guard, Register, Wisp, Weave, CapsuleGlass,
  Globe, Checker, Stencil, Sweep, AqueductFall, AqueductBasin,
}

// The first 64 values are static. Six banks of 32 then carry an animated
// finish. Colour and depth share the transform without a new attribute.
export const enum Motion {
  Orbit=2, Reverse, Hover, Breeze, Capsule, Spin,
}

const atlasTiles = [
  0,1,2,3,4,5,6,7,8,9,10,11,12,13,1,15,7,14,7,5,
  7,14,7,7,5,9,3,9,1,5,14,7,
  8,8,5,5,13,7,14,5,
  7,9,9,5,7,14,
];

export type Point = readonly [number, number, number];
export type Profile = readonly (readonly [radius: number, height: number])[];
export type Paint = S | readonly [surface: S, tint:number, team?: boolean | number];
// Secondary bands leave the grain visible through the owner dye.
export const team=(paint:Paint,opacity=.64):Paint=>typeof paint==="number" ?
  [paint,0xffffff,.5+.5*opacity] : [paint[0],paint[1],.5+.5*opacity];
export const dyed:Paint = [S.Metal,0xffffff,true];
export const ebony:Paint = [S.Metal,0x100f0d];
export const brass:Paint = [S.Metal,0xffa444];
export const oak:Paint = [S.Wood,0xb08869];
export const steel:Paint = [S.Metal,0x505764];
export const iron:Paint = [S.Metal,0x282b30];
export const blue:Paint = [S.Light,0x127ed1];
export const violet:Paint = [S.Light,0x5627d7];
export const ember:Paint = [S.Light,0xff4a09];
export const TAU = 2*Math.PI;
const up = new Vector3(0,1,0);
const {sin,cos,max,min,round} = Math;

// A different quarry, roof treatment and pitch for each tradition. Keep the
// recognizable shape of a family's equipment even far from home.
const quarries: Record<ArchitectureSetId, [stone:number, roof:number, trim:number, pitch:number, metal:number]> = {
  "Hearth-Timber": [0xdfc6ac,0xd4774d,0xe7a05a,1.04,0xffe9cf],
  "Ashlar-Imperial": [0xfffee9,0xff6835,0xffbd4a,.88,0xfff7e8],
  "Steppe-Nomad": [0xf1c992,0x91503a,0xffcf76,1.22,0xffdfb3],
  "Maritime-Brass": [0xdce7ee,0x2664a2,0xffb858,1.08,0xc7e9ff],
  "Obsidian-Industrial": [0x96969e,0x392e36,0xc4c7d2,1.16,0x9ca2b7],
  "Luminous-Cyber": [0xf1f6ff,0x4889cf,0x71d9f4,.94,0xe1f6ff],
};

export class Masonry {
  readonly stone:Paint;
  readonly tile:Paint;
  readonly trim:Paint;
  readonly pitch:number;
  private readonly metal:Point;
  private transform=new Matrix4();
  private movement=0;
  private hasMotion=false;
  private readonly pos:number[]=[];
  private readonly normals:number[]=[];
  private readonly colors:number[]=[];
  private readonly masks:number[]=[];
  private gateSide=0;
  private gateSides?:number[];
  private readonly finish:number[]=[];
  private readonly uv:number[]=[];
  private readonly faces:number[]=[];
  private readonly interior=new Interior();
  private readonly point=new Vector3();
  private readonly normal=new Vector3();
  private readonly tangent=new Vector3();

  constructor(
    readonly fine:boolean,
    readonly region:ArchitectureSetId,
  ){
    const [wall,roof,trim,pitch,metal]=quarries[region];
    this.stone=[S.Ashlar,wall];
    this.tile=[S.Shingles,roof];
    this.trim=[S.Metal,trim];
    this.pitch=pitch;
    this.metal=[(metal>>16)/255,((metal>>8)&255)/255,(metal&255)/255];
  }

  private vertex(x:number,y:number,z:number,u:number,v:number,paint:Paint):number {
    const surface=typeof paint==="number" ? paint : paint[0];
    if(surface===S.Weave || surface===S.Nucleus)this.hasMotion=true;
    if(surface>=32 && this.movement)throw new Error("Cannot encode a moving finish above 31");
    const color=typeof paint==="number" ? 0xffffff : paint[1];
    const team=surface===S.Banner || (typeof paint!=="number" && paint[2]);
    const id=this.masks.length;
    const p=this.point.set(x,y,z).applyMatrix4(this.transform);
    const n=this.normal;
    this.pos.push(p.x,p.y,p.z);
    this.normals.push(round(n.x*127),round(n.y*127),round(n.z*127));
    // Dyes are specified as familiar paint colours. Convert them once into
    // reflectance multipliers, retaining the highlights of the underlying material.
    const metal=surface===S.Metal || surface===S.Plate || surface===S.Tin || surface===S.Concrete;
    const r=color>>16,g=(color>>8)&255,b=color&255;
    this.colors.push(
      round(r*(.53+.47*r/255)*(metal?this.metal[0]:1)),
      round(g*(.53+.47*g/255)*(metal?this.metal[1]:1)),
      round(b*(.53+.47*b/255)*(metal?this.metal[2]:1)),
    );
    this.masks.push(typeof team==='number'?round(255*team):team ? 255 : 0);
    this.gateSides?.push(this.gateSide);
    this.finish.push(surface+this.movement,255);
    // Seal cloth reuses canvas. Reserve its old atlas square for cut reed.
    const tile=atlasTiles[surface]!;
    this.uv.push(round(((tile%4)+.048+u*.904)*16383.75),
                 round((4-(tile>>2)-.048-v*.904)*16383.75));
    return id;
  }

  /** Face from the lower left, counterclockwise as seen from outside.
   * Crop small materials instead of stretching every course onto a sill. */
  face(a:Point,b:Point,c:Point,d:Point|undefined,paint:Paint,spanU=1,spanV=1,u0=0,v0=0):void {
    this.normal.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    this.tangent.set(c[0]-a[0],c[1]-a[1],c[2]-a[2]);
    this.normal.cross(this.tangent).transformDirection(this.transform);
    const i=this.vertex(...a,u0,v0+spanV,paint);
    this.vertex(...b,u0+spanU,v0+spanV,paint);
    this.vertex(...c,u0+(d ? spanU : spanU*.5),v0,paint);
    this.faces.push(i,i+1,i+2);
    if(d) {
      this.vertex(...d,u0,v0,paint);
      this.faces.push(i,i+2,i+3);
    }
  }

  /** Position a complete portico, turret or repeated bay in local space. */
  at(x:number,y:number,z:number,yaw:number,draw:()=>void,pitch=0,roll=0):void {
    const saved=this.transform;
    this.transform=new Matrix4().makeRotationFromEuler(new Euler(pitch,yaw,roll,"YXZ"))
      .setPosition(x,y,z).premultiply(saved);
    draw();
    this.transform=saved;
  }

  move(mode:Motion,draw:()=>void):void {
    const prior=this.movement;
    this.movement=mode*32;
    this.hasMotion=true;
    draw();
    this.movement=prior;
  }

  /** Geometry belonging to one rigid decorative gate panel. */
  gateLeaf(side:number,draw:()=>void):void {
    this.gateSides??=Array(this.masks.length).fill(0);
    const old=this.gateSide;this.gateSide=side;try{draw();}finally{this.gateSide=old;}
  }
  gateRail(x:number,y:number,z:number,w:number,h:number,d:number,p:Paint):void {
    this.rail(x,y,z,w,h,d,p);const l=x-w*.5,r=x+w*.5,b=z-d*.5,f=z+d*.5;
    this.face([l,y,b],[l,y,f],[l,y+h,f],[l,y+h,b],p);
    this.face([r,y,f],[r,y,b],[r,y+h,b],[r,y+h,f],p);
  }
  gateSealHalf(s:number,y:number,z:number,r:number,R:number,depth:number,segments:number,edge:Paint,crest:Paint):void {
    this.at(0,y,z,0,()=>{
      const offset=s>0?0:Math.PI,n=Math.max(3,segments>>1);
      const at=(k:number,radius:number,h:number):Point=>{const t=offset+Math.PI*k/n;return [Math.sin(t)*radius,h,Math.cos(t)*radius];};
      this.lathe(0,0,0,[[r,0],[R,depth]],n,edge,false,Math.PI,offset);
      for(const [h,radius,paint,sign] of [[depth,R,crest,1],[0,r,edge,-1]] as const){
        this.normal.set(0,sign,0).transformDirection(this.transform);
        const first=this.vertex(0,h,0,.5,.5,paint);
        for(let i=0;i<=n;i++){const [x,Y,Z]=at(i,radius,h);const v=this.vertex(x,Y,Z,.5+x/(2*radius),.5-Z/(2*radius),paint);if(i)this.faces.push(...(sign>0?[first,v-1,v]:[first,v,v-1]));}
      }
      const a=at(0,r,0),b=at(n,r,0),A=at(0,R,depth),B=at(n,R,depth);
      this.face(b,a,A,B,edge);
    },Math.PI/2);
  }

  /** Boxes start at the sill. Separate top dimensions also form pitched
   * roofs, battered walls and chamfered plates without hidden undersides. */
  block(x:number,y:number,z:number,w:number,h:number,d:number,paint:Paint,
    topW=w,topD=d,dx=0,dz=0,cap:Paint|false=paint):void {
    const l=x-w/2,r=x+w/2,f=z+d/2,b=z-d/2,t=y+h;
    const L=x+dx-topW/2,R=x+dx+topW/2,F=z+dz+topD/2,B=z+dz-topD/2;
    const a:Point=[l,y,f],c:Point=[r,y,f],e:Point=[r,y,b],g:Point=[l,y,b];
    const A:Point=[L,t,F],C:Point=[R,t,F],E:Point=[R,t,B],G:Point=[L,t,B];
    const surface=typeof paint==="number" ? paint : paint[0];
    let u=1,v=1,side=1;
    if(surface===S.Ashlar || surface===S.Fieldstone || surface===S.Wood || surface===S.Concrete){
      const scale=surface===S.Wood ? 1.23 : surface===S.Fieldstone ? 1.62 : 1.89;
      u=min(1,max(.11,w/scale));side=min(1,max(.11,d/scale));
      v=min(1,max(.11,h/(scale*.85)));
    }
    const start=this.masks.length;
    this.face(a,c,C,topW===0 ? undefined : A,paint,u,v);
    this.face(c,e,E,topD===0 ? undefined : C,paint,side,v);
    this.face(e,g,G,topW===0 ? undefined : E,paint,u,v);
    this.face(g,a,A,topD===0 ? undefined : G,paint,side,v);
    if(cap!==false && topW>0 && topD>0)this.face(A,C,E,G,cap);
    if(!this.movement && !this.gateSide && cap!==false)this.interior.add(this.transform,start,this.masks.length,x,y,z,w,h,d,topW,topD,dx,dz);
  }

  /** Timber/rib aligned to two end points, without a cylinder and its caps. */
  bar(a:Point,b:Point,w:number,paint:Paint,d=w,end=false):void {
    const line=new Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const length=line.length();
    const saved=this.transform;
    this.transform=new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(up,line.normalize()))
      .setPosition(...a).premultiply(saved);
    if(!end && w<=.139){
      // Narrow braces are hewn to a ridge. The broad side faces out
      // and the chamfer remains visible from behind.
      const l:Point=[-w*.5,0,d*.5],r:Point=[w*.5,0,d*.5],v:Point=[0,0,-d*.5];
      const L:Point=[l[0],length,l[2]],R:Point=[r[0],length,r[2]],V:Point=[0,length,v[2]];
      this.face(l,r,R,L,paint,.159,.89);
      this.face(r,v,V,R,paint,.159,.89);
      this.face(v,l,L,V,paint,.159,.89);
    }else this.block(0,0,0,w,length,d,paint,w,d,0,0,end ? paint : false);
    this.transform=saved;
  }

  /** Painted decking, inset grilles and leaf caps only need a top face. */
  deck(x:number,y:number,z:number,w:number,d:number,p:Paint):void {
    const l=x-w/2,r=x+w/2,f=z+d/2,b=z-d/2;
    this.face([l,y,f],[r,y,f],[r,y,b],[l,y,b],p);
  }

  /** The triangular bead on a pitched roof only exposes these two shoulders. */
  seam(a:Point,b:Point,w:number,p:Paint):void {
    const dx=b[0]-a[0], dz=b[2]-a[2];
    const k=w*.53/Math.hypot(dx,dz);
    const A:Point=[a[0],a[1]+w*.74,a[2]],B:Point=[b[0],b[1]+w*.74,b[2]];
    this.face([a[0]-dz*k,a[1],a[2]+dx*k],[b[0]-dz*k,b[1],b[2]+dx*k],B,A,p,.22,1);
    this.face(A,B,[b[0]+dz*k,b[1],b[2]-dx*k],[a[0]+dz*k,a[1],a[2]-dx*k],p,.22,1);
  }

  /** A single front panel, optionally tilted or tapered. */
  panel(x:number,y:number,z:number,w:number,h:number,p:Paint,top=w,dz=0):void {
    this.face([x-w/2,y,z],[x+w/2,y,z],[x+top/2,y+h,z+dz],[x-top/2,y+h,z+dz],p);
  }

  /** Rail between two posts. Its ends are enclosed in the posts. */
  rail(x:number,y:number,z:number,w:number,h:number,d:number,p:Paint):void {
    this.panel(x,y,z+d*.5,w,h,p);
    this.deck(x,y+h,z,w,d,p);
    const l=x-w*.5,r=x+w*.5,b=z-d*.5;
    this.face([r,y,b],[l,y,b],[l,y+h,b],[r,y+h,b],p);
  }

  /** A flat standard against a wall only exposes its front. */
  drape(x:number,top:number,z:number,w:number,h:number):void {
    this.panel(x,top-h,z+.061,w*.938,h,S.Banner,w,-.061);
    if(this.fine)this.seam([x-w*.59,top,z],[x+w*.59,top,z],.05,brass);
  }

  /** A body of revolution with smooth normals and bounded UV seams. The same
   * strip builder covers turned shafts, domes, orbital rings and arcs.
   * A cap uses a triangle fan, never an invisible lower disk. */
  lathe(x:number,y:number,z:number,profile:Profile,segments:number,p:Paint,
        cap:Paint|false=false,arc=TAU,offset=0):void {
    const surface=typeof p==="number"?p:p[0];
    const repeat=surface===S.Thatch || surface===S.Wood || surface===S.Fieldstone ||
      surface===S.Ashlar || surface===S.Concrete || surface===S.Plate;
    // A broad curved wall gets the same block sizes as a straight one.
    // Split the UV seam at existing meridians, without adding triangles.
    let rMax=0;
    if(repeat)for(const [r] of profile)rMax=max(rMax,r);
    const sectors=max(1,min(Math.floor(segments/3),round(arc*rMax/1.693)));
    const stride=segments+sectors;
    for(let j=0;j<profile.length;j++){
      const [r,h]=profile[j]!;
      const [r0,y0]=profile[max(0,j-1)]!, [r1,y1]=profile[min(profile.length-1,j+1)]!;
      // Bisect the two directions, even at a narrow lip above a long
      // slope. Weighting by edge length could turn the lip's normals inward.
      const before=1/(Math.hypot(h-y0,r-r0)||1);
      const after=1/(Math.hypot(y1-h,r1-r)||1);
      const radial=(h-y0)*before+(y1-h)*after, vertical=(r0-r)*before+(r-r1)*after;
      for(let s=0;s<sectors;s++){
        const left=round(s*segments/sectors),right=round((s+1)*segments/sectors);
        for(let i=left;i<=right;i++){
          const a=offset+i/segments*arc;
          const X=sin(a),Z=cos(a);
          this.normal.set(X*radial,vertical,Z*radial).transformDirection(this.transform);
          const k=this.vertex(x+X*r,y+h,z+Z*r,(i-left)/(right-left),1-j/(profile.length-1),p);
          if(i>left && j){
            this.faces.push(k-stride-1,k-stride,k, k-stride-1,k,k-1);
          }
        }
      }
    }
    if(cap!==false){
      const [r,h]=profile[profile.length-1]!;
      this.normal.set(0,1,0).transformDirection(this.transform);
      const first=this.masks.length;
      for(let i=0;i<segments;i++){
        const t=offset+i/segments*arc;
        this.vertex(x+sin(t)*r,y+h,z+cos(t)*r,.5+.5*sin(t),.5-.5*cos(t),cap);
        if(i>=2)this.faces.push(first,first+i-1,first+i);
      }
    }
  }

  drum(x:number,y:number,z:number,r:number,h:number,p:Paint,top=r,
       sides=this.fine?10:7,cap:Paint|false=p):void {
    const start=this.masks.length;
    this.lathe(x,y,z,[[r,0],[top,h]],sides,p,cap);
    if(!this.movement && !this.gateSide && cap!==false){
      const k=2*cos(Math.PI/sides);
      this.interior.add(this.transform,start,this.masks.length,x,y,z,r*k,h,r*k,top*k,top*k,0,0,true);
    }
  }

  /** Shallow, elliptical dome with a small cap designed for a finial. */
  dome(x:number,y:number,z:number,r:number,h:number,p:Paint,segments=this.fine?16:9):void {
    const profile:Profile=this.fine ?
      [[r,0],[.95*r,h*.32],[.81*r,h*.59],[.58*r,h*.82],[.29*r,h*.96],[.095*r,h]] :
      [[r,0],[.84*r,.55*h],[.46*r,.90*h],[.11*r,h]];
    this.lathe(x,y,z,profile,segments,p,p);
  }

  ring(x:number,y:number,z:number,r:number,thickness:number,p:Paint,
       sides=this.fine?16:10):void {
    const h=thickness*.5;
    this.lathe(x,y,z,[[r+h,-h],[r+h,h],[r-h,h],[r-h,-h]],sides,p);
  }

  /** An upward-facing strip for inset lamps or levitating light tracks.
   * Unlike a metal ring it doesn't carry a deep inner or outer wall. */
  halo(x:number,y:number,z:number,r:number,w:number,p:Paint,sides:number):void {
    this.lathe(x,y,z,[[r+w/2,0],[r-w/2,0]],sides,p);
  }

  /** Pitched ridgeline. A short hip can occupy either end of the ridge.
   * Tape the cut edge to the structure with a visible eave and ridge. */
  roof(x:number,y:number,z:number,w:number,h:number,d:number,
       cover:Paint=this.tile,trim:Paint=oak,hip=.13):void {
    const height=h*this.pitch;
    const length=d*(1-2*hip);
    this.block(x,y-.064,z,w,.073,d,team(trim,.55),w,d,0,0,false);
    this.block(x,y,z,w,height,d,cover,0,length);
    if(this.fine && length>.05){
      this.seam([x,y+height-.006,z-length*.5],[x,y+height-.006,z+length*.5],.097,team(trim,.59));
      for(const s of [-1,1]){
        this.seam([x,y+height,z+length/2],[x+s*w*.5,y,z+d/2],.055,trim);
        this.seam([x,y+height,z-length/2],[x+s*w*.5,y,z-d/2],.055,trim);
      }
    }
  }

  /** Flag pinned to its top rail, a shallow fold and a split point at the foot. */
  banner(x:number,top:number,z:number,w:number,h:number,rail:Paint=brass):void {
    if(this.fine)this.seam([x-w*.59,top,z],[x+w*.59,top,z],.062,rail);
    const low=top-h,half=w/2;
    const a:Point=[x-half,low+.095*h,z+.035], b:Point=[x,low,z+.080], c:Point=[x+half,low+.095*h,z+.035];
    const A:Point=[x-half,top,z],B:Point=[x,top,z+.036],C:Point=[x+half,top,z];
    this.face(a,b,B,A,S.Banner,.5);
    this.face(b,c,C,B,S.Banner,.5,1,.5);
    this.face(c,b,B,C,S.Banner,.5);
    this.face(b,a,A,B,S.Banner,.5,1,.5);
  }

  steps(x:number,y:number,z:number,w:number,h:number,d:number,p:Paint=this.stone):void {
    const n=this.fine ? min(7,max(2,round(h/.085))) : 2;
    // Expose each tread once. Two side triangles finish the staircase,
    // instead of stacking closed boxes all the way back into the portico.
    const run=d/n,rise=h/n;
    for(let i=0;i<n;i++) {
      this.panel(x,y+i*rise,z+d-i*run,w,rise,p, w);
      this.deck(x,y+(i+1)*rise,z+d-(i+.5)*run,w,run,p);
    }
    for(const s of [-1,1]){
      const a=x+s*w/2;
      const low:Point=[a,y,z], high:Point=[a,y+h,z], toe:Point=[a,y,z+d];
      this.face(low,s===1?high:toe,s===1?toe:high,undefined,p);
      for(let i=0;i<n;i++){
        const t=y+i*rise, f=z+d-i*run;
        const l:Point=[a,t,f],r:Point=[a,t+rise,f-run];
        this.face(s===1?l:r,s===1?r:l,[a,t+rise,f],undefined,p);
      }
    }
  }

  /** Preserve flat corners and UV seams, pack the remaining attributes. */
  build():BufferGeometry {
    const remap=this.interior.prune(this.pos,this.finish,this.faces,this.gateSides);
    if(remap){
      compact(this.pos,3,remap);
      compact(this.normals,3,remap);
      compact(this.colors,3,remap);
      compact(this.masks,1,remap);
      compact(this.finish,2,remap);
      compact(this.uv,2,remap);
      if(this.gateSides)compact(this.gateSides,1,remap);
    }
    const mesh=new BufferGeometry();
    if(this.hasMotion)mesh.userData.motion=true;
    const finish=new Uint8Array(this.finish);
    const uv=new BufferAttribute(new Uint16Array(this.uv),2,true);
    mesh.setAttribute("position",localPositions(this.pos));
    mesh.setAttribute("normal",new BufferAttribute(new Int8Array(this.normals),3,true));
    mesh.setAttribute("color",new BufferAttribute(new Uint8Array(this.colors),3,true));
    mesh.setAttribute("uv",uv);
    mesh.setAttribute("craftUv",uv);
    mesh.setAttribute("teamMask",new BufferAttribute(new Uint8Array(this.masks),1,true));
    mesh.setAttribute("finish",new BufferAttribute(finish,2));
    if(this.gateSides)mesh.setAttribute("gateLeafSide",new BufferAttribute(new Int8Array(this.gateSides),1));
    const index=triangleIndices(this.faces,this.pos.length/3);
    // A zoomed-in district shades a lot of masonry under its roofs.
    // Submit upper courses first so early depth testing can reject buried
    // faces from any camera bearing. Stable counting sort at bake time,
    // only one scratch byte per triangle. No extra draw or GPU buffer.
    if(index.count>=192){
      const buckets=new Uint32Array(16);
      const levels=new Uint8Array(index.count/3);
      for(let i=0;i<index.count;i+=3){
        const a=this.pos[3*this.faces[i]!+1]!;
        const b=this.pos[3*this.faces[i+1]!+1]!;
        const c=this.pos[3*this.faces[i+2]!+1]!;
        const level=max(0,min(15,Math.floor((a+b+c)*1.33333)));
        levels[i/3]=level;
        buckets[level]=buckets[level]!+3;
      }
      let start=0;
      for(let i=15;i>=0;i--){
        const count=buckets[i]!;
        buckets[i]=start;
        start+=count;
      }
      for(let i=0;i<index.count;i+=3){
        const level=levels[i/3]!;
        const dst=buckets[level]!;
        buckets[level]=dst+3;
        index.array[dst]=this.faces[i]!;
        index.array[dst+1]=this.faces[i+1]!;
        index.array[dst+2]=this.faces[i+2]!;
      }
    }
    mesh.setIndex(index);
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    shelter(mesh,finish);
    return mesh;
  }
}
