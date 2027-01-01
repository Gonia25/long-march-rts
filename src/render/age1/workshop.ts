/**
 * Hearth storehouses and military yards in the original local tile frame.
 * The utility kits leave the terrain contact patch visible through their
 * open sides. Details, contents and standards stay in the building batch.
 */
import * as THREE from "three";
import { Age1AtlasTile as T } from "./atlas";
import { box, type Age1Detail, type Age1Part } from "./geometry";
import { bark, dark, flax, joinery, shelter, sides, type Joinery, type Point } from "./yardFrame";

const {sin,cos,PI}=Math;
const stockAngle=.701;

/** Lay split oak across the yard. The slight cant toward the open side
 * and staggered cut ends let a player read the stack even from above. */
function pile(frame: Joinery, x:number, z:number, half:number, r:number, rows:number, fore=false) {
  const {beam}=frame;
  const angle=fore ? stockAngle : .113, c=cos(angle), s=sin(angle);
  for(let i=0; i<rows; i++) {
    for(let j=0; j<rows-i; j++) {
      const n=i*3+j;
      const h=.017+r*(1+1.671*i);
      const off=r*(2*j+i+1-rows);
      const run=half-.025*i+.064*sin(4.8*n);
      const cx=x-off*s, cz=z+off*c;
      const colour=[0xd49867,0xb9875e,0xffc997,0xa06d4b][n%4]!;
      beam([cx-run*c,h,cz-run*s],[cx+run*c,h+.018*sin(n),cz+run*s],r,
        colour,T.Timber,r*.958,fore?"split":"both",fore ? 7 : 5);
    }
  }
}

function store(frame: Joinery) {
  const {close,standard,basket,sack,rail,beam}=frame;
  // The open stall is approached along the eave. Turn this roof
  // by a quarter turn, leaving the baskets facing the path.
  const {span,front}=shelter(frame,0,0,1.78,2.257,1.466,.523,"open");
  for(const part of frame.parts)part.geometry.rotateY(-PI*.5).translate(0,0,-.056);
  const edge=span-.056;
  for(const s of sides) {
    const x=s*front;
    rail([x,.511,-span-.056],[x,.511,edge],.056);
    if(close) {
      beam([x,.042,-span-.056],[x,.748,.054],.048,bark);
      beam([x,.059,-.146],[x,1.469,-.139],.056);
      basket(.568*s,.025,-.429,.203,.483,false);
      basket(.568*s,.501,-.435,.181,.358);
    }
  }
  standard(-front,1.297,edge+.155,.337,.582);
  if(close) {
    standard(front,1.292,edge+.155,.262,.479);
    beam([-front,.527,-span-.056],[front,.527,-span-.056],.071);
    beam([.056,.016,-span-.038],[.022,1.459,-span-.056],.075);
    basket(-.126,.024,-.415,.24,.374);
    sack(.151,-.028,.223,.637);
    sack(.733,.795,.139,.277);
  }
  basket(-.489,.023,.634,.289,.525,false);
  basket(-.485,.548,.627,.262,.429);
  basket(.131,.024,.793,.303,.652);
  basket(.601,.024,.175,.259,.674,false);
  sack(.603,.842,.184,.443);
  // Shallow coarse-fibre sorting shelf, with six hand-painted bins.
  rail([-.388,.741,.853],[.561,.741,.853],.057);
  for(let i=0;i<6;i++) {
    const x=-.348+i*.149;
    frame.panel([x,.756,.887],[x+.129,.756,.887],[x+.14,.932,.861],[x-.011,.932,.861],
      T.Wattle,[0xf67c32,0x68b4d1,0xc88957,0xadb7b6,0xffca32,0xef5938][i]!);
    if(close)frame.panel([x-.011,.932,.861],[x+.14,.932,.861],[x+.14,.932,.656],[x-.011,.932,.656],
      i%2?T.Stone:T.Grain,[0xcb4f25,0x55abbc,0xed9b61,0xafaaa0,0xffc94a,0xe77856][i]!);
  }
}

// In the distance a four-tier pack does not need ten cylinders. A
// hexagonal section tiles the pile exactly. Show both sets of cuts but
// grow the long bark strips only on the two outer slopes of the load.
function packedOak(frame: Joinery, x:number, z:number, angle:number) {
  const radius=.176, c=cos(angle), s=sin(angle);
  for(let row=0;row<4;row++) for(let j=0;j<4-row;j++) {
    const height=radius*(1+1.5*row);
    const off=radius*Math.sqrt(3)*(j+row*.5-1.5);
    const points:number[]=[], uv:number[]=[], faces:number[]=[];
    const barkPoints:number[]=[], barkUv:number[]=[], barkFaces:number[]=[];
    for(const end of sides) {
      for(let k=0;k<6;k++) {
        const a=k*PI/3;
        const sideways=off+radius*sin(a), y=height+radius*cos(a);
        const length=end>0 ? .759-.449*(y-.523)+.047*sin(sideways*8.31) : -.646;
        const p:Point=[x+length*c-sideways*s,y,z+length*s+sideways*c];
        points.push(...p);
        uv.push(.5+.5*sin(a),.5+.5*cos(a));
      }
    }
    for(let k=1;k<5;k++)faces.push(0,k+1,k, 6,6+k,7+k);
    frame.sheet(points,uv,faces,T.Logs,[0xffe7bc,0xe7b172,0xffcd9a,0xcfaa82][(j+row*3)%4]!);
    if(j>0 && j+row<3)continue;
    for(const side of sides) {
      if(side===1 ? j+row<3 : j>0)continue;
      const base=barkPoints.length/3;
      for(let k=0;k<3;k++) {
        const corner=side>0 ? k : (k+4)%6;
        const q=corner*3;
        barkPoints.push(...points.slice(q,q+3),...points.slice(q+18,q+21));
        barkUv.push(k*.5,0,k*.5,1);
        if(!k)continue;
        const i=base+2*k-2;
        barkFaces.push(i,i+2,i+1,i+1,i+2,i+3);
      }
    }
    frame.sheet(barkPoints,barkUv,barkFaces,T.Timber,row%2 ? 0xf1b67c : 0xbc825c);
  }
}

function timber(frame: Joinery) {
  const {close,standard,beam,add,rail,bind}=frame;
  const {span,front,rear}=shelter(frame,0,-.186,2.282,1.769,1.532,.718,"log-shed");
  if(close)pile(frame,.018,.251,.731,.159,4,true);
  else packedOak(frame,.018,.216,stockAngle);
  standard(-span,1.469,front+.127,.343,.659);
  // Sawdust below the fresh cuts, with a handful of curled shavings.
  add(new THREE.CircleGeometry(.351,close?9:5).rotateX(-PI*.5).scale(1,.9,.619)
    .translate(-.696,.021,.897),T.Grain,0xba8d55);
  if(close)for(let i=0;i<9;i++){
    const x=-.682+.299*sin(i*1.981),z=.874+.193*cos(i*2.306);
    frame.sheet([x-.051,.023,z,x+.054,.024,z,x+.036,.066,z-.085],
      [0,0,1,0,1,1],[0,1,2],T.Logs,0xf5c183);
  }
  for(const s of sides) {
    const x=s*span;
    rail([x,.461,rear],[x,.461,front],.056);
    if(close) {
      beam([x,.022,-.147],[x,.655,-.136],.057,bark,T.Timber,.052,true);
      bind([x,.429,-.138],[x,.51,-.138],.064);
      beam([x,.219,rear],[x,.224,front],.045);
    }
  }
  if(close) {
    // Two rawhide ties pass over the crown and down both faces of
    // the load. Each follows the angle of the timber below.
    for(const t of [-.365,.341]) {
      const point=(side:number,h:number):Point=>[
        .018+t*cos(stockAngle)-side*sin(stockAngle),h,.251+t*sin(stockAngle)+side*cos(stockAngle)];
      for(const s of sides)beam(point(s*.669,.098),point(s*.112,1.071),.024,flax,T.Rope,.023,false,3);
      beam(point(-.112,1.071),point(.112,1.071),.025,flax,T.Rope,.023,false,3);
    }
    pile(frame,-.045,-.518,.594,.107,3);
    standard(span,1.469,front+.127,.27,.539);
    // A flaked axe in a rough chopping stump.
    const x=-.878,z=.913;
    beam([x,0,z],[x,.309,z],.178,bark,T.Timber,.162,true,7);
    beam([x-.046,.316,z],[x+.141,.688,z+.15],.031,flax,T.Timber,.026,true);
    add(new THREE.OctahedronGeometry(1).scale(.109,.114,.049).rotateZ(.67)
      .translate(x-.021,.374,z+.018),T.Stone,flax);
  }
}

function granary(frame: Joinery) {
  const {close,beam,standard,add,sack,basket,rail,bind,sheet}=frame;
  const floor=.618;
  const {span,front,rear}=shelter(frame,0,-.153,1.975,1.629,1.578,.657,"reed",floor);
  // On short stilts, above a raised plank floor and clear of standing water.
  const slab=box(1.814,.097,1.526,0,floor-.048,-.153);
  add(slab,T.Planks,0xd7c4a7);
  for(const s of sides) {
    const x=s*span;
    for (const z of [front,rear]) {
      beam([x,.007,z],[x,floor,z],.104,0xe5c396);
      if(close) bind([x,.417,z],[x,.535,z],.112);
    }
    if(close) {
      beam([x,.056,rear],[x,.512,-.017],.052);
      beam([x,.528,rear-.12],[x,.528,front+.16],.067,bark,T.Timber,.067,true);
    }
    standard(x,1.48,front+.102,.276,.526);
  }
  // A circular woven wall breaks around the pouring opening. The actual
  // opening is recessed, with a mound of grain behind the lip.
  const n=close ? 15 : 7;
  const points:number[]=[], uv:number[]=[], faces:number[]=[];
  for(let i=0;i<=n;i++) {
    const a=.45+(2*PI-.9)*i/n;
    const x=.754*sin(a), z=.688*cos(a);
    points.push(x,floor,z-.153,x*.957,1.726,z*.957-.153);
    uv.push(.5-.5*cos(i*PI/(close ? 3 : 2)),0,.5-.5*cos(i*PI/(close ? 3 : 2)),1);
    if(i) {
      const k=2*i-2;
      faces.push(k,k+2,k+1,k+1,k+2,k+3);
    }
    if (close && i%3===0) {
      beam([x*1.017,floor,z*1.017-.153],[x*.971,1.665,z*.971-.153],.042);
    }
  }
  sheet(points,uv,faces,T.Wattle,0xffdaa1);
  sheet([-.324,floor,.208, .324,floor,.208, .324,1.63,.208, -.324,1.63,.208],
    [0,0,1,0,1,1,0,1],[0,1,2,0,2,3],T.Char,dark);
  const spill=new THREE.ConeGeometry(.327,.168,close ? 8 : 4,1,true);
  spill.scale(1,1,.689).translate(0,floor+.084,.338);
  const grainUv=spill.getAttribute("uv");
  for(let i=0;i<grainUv.count;i++)grainUv.setY(i,.696+.291*grainUv.getY(i));
  add(spill,T.Grain,0xd4a264);
  frame.panel([-.107,.167,.957],[.107,.167,.957],[.132,.703,.503],[-.132,.703,.503],T.Grain,0xff5d05);
  frame.panel([-.18,.023,.997],[.18,.023,.997],[.179,.197,.956],[-.179,.197,.956],T.Wattle,0xebbf8d);
  for(const s of sides) {
    if(close) beam([s*.333,floor,.464],[s*.333,1.62,.465],.064);
    beam([s*.186,.013,.96],[s*.186,floor+.034,.569],.04,flax);
  }
  for(let i=1;i<=4;i++) {
    const u=i/5,y=.024+floor*u,z=.981-.389*u;
    rail([-.223,y,z],[.223,y,z],.042,flax);
  }
  if(close) {
    sack(-.497,.746,.174,.341);
    basket(.616,.019,.747,.173,.271);
    basket(.717,.019,-.331,.184,.303,false);
    beam([-.88,floor-.057,.617],[.88,floor-.057,.617],.048,flax);
  }
}

/** Two separately sown ridges of cereal. The folded stalks share a
 * single strip of quads per row, with loose, uneven blades catching
 * light over the top. No transparent cards or mesh per plant. */
function sheaves(frame: Joinery) {
  const {close,sheet}=frame;
  const width=close ? 5 : 3, count=close ? 11 : 6;
  for(let row=0;row<2;row++) {
    const x=-.728+.299*row;
    const points:number[]=[], uv:number[]=[], faces:number[]=[];
    const tips:number[]=[], tipsUv:number[]=[], tipsFaces:number[]=[], normals:number[]=[];
    for(let j=0;j<=count;j++) {
      const z=.758-1.51*j/count;
      const phase=row*1.761+j*2.46;
      const height=.507+.064*sin(phase);
      for(let lane=0;lane<width;lane++) {
        const s=2*lane/(width-1)-1;
        const edge=Math.abs(s)===1;
        const bend=.036*cos(phase*7.1)+.022+.03*sin(lane*4.13);
        const a=x+s*.134+(edge ? .017*sin(phase+lane) : bend);
        const h=edge ? .077 : height-.157*Math.abs(s)+.041*sin(lane*1.8+phase);
        points.push(a,h,z+.034*cos(lane*.63+phase));
        uv.push(.5-.5*cos(j*PI/3),edge ? 0 : Math.abs(s)>.1 ? .545 : .817);
        if(j && lane) {
          const k=(j-1)*width+lane-1;
          faces.push(k,k+1,k+width,k+1,k+width+1,k+width);
        }
      }
      if(!j)continue;
      const heads=close ? 4 : 2;
      for(let i=0;i<heads;i++) {
        const angle=i*1.3+j*5.97+row*2.12;
        // Attach the blade to the actual bent ridge so even the last
        // sheaf stays rooted when viewed from the end of the row.
        const ridge=3*(j*width+(width-1)/2);
        const along=(i+.487)/heads;
        const cx=points[ridge]!*(1-along)+points[ridge-width*3]!*along;
        const cz=points[ridge+2]!*(1-along)+points[ridge+2-width*3]!*along;
        const dx=.043*cos(angle), dz=.043*sin(angle);
        const h=.715+.077*sin(angle*3.72)+.061*cos(2.59*j);
        const k=tips.length/3;
        // Three narrow leaves rise to one bent head. Unlike back-to-back
        // triangles they retain a normal after the damage deformation.
        tips.push(cx+dx,.223,cz+dz,cx-dx,.234,cz-dz,
          cx+dz,.224,cz-dx,cx+.027+dz+.084*sin(angle*4),h,cz+dx);
        tipsUv.push(.07,.271,.58,.331,.77,.325,.34,.979);
        tipsFaces.push(k+1,k,k+3,k+2,k+1,k+3,k,k+2,k+3);
        for(let v=0;v<4;v++)normals.push(.47*cos(angle),.881,.47*sin(angle));
      }
    }
    for(const s of sides) {
      const start=s>0 ? 0 : count*width;
      for(let i=1;i<width-1;i++) {
        const k=start+i;
        if(s>0)faces.push(start,k+1,k);
        else faces.push(start,k,k+1);
      }
    }
    sheet(points,uv,faces,T.Wheat,row ? 0xf2bd5b : 0xe3bc71);
    sheet(tips,tipsUv,tipsFaces,T.Wheat,row ? 0xfcd37f : 0xffde92,false,normals);
  }
}

/** Mature seed heads along the sunny edge, young broad leaves opposite.
 * The furrow texture carries the low seedlings at the wider camera. */
function farm(frame: Joinery) {
  const {close,beam,rail,bind,panel,standard,sheet}=frame;
  const bed=.292;
  for(let i=close?0:2;i<6;i++) {
    const x=(i-2.5)*bed, h=.125+.014*cos(i*2.9);
    for(const s of sides) {
      const end=x+s*bed*.505;
      panel([end,.023,.841],[x,h,.821],[x,h,-.817],[end,.023,-.845],
        T.Furrow,i%2?0xfff7e2:0xf1ded1,s>0,s>0?1:0,0,-s*.5);
    }
    if(close && i>=2) {
      const points:number[]=[], uv:number[]=[], faces:number[]=[];
      for(let j=0;j<7;j++) {
        const a=x+.026*sin(i+j), z=.708-.233*j+.033*cos(3*i-j);
        const y=h+.063+.037*sin(i*3+j*5);
        const k=points.length/3;
        points.push(a,h-.014,z+.032, a+.079,y,z-.026, a,h-.009,z-.042, a-.086,y+.023,z-.021);
        uv.push(.28,.12,.48,.37,.31,.16,.38,.31);
        faces.push(k,k+1,k+2,k,k+2,k+3);
      }
      sheet(points,uv,faces,T.Wheat,0xcfe0a1);
    }
  }
  sheaves(frame);
  for(const s of sides) {
    const x=s*.914;
    for(const z of [-.899,.899]) {
      if(!close && s>0 && z>0)continue;
      const h=.472+.04*sin(4*x-z);
      beam([x,0,z],[x+.016*s,h,z],.057,flax,T.Timber,.054,true);
      if(close) bind([x+.013*s,.287,z],[x+.013*s,.362,z],.066);
    }
    if(close) {
      beam([x,0,-.026],[x,.374,.021],.032,flax,T.Timber,.029,true);
    }
    beam([s*.283,0,.899],[s*.283,.388,.897],.043,bark,T.Timber,.039,true);
    for(const h of close ? [.115,.222,.336] : [.302]) {
      rail([x,h,-.899],[x,h+.021,.899],.044,flax);
      rail([s*.283,h,.897],[x,h+.021,.899],.044,flax);
      if(s===1)rail([-x,h,-.899],[x,h,-.899],.042,flax);
    }
  }
  standard(.883,.637,.915,.212,.324,true);
  // A tiny rain hat above an old hide, tied to the existing corner stake.
  beam([-.901,.281,-.899],[-.891,.968,-.878],.042,flax);
  beam([-.891,.831,-.878],[-.891,1.006,-.878],.096,0xcdab69,T.Wattle,.079,true,5);
  beam([-.891,.989,-.878],[-.891,1.108,-.878],.187,0xffdb94,T.Thatch,.024,false,5);
  panel([-.993,.491,-.848],[-.617,.519,-.844],[-.561,.827,-.812],[-1.056,.833,-.827],T.Cloth,0xefbc82);
  frame.parts[frame.parts.length-1]!.hanging="pinned";
}

function sanctuary(frame: Joinery) {
  const {close,beam,bind,rock,standard,add,panel,sheet,basket}=frame;
  const z=-.312, r=1.062, eave=1.169, peak=2.259;
  const sidesCount=close ? 24 : 12;
  const around=(a:number,radius:number,y:number):Point=>[radius*sin(a),y,z+radius*cos(a)];
  const opening=.396;
  // Outward-leaning staves form a continuous shell except at the door.
  for(let i=0;i<(close?12:7);i++) {
    const count=close ? 12 : 7, step=(2*PI-2*opening)/count;
    const a=opening+i*step;
    panel(around(a,r,.023),around(a+step,r,.023),around(a+step,r*.833,eave+.1),around(a,r*.833,eave+.1),
      T.Planks,i%2===0?0xbda891:0xa88769,false,i%3*.29,0,.33);
    if(close || i%2===0) {
      const foot=around(a,r*1.025,.033), brow=around(a,r*.866,eave+.067);
      beam(foot,brow,.068,0xe3bd91,T.Timber,.047);
      if(close) {
        const a0=around(a,r*1.057,.063);
        rock(a0[0],a0[1],a0[2],.134,i);
        bind(around(a,r*.902,.922),around(a,r*.893,.998),.073);
        beam(around(a,r*.99,.391),around(a+step,r*.99,.391),.025,0xc6a580);
      }
    }
  }

  // Three scuffed overlapping courses taper into a bound smoke opening.
  const levels=3;
  for(let layer=0;layer<levels;layer++) {
    const lo=layer/levels, hi=(layer+1)/levels;
    const points:number[]=[], texels:number[]=[], faces:number[]=[];
    for(let i=0;i<=sidesCount;i++) {
      const a=2*PI*i/sidesCount;
      const wave=.038*sin(5*a)+.021*cos(7*a+layer);
      const wide=1.318-1.117*lo+.093*(1-lo)+wave;
      const hem=eave+(peak-eave)*lo-.062+wave;
      const next=1.304-1.112*hi;
      const rim=around(a,wide,hem);
      const top=around(a,next,eave+(peak-eave)*hi+.019);
      const u=.5-.5*cos(i*PI/(sidesCount/4));
      points.push(...rim,...top);
      texels.push(u,0,u,1);
      if(i) {
        const k=2*i-2;
        faces.push(k,k+2,k+1,k+1,k+2,k+3);
      }
    }
    sheet(points,texels,faces,T.Thatch,layer===0 ? 0xd9be93 : 0xf1ddbc);
  }
  beam([0,peak-.063,z],[0,peak+.096,z],.267,0xc6a16f,T.Rope,.223,false,close ? 11 : 7);
  add(new THREE.CircleGeometry(.211,close?10:6).rotateX(-PI/2).translate(0,peak+.093,z),T.Char,0x362719);
  if(close) for(let i=0;i<7;i++) {
    const a=2*PI*i/7;
    beam(around(a,.267,peak+.022),around(a,.197,peak+.109),.032,flax,T.Timber,.033,true);
  }

  const front=z+1.081;
  panel([-.426,.018,front-.302],[.426,.018,front-.302],[.426,1.23,front-.302],
    [-.426,1.23,front-.302],T.Char,0x261909);
  for(const s of sides) {
    const x=s*.394;
    beam([x,.031,front],[x*.886,.821,front+.065],.075,0xe6bb89);
    beam([x*.886,.821,front+.065],[0,1.173,front+.103],.076,0xe6bb89);
    if(close) {
      bind([x*.937,.61,front+.049],[x*.918,.697,front+.054],.086);
      const p=around(s*1.07,r*1.032,.086);
      rock(p[0],p[1],p[2],.168,s+4);
    }
    standard(s*.704,1.11,.611,.352,.642);
  }
  // Lift the carved frontlet clear of the straw and silhouette two
  // unequal tines against the eave. The pale nose frames the dark door.
  const prow=front+.348, bone=0xffefcb;
  beam([0,1.164,front+.072],[0,1.148,prow+.009],.089,bark,T.Timber,.083);
  for(const s of sides) {
    const fork:Point=[s*.299,1.281,prow+.043];
    const elbow:Point=[s*.429,1.419,prow+.036];
    beam([s*.065,1.212,prow],fork,.051,bone,T.Daub,.038);
    beam(fork,elbow,.038,bone,T.Daub,.024);
    beam(elbow,[s*.418,1.648+.034*s,prow+.016],.024,bone,T.Daub,.004);
    if(close) {
      beam([s*.163,1.237,prow+.016],[s*.147,1.403,prow+.083],.031,bone,T.Daub,.006);
      beam(elbow,[s*.542,1.485-.026*s,prow+.053],.021,bone,T.Daub,.005);
    }
  }
  beam([0,.953,prow+.104],[0,1.231,prow],.045,bone,T.Daub,.144,true,close?7:5);
  if (close) for(const s of sides) {
    add(new THREE.OctahedronGeometry(.037).translate(s*.081,1.144,prow+.105),T.Char,dark);
  }

  // Small, naturally split stones are taller next to the threshold,
  // with worn shoulders leaning away from the fire.
  const pit=1.186;
  for(const s of sides) {
    const x=s*.604;
    const stone=new THREE.CylinderGeometry(.124,.217,.71+.11*s,close?5:4,1,true);
    stone.scale(.854,1,.87).rotateZ(-s*.138).rotateY(s*.176);
    add(stone.translate(x,.313,pit-.058),T.Stone,0xf3dfbf);
    const crown=new THREE.ConeGeometry(.126,.15,close?5:4,1,true).scale(1,1.2,.89);
    add(crown.translate(x+.047*s,.742+.053*s,pit-.062),T.Stone,0xd2c3ac);
    panel([x-.092,.242,pit+.134],[x+.092,.242,pit+.134],
      [x+.095,.572,pit+.111],[x-.095,.572,pit+.111],T.PlasterBand,0xff1a09);
  }
  beam([0,.026,pit],[0,.14,pit],.333,dark,T.Stone,.315,false,close ? 9 : 5);
  add(new THREE.CircleGeometry(.318,close?9:5).rotateX(-PI*.5).translate(0,.141,pit),T.Char);
  for(const s of sides) {
    beam([-s*.211,.164,pit-.116],[s*.207,.197,pit+.117],.051,dark,T.Char,.043);
    // Narrow ember seams stay nestled between the crossed logs. Open
    // flame and smoke are managed by the shared effect layer.
    if(close)add(new THREE.OctahedronGeometry(.055).scale(1.42,.61,.67)
      .translate(s*.083,.201,pit+.017),T.Fire);
  }
  if(close) {
    for(let i=0;i<8;i++) {
      const a=PI*.25*i;
      rock(.334*sin(a),.09,pit+.333*cos(a),.141,i);
    }
    basket(-.952,.018,.559,.18,.351);
    standard(-1.236,1.284,.755,.388,.581,true);
    // A rawhide drying frame against the back of the shrine.
    for(const s of sides) {
      beam([s*.53,0,-1.506],[s*.51,.862,-1.353],.047,bark,T.Timber,.04,true);
    }
    beam([-.554,.777,-1.37],[.554,.777,-1.37],.047,flax);
    beam([-.554,.168,-1.481],[.554,.168,-1.481],.046,flax);
    sheet([-.463,.174,-1.509, .011,.213,-1.535, .455,.167,-1.513,
           -.394,.49,-1.483, .395,.489,-1.482, -.454,.752,-1.391,
           .082,.684,-1.445, .447,.745,-1.391],
      [0,0,.5,.09,1,0, .1,.5,.9,.5, 0,1,.5,.89,1,1],
      [0,3,1,1,3,4,1,4,2,3,5,6,3,6,4,4,6,7],T.StretchedHide,0xdab681);
  }
}

function warCamp(frame: Joinery) {
  const {close,beam,bind,add,standard,sheet,rail}=frame;
  const {front,peak,span}=shelter(frame,0,-.421,2.717,1.889,1.389,.837,"boards");
  standard(0,peak-.268,front+.083,.514,.798);
  // Hide striker hanging below a small, flared muster bell.
  beam([-.856,.963,front+.134],[-.856,1.449,front+.134],.264,0xfbb426,T.Stone,.092,false,close?8:5);
  frame.parts[frame.parts.length-1]!.hanging="free";
  beam([-.856,.891,front+.134],[-.856,1.006,front+.134],.068,bark,T.Timber,.041,true);
  frame.parts[frame.parts.length-1]!.hanging="free";
  for(const s of sides) {
    const x=s*span;
    rail([x,.299,-1.11],[x,.299,front],.055);
    rail([x,.703,-1.11],[x,.703,front],.055);
    if(close) {
      beam([x,.02,-.22],[x,.833,-.22],.067,bark,T.Timber,.069,true);
      bind([x,.677,-.22],[x,.756,-.22],.072);
      // A hide stretched between two rails below the open side.
      const h=x+s*.107;
      const corners=[h,.263,.297, h,.358,-.278, h,.236,-.931,
        h,.498,.189, h,.547,-.797, h,.763,.278, h,.69,-.27, h,.744,-.94];
      const faces=[0,1,3,1,4,3,1,2,4,3,6,5,3,4,6,4,7,6];
      sheet(corners,[0,0,.5,.11,1,0,.1,.47,.92,.56,0,1,.5,.87,1,1],
        s>0?faces:faces.reverse(),T.StretchedHide,0xc9956e);
      for(const z of [.27,-.92]) {
        beam([x,.018,z],[x,.863,z],.061,bark,T.Timber,.047,true);
        bind([x,.631,z],[x,.717,z],.064);
      }
    }
  }
  // Two club drills with stitched, hide-wrapped posts on splayed tripods.
  for(const x of [.245,.954]) {
    const z=x<.51 ? 1.22 : .667;
    for(const s of sides)beam([x+s*.187,.023,z+.141],[x,.693,z],.041);
    if(close) {
      beam([x,.034,z-.232],[x,.705,z],.043);
      beam([x,.278,z],[x,1.19,z],.046,flax,T.Timber,.043,true);
    }
    beam([x,.508,z],[x,1.083,z],.142,0xd89b61,T.StretchedHide,.161,true,close?8:5);
    if(close) for(const h of [.602,1.013]) {
      const radius=h>.9 ? .168 : .152;
      beam([x,h-.049,z],[x,h,z],radius,bark,T.Rope,radius,false,8);
    }
  }
  // A rack of stone clubs leans into the left corner of the yard.
  for(const s of sides) {
    const x=-.824+s*.408;
    beam([x,.022,1.231],[x,.742,1.009],.052);
    if(close)beam([x,.016,.773],[x,.742,1.009],.048);
  }
  rail([-1.283,.689,1.013],[-.381,.689,1.013],.049);
  const count=close?5:3;
  for(let i=0;i<count;i++) {
    const x=-1.147+.667*i/(count-1);
    const lean=.049*cos(i*2.6), y=.931+.066*sin(i*1.72);
    beam([x,.061,1.278],[x+lean,y-.034,1.044],.04,flax,T.Timber,.062);
    const g=new THREE.OctahedronGeometry(.111).scale(.791,1.35,.84);
    add(g.rotateX(-.237).translate(x+lean,y,1.039),T.Stone,0xe9c58a);
  }
  if(close) {
    pile(frame,-.286,-.663,.674,.096,3);
    frame.basket(.718,.025,-.225,.219,.488,false);
    frame.basket(.684,.025,-.813,.215,.419,true);
  }
}

/** Wicker rings are painted into one wound-straw face. Lean each
 * practice butt back against its trestle, angled toward the yard. */
function target(frame: Joinery, x:number, z:number, tilt:number) {
  const {close,beam,sheet}=frame;
  const y=.765, r=.404, count=close ? 12 : 8;
  const start=frame.parts.length;
  const points:number[]=[], uv:number[]=[], faces:number[]=[];
  for(let i=0;i<count;i++) {
    const a=2*PI*i/count, u=cos(a), v=sin(a);
    points.push(r*u,r*v,.058);
    uv.push(.5+.5*u,.5+.5*v);
    if(i>1)faces.push(0,i-1,i);
  }
  sheet(points,uv,faces,T.Target,0xffffff);
  if(close)beam([0,0,-.056],[0,0,.057],r,0xe4ae75,T.Rope,r,false,count);
  const back=close ? points.map((n,i)=>i%3===2?-.056:n) : points;
  sheet(back,uv,faces.slice().reverse(),T.Wattle,bark);
  for(let i=start;i<frame.parts.length;i++) {
    frame.parts[i]!.geometry.rotateX(-.285).rotateY(tilt).translate(x,y,z);
    frame.parts[i]!.hanging="free";
  }
  for(const k of sides)beam([x+k*.269,.011,z+.192],[x,.786,z-.065],.053,flax);
  beam([x,.012,z-.275],[x,.792,z-.064],.045);
  if(close) {
    frame.rail([x-.222,.387,z+.093],[x+.222,.387,z+.072],.046);
    frame.bind([x-.035,.744,z-.081],[x+.027,.744,z-.069],.068);
  }
}

/** Keep a real timber rim even at the combat distance. */
function wheel(frame: Joinery, x:number, y:number, z:number, r:number) {
  const {close,beam,add}=frame;
  const n=close ? 12 : 8;
  const hoop=new THREE.RingGeometry(r*.838,r,n).translate(x,y,z+.045);
  add(hoop,T.Timber,flax);
  beam([x,y,z-.046],[x,y,z+.044],r,0xe8c999,T.Timber,r,false,n);
  if(close){
    add(new THREE.RingGeometry(r*.838,r,n).rotateY(PI).translate(x,y,z-.046),T.Timber,bark);
    const inside=new THREE.CylinderGeometry(r*.838,r*.838,.091,n,1,true).scale(1,-1,1);
    inside.computeVertexNormals();
    add(inside.rotateX(PI/2).translate(x,y,z),T.Timber,dark);
  }
  for(let i=0;i<(close?5:3);i++) {
    const a=i*PI/(close?5:3)+.141;
    const dx=.919*r*cos(a), dy=.919*r*sin(a);
    beam([x-dx,y-dy,z],[x+dx,y+dy,z],.036,flax,T.Timber,.029,false,close ? 4 : 3);
  }
  beam([x,y,z-.091],[x,y,z+.13],r*.226,bark,T.Timber,r*.172,true,close ? 7 : 4);
}

function slingRange(frame: Joinery) {
  const {close,standard,beam,rail,rock,basket,panel}=frame;
  const canopy=shelter(frame,0,0,1.173,2.54,1.263,.496,"lean-to");
  for(const part of frame.parts)part.geometry.rotateY(-PI*.5).translate(0,0,-.887);
  const rear=-.887-canopy.span, front=-.887+canopy.span;
  const a=canopy.front;
  for(const side of sides) {
    panel([-a,.081,rear],[a,.081,rear],[a,1.174,rear],[-a,1.174,rear],T.Planks,side>0?dark:bark,side<0);
    if(close)beam([side*a,.017,rear+.633],[side*a,1.171,rear],.063);
  }
  standard(-1.218,1.482,.314,.419,.667,true);
  if(close) for(const s of sides) {
    standard(s*.837,1.193,front+.105,.209,.581);
    rail([s*1.241,.336,front],[s*1.241,.327,1.086],.035);
    beam([s*1.241,0,1.086],[s*1.241,.457,1.086],.047,bark,T.Timber,.04,true);
  }
  target(frame,.012,.301,.291);
  target(frame,.918,.861,.11);
  // Splayed slings with leather pockets on a rail under the awning.
  // Keep the V silhouettes at combat zoom as two narrow strips each.
  rail([-.991,.853,-.139],[-.144,.844,-.141],.046);
  for(let i=0;i<3;i++){
    const x=-.876+i*.257;
    if(close){
      beam([x,.849,-.107],[x+.072,.391,-.126],.026,flax,T.Rope);
      beam([x+.072,.391,-.126],[x+.166,.849,-.107],.026,flax,T.Rope);
    }else{
      panel([x+.051,.391,-.126],[x+.094,.391,-.126],[x+.026,.849,-.107],[x-.027,.849,-.107],T.Rope,flax);
      panel([x+.051,.391,-.126],[x+.094,.391,-.126],[x+.194,.849,-.107],[x+.142,.849,-.107],T.Rope,flax);
    }
    panel([x+.031,.341,-.093],[x+.117,.341,-.093],[x+.159,.487,-.087],[x-.009,.487,-.087],T.Hide,0xf0af6b);
  }
  if(!close) {
    rock(-.761,.143,.721,.269,3);
    rock(-.516,.111,.852,.183,4);
  }
  if(close) {
    basket(-.698,.021,-.273,.236,.264,false);
    for(let i=0;i<6;i++) {
      const a=2*PI*i/6;
      rock(-.698+.159*sin(a),.26,-.273+.159*cos(a),.092,i);
      rock(-.827+.26*sin(a),.088,.883+.235*cos(a),.138,i);
    }
    rock(-.698,.302,-.273,.118,5);
    rock(-.811,.202,.892,.214,6);
    rock(-.982,.115,.899,.164,7);
  }
}

function cartwright(frame: Joinery) {
  const {close,beam,rail,standard,add,bind}=frame;
  const {front,span}=shelter(frame,0,-.417,2.669,1.942,1.486,.587,"log-shed");
  standard(-span,1.364,front+.105,.413,.693);
  rail([-.964,1.589,front+.086],[.569,1.594,front+.082],.086);
  beam([-.411,.742,front+.145],[-.411,1.59,front+.145],.037,flax,T.Rope);
  beam([-.411,.853,front+.076],[-.411,.853,front+.268],.138,flax,T.Timber,.127,true,close?7:4);
  frame.parts[frame.parts.length-1]!.hanging="free";
  // A spoked wheel on the near side of the frame, with a spare hub and
  // split boards on the lashing bench. Keep the right aisle open.
  const wheelStart=frame.parts.length;
  wheel(frame,0,0,0,.506);
  for(let i=wheelStart;i<frame.parts.length;i++) {
    frame.parts[i]!.geometry.rotateX(-.202).rotateY(.201).translate(.856,.497,.871);
  }
  for(const s of sides) {
    const x=-.367+s*.419;
    beam([x,0,1.098],[x,.481,.918],.046);
    if(close) {
      beam([x,0,.599],[x,.481,.837],.05);
      bind([x,.368,.941],[x,.451,.915],.061);
    }
  }
  if(close) add(box(1.143,.106,.422,-.367,.505,.877),T.Planks,0xe3c19c);
  else {
    frame.panel([-.939,.554,1.087],[.207,.554,1.087],[.207,.554,.66],[-.939,.554,.66],T.Planks,flax);
    frame.panel([-.939,.459,1.087],[.207,.459,1.087],[.207,.554,1.087],[-.939,.554,1.087],T.Timber,bark);
    // A stack of dressed planks fills the gap behind the wheel.
    frame.panel([-.22,.039,-.069],[.935,.039,-.069],[.935,.671,-.069],
      [-.22,.671,-.069],T.Planks,bark);
    frame.panel([-.22,.671,-.069],[.935,.671,-.069],[.935,.054,-.962],
      [-.22,.054,-.962],T.Planks,0xddb78e);
    for(const x of [-.22,.935]) {
      frame.sheet([x,.039,-.07, x,.054,-.963, x,.671,-.07],
        [0,0,1,0,0,1],x>0?[0,1,2]:[0,2,1],T.Timber,dark);
    }
  }
  if(close) {
    pile(frame,.403,-.52,.568,.154,4);
    for(let i=0;i<3;i++) {
      const z=.731+.128*i;
      beam([-.739,.613,z],[-.185,.612,z+.018],.043,flax,T.Timber,.042,true);
    }
    for(const s of sides) {
      rail([s*span,.481,-1.13],[s*span,.481,front],.041);
      beam([s*span,.081,-1.12],[s*span,.736,.019],.042);
    }
    beam([-1.11,.015,.994],[-1.11,.365,.994],.183,bark,T.Timber,.161,true,8);
    // Ember pit for bending wheel rims.
    beam([-.814,.039,-.412],[-.814,.324,-.412],.261,bark,T.Stone,.237,false,8);
    add(new THREE.CircleGeometry(.237,8).rotateX(-PI*.5).translate(-.814,.325,-.412),T.Char);
    for(const s of sides)add(new THREE.OctahedronGeometry(.057)
      .scale(1.67,.67,.624).translate(-.814+s*.044,.333,-.412+s*.046),T.Fire);
  }
}

export function workshop(id: string, detail: Age1Detail): Age1Part[] | undefined {
  const frame=joinery(detail);
  switch(id) {
    case "supply_outpost": store(frame); break;
    case "granary_silo": granary(frame); break;
    case "timber_yard": timber(frame); break;
    case "farm_plot": farm(frame); break;
    case "sanctuary": sanctuary(frame); break;
    case "war_camp": warCamp(frame); break;
    case "sling_grounds": slingRange(frame); break;
    case "cartwright_pit": cartwright(frame); break;
    default: return undefined;
  }
  return frame.parts;
}
