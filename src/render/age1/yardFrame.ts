/**
 * Joinery shared by the Hearth storehouses and training yards.
 * Every member is assembled in building space once, then merged into
 * the existing atlas batch. The far kit keeps the outline and contents.
 */
import * as THREE from "three";
import { Age1AtlasTile as T } from "./atlas";
import type { Age1Detail, Age1Part } from "./geometry";

export type Point = [x: number, y: number, z: number];
export const sides = [-1, 1] as const;
export const bark = 0xc4b29c;
export const dark = 0x806b58;
export const flax = 0xffe5bc;
const {sin, cos, PI, hypot} = Math;

export function joinery(detail: Age1Detail) {
  const close = detail === "close";
  const parts: Age1Part[] = [];

  function add(geometry: THREE.BufferGeometry, tile: T, color = 0xffffff, team = false) {
    parts.push({ geometry, tile, color, team });
  }

  function sheet(points: number[], texels: number[], faces: number[],
                 tile: T, color: number, team = false, normals?: number[]) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(texels, 2));
    geometry.setIndex(faces);
    if (normals) geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    add(geometry, tile, color, team);
  }

  function panel(a: Point, b: Point, c: Point, d: Point, tile: T, color = 0xffffff,
                 flip = false, u = 0, v = 0, width = 1, height = 1) {
    sheet([...a, ...b, ...c, ...d], [u,v, u+width,v, u+width,v+height, u,v+height],
      flip ? [2,1,0, 3,2,0] : [0,1,2, 0,2,3], tile, color);
  }

  // Orient the bark grain down the length of the spar. One shared ring
  // per end, with a separate flat cut only where the grain is exposed.
  // Uprights start at +Z. Horizontal members have a vertex at the crown.
  function beam(a: Point, b: Point, radius: number, color = bark, tile = T.Timber,
                tip = radius * .93, cap: boolean | "both" | "split" = false,
                n = close ? (radius>.055 ? 5 : 4) : 3) {
    const x=b[0]-a[0], y=b[1]-a[1], z=b[2]-a[2];
    const length=hypot(x,y,z);
    const ax=x/length, ay=y/length, az=z/length;
    const flat=hypot(ax,az);
    // Build two perpendicular unit axes normal to the spar.
    const upright=Math.abs(ay)>.8, cross=hypot(ax,ay);
    const rx=upright ? ay/cross : -az/flat;
    const ry=upright ? -ax/cross : 0;
    const rz=upright ? 0 : ax/flat;
    const fx=ry*az-rz*ay, fy=rz*ax-rx*az, fz=rx*ay-ry*ax;
    const points:number[]=[], uv:number[]=[], faces:number[]=[], normals:number[]=[];
    const end:number[]=[], rings:number[]=[], capFaces:number[]=[];
    const split=cap==="split";
    for (let k=0; k<n; k++) {
      const angle=2*PI*k/n;
      const s=sin(angle), c=cos(angle);
      const dx=rx*s+fx*c, dy=ry*s+fy*c, dz=rz*s+fz*c;
      const u=.5-.454*cos(angle+.37);
      // A flaked cut falls away at the top. The inclined face catches
      // the sky at the end of the stack, even in an open-sided shed.
      const cut=split ? c*tip*.628 : 0;
      points.push(a[0]+dx*radius+ax*cut,a[1]+dy*radius,a[2]+dz*radius+az*cut,
                  b[0]+dx*tip-ax*cut,b[1]+dy*tip,b[2]+dz*tip-az*cut);
      normals.push(dx,dy,dz, dx,dy,dz);
      uv.push(u,0,u,1);
      const i=k*2, j=(k+1)%n*2;
      // On a horizontal spar with an odd number of facets the bottom
      // plane faces straight down, hidden at every permitted pitch.
      if (k*2+1!==n || Math.abs(ay)>.12) faces.push(i,j,i+1, i+1,j,j+1);
      if (cap) {
        end.push(b[0]+dx*tip-ax*cut,b[1]+dy*tip,b[2]+dz*tip-az*cut);
        rings.push(.5+s*.485,.5+c*.485);
        if (k>1) capFaces.push(0,k-1,k);
      }
    }
    sheet(points,uv,faces,tile,color,false,normals);
    if (cap) {
      if(tile===T.Daub || (tile===T.StretchedHide && radius<.1))sheet(end,rings,capFaces,tile,color);
      else sheet(end,rings,capFaces,T.Logs,split?0xffd299:flax);
      if (cap==="both" || split) {
        const butt:number[]=[];
        for(let i=0;i<points.length;i+=6) butt.push(points[i]!,points[i+1]!,points[i+2]!);
        sheet(butt,rings,capFaces.slice().reverse(),T.Logs,0xe1bd90);
      }
    }
  }

  function bind(a: Point, b: Point, radius: number) {
    beam(a,b,radius,flax,T.Rope,radius*1.025,false,close && radius>.066 ? 5 : close ? 4 : 3);
  }

  // A rail with the underside buried or facing the ground. The two
  // slopes pick up the sky on one edge and warm sun on the other.
  function rail(a: Point, b: Point, r: number, color = bark, tile = T.Timber) {
    const dx=b[0]-a[0], dz=b[2]-a[2], span=hypot(dx,dz);
    const x=r*dz/span, z=-r*dx/span;
    const p=(at:Point,k:number):Point=>[at[0]+k*x,at[1]+(k ? -.43 : .8)*r,at[2]+k*z];
    sheet([...p(a,1),...p(a,0),...p(a,-1),...p(b,1),...p(b,0),...p(b,-1)],
      [0,0,.5,0,1,0,0,1,.5,1,1,1], [0,1,3,1,4,3,1,2,4,2,5,4],tile,color);
  }

  // Split fieldstone with a sloped cap and buried base. The same six
  // vertices carry all six exposed faces, even around the tiny hearth.
  function rock(x:number, y:number, z:number, r:number, seed:number) {
    const c=cos(seed*2.39), s=sin(seed*2.39);
    const points:number[]=[];
    function corner(u:number, v:number, h:number) {
      points.push(x+r*(u*c-v*s),y+r*h,z+r*(u*s+v*c));
    }
    corner(-.98,.71,-.577); corner(.94,.756,-.67);
    corner(.851,-.813,-.55); corner(-1.017,-.689,-.615);
    corner(-.421,.069,.919+.096*sin(seed));
    corner(.512,-.117,.641+.181*cos(seed));
    sheet(points,[0,0,1,0,1,1,0,1,.291,.534,.761,.431],
      [0,1,5,0,5,4,1,2,5,2,3,4,2,4,5,3,0,4],T.Stone,
      [0xeee3d1,0xa19e99,0xb6b1a4,0xc8bdaa][seed&3]!);
  }

  // Loose corners, a notched hem and a little slack down the centre.
  // The shader uses the full UV range to select a civilization emblem.
  function standard(x:number,y:number,z:number,w:number,h:number,post=false) {
    if (post) beam([x,0,z],[x,y+.122,z],.047,bark,T.Timber,.038,close);
    if (close || post) {
      beam([x-w*.68,y,z],[x+w*.68,y,z],.034,flax,T.Timber,.029,close);
      if (close && post) bind([x,y-.055,z],[x,y+.043,z],.051);
    }
    const large=post || w>.36;
    const cols=close ? (large ? 5 : 4) : 2, rows=close ? (large ? 3 : 2) : 1;
    const points:number[]=[], texels:number[]=[], faces:number[]=[];
    for (let j=0; j<=rows; j++) for (let i=0; i<=cols; i++) {
      const u=i/cols, v=j/rows;
      const ripple=.039*sin(10*u-.83) + .037*cos(3*u+v*1.6);
      const taper=i%2 && i<cols ? .884 : 1+.056*sin(i);
      points.push(x+(u-.5)*w+.027*(1-v),y-h*(1-v)*taper,z+.019+ripple*(1-v));
      texels.push(u,v);
      if (i<cols && j<rows) {
        const a=j*(cols+1)+i, b=a+cols+1;
        faces.push(a,a+1,b,b,a+1,b+1);
      }
    }
    sheet(points,texels,faces,T.Banner,0xffffff,true);
    // Both faces use the same waving edge, including at an oblique yaw.
    sheet(points,texels,faces.slice().reverse(),T.Banner,0xd5bf9a,true);
  }

  // Rounded basket or barrel, packed to the rim with a conical heap.
  function basket(x:number, y:number, z:number, r:number, h:number, filled=true) {
    const n=close ? 7 : 5;
    beam([x,y,z],[x,y+h,z],r*.87,0xffe5b8,T.Wattle,r,false,n);
    if(close) {
      beam([x,y+h-.041,z],[x,y+h+.003,z],r*1.035,0xe8c191,T.Rope,r*1.042,false,n);
      if(r>.245)beam([x,y+h*.31,z],[x,y+h*.39,z],r*.933,flax,T.Rope,r*.944,false,n);
    }
    const points:number[]=[], uv:number[]=[], faces:number[]=[];
    for(let k=0;k<n;k++) {
      const a=2*PI*k/n;
      points.push(x+r*sin(a),y+h,z+r*cos(a));
      uv.push(.5+.486*sin(a),.862+.127*cos(a));
      if(close)faces.push(n,k,(k+1)%n);
      else if(k>=2)faces.push(0,k-1,k);
    }
    if(close) {
      points.push(x,y+h+(filled ? .213 : -.19)*r,z);
      uv.push(.5,.999);
    }
    sheet(points,uv,faces,filled ? T.Grain : T.Wattle,filled ? 0xd2a35a : 0x674531);
  }

  function sack(x:number, z:number, r:number, height:number) {
    const neck: Point=[x+.024,height,z-.037];
    if(close) {
      beam([x,.019,z],[x,height*.43,z],.85*r,0xe5c091,T.StretchedHide,r);
      beam([x,height*.43,z],neck,r,0xf4dabb,T.StretchedHide,.32*r);
      bind([neck[0],height-.03,neck[2]],neck,.41*r);
      beam(neck,[x+.052,height+.066,z-.071],.28*r,flax,T.StretchedHide,.53*r,true);
    } else {
      beam([x,.021,z],neck,r*1.18,0xf4dabb,T.StretchedHide,.31*r,false,4);
    }
  }

  return {close,parts,add,sheet,panel,beam,bind,rail,rock,standard,basket,sack};
}
export type Joinery = ReturnType<typeof joinery>;

type Roof = "reed" | "boards" | "lean-to" | "open" | "log-shed";

/** An open threshold under each gable. The ridge, tied trusses and leaning
 * posts form one load path from the thatch or split planks to the foot.
 * Only the front and rear faces of the back wall need interior planking. */
export function shelter(frame: Joinery, x:number, z:number, w:number, d:number,
                        eave:number, rise:number, roof:Roof, floor=0) {
  const {close,beam,bind,panel,sheet,rail,rock}=frame;
  const half=w*.5, depth=d*.5, span=half*.805, run=depth*.79;
  const peak=eave+rise, front=z+run, rear=z-run;
  const boards=roof==="boards" || roof==="log-shed", low=roof==="lean-to";
  const open=roof==="open" || roof==="log-shed" || low;
  const lateral=roof==="open" || low;
  const wall=boards ? T.Planks : T.Timber;
  const beamTop=eave+.091;
  const post=w>2.15 || lateral ? .125 : .101;
  for(const side of sides) {
    const px=x+side*span;
    for(const end of sides) {
      const pz=z+end*run;
      const facing=lateral ? side>0 : end>0;
      beam([px+side*.042,floor,pz+end*.036],[px,beamTop,pz],
        post*(close?1:1.079),0xffd8a5,T.Timber,post*.881,false,close ? 5 : 3);
      if(close) {
        bind([px,eave-.117,pz],[px,eave+.01,pz],post);
        if(!floor && facing) rock(px+side*.047,.047,pz,.128,side+3*end);
      }
      if(close || facing) {
        const reach=Math.min(.442,(lateral ? run : span)*.55);
        const a:Point=[px,eave-.476,pz];
        const b:Point=lateral ? [px,eave-.011,pz-end*reach] : [px-side*reach,eave-.011,pz];
        if(close)beam(a,b,.071,0xe4c297,T.Timber,.059);
        else rail(a,b,.089,0xe4c297);
      }
    }
    if (close || lateral && side>0) {
      // Purlin tails are cut proud of the eave. Expose the end grain and
      // seat both knee braces below it, including the far loading bays.
      const extension=depth+.099;
      beam([px,eave-.037,z-extension],[px,eave-.037,z+extension],.091,
        0xe6c29d,T.Timber,.097,"both",close?5:3);
      if(!floor && !open) beam([px,.05,rear],[px,.564,z],.045);
    }
  }
  if (!floor && !open) {
    // A dark inner wall controls the value behind stored goods even on Low.
    panel([x-span,0,rear],[x+span,0,rear],[x+span,beamTop,rear],[x-span,beamTop,rear],wall,0x504135);
    panel([x-span,0,rear],[x+span,0,rear],[x+span,beamTop,rear],[x-span,beamTop,rear],wall,bark,true);
    if(close) for(const y of [.157,eave-.25]) {
      beam([x-span-.045,y,rear-.04],[x+span+.045,y,rear-.04],.052,bark,T.Timber,.048,true);
    }
  }

  for(const end of sides) {
    const b=z+end*run, edge=z+end*(depth+.024);
    if (close || end>0 && !lateral) {
      const reach=half+.081;
      beam([x-reach,eave,b],[x+reach,eave,b],.108,0xffdaad,T.Timber,.102,"both",close?5:3);
      if(open || !boards) beam([x,eave,b],[x,peak,b],.072,bark,T.Timber,.057,false,close?4:3);
    } else {
      rail([x-half,eave,b],[x+half,eave,b],.107);
    }
    if(close || end===1 || lateral) {
      for(const side of sides) {
        const a:Point=[x,peak+.01,edge], c:Point=[x+side*(half+.051),eave-.028,edge];
        if(close) {
          beam(a,c,.084,0xe7c49a,T.Timber,.078,true);
          // Binding on the rake, set outside the edge of the reed mat.
          const at=(u:number):Point=>[x+side*(half+.051)*u,peak+.01-(rise+.038)*u,edge];
          bind(at(.731),at(.82),.091);
        } else {
          rail(a,c,.101,0xf0cfa4);
        }
      }
    }
    if(!open && (end<0 || boards)) {
      sheet([x-span,eave,b, x+span,eave,b, x,peak,b],
        [0,0,1,0,.5,1], end<0?[2,1,0]:[0,1,2],wall,end<0 ? bark : dark);
    }
  }

  const courses=boards ? 1 : (low || !close ? 2 : 3);
  const steps=close ? 7 : 1;
  for(const side of sides) {
    for(let layer=0;layer<courses;layer++) {
      const points:number[]=[], texels:number[]=[], faces:number[]=[];
      const rim:number[]=[], ends:number[]=[];
      for(let i=0;i<=steps;i++) {
        const u=i/steps, pz=z+depth*(2*u-1);
        const flutter=(boards ? .026 : .046)*sin(i*4.33+layer*12.7+side);
        const sag=(boards ? .028 : .041)*sin(PI*u);
        const r0=half*(1-layer/courses)+(boards ? .02 : .057)+flutter;
        const y0=eave+rise*layer/courses-sag+flutter*.6-(boards?0:.027);
        const r1=half*(1-(layer+1)/courses);
        const y1=eave+rise*(layer+1)/courses-sag+.021;
        const a=x+side*r0;
        points.push(a,y0,pz, x+side*r1,y1,pz);
        texels.push(u,0,u,1);
        if(layer===0) {
          rim.push(a-side*.021,y0-(boards ? .094 : .119),pz,a,y0,pz);
          ends.push(u,.067,u,.42);
        }
        if(!i)continue;
        const k=i*2-2;
        if(side>0) {
          faces.push(k,k+1,k+2,k+1,k+3,k+2);
        } else {
          faces.push(k,k+2,k+1,k+1,k+2,k+3);
        }
      }
      sheet(points,texels,faces,boards ? T.Planks : T.Thatch,
        boards ? 0xc4af9c : layer===0 ? 0xdfcfb5 : 0xffefda);
      if(rim.length) sheet(rim,ends,faces,boards ? T.Planks : T.Thatch,boards ? 0x957658 : 0xaa8358);
    }
    if (boards || close || roof==="open") {
      const stations=close && boards ? [-.59,-.06,.55] : [-.38,.38];
      for(const q of stations) {
        const dz=z+q*depth;
        const lift=boards ? .045 : .054-.042*cos(q*PI*.5);
        const a:Point=[x,peak+lift,dz], b:Point=[x+side*half,eave+lift,dz];
        if(close) beam(a,b,boards ? .063 : .045,0xffe0b3,T.Timber,.048,true,4);
        else {
          // On the distant roof the batten lies flush against the
          // surface. Spend its silhouette budget on the exposed brace.
          const halfWidth=.055;
          panel([a[0],a[1],dz-halfWidth],[a[0],a[1],dz+halfWidth],
            [b[0],b[1],dz+halfWidth],[b[0],b[1],dz-halfWidth],T.Timber,0xffe8b7,side<0);
        }
      }
      // Tie the split boards against the purlin with a single long strap.
      if(boards) {
        const t=.611;
        const marks=close ? 3 : 1;
        for(let i=0;i<marks;i++) {
          const segment=(n:number,v:number):Point=>{
            const q=n*2/marks-1;
            return [x+side*half*v, peak-rise*v+.099-.021*(1-q*q), z+q*depth];
          };
          panel(segment(i,t+.023),segment(i+1,t+.023),segment(i+1,t-.023),
            segment(i,t-.023),T.Rope,0xc69c6b,side>0,i/marks,.1,1/marks,.197);
        }
      }
    }
  }
  const pin=peak+.047;
  beam([x,pin,z-depth-.113],[x,pin,z+depth+.152],.111,0xffdfb7,T.Timber,.101,"both",close ? 6 : 4);
  if(close) {
    for(const t of [-.92,-.34,.34,.92]) {
      const centre=z+depth*t;
      beam([x,pin,centre-.073],[x,pin,centre+.073],.123,flax,T.Rope,.124,false,5);
    }
  }
  return {span,front,rear,peak};
}
