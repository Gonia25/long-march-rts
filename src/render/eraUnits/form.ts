import * as THREE from "three";
import { Surface, swatchU, swatchV } from "./surfaces";
import { TEAM_COLOR_COVERAGE_MAX, TEAM_COLOR_COVERAGE_MIN, TEAM_COLOR_COVERAGE_TARGET } from "../teamColors";

export type Point = [x:number, y:number, z:number];
export type Motion = [stride:number, clearance:number, strike:number];
/** Rigid presentation channels, encoded in the existing signed motion byte. */
export const ARM_MOTION={
  bracer:82, wing:83,
  slash:84, thrust:85, guard:86, cast:87, bow:88, recoil:89, floatCast:90,
  free:96, draw:97, gauntlet:98, floatRecoil:99, arrow:100,
} as const;
export type ArmMotion=keyof typeof ARM_MOTION;
export type Section = [x:number, y:number, z:number, radiusA:number, radiusB:number, ink:number, pose?:Motion];
type Axis = "x" | "y" | "z";

export const OPEN = 0, TOP = 1, BOTH = 3;
export const REST:Motion = [0,0,0];
export const BREATHE:Motion = [0,.047,.07];
export const DRAW:Motion = [0,.047,.145];
export const KICK:Motion = [0,.047,-.096];
export const RECOIL:Motion = [0,0,-.105];
export const SWELL:Motion = [0,-.031,0];
export const FLIGHT:Motion = [0,-.062,-.06];
export const SIDES = [-1,1] as const;

// RGB is stored in the lower three bytes. The upper byte is a dye priority
// (lining, main cloth, trim, insignia), never a simulation or owner ID.
export function dye(ink:number, priority=3):number {
  return (ink & 0xffffff) | (priority << 24);
}
function channel(n:number):number {
  return Math.min(255, Math.max(0, Math.round(n)));
}
export function tint(ink:number, factor:number):number {
  return (ink & 0xff000000) | (channel(((ink>>16)&255)*factor)<<16) |
    (channel(((ink>>8)&255)*factor)<<8) | channel((ink&255)*factor);
}

interface Outline {
  a:number;
  b:number;
}
const outlines = new Map<number,Outline[]>();
function outline(sides:number):Outline[] {
  const cached=outlines.get(sides);
  if (cached) return cached;
  const points:Outline[]=[];
  // Flat edges across the front of square and hexagonal sections. A
  // four-sided ring is a box section, with half-width specified at the flat.
  const scale=sides===4 ? Math.SQRT2 : 1;
  for (let i=0;i<sides;i++) {
    const t=(i+(sides%2===0?.5:0))*Math.PI*2/sides;
    points.push({a:Math.cos(t)*scale,b:Math.sin(t)*scale});
  }
  outlines.set(sides,points);
  return points;
}

/**
 * Single indexed surface per model and detail tier. Loft rings are shared
 * across a run, including joints and changing material, with a single vertex
 * at a point. Front is local +Z. Anatomy and livery use the same LOD recipe.
 */
export class Form {
  private readonly xyz:number[]=[];
  private readonly pigment:number[]=[];
  private readonly priority:number[]=[];
  private readonly motion:number[]=[];
  private readonly indices:number[]=[];
  private readonly uv:number[]=[];
  pose:Motion=REST;
  surface=Surface.Grain;
  constructor(readonly close:boolean) {}

  private vertex(x:number,y:number,z:number,ink:number,light=1,pose=this.pose,
    u=.5,v=.5,tile=this.surface):number {
    this.uv.push(swatchU(tile,u),swatchV(tile,v));
    this.xyz.push(x,y,z);
    this.pigment.push(channel(((ink>>16)&255)*light),channel(((ink>>8)&255)*light),channel((ink&255)*light));
    this.motion.push(Math.round(pose[0]*64),Math.round(pose[1]*64),Math.round(pose[2]*256));
    return this.priority.push(ink>>>24)-1;
  }

  private cap(start:number,count:number,back=false):void {
    for(let i=1;i<count-1;i++) {
      if(back) this.indices.push(start,start+i+1,start+i);
      else this.indices.push(start,start+i,start+i+1);
    }
  }

  private join(first:number,n:number,second:number,m:number):void {
    for(let i=0;i<Math.max(n,m);i++) {
      const a=first+i%n, b=first+(i+1)%n;
      const c=second+i%m, d=second+(i+1)%m;
      if(n>1) this.indices.push(a,b,c);
      if(m>1) this.indices.push(b,d,c);
    }
  }

  // A flat hatch needs its own projection and normal. At crowd distance
  // keep the shared rim and avoid splitting the vertex buffer.
  private lid(first:number,n:number,reverse:boolean,tile:Surface,split:boolean):void {
    if(n<3) return;
    if(!this.close || !split) return this.cap(first,n,reverse);
    const dst=this.mark,ring=outline(n);
    for(let k=0;k<n;k++) {
      const i=first+k, {a,b}=ring[k]!;
      this.xyz.push(this.xyz[i*3]!,this.xyz[i*3+1]!,this.xyz[i*3+2]!);
      this.pigment.push(this.pigment[i*3]!,this.pigment[i*3+1]!,this.pigment[i*3+2]!);
      this.motion.push(this.motion[i*3]!,this.motion[i*3+1]!,this.motion[i*3+2]!);
      this.priority.push(this.priority[i]!);
      this.uv.push(swatchU(tile,.5+.5*a),swatchV(tile,.5+.5*b));
    }
    this.cap(dst,n,reverse);
  }

  /** x uses YZ rings, y uses XZ rings, z uses XY rings. */
  loft(axis:Axis,rows:Section[],sides=4,caps=TOP,tile=this.surface,capTile=tile):void {
    const points=outline(sides);
    const dim=axis==="x" ? 0 : axis==="y" ? 1 : 2;
    const bottom=rows[0]![dim], top=rows[rows.length-1]![dim];
    const span=1/Math.max(.001,top-bottom);
    const projected=tile===Surface.Face || tile===Surface.Webbing || tile===Surface.Tunic;
    let previous=0, count=0;
    for(const row of rows) {
      const [x,y,z,rx,ry,ink,pose]=row;
      const current=this.priority.length, n=rx===0 && ry===0 ? 1 : sides;
      const v=(row[dim]-bottom)*span;
      if(n===1) this.vertex(x,y,z,ink,1,pose,.5,v,tile);
      else for(let k=0;k<n;k++) {
        const {a,b}=points[k]!;
        const u=projected || n%2 ? .5+.5*a : (k&1);
        if(axis==="y") this.vertex(x+rx*a,y,z-ry*b,ink,1+.043*a,pose,u,v,tile);
        else if(axis==="z") this.vertex(x+rx*a,y+ry*b,z,ink,.946+.109*b,pose,u,v,tile);
        else this.vertex(x,y+rx*a,z+ry*b,ink,.946+.109*a,pose,u,v,tile);
      }
      if(count) this.join(previous,count,current,n);
      else if(caps&2) this.lid(current,n,true,capTile,rx*ry>.02);
      previous=current;
      count=n;
    }
    const last=rows[rows.length-1]!;
    if(caps&TOP) this.lid(previous,count,false,capTile,last[3]*last[4]>.018);
  }

  /** Far-tier body and two independent feet. Share a central seam and
   * the shoulder ring with the leg faces, so walking costs eight vertices.
   * Each toe keeps the stride of its counterpart in the closer meshes. */
  stance(shoulders:Section,crest:Section,seam:Point,toe:Point,step:number,lift:number,ink:number):void {
    const backR=this.mark, backL=backR+1, frontL=backR+2, frontR=backR+3;
    this.loft("y",[shoulders,crest],4,OPEN);
    // When the dye budget covers just two corners, use opposite ones
    // so the owner's colour stays visible from either side.
    const level=shoulders[5]>>>24;
    if(level) this.priority[backR]=this.priority[frontL]=Math.min(5,level+1);
    const mid=this.vertex(...seam,ink);
    const [x,y,z]=toe;
    const left=this.vertex(-x,y,.046-z,ink,1,[-step,lift,0]);
    const right=this.vertex(x,y,.046+z,ink,1,[step,lift,0]);
    this.indices.push(
      backL,backR,mid, frontR,frontL,mid,
      frontL,backL,left, backL,mid,left, frontL,left,mid,
      backR,frontR,right, backR,right,mid, frontR,mid,right,
    );
  }

  /** Lengths are full dimensions, with a slightly shaded underside. */
  block(x:number,y:number,z:number,w:number,h:number,d:number,ink:number,taper=1,caps=TOP,tile=this.surface):void {
    this.loft("y",[
      [x,y-h*.5,z,w*.5,d*.5,tint(ink,.70)],
      [x,y+h*.5,z,w*taper*.5,d*taper*.5,tint(ink,1.08)],
    ],4,caps,tile);
  }

  /** Tapered shaft between two sockets. Return the tip's vertex mark so
   * a bowstring or support post can bind its two ends independently. */
  shaft(from:Point,to:Point,r:number,ink:number,end=r,tip=ink,sides=3,caps=BOTH,tipMotion=this.pose):number {
    const [x,y,z]=from, [i,j,k]=to;
    const length=Math.hypot(i-x,j-y,k-z);
    if(length<.0001) return this.mark;
    const dx=(i-x)/length, dy=(j-y)/length, dz=(k-z)/length;
    const flat=Math.hypot(dx,dz);
    const ux=flat<.0001?1:dz/flat, uz=flat<.0001?0:-dx/flat;
    const vx=dy*uz, vy=dz*ux-dx*uz, vz=-dy*ux;
    const points=outline(sides);
    const first=this.priority.length;
    const tile=r<.036 ? Surface.Grain : this.surface;
    for(const {a,b} of points) {
      this.vertex(x+(a*ux+b*vx)*r,y+b*vy*r,z+(a*uz+b*vz)*r,ink,.91+.1*b*vy,this.pose,.5+.5*a,.025,tile);
    }
    const second=first+sides;
    if(end===0) this.vertex(i,j,k,tip,1,tipMotion,.5,.978,tile);
    else for(const {a,b} of points) {
      this.vertex(i+(a*ux+b*vx)*end,j+b*vy*end,k+(a*uz+b*vz)*end,tip,1.025+.1*b*vy,tipMotion,.5+.5*a,.978,tile);
    }
    this.join(first,sides,second,end===0?1:sides);
    if(caps&2) this.cap(first,sides,true);
    if(end && caps&TOP) this.cap(second,sides);
    return second;
  }

  /** For inset plackets, tip fins, straps and shaped sailcloth. */
  panel(points:Point[],ink:number,reverse=false):void {
    const first=this.priority.length;
    for(let i=0;i<points.length;i++) {
      const [x,y,z]=points[i]!;
      this.vertex(x,y,z,ink,1,this.pose,i===1||i===2?1:0,i<2?0:1);
    }
    this.cap(first,points.length,reverse);
  }

  fabric(points:Point[],ink:number):void {
    this.panel(points,ink);
    this.panel(points,tint(ink,.88),true);
  }

  get mark():number { return this.priority.length; }

  /** Mount a finished subassembly, e.g. a rider or a figure on a wagon. */
  fit(start:number,scale:number,x=0,y=0,z=0,width=scale,depth=scale):void {
    for(let i=start*3;i<this.xyz.length;i+=3) {
      this.xyz[i]=this.xyz[i]!*width+x;
      this.xyz[i+1]=this.xyz[i+1]!*scale+y;
      this.xyz[i+2]=this.xyz[i+2]!*depth+z;
      const tag=this.motion[i+2]!;
      if(tag>100){ // rotor: XY or XZ offset, never scale the categorical tag
        this.motion[i]=Math.round(this.motion[i]!*width);
        this.motion[i+1]=Math.round(this.motion[i+1]!*(tag>120?scale:depth));
      }else if(Math.abs(tag)>80){ // shoulder/wrist/engine: local YZ offset
        this.motion[i]=Math.round(this.motion[i]!*scale);
        this.motion[i+1]=Math.round(this.motion[i+1]!*depth);
      }else{
        this.motion[i]=Math.round(this.motion[i]!*depth);
        this.motion[i+1]=Math.round(this.motion[i+1]!*scale);
        this.motion[i+2]=Math.round(tag*depth);
      }
    }
  }

  floatFrom(start:number,mode:Motion):void {
    for(let i=start*3;i<this.motion.length;i+=3) {
      const tag=this.motion[i+2]!;
      if(tag===ARM_MOTION.cast){this.motion[i+2]=ARM_MOTION.floatCast;continue;}
      if(tag===ARM_MOTION.recoil){this.motion[i+2]=ARM_MOTION.floatRecoil;continue;}
      if(tag===92){this.motion[i+2]=93;continue;}
      if(Math.abs(tag)>80)continue;
      this.motion[i]=0;
      this.motion[i+1]=Math.round(mode[1]*64);
      // A flying figure's body shares the release of its hovering arms.
      // Ships and skimmers keep the separate throws of their deck fittings.
      if(mode[2]) this.motion[i+2]=Math.round(mode[2]*256);
    }
  }

  /** Smaller body on the scout's shared instance. Keep the scaled hoof
   * travel but double its cadence independently of the handler. */
  houndFrom(start:number):void {
    for(let i=start*3+2;i<this.motion.length;i+=3) this.motion[i]=81;
  }

  /** Rotate a rigid blade about a hub in the horizontal or vertical plane. */
  rotor(start:number,hub:Point,vertical:boolean):void {
    const axis=vertical?1:2;
    for(let i=start*3;i<this.xyz.length;i+=3) {
      this.motion[i]=Math.round((this.xyz[i]!-hub[0])*64);
      this.motion[i+1]=Math.round((this.xyz[i+axis]!-hub[axis])*64);
      this.motion[i+2]=vertical?126:110;
    }
  }

  /** Shoulder socket is shared by the entire arm and all held equipment.
   * Cache YZ offsets so both LODs move as one articulated part. */
  articulate(start:number,kind:ArmMotion,pivotY=1.232,pivotZ=.042):void {
    const tag=ARM_MOTION[kind];
    for(let i=start*3;i<this.xyz.length;i+=3){
      this.motion[i]=Math.max(-127,Math.min(127,Math.round((this.xyz[i+1]!-pivotY)*64)));
      this.motion[i+1]=Math.max(-127,Math.min(127,Math.round((this.xyz[i+2]!-pivotZ)*64)));
      this.motion[i+2]=tag;
    }
  }

  /** Oar, wheel or working tackle, all encoded in the same three bytes. */
  rigMotion(start:number,hubY:number,hubZ:number,tag:91|92|94):void{
    for(let i=start*3;i<this.xyz.length;i+=3){
      this.motion[i]=Math.round((this.xyz[i+1]!-hubY)*64);
      this.motion[i+1]=Math.round((this.xyz[i+2]!-hubZ)*64);
      this.motion[i+2]=tag;
    }
  }
  wheel(start:number,hubY:number,hubZ:number):void{this.rigMotion(start,hubY,hubZ,92);}

  /** Cache local offsets for the short swing of a blade or throwing arm.
   * Angles, recoil and foot clearance never move the simulation origin. */
  swing(start:number,pivot:Point,mode:"wrist"|"torsion"|"counterweight"|"dish"="wrist"):void {
    for(let i=start*3;i<this.xyz.length;i+=3) {
      this.motion[i]=Math.round((this.xyz[i+1]!-pivot[1])*64);
      this.motion[i+1]=Math.round((this.xyz[i+2]!-pivot[2])*64);
      this.motion[i+2]=mode==="wrist" ? 95 : mode==="counterweight" ? -112 : mode==="dish" ? -114 : -95;
    }
  }

  /** Dye authored panels first, then their lower-priority borders. Avoid
   * tinting skin, windows or bare wood to reach the target. */
  private masks():Uint8Array {
    const n=this.priority.length;
    const mask=new Uint8Array(n);
    const target=Math.round(n*TEAM_COLOR_COVERAGE_TARGET);
    let painted=0;
    for(let level=5;level>=1;level--) {
      if(painted>=TEAM_COLOR_COVERAGE_MIN*n) break;
      let group=0;
      for(const value of this.priority) if(value===level) group++;
      const budget=group+painted>TEAM_COLOR_COVERAGE_MAX*n ? target : n;
      for(let i=0;i<n && painted<budget;i++) {
        if(this.priority[i]!==level) continue;
        mask[i]=level>=4 ? 217 : level===3 ? 192 : 164;
        painted++;
      }
    }
    return mask;
  }

  geometry():THREE.BufferGeometry {
    const g=new THREE.BufferGeometry();
    g.setIndex(new THREE.BufferAttribute(Uint16Array.from(this.indices),1));
    g.setAttribute("position",new THREE.BufferAttribute(Float32Array.from(this.xyz),3));
    g.computeVertexNormals();
    const normals=g.getAttribute("normal").array;
    g.setAttribute("normal",new THREE.BufferAttribute(Int8Array.from(normals,x=>Math.round(x*127)),3,true));
    g.setAttribute("color",new THREE.BufferAttribute(Uint8Array.from(this.pigment),3,true));
    g.setAttribute("teamMask",new THREE.BufferAttribute(this.masks(),1,true));
    g.setAttribute("marchMotion",new THREE.BufferAttribute(Int8Array.from(this.motion),3));
    g.setAttribute("uv",new THREE.BufferAttribute(Uint8Array.from(this.uv),2,true));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}
