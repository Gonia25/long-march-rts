import { BREATHE, Form, OPEN, SIDES, TOP, tint, type Point } from "./form";
import { Surface } from "./surfaces";
import type { Cut } from "./anatomy";
import type { Look } from "./wardrobe";

/** Exposed planes from scorpion-face.mjs, distance(). Measurements in
 * millimetres from the centre of the exposed jaw. Unlike the Hearth
 * court bake these move together on March's yaw hinge. The hair, ear,
 * neck, brow, chin and beard fit the same individualised profile. */
const field:readonly Point[][]=[
      [[0,4,111],[19,6,109],[31,8,105],[48,16,94],[70,33,72],[85,62,20],[59,18,-57],[0,9,-81]],
      [[0,38,113],[18,39,109],[31,40,101],[49,43,92],[71,49,71],[85,68,21],[62,42,-72],[0,37,-100]],
      [[0,51,142],[19,52,119],[31,55,104],[50,59,101],[71,61,75],[86,75,21],[63,62,-76],[0,64,-111]],
      [[0,80,122],[18,80,96],[32,80,89],[52,82,88],[72,84,65],[86,87,20],[65,87,-79],[0,87,-112]],
      [[0,103,116],[18,103,115],[32,103,113],[52,105,101],[72,105,72],[88,105,20],[65,105,-78],[0,105,-110]],
      [[0,137,104],[18,137,103],[32,137,100],[52,137,91],[72,137,68],[88,137,17],[65,137,-73],[0,137,-109]],
    ];

// Mouth and lower jaw for a clean-shaven variant of the same skull.
const lips:Point[]=[[0,19,117],[19,18,111],[31,20,104],[48,26,93],
  [69,42,71],[84,66,20],[61,31,-69],[0,27,-96]];
const chin:Point[]=[[0,-11,99],[19,-8,95],[32,-6,91],[48,-1,81],
  [65,12,58],[73,29,16],[57,10,-54],[0,3,-73]];
const ridge:Point[]=[[0,45,126],[18,46,119],[31,47,105],[48,51,99],
  [71,55,74],[85,72,21],[63,52,-74],[0,48,-107]];
const planes=[chin,field[0]!,lips,field[1]!,ridge,field[2]!,field[3]!,field[4]!,field[5]!];

// Relative ratios of mandible, cheek, brow height, nose, eye spacing,
// exposed hairline and resting inclination. These describe fictional
// characters, with no likeness textures or image planes.
type Measure=[jaw:number,cheek:number,height:number,tip:number,eyes:number,line:number,pitch:number];
const faces:Record<number,Measure>={
  2: [1.04,1.02,1.06,.93,1.02,.41,-.037],
  3: [1.08,.99,.96,1.13,.97,.13,.033],
  4: [.87,.98,1.01,.94,1.03,.63,-.101],
  5: [.98,.96,1.09,1.18,.97,.87,.076],
  6: [1.05,1.02,.98,.97,1.02,.27,-.03],
  7: [1.04,1.02,1.03,1.12,.98,.33,.044],
  8: [1.06,1.04,.94,1.01,1.01,.19,.021],
  9: [.98,.99,.96,1,.95,.21,.136],
  10:[1.05,.97,1.02,1.01,.97,.72,-.026],
  11:[1.11,1.02,1.03,.95,1.02,.69,.011],
  12:[1.13,1.04,.93,1.04,1.03,.82,.024],
  13:[.8,.977,1.005,.891,1.055,.28,-.021],
  14:[1.01,1.035,.929,.965,1.055,.45,.042],
  15:[.912,.987,1.073,.916,1.076,.19,-.047],
  16:[.823,.943,1.015,.903,.995,.12,-.102],
  17:[1.142,1.064,1.044,1.096,.975,.73,.119],
  18:[.804,.997,.955,.908,1.049,.14,-.061],
};
const dark=0x281c19;
export function portrait(f:Form,l:Look,c:Cut,z:number):void {
  const p=l.period;
  const [jaw,cheek,height,tip,eyes,line,pitch]=faces[p]!;
  const project=(x:number,y:number,depth:number):Point=>{
    const eye=Math.exp(-Math.pow((y-82)/22,2)-Math.pow((Math.abs(x)-37)/32,2));
    const front=Math.max(0,(depth-95)/45);
    const bridge=front*front*(tip-1)*61;
    const chin=Math.max(0,Math.min(1,(56-y)*.017));
    const a=cheek+(jaw-cheek)*chin+(eyes-1)*eye;
    const b=depth+bridge+(cheek-1)*24*eye;
    return [x*a*.001506,
      1.303+((y-77)*height+77+pitch*(b-62))*.001504,
      z+(b-pitch*(y-64))*.001523];
  };
  // Draw the radial shell once. A narrowing first row closes the
  // submandibular plane into a throat behind the chin.
  const n=14;
  for(let i=0;i<n;i++){
    const t=i*2*Math.PI/n;
    f.vertex(Math.sin(t)*.083*c.neck,1.171+.043*Math.cos(t),
      z-.027+.079*c.neck*Math.cos(t),tint(c.skin,.846),.9,BREATHE,
      .5+Math.sin(t)*.444,.054,Surface.Face);
  }
  for(let j=0;j<planes.length;j++) {
    const row=planes[j]!;
    const current=f.mark;
    for(let i=0;i<n;i++) {
      const s=i>7?-1:1;
      const k=i>7?n-i:i;
      const [x,y,d]=row[k]!;
      const hair=k>5 || k===5 && y>69+line*18;
      const cheekbone=k===3 || k===4;
      const mouth=j===2 && k<2;
      const tone=hair?c.hair:mouth?tint(c.skin,.902):c.skin;
      const bright=hair?.686+.195*j/8:j===0?.731:j===6 && k>0 && k<4?.882:
        cheekbone && j===5?1.092:k===4?.977:k===5?.828:j<3?.991:1.027;
      const u=k>=5?.5+s*.483:.5+x*s/178;
      f.vertex(...project(x*s,y,d),tone,bright,BREATHE,u,hair?.028:(y+16)/151,
        Surface.Face,hair?0:1);
      const a=current+i,b=current+(i+1)%n;
      f.patch([a-n,b-n,a,b-n,b,a]);
    }
  }
  const row=f.mark-n;
  const crown=f.vertex(0,1.568,z-.027,tint(c.hair,1.29),1,BREATHE,.5,.03,Surface.Face,0);
  for(let i=0;i<n;i++)f.triangle(row+i,row+(i+1)%n,crown);

  f.surface=Surface.Grain;
  for(const s of SIDES){
    // The ear lobe and antihelix share a rim with a shaded concha.
    const ear=(a:number,b:number,h:number)=>project(s*a,b,h);
    const rim:Point[]=[ear(81,41,14),ear(94,46,13),ear(103,77,-7),
      ear(96,91,-15),ear(81,89,14),ear(82,65,28)];
    const middle=f.vertex(...ear(92,66,8),tint(c.skin,.649),1,BREATHE,.5,.5,Surface.Grain,1);
    for(let k=0;k<rim.length;k++) {
      const v=f.vertex(...rim[k]!,c.skin,k===2?1.161:.992,BREATHE,k%2,k/5,Surface.Grain,1);
      const next=k===5?middle+1:v+1;
      f.triangle(middle,s>0?v:next,s>0?next:v);
    }
    if(p===2 || p===3 || p===16 || p===18){
      f.shaft(ear(88,35,15),ear(89,48,16),.011,l.trim,.012,l.metal,5,TOP);
    }
    // The orbital floor in field[3] is recessed. Keep the inner
    // canthus, a small dark iris and a narrow upper lid on that plane.
    const a=ear(18,80,99),b=ear(34,76,98),d=ear(51,84,93),e=ear(34,85,101);
    const sclera=c.soft?0xd6b999:0xbd9b7c;
    f.panel([a,b,d,e],sclera,s<0);
    const iris=p===4?0x466974:p===17?0x354441:p===16?0x516845:dark;
    f.panel([ear(27,81,104),ear(34,76,103),ear(41,82,103),ear(32,86,106)],iris,s<0);
    f.panel([a,e,d,ear(33,88,105)],dark,s<0);
    // A defined brow maps around the outer turn of the cheekbone.
    const level=c.soft?3:p===3 || p===9 || p===17?-3:0;
    f.panel([ear(9,96+level,116),ear(38,97,116),ear(63,97-level,93),
      ear(41,103-level,114),ear(15,101+level,119)],c.hair,s<0);
    f.panel([ear(4,42,127),ear(21,44,119),ear(14,48,132)],tint(c.skin,.436),s<0);
  }
  // A lower lip catches light, with a fine crease above it.
  const lip=c.soft?0x994f44:tint(c.skin,.687);
  f.ribbon([[project(23,18,112),project(23,20,112),lip,lip],
    [project(0,15,119),project(0,21,119),tint(lip,1.367),lip],
    [project(-23,18,112),project(-23,20,112),lip,lip]],false);
  if(!c.royal)return;
  locks(f,l,c,z,line);
}

function locks(f:Form,l:Look,c:Cut,z:number,line:number):void {
  const p=l.period;
  f.surface=Surface.Pelt;
  const tone=c.hair, soft=c.soft;
  // Scalloped nape, with an asymmetric part for visible locks. This
  // also closes the hairline behind the hard rim of a helmet.
  const free=p>=13 || p===4 || p===5 || p===8;
  f.loft("y",[
    [0,free?1.269:1.314,z-.104,.088,.064,tint(tone,.664)],
    [0,1.384,z-.101,.128,.075,tone],
    [0,1.508,z-.079,.14,.109,tint(tone,1.277)],
    [0,1.552,z-.014,.097,.091,tint(tone,1.103)],
  ],8,OPEN);
  if(free)for(const s of SIDES){
    const n=soft?4:3;
    for(let i=0;i<n;i++){
      const t=i/(n-1);
      const front=z+.079-t*.151;
      const length=soft?.123:.093;
      const variation=(s>0?.013:0)+i%2*.015;
      const ink=tint(tone,.901+.208*Math.sin(5*t));
      const cut=1.424-length*.721*t+variation;
      f.bend([[[s*(.103+t*.013),1.55,z+.018-t*.077],.029,ink],
        [[s*.129,1.482,front],.022,tint(ink,1.281)],
        [[s*(.129-.019*t),cut+.035*line,front-.024],.002,ink]],4,OPEN);
    }
  }
}
