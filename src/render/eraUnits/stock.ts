import { Form, OPEN, SIDES, TOP, dye, tint, type Motion, type Point } from "./form";
import { Surface } from "./surfaces";
import type { Look } from "./wardrobe";

export const CANTER:Motion=[0,.065,0];
const BRIDLE=0x623821;

// A section bends with the path of the neck. The upper edge can trail
// the breast by almost a third of a metre. Continue the same hide from
// the croup to the crest, and another from the poll to the velvet nose.
type Section=[y:number,z:number,width:number,height:number,offset:number,ink:number];
function sweep(f:Form,n:number,rows:Section[],lid=false) {
  let previous=0;
  for(let j=0;j<rows.length;j++) {
    const [y,z,w,h,offset,ink]=rows[j]!;
    const mark=f.mark;
    if(w===0)f.vertex(0,y,z,ink,.811);
    else for(let i=0;i<n;i++) {
      const t=(i/n+.25)*2*Math.PI;
      const x=Math.cos(t),up=Math.sin(t);
      const flank=w*x*(1-.137*up);
      f.vertex(flank,y+h*up,z+offset*up,ink,1+.189*up+.041*x,
        f.pose,.5+.473*x,.02+.96*j/(rows.length-1));
      if(!j)continue;
      const k=(i+1)%n;
      if(mark-previous===1)f.triangle(previous,mark+k,mark+i);
      else f.patch([previous+i,previous+k,mark+i, previous+k,mark+k,mark+i]);
    }
    previous=mark;
  }
  if(lid)for(let i=1;i<n-1;i++)f.triangle(previous,previous+i,previous+i+1);
}

// Both gallop diagonals keep their original stride and ground-clearance
// envelopes. Hocks fold behind the thigh and front knees break forwards.
function hoof(f:Form,side:number,end:number,skin:number,stocking:number,wrapped:boolean):void {
  const direction=side*end;
  const step:Motion=[direction*.283,.134,0],joint:Motion=[direction*.147,.079,0];
  const n=f.inspection?7:3;
  const front=end>0,root=f.mark;
  const z=(front?.445:-.516)+direction*(front?.097:.137);
  const row=(x:number,y:number,z:number,w:number,d:number,ink:number,pose:Motion)=>{
    const ring=f.mark;
    for(let i=0;i<n;i++){
      const t=i*Math.PI*2/n-(f.inspection?Math.PI/6:.723);
      const a=Math.cos(t),b=-Math.sin(t);
      f.vertex(side*x+w*a,y,z+d*b,ink,.955+.071*a*side+.073*b,pose,.5+.486*a,Math.min(1,y*1.21));
      if(ring===root)continue;
      const p=ring+i,k=ring+(i+1)%n;
      f.patch([p-n,k-n,p,k-n,k,p]);
    }
  };
  f.surface=Surface.Pelt;
  row(.161,-.024,z+.038,.081,.104,0x281f1b,step);
  row(.154,.094,z-.012,.052,.063,0x392922,step);
  if(f.inspection){
    row(.155,.136,z-.024,.049,.061,stocking,step);
    row(.151,.197,z-.013,.038,.043,tint(stocking,1.277),step);
  }
  if(wrapped)row(.149,.246,z-.008,.061,.066,0xedd4a3,joint);
  row(.148,front?.366:.397,(front?.466:-.577)+direction*.069,.071,.088,stocking,joint);
  if(wrapped)row(.156,.412,.456+direction*.057,.071,.081,tint(skin,.934),joint);
  if(f.inspection){
    row(.156,.49,(front?.421:-.5)+direction*.031,.071,.083,skin,joint);
    row(.155,.61,(front?.327:-.35)+direction*.023,.093,front?.12:.154,skin,CANTER);
  }
  row(.138,.814,front?.347:-.424,.149,.212,skin,CANTER);
}

function face(f:Form,l:Look,skin:number,mane:number,grey:boolean):void {
  const portrait=f.inspection;
  const rein=l.id==="cataphract"?0x8d391d:l.id==="hero_a8"?0x2e2422:BRIDLE;
  const nose=grey?0x5b524e:0x302321;
  const skull:Section[]=[[1.339,.552,.118,.121,.077,skin]];
  if(portrait)skull.push([1.324,.66,.146,.176,.069,tint(skin,.993)]);
  skull.push([1.307,.758,.142,.16,.081,tint(skin,1.183)]);
  if(portrait)skull.push([1.244,.847,.111,.114,.085,tint(skin,1.07)],
    [1.149,.943,.085,.087,.058,tint(skin,.86)],
    [1.097,1.031,.091,.084,.062,tint(skin,.713)]);
  skull.push([1.054,1.081,.088,.077,.029,nose]);
  f.surface=Surface.Pelt;
  const start=f.mark;
  sweep(f,portrait?11:5,skull,true);
  for(const s of SIDES) {
    const ear:Point=[s*.079,1.418,.658];
    const tip:Point=[s*.114,1.579,.647];
    f.surface=Surface.Pelt;
    f.shaft(ear,tip,.053,mane,0,tint(mane,.812),portrait?6:3,OPEN);
    f.surface=Surface.Grain;
    f.panel([[s*.142,1.309,.809],[s*.123,1.339,.854],[s*.152,1.342,.778]],
      0x180f0c,s>0);
    if(portrait) {
      // Fine cheek strap and a pale raised lid against the orbit.
      f.panel([[s*.141,1.349,.781],[s*.122,1.342,.843],[s*.123,1.357,.847],
        [s*.141,1.36,.774]],tint(skin,.58),s<0);
      f.shaft([s*.123,1.333,.809],[s*.146,1.332,.821],.013,0x161115,.005,0xb79058,5,TOP);
      f.panel([[s*.083,1.057,1.083],[s*.088,1.072,1.073],[s*.084,1.079,1.051],
        [s*.08,1.061,1.048]],0x171217,s<0);
      f.panel([[s*.068,1.452,.683],[s*.132,1.543,.659],[s*.105,1.439,.704]],
        tint(skin,.523),s>0);
      f.bend([[[s*.086,1.443,.621],.016,BRIDLE],
        [[s*.158,1.303,.692],.024,BRIDLE],[[s*.095,1.141,.973],.016,0xd2a453]],4,OPEN);
      f.shaft([s*.099,1.153,.954],[s*.118,1.148,.965],.041,0xb18c44,.031,0xe8c26a,6,TOP);
    }
    // Each free end disappears behind the rider's forearm.
    f.panel([[s*.121,1.182,.911],[s*.102,1.158,.959],
      [s*.16,1.151,.144],[s*.176,1.166,.124]],dye(rein,2),s<0);
  }
  f.surface=Surface.Gaiter;
  const band=dye(rein,3);
  f.ribbon([[[ -.112,1.199,.883],[-.101,1.144,.939],band,band],
    [[-.047,1.296,.945],[-.044,1.249,.997],BRIDLE,band],
    [[.047,1.296,.945],[.044,1.249,.997],BRIDLE,band],
    [[.112,1.199,.883],[.101,1.144,.939],band,band]],false);
  f.glance(start,0,.616);
}

export function courser(f:Form,l:Look,skin:number):void {
  const grey=l.id==="hero_a5";
  const mane=grey?0xb6a887:l.id==="merc_desert_raider"?0x764331:0x2d1f1b;
  const barding=l.id==="cataphract" || l.id==="bastion_knight";
  const neck=barding?l.shell:skin;
  const barrel:Section[]=[[.787,-.727,0,0,0,tint(skin,.831)]];
  if(f.inspection)barrel.push([.81,-.667,.176,.194,.013,tint(skin,.898)]);
  barrel.push([.805,-.481,.247,.296,.015,tint(skin,.976)]);
  if(f.inspection)barrel.push([.776,-.244,.223,.273,.021,tint(skin,.968)],
    [.753,.074,.237,.293,.007,tint(skin,.904)]);
  barrel.push([.797,.309,.259,.301,-.098,skin]);
  if(f.inspection)barrel.push([.827,.428,.211,.32,-.164,tint(skin,1.023)]);
  barrel.push([1.039,.489,.153,.184,-.19,neck]);
  if(f.inspection)barrel.push([1.205,.538,.122,.153,-.177,tint(neck,1.089)]);
  barrel.push([1.316,.589,.109,.104,-.111,tint(neck,1.151)]);
  f.pose=CANTER;
  f.surface=barding?Surface.Scale:Surface.Pelt;
  sweep(f,f.inspection?13:5,barrel);
  face(f,l,skin,mane,grey);
  for(const s of SIDES)for(const end of SIDES) {
    const stocking=l.id==="scout_rider" && end>0?0x329d86:
      grey || l.id==="hero_a8"?0xd8c4a3:tint(skin,end>0?.63:.78);
    hoof(f,s,end,skin,stocking,l.id==="scout_rider" && end>0);
  }
  const tail=f.mark;
  f.loft("y",[[.061,.152,-.967,0,0,tint(mane,.78)],[.018,.392,-.93,.056,.119,mane],
    [0,.949,-.532,.071,.082,tint(mane,1.23)]],f.inspection?7:3,OPEN);
  if(f.inspection)for(const s of SIDES)f.bend([[[s*.039,.937,-.604],.071,tint(mane,1.251)],
    [[s*.053,.73,-.774],.053,mane],[[s*.075,.43,-.892],.041,mane],
    [[s*.136,.281,-1.034],.003,tint(mane,.778)]],4,OPEN);
  f.drape(tail,.956,.806,"plume");
  const hair=f.mark;
  f.surface=Surface.Pelt;
  f.ribbon([[[ -.07,.981,.228],[.024,.993,.207],mane,mane],
    [[-.124,1.318,.338],[.089,1.284,.409],tint(mane,1.252),mane],
    [[-.023,1.456,.663],[.052,1.451,.668],mane,mane]],false);
  if(f.inspection)for(let i=0;i<6;i++){
    const t=i*.2, lock=.027*Math.sin(i*3.68);
    f.bend([[[0,1.429-.341*t,.526-.296*t],.047,tint(mane,1.209-.187*t)],
      [[-.08,1.371-.333*t,.481-.27*t],.054,tint(mane,1+lock*2)],
      [[-.147-.037*t,1.204-.264*t+lock,.389-.276*t],.004,tint(mane,.655)]],4,OPEN);
  }
  f.drape(hair,1.453,.451,"plume");
}

// Slighter nose, long ears, high-set tail and black saddle distinguish
// the scout's dog from the different proportions of the draught team.
export function huntingDog(f:Form,skin:number):void {
  f.pose=CANTER;
  f.surface=Surface.Pelt;
  const pale=0xe7c290;
  const saddle=0x473025;
  sweep(f,5,[[.771,-.678,0,0,0,saddle],[.792,-.466,.204,.232,.047,saddle],
    [.761,-.096,.173,.182,0,0x493328],[.767,.347,.229,.29,-.073,skin],
    [1.096,.581,.132,.121,-.081,pale]]);
  sweep(f,5,[[1.136,.441,.115,.112,.034,skin],
    [1.124,.711,.166,.157,.079,tint(skin,1.166)],
    [1.067,.966,.061,.059,.03,0x322422]],true);
  f.panel([[0,.511,.428],[.144,.837,.606],[.114,.928,.655],
    [-.097,.916,.641],[-.12,.796,.574]],pale);
  for(const s of SIDES) {
    f.shaft([s*.083,1.199,.593],[s*.167,1.454,.483],.079,skin,0,0x301f1a,4,OPEN);
    f.panel([[s*.146,1.117,.781],[s*.127,1.154,.837],[s*.168,1.18,.732]],
      0x191412,s>0);
    for(const end of SIDES) {
      const phase=s*end;
      f.loft("y",[
        [s*.143,-.028,end*.493+phase*.119,.074,.098,end>0?pale:skin,[phase*.284,.131,0]],
        [s*.147,.312,end*.49+phase*.043-.069,.041,.06,tint(skin,.844),[phase*.141,.079,0]],
        [s*.112,.767,end*.377,.104,end>0?.109:.157,skin,CANTER],
      ],3,OPEN);
    }
  }
  f.bend([[[0,.892,-.496],.074,saddle],[[.025,1.106,-.842],.054,skin],
    [[.133,1.325,-.805],.016,pale]],3,OPEN);
}
