import type { Strip } from "./filigree";
import { dye, Form, tint, type Point, type Section } from "./form";
import { Surface } from "./surfaces";

/** One turned section with a cast boss, or just the exposed cheek of a
 * roller. Project the embossed rose onto the circular face, not the sidewall.
 * The inner flange fades into the running gear below the painted body. */
export function roseWheel(f:Form,s:number,outer:number,y:number,z:number,r:number,
    hub:number,width:number,rubber:number,rim?:number):void {
  const start=f.mark;
  const lip=rim!==undefined;
  const n=!width||rim===0xdb8140?6:7;
  // Keep the centre on the original axle. The apparent relief and cast
  // rim rotate on exactly the same motion channel as the tyre.
  const front=outer*s;
  const row=(x:number,radius:number,pigment:number,uv:number)=>{
    const first=f.mark;
    for(let i=0;i<n;i++) {
      const t=(i+.5)*2*Math.PI/n, a=Math.cos(t), b=Math.sin(t)*s;
      f.vertex(x,y+a*radius,z+b*radius,pigment,1,f.pose,.5+a*uv,.5+b*uv,Surface.Wheel,2);
      if(first===start)continue;
      const j=first+i,k=first+(i+1)%n;
      f.triangle(j-n,k-n,j);
      f.triangle(j,k-n,k);
    }
    return first;
  };
  if(width) {
    row(front-s*width,r,rubber,.455);
    if(lip)row(front-s*.017,r,rim,.491);
  }
  const edge=row(front,lip?r*.843:r,width?dye(tint(hub,.83),1):hub,width?.493:.487);
  if(!width) {
    // A flat engraved cheek can share its rim. All six points already
    // project the full disc and roll around their original axle.
    for(let i=1;i<n-1;i++)f.triangle(edge,edge+i,edge+i+1);
    f.wheel(start,y,z);
    return;
  }
  const boss=f.vertex(front+s*.033,y,z,tint(hub,1.149),1,f.pose,.5,.5,Surface.Wheel,2);
  for(let i=0;i<n;i++)f.triangle(edge+i,edge+(i+1)%n,boss);
  if(lip) {
    // The inboard flange is flat. Seal it with the existing edge so
    // the small gap behind the carriage never shows an open wheel.
    for(let i=1;i<n-1;i++)f.triangle(start,start+i+1,start+i);
  }
  f.wheel(start,y,z);
}

/** Chamfered track silhouette. The tread follows the bends, with seams
 * always across the belt. The far edge sits inside the hull, allowing the
 * side and the tyre to share their rim. Coordinates are normalized YZ. */
export function trackLoop(f:Form,s:number,x:number,y:number,z:number,
    width:number,height:number,length:number,tire:number,long=false):void {
  const rows:[number,number,number][] = [
    [1,-.694,0], [1,.706,1], [.931,.91,.746], [.702,1,.566],
    [long?.451:.326,.972,.369], [.046,long?.669:.784,0],
    [.046,-.701,1], [.284,-.939,.688], [.559,-1,.389], [.823,-.938,.225],
  ];
  if(!long) {
    rows.splice(4,1);
    rows.splice(6,1);
    if(length<.5) {
      rows.splice(7,1);
      rows.splice(2,1);
    }
  }
  const outer:number[]=[],inner:number[]=[],returnFace:number[]=[];
  for(let i=0;i<rows.length;i++){
    const [a,b,u]=rows[i]!;
    const py=y+height*a,pz=z+length*b;
    const k=1.01-.33*Math.max(0,1-a);
    outer.push(f.vertex(x+s*width,py,pz,tire,k,f.pose,u,.043,Surface.Tread));
    // The inner top bends on the full length belt lie inside the hull.
    // Join the end of the tread to the last exposed return vertex there.
    // Keep both complete runs on the shorter, exposed half-track.
    if(length>=.5&&(i===2||i===rows.length-1))inner.push(inner[i===2?1:0]!);
    else{
      const j=f.vertex(x-s*width,py,pz,tire,k*.967,f.pose,u,.955,Surface.Tread);
      returnFace.push(j);
      inner.push(j);
    }
  }
  for(let i=0;i<rows.length;i++) {
    const k=(i+1)%rows.length;
    const a=outer[i]!,b=outer[k]!,c=inner[i]!,d=inner[k]!;
    f.triangle(a,s>0?c:b,s>0?b:c);
    if(c!==d)f.triangle(b,s>0?c:d,s>0?d:c);
  }
  // Seal both cheeks. The inboard face is visible under the projecting
  // front lip. Map both to the dark edge of the shared tread tile.
  for(const ring of [outer,returnFace]) {
    const forward=ring===outer?s>0:s<0;
    for(let i=1;i<ring.length-1;i++){
      const j=ring[i]!,k=ring[i+1]!;
      f.triangle(ring[0]!,forward?j:k,forward?k:j);
    }
  }
  if(long){
    // Pin the dark return belt around a riveted inset. The little circular
    // bronze idlers rotate above this fixed, weathered plate.
    const first=f.mark;
    for(const i of [0,1,3,5,6,8]) {
      const [a,b]=rows[i]!;
      f.vertex(x+s*(width+.004),y+height*(.108+.825*a),z+length*b*.948,
        0x665446,.644+.253*a,f.pose,.5+.482*b,1-a,Surface.Rib);
    }
    for(let i=1;i<5;i++){
      if(s>0)f.triangle(first,first+i,first+i+1);
      else f.triangle(first,first+i+1,first+i);
    }
  }
}

/** Long grain runs down a timber, including tilted spars. Two adjacent
 * boards share a small area of the wood sample. A few exposed straps wrap
 * the shoulder and outside in one continuous folded brass strip. */
export function timber(f:Form,p:Point,q:Point,w:number,h:number,oak:number,
    falloff=1,caps=0,...straps:(readonly [side:number,at:number,width:number,color:number,rope?:boolean])[]):void {
  const dy=q[1]-p[1],dz=q[2]-p[2],d=Math.hypot(dy,dz);
  const upY=dz/d,upZ=-dy/d;
  const at=(t:number,a:number,b:number,pad=0):Point=>{
    const length=1+(falloff-1)*t;
    return [p[0]+(q[0]-p[0])*t+a*(w*length+pad),p[1]+dy*t+upY*b*(h*length+pad),
      p[2]+dz*t+upZ*b*(h*length+pad)];
  };
  const j=f.mark;
  for(let t=0;t<=1;t++)for(let i=0;i<4;i++){
    const a=i===0||i===3?1:-1,b=i<=1?1:-1;
    const warm=.868+.156*b*Math.sign(upY)+.063*t;
    f.vertex(...at(t,a,b),oak,warm,f.pose,t,i%2?.466:.036,Surface.Timber);
    if(t){
      const k=j+i,l=j+(i+1)%4;
      f.triangle(k,l,k+4);
      f.triangle(l,l+4,k+4);
    }
  }
  if(caps&2)f.patch([j,j+2,j+1,j,j+3,j+2]);
  if(caps&1)f.patch([j+4,j+5,j+6,j+4,j+6,j+7]);
  for(const [s,m,r,color,rope] of straps){
    const a=m-r/d,b=m+r/d;
    const top=upY>0?1:-1;
    const wrap:Strip=[];
    for(const [u,v,k] of [[s,-top,.59],[s,top,1],[-s,top,.84]] as const){
      wrap.push([at(a,u,v,.008),at(b,u,v,.008),tint(color,.83*k),tint(color,k)]);
    }
    const surface=f.surface;
    if(s===top)wrap.reverse();
    if(rope) {
      // Sample the transverse ribs only. The raised threads travel around
      // the shoulder instead of breaking at a painted corner.
      for(let i=0;i<wrap.length;i++) {
        const [left,right,c,d]=wrap[i]!;
        const first=f.vertex(...left,c,1,f.pose,.05,.371+i*.119,Surface.Tread);
        f.vertex(...right,d,1,f.pose,.61,.371+i*.119,Surface.Tread);
        if(i)f.patch([first-2,first-1,first,first-1,first+1,first]);
      }
    }else{
      f.surface=Surface.Alloy;
      f.ribbon(wrap,false);
    }
    f.surface=surface;
  }
}

/** Pressed bodywork on the low cast tank, stepped casemate, swept
 * wedge and segmented late shroud. The lateral section changes by age,
 * as do the camber and the height of each pressed seam. */
const shoulders={
  cast:[[1,-.437],[.628,-1],[-.628,-1],[-1,-.437],[-.901,.492],[-.381,.957],[.381,.957],[.901,.492]],
  casemate:[[.821,-1],[-.821,-1],[-1,.514],[-.612,1],[.612,1],[1,.514]],
  wedge:[[.961,-.036],[.874,-1],[-.874,-1],[-.961,-.036],[-1,.312],[-.357,1],[.357,1],[1,.312]],
  prism:[[.527,-1],[-.527,-1],[-1,-.31],[-.478,1],[.478,1],[1,-.31]],
} as const;
export function platedShell(f:Form,style:keyof typeof shoulders,
    rows:Section[],tile=Surface.Alloy,roof=tile):void {
  const outline=shoulders[style],n=outline.length;
  let last=f.mark;
  for(let j=0;j<rows.length;j++) {
    const [x,y,z,w,d,paint]=rows[j]!;
    const first=f.mark;
    for(let i=0;i<n;i++){
      const [a,b]=outline[i]!;
      const light=(.827+.197*j/(rows.length-1))*(.981+.057*b);
      f.vertex(x+w*a,y,z+d*b,paint,light,f.pose,i%2,.027+.946*j/(rows.length-1),tile);
      if(!j)continue;
      const k=(i+1)%n;
      f.triangle(last+i,last+k,first+i);
      f.triangle(first+i,last+k,first+k);
    }
    last=first;
  }
  // Separate the upward-facing plane so the rim and its enamel retain
  // the same flat highlight all the way around the crown.
  if(f.close){
    const [x,y,z,w,d,paint]=rows[rows.length-1]!;
    last=f.mark;
    for(const [a,b] of outline){
      f.vertex(x+w*a,y,z+d*b,paint,1-.087*Math.abs(a),f.pose,.5+.5*a,.5+.5*b,roof);
    }
  }
  for(let i=1;i<n-1;i++)f.triangle(last,last+i,last+i+1);
}

/** A pressed rim with a deep centre; no new joint on a static emblem. */
export function roundel(f:Form,axis:"x"|"y"|"z",at:Point,r:number,
    ink:number,centre:number,tile=Surface.Wheel,sides=6):void {
  const [x,y,z]=at, first=f.mark;
  for(let i=0;i<sides;i++) {
    const t=2*Math.PI*(i+.5)/sides,a=Math.cos(t),b=Math.sin(t);
    const point:Point=axis==="x"?[x,y+a*r,z+Math.sign(x)*b*r]:
      axis==="y"?[x+a*r,y,z-b*r]:[x+a*r,y+b*r,z];
    f.vertex(...point,ink,.914+.07*a,f.pose,.5+.489*a,.5+.489*b,tile,2);
  }
  const boss=f.vertex(x,y,z,centre,1,f.pose,.5,.5,tile,2);
  for(let i=0;i<sides;i++)f.triangle(first+i,first+(i+1)%sides,boss);
}

/** Faceted leaf section. A narrow gilded outer shoulder leads into a
 * broad, darker inner facet. Mirror the section and winding together, so
 * that the two visible edges carry the same highlight on either side. */
const foil=[
  [1,.18,.965,.76],[.826,.61,.807,1],[.012,1,.472,.36],[-.872,.576,.008,0],[-.624,-.716,.92,0],
] as const;
export function quill(f:Form,s:number,rows:Section[],gilt:number,tile=Surface.Alloy,caps=0):void {
  let last=f.mark,previous=0;
  for(let j=0;j<rows.length;j++) {
    const [x,y,z,w,h,ink]=rows[j]!;
    const first=f.mark,n=w?foil.length:1;
    for(let i=0;i<n;i++){
      const [a,b,u,rim]=foil[i]!;
      const paint=n===1?ink:rim>.59?tint(gilt,rim):rim?tint(ink,1.274):tint(ink,.689);
      f.vertex(s*(x+w*a),y+h*b,z,paint,1,f.pose,n===1?.49:u,.018+.964*j/(rows.length-1),tile,2);
    }
    if((!previous&&(caps&2)) || (j===rows.length-1&&(caps&1))) {
      const reverse=!previous?s>0:s<0;
      for(let i=1;i<n-1;i++){
        if(reverse)f.triangle(first,first+i+1,first+i);
        else f.triangle(first,first+i,first+i+1);
      }
    }
    if(previous)for(let i=0;i<Math.max(n,previous);i++) {
      const k=(i+1)%foil.length;
      const a=last+i%previous,b=last+k%previous,c=first+i%n,d=first+k%n;
      if(previous>1)f.triangle(s>0?a:b,s>0?b:a,c);
      if(n>1)f.triangle(s>0?b:d,s>0?d:b,c);
    }
    last=first;
    previous=n;
  }
}
