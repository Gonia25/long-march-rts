import { Form, OPEN, type Point, type Section } from "./form";
import { Surface } from "./surfaces";

/** Paint a flat polygon in the tangent plane of the host. Panel order is
 * corrected here so a mirrored stencil still faces the camera. */
export function enamel(f:Form,axis:"x"|"y"|"z",points:Point[],ink:number,tile=Surface.Grain):void {
  const [a,b,c]=points as [Point,Point,Point];
  const i=axis==="x"?1:axis==="y"?2:0, j=(i+1)%3;
  const orient=(b[i]-a[i])*(c[j]!-a[j]!)-(c[i]-a[i])*(b[j]!-a[j]!);
  const surface=f.surface;
  f.surface=tile;
  f.panel(points,ink,axis==="x" && a[0]<0 ? orient>0 : orient<0);
  f.surface=surface;
}

export type Strip=[Point,Point,number,number][];

/** Curved inlays are a pair of nested polygons, sharing both ends of
 * every seam. Arc measure is in turns, positive facing out of the plane. */
export function inlay(f:Form,axis:"x"|"y"|"z",origin:Point,rx:number,ry:number,
    width:number,ink:number,edge:number,n:number,from=0,to=1,both=false):void {
  const [x,y,z]=origin;
  if(!both&&n>=5&&from===0&&to===1) {
    // A flat closed annulus can share its seam completely. A clockwise
    // ring on the left side starts from the inner radius instead.
    const rings:Section[]=[
      [x,y,z,rx,ry,edge],
      [x,y,z,rx*(1-width),ry*(1-width),ink],
    ];
    f.loft(axis,axis==="x"&&x<0?rings.reverse():rings,n,OPEN,Surface.Grain);
    return;
  }
  const points:Strip=[];
  for(let i=0;i<=n;i++) {
    const t=(from+(to-from)*i/n)*Math.PI*2;
    const c=Math.cos(t)*rx, s=Math.sin(t)*ry;
    const at=(k:number):Point=>axis==="y"?[x+c*k,y,z-s*k]:axis==="z"?[x+c*k,y+s*k,z]:
      [x,y+c*k,z+Math.sign(x)*s*k];
    points.push([at(1-width),at(1),ink,edge]);
  }
  const surface=f.surface;
  f.surface=Surface.Grain;
  f.ribbon(points,both);
  f.surface=surface;
}

/** Raised hoops use a single rolled seam all the way around. The crest
 * is brighter and thicker than its two ends. Keep the end rings inside
 * their sockets so the arch reads from the front, back and directly above. */
export function arch(f:Form,axis:"x"|"z",origin:Point,rx:number,ry:number,r:number,
    foot:number,crown:number,n:number,from=0,to=.5):void {
  const [x,y,z]=origin;
  const rows:[Point,number,number][]=[];
  for(let i=0;i<=n;i++) {
    const t=(from+(to-from)*i/n)*Math.PI*2;
    const c=rx*Math.cos(t),s=ry*Math.sin(t);
    const top=Math.abs(i/n-.5)<.29;
    const point:Point=axis==="x"?[x,y+c,z+Math.sign(x)*s]:[x+c,y+s,z];
    rows.push([point,r*(top?1:.79),top?crown:foot]);
  }
  const surface=f.surface;
  f.surface=Surface.Grain;
  f.bend(rows,3,OPEN);
  f.surface=surface;
}

/** A directional stripe with a tapered return, applied directly to an
 * inclined deck or wing. Positive depth faces the bow of the model. */
export function chevron(f:Form,at:Point,width:number,depth:number,thickness:number,
    ink:number,lift=0):void {
  const [x,y,z]=at;
  const surface=f.surface;
  f.surface=Surface.Grain;
  const tip=(s:number):Strip[number]=>[
    [x+s*width*.84,y+lift*.84,z-depth-thickness*.4],[x+s*width,y+lift,z-depth],ink,ink,
  ];
  f.ribbon([tip(-1),[[x,y,z-thickness],[x,y,z],ink,ink],tip(1)],false);
  f.surface=surface;
}

/** Short nautical pennant, anchored at the hoist. */
export function pennant(f:Form,at:Point,length:number,h:number,ink:number,tip=ink):void {
  const [x,y,z]=at, start=f.mark;
  f.loft("z",[
    [x-.096*length,y-h*.414,z-length,0,0,tip],
    [x+.083*length,y-h*.514,z-length*.54,.019,h*.517,ink],
    [x,y-h*.5,z,.014,h*.578,ink],
  ],3,OPEN,Surface.Mantle);
  f.drape(start,z,length,"flag");
}
