import { BOTH, Form, tint, type Section } from "./form";
import { Surface } from "./surfaces";

/** Stitch two rows already in the shared vertex stream. The second
 * row can be a crease or the next station along the spine. */
export function seam(f:Form,a:number,b:number,count:number,back=false,loop=false):void {
  for(let j=0;j<(loop?count:count-1);j++){
    const k=(j+1)%count;
    if(back){
      f.triangle(a+j,b+j,a+k);
      f.triangle(a+k,b+j,b+k);
    }else{
      f.triangle(a+j,a+k,b+j);
      f.triangle(a+k,b+k,b+j);
    }
  }
}
export function endplate(f:Form,start:number,count:number,reverse:boolean):void {
  for(let j=1;j<count-1;j++){
    if(reverse)f.triangle(start,start+j+1,start+j);
    else f.triangle(start,start+j,start+j+1);
  }
}

// Sections run across the roof from starboard to port, down the
// knuckle and round a narrower belly. Keep a reflected sky line on
// the shoulders and bake the shade under each overhanging edge.
const shoulder=[
  [.51,.97,1.07],[-.51,.97,1.07],[-1,.15,.93],[-.56,-1,.47],[.56,-1,.47],[1,.15,.93],
] as const;
const bevel=[
  [.68,1,1.12],[-.68,1,1.12],[-1,.56,.97],[-1,-.62,.72],
  [-.61,-1,.41],[.61,-1,.41],[1,-.62,.72],[1,.56,.97],
] as const;
const vee=[
  [.919,.884,1.07],[-.919,.884,1.07],[0,-1.09,.49],
] as const;
const keel=[
  [.88,.89,1.07],[-.88,.89,1.07],[-.68,-.91,.56],[.68,-.91,.56],
] as const;

/** Continuous longitudinal shell. A station can taper all the way
 * to one point. Inset texture coordinates keep the nose and waist
 * out of the dark joint line at the edges of the metal swatch. */
export function shell(f:Form,rows:Section[],tile:Surface,facets=6,caps=BOTH):void{
  const section=facets===8?bevel:facets===4?keel:facets===3?vee:shoulder;
  let from=0,prev=0;
  for(let i=0;i<rows.length;i++){
    const [x,y,z,w,h,ink,pose]=rows[i]!;
    const start=f.mark,n=w===0&&h===0?1:section.length;
    const t=.057+.886*i/(rows.length-1);
    if(n===1)f.vertex(x,y,z,ink,1,pose,.5,t,tile);
    else for(let k=0;k<n;k++){
      const [a,b,l]=section[k]!;
      const u=k===0?.814:k===1?.186:a>0?.698:.302;
      f.vertex(x+w*a,y+h*b,z,ink,l,pose,u,t,tile);
    }
    if(!i){
      if(caps&2)endplate(f,start,n,true);
    }else if(n===1){
      for(let j=0;j<prev;j++)f.triangle(from+j,from+(j+1)%prev,start);
    }else if(prev===1){
      for(let j=0;j<n;j++)f.triangle(from,start+(j+1)%n,start+j);
    }else seam(f,from,start,n,false,true);
    from=start;prev=n;
  }
  if(caps&1)endplate(f,from,prev,false);
}

type Arch=[z:number,y:number,halfWidth:number,rise:number,highlight:number];
/** Glazing has a dark sill and a bright curved upper plane. No unseen
 * lower shell between the canopy and the airframe. */
export function glazing(f:Form,rows:Arch[],glass:number):void{
  if(!f.close){
    // A sealed five-point lens with the same crown, brow and length.
    // Two triangular faces under the seat also carry steeply banked views.
    const a=rows[0]!, b=rows[rows.length>>1]!, c=rows[rows.length-1]!;
    const pos=(x:number,y:number,z:number,ink:number,finish:0|2=0)=>
      f.vertex(x,y,z,ink,1,f.pose,.5,.5,Surface.Grain,finish);
    const aft=pos(0,a[1]+a[3]*.719,a[0],a[4]);
    const right=pos(b[2]*1.117,b[1]-.029,b[0],glass);
    const mid=pos(0,b[1]+b[3],b[0],b[4],2);
    const left=pos(-b[2]*1.117,b[1]-.029,b[0],glass);
    const fore=pos(0,c[1]+c[3]*.371,c[0],c[4]);
    f.patch([aft,mid,right,aft,left,mid,aft,right,left,
      right,mid,fore,mid,left,fore,left,right,fore]);
    return;
  }
  // The silvery curve over the seat resolves into a narrow sill at
  // each end. Use one triangle to close each tip under the cowling.
  const taper=(tip:number,arch:number,reverse:boolean)=>{
    const join=(a:number,b:number,c:number)=>reverse?f.triangle(a,c,b):f.triangle(a,b,c);
    join(tip,tip+1,arch+1);
    join(tip,arch+1,arch);
    join(tip+1,arch+2,arch+1);
    join(tip+1,tip+2,arch+3);
    join(tip+1,arch+3,arch+2);
    join(tip+2,arch+4,arch+3);
  };
  let prev=0;
  for(let i=0;i<rows.length;i++){
    const [z,y,w,h,rim]=rows[i]!, start=f.mark;
    const v=.11+.78*i/(rows.length-1);
    const end=i===0||i===rows.length-1;
    const n=!end||w>.18?5:3;
    f.vertex(w,y,z,tint(glass,.75),1,f.pose,.1,v,Surface.Grain);
    if(n===5)f.vertex(w*.586,y+h*.734,z,glass,1,f.pose,.29,v,Surface.Grain);
    f.vertex(0,y+h,z,rim,1,f.pose,.47,v,Surface.Grain,2);
    if(n===5)f.vertex(-w*.63,y+h*.721,z,glass,1.23,f.pose,.75,v,Surface.Grain);
    f.vertex(-w,y,z,tint(glass,.71),1,f.pose,.875,v,Surface.Grain);
    if(prev===n)seam(f,start-n,start,n);
    else if(prev===3)taper(start-3,start,false);
    else if(prev===5)taper(start,start-5,true);
    if(end)endplate(f,start,n,i===0);
    prev=n;
  }
}

/** A shallow north star follows the rake of a deck or curved shell.
 * Share the points of the raised centre so it catches one sky glint. */
export function compass(f:Form,p:readonly [x:number,y:number,z:number],
    radius:number,pitch=0,rose=false):void{
  const [x,y,z]=p;
  const root=f.vertex(x,y+radius*.063,z,0xfff3de,1,f.pose,.5,.5,Surface.Grain,3);
  const n=rose&&f.close?16:8;
  for(let i=0;i<n;i++){
    const a=i*Math.PI*2/n;
    const r=radius*(i%2?.332:i%(n/4)===0?1:.713);
    const dz=-r*Math.sin(a);
    f.vertex(x+Math.cos(a)*r,y+dz*pitch,z+dz,
      i%2?0x7894a4:0xf3e2bf,1,f.pose,.5,.5,Surface.Grain);
  }
  for(let i=0;i<n;i++)f.triangle(root,root+i+1,root+1+(i+1)%n);
}
