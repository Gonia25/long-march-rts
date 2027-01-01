/**
 * Low-overhead masonry construction for Ages 2–18. Shapes contribute directly
 * to one indexed mesh per kit and tier. Coordinates are in tiles, +Y up, +Z
 * facing the entrance. Centre each kit on its real placement rectangle.
 */
import { BufferAttribute, BufferGeometry, Euler, Matrix4, Quaternion, Vector3 } from "three";
import { shelter } from "../age1/shelter";
import type { ArchitectureSetId } from "../types";

// Matches the baker. The structural pipeline reserves 6/7 for details that
// need no shadow pass, and 14 for swaying standards with civilization seals.
export const enum S {
  Shingles, Canvas, Wood, Ashlar, Fieldstone, Metal, Shield, Light,
  Plate, Concrete, Dome, Greenhouse, Furnace, Tin, Banner, Vent, Orb, Thatch, Forge, Glass,
}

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
  private readonly pos:number[]=[];
  private readonly normals:number[]=[];
  private readonly colors:number[]=[];
  private readonly masks:number[]=[];
  private readonly finish:number[]=[];
  private readonly uv:number[]=[];
  private readonly faces:number[]=[];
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
    const color=typeof paint==="number" ? 0xffffff : paint[1];
    const team=surface===S.Banner || (typeof paint!=="number" && paint[2]);
    const id=this.masks.length;
    const p=this.point.set(x,y,z).applyMatrix4(this.transform);
    const n=this.normal;
    this.pos.push(p.x,p.y,p.z);
    this.normals.push(round(n.x*32767),round(n.y*32767),round(n.z*32767));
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
    this.finish.push(surface,255);
    // Seal cloth reuses canvas. Reserve its old atlas square for cut reed.
    const tile=surface===S.Orb || surface===S.Forge?S.Light:surface===S.Banner?S.Canvas:surface===S.Thatch?14:surface===S.Glass?S.Metal:surface;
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
    this.face(a,c,C,topW===0 ? undefined : A,paint,u,v);
    this.face(c,e,E,topD===0 ? undefined : C,paint,side,v);
    this.face(e,g,G,topW===0 ? undefined : E,paint,u,v);
    this.face(g,a,A,topD===0 ? undefined : G,paint,side,v);
    if(cap!==false && topW>0 && topD>0)this.face(A,C,E,G,cap);
  }

  /** Timber/rib aligned to two end points, without a cylinder and its caps. */
  bar(a:Point,b:Point,w:number,paint:Paint,d=w,end=false):void {
    const line=new Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const length=line.length();
    const saved=this.transform;
    this.transform=new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(up,line.normalize()))
      .setPosition(...a).premultiply(saved);
    this.block(0,0,0,w,length,d,paint,w,d,0,0,end ? paint : false);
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
    this.lathe(x,y,z,[[r,0],[top,h]],sides,p,cap);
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
      this.block(x,y+height-.032,z,.094,.066,length+.035,team(trim,.59));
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
    for(let i=0;i<n;i++) {
      const depth=d*(n-i)/n;
      this.block(x,y+i*h/n,z+depth*.5,w,h/n,depth,p);
    }
  }

  /** Preserve flat corners and UV seams, pack the remaining attributes. */
  build():BufferGeometry {
    const mesh=new BufferGeometry();
    const finish=new Uint8Array(this.finish);
    const uv=new BufferAttribute(new Uint16Array(this.uv),2,true);
    mesh.setAttribute("position",new BufferAttribute(new Float32Array(this.pos),3));
    mesh.setAttribute("normal",new BufferAttribute(new Int16Array(this.normals),3,true));
    mesh.setAttribute("color",new BufferAttribute(new Uint8Array(this.colors),3,true));
    mesh.setAttribute("uv",uv);
    mesh.setAttribute("craftUv",uv);
    mesh.setAttribute("teamMask",new BufferAttribute(new Uint8Array(this.masks),1,true));
    mesh.setAttribute("finish",new BufferAttribute(finish,2));
    mesh.setIndex(this.faces);
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    shelter(mesh,finish);
    return mesh;
  }
}
