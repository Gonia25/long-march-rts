import type { Matrix4 } from "three";
import { S } from "./masonry";

/** Static, convex occluders used only while baking a kit. A face can
 * disappear only if one solid contains all three vertices. A surface
 * crossing a corner, or behind two overlapping solids, remains intact. */
interface Solid {
  matrix:Matrix4;
  start:number;
  end:number;
  x:number; y:number; z:number; w:number; h:number; d:number;
  dx:number; dz:number; dw:number; dd:number;
  round:boolean;
}

export class Interior {
  private readonly solids:Solid[]=[];

  add(matrix:Matrix4,start:number,end:number,x:number,y:number,z:number,
      w:number,h:number,d:number,W:number,D:number,dx=0,dz=0,round=false):void {
    if(h<.035 || w*d<.046)return;
    this.solids.push({matrix,start,end,x,y,z,w:w*.5,h,d:d*.5,dx,dz,dw:(W-w)*.5,dd:(D-d)*.5,round});
  }

  prune(pos:number[],finish:number[],faces:number[],gateSides?:readonly number[]):Uint16Array|undefined {
    // Reserve 0xffff for dropped vertices. Larger external kits retain
    // their whole mesh instead of overflowing either scratch table.
    if(!this.solids.length || finish.length/2>=0xffff || faces.length/3>=0xffff)return;
    // A wholly hidden face must have its first point inside the solid.
    // Bin static faces by that point's height. For an upright solid we
    // can exclude entire courses before testing any coordinates.
    const head=new Uint16Array(32),next=new Uint16Array(faces.length/3);
    const level=(y:number)=>Math.max(0,Math.min(31,Math.floor(y*6)));
    for(let i=0;i<faces.length;i+=3){
      const a=faces[i]!,j=i/3,tile=finish[a*2]!;
      // Each face carries a single finish. Cloth and animated fittings
      // can leave the volume after baking, so always keep them.
      if(gateSides?.[a] || tile>=64 || tile===S.Banner || tile===S.Weave || tile===S.Nucleus)continue;
      const bin=level(pos[a*3+1]!);
      next[j]=head[bin]!;
      head[bin]=j+1;
    }
    let removed=false;
    for(const s of this.solids){
      const e=s.matrix.elements;
      const upright=e[1]===0 && e[5]===1 && e[9]===0;
      const top=s.y+s.h;
      const lower=upright?level(s.y+e[13]):0;
      const upper=upright?level(top+e[13]):31;
      for(let bin=lower;bin<=upper;bin++){
        nextFace: for(let ref=head[bin]!;ref;ref=next[ref-1]!){
          const k=(ref-1)*3;
          if(faces[k]!<0)continue;
          for(let j=k;j<k+3;j++){
            const vertex=faces[j]!;
            if(vertex>=s.start && vertex<s.end)continue nextFace;
            const i=vertex*3;
            const b=pos[i+1]!-e[13];
            if(upright && (b<=s.y || b>=top))continue nextFace;
            const a=pos[i]!-e[12],c=pos[i+2]!-e[14];
            // Builder transforms are orthonormal. Their transpose
            // maps each point back to the original tapered prism.
            const y=upright?b:a*e[4]+b*e[5]+c*e[6];
            if(y<=s.y+.00001 || y>=top-.00001)continue nextFace;
            const t=(y-s.y)/s.h;
            const x=a*e[0]+b*e[1]+c*e[2]-s.x-s.dx*t;
            const w=s.w+s.dw*t-.00001;
            if(Math.abs(x)>=w)continue nextFace;
            const z=a*e[8]+b*e[9]+c*e[10]-s.z-s.dz*t;
            if(s.round ? x*x+z*z>=w*w : Math.abs(z)>=s.d+s.dd*t-.00001)continue nextFace;
          }
          faces[k]=-1;
          removed=true;
        }
      }
    }
    if(!removed)return;
    const remap=new Uint16Array(finish.length/2);
    remap.fill(0xffff);
    let n=0;
    for(let j=0;j<faces.length;j+=3){
      if(faces[j]!<0)continue;
      for(let i=j;i<j+3;i++){
        const point=faces[i]!;
        faces[n++]=point;
        remap[point]=0;
      }
    }
    faces.length=n;
    // Keep source order so the parallel arrays can compact in place.
    let active=0;
    for(let i=0;i<remap.length;i++)if(remap[i]===0)remap[i]=active++;
    for(let i=0;i<faces.length;i++)faces[i]=remap[faces[i]!]!;
    return remap;
  }
}

export function compact(values:number[],stride:number,remap:Uint16Array):void {
  let length=0;
  for(let i=0;i<remap.length;i++){
    const to=remap[i]!;
    if(to===0xffff)continue;
    if(to!==i)for(let k=0;k<stride;k++)values[to*stride+k]=values[i*stride+k]!;
    length+=stride;
  }
  values.length=length;
}
