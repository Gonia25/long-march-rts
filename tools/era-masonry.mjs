/**
 * Bake the later-age architecture atlas from scratch with node tools/era-masonry.mjs.
 * No runtime procedural texture work or reference-image pixels. Four cells per row,
 * a six-pixel gutter on all sides and a 116-pixel face. Keep the slot order aligned
 * with S in src/render/era2/masonry.ts. The seed is local to this baker.
 */
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const {min,max,round,floor,abs,sin,cos,pow,hypot,exp,PI}=Math;
const size=256, n=size*4, pixels=Buffer.alloc(n*n*3);
const fract=x=>x-floor(x), blend=(a,b,t)=>a+(b-a)*t;
const clamp=x=>min(1,max(0,x)), smooth=x=>clamp(x)**2*(3-2*clamp(x));
const bell=x=>exp(-x*x), seam=x=>abs(fract(x+.5)-.5);
const paint=(rgb,k=1)=>rgb.map(c=>c*k);
function hash(x,y){
  let h=Math.imul(x,0x4b9f39d3)^Math.imul(y,0x2c1b3c6d)^0x645235da;
  h=Math.imul(h^(h>>>16),0x7feb352d);
  h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
}
function field(x,y){
  const i=floor(x), j=floor(y), u=smooth(fract(x)), v=smooth(fract(y));
  return blend(blend(hash(i,j),hash(i+1,j),u),blend(hash(i,j+1),hash(i+1,j+1),u),v)-.5;
}
const weather=(x,y)=>field(3*x,4*y)*.17+field(9*x,11*y)*.12+field(37*x,44*y)*.11;
// Gravity draws a few dark rivulets down from ties, seams and cut edges.
const streaks=(x,y)=>max(0,field(44*x,1.4*y)+field(97*x,5*y)*.45);
const oxide=(x,y)=>smooth((field(6*x,3*y)+.52*field(51*x,8*y)+.31*field(69*x,31*y)-.08)*3);
function swatch(id,draw){
  const left=(id%4)*size, top=floor(id/4)*size;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const u=clamp((i-12)/231),v=clamp((j-12)/231);
    const at=3*((j+top)*n+i+left);
    const value=draw(u,v,hash(i+83*id,j)-.5,weather(u,v));
    for(let c=0;c<3;c++)pixels[at+c]=min(255,max(0,round(value[c])));
  }
}

// Warm overlapping roof shingles. Coarse ridges remain visible in the mip chain.
swatch(0,(u,v,d,w)=>{
  const x=10*u+.12*w, y=6*v+.063*cos(x*2*PI)+.16*w;
  const a=fract(x),b=fract(y);
  const hue=hash(floor(x),floor(y));
  const height=.83+.18*pow(sin(a*PI),.7)+.16*bell((a-.25)*8)
    -.32*bell(a*13)-.23*bell((1-a)*10)-.31*bell(b*6)+.14*bell((b-.90)*16);
  return paint([208,156+hue*11,119+hue*11],height*(.90+.15*hue+w+d*.11-.1*streaks(u,v)));
});
// Heavy canvas and rolled seams.
swatch(1,(u,v,d,w)=>{
  const a=4*u+.34*v*w;
  return paint([233,217,185],.997+.054*sin(v*392)+.059*cos(7*a)-.12*pow(v,4)-.17*streaks(u,v)
    -.37*bell(24*seam(a))+.12*bell(17*seam(a-.043))+w+d*.084+field(8*u,39*v)*.091);
});
// Hewn boards with checked grain, edge wear and pegs.
swatch(2,(u,v,d,w)=>{
  const x=7*u+field(u*8,v*3)*.07, f=fract(x);
  const knots=sin(17*x+13*w+4*field(x*3,v*3));
  const peg=hypot(f-.5,seam(v-.08)*7);
  const split=fract(6.2*x+field(24*u,4*v)*.8);
  const light=.743+hash(floor(x),34)*.34+field(136*u+w,5*v)*.32+d*.18+w+knots*.073
    -.146*bell(split*7)-.21*streaks(u,v)
    -.49*bell(19*seam(x))+.15*bell(14*(f-.093))-.39*bell(12*peg);
  return paint([173,130,93],light);
});
// Cut blocks and rougher fieldstone use different coursing and edge chips.
for (const id of [3,4]) swatch(id,(u,v,d,w)=>{
  const rough=id===4;
  const y=v*(rough?4:6)+w*(rough?.55:.13);
  const x=u*(rough?3.7:4.6)+(floor(y)%2)*.5+hash(floor(y),9)*.17+w*(rough?.39:.1);
  const a=fract(x), b=fract(y), tone=hash(floor(x),floor(y));
  const gap=rough?.141:.074;
  const e=pow((seam(x)+.0001)*1.4,-5)+pow(seam(y)+.0001,-5);
  const edge=pow(e,-.2);
  const k=blend(.54,1,smooth(edge/gap))+.15*bell((edge-gap)*18)*(1-a-b)
    +.22*(tone-.5)+w+d*.181-.185*streaks(u,v)*exp(-b*1.89)
    +field(84*u,62*v)*.123;
  return paint(rough?[166,149+tone*11,131+tone*18]:[202,187+tone*10,164+tone*16],k);
});
// Riveted rolled metal. Albedo is close to neutral so it can be copper, iron or brass.
swatch(5,(u,v,d,w)=>{
  const a=seam(u*3),b=seam(v*2);
  const bolt=hypot(a-.098,b-.105);
  const k=.969+.064*cos(19*u)+.089*sin(v*8)+w*1.04+d*.105-.18*streaks(u,v)
    -.35*bell(21*a)-.28*bell(24*b)+.13*bell((a-.058)*34)
    +.22*bell(20*bolt)-.25*bell((bolt-.038)*67);
  const rust=oxide(u,v)*exp(-min(b,bolt)*7);
  return paint([187-31*rust,187-75*rust,186-91*rust],k);
});
// Energy wall lattice with a bright containment lip.
swatch(6,(u,v,d)=>{
  const x=u*6, y=v*3;
  const cell=(a,b)=>max(seam(a),.5*seam(a)+1.5*seam(b));
  const s=min(cell(x,y),cell(x+.5,y+.5));
  const edge=bell((s-.5)*22)+.18*bell((s-.5)*8);
  const lip=bell(seam(v)*13);
  return paint([38+44*lip,141+43*lip,201+45*lip],.443+.637*edge+.61*lip+d*.045);
});
swatch(7,(u,v)=>paint([234,244,255],.46+.56*bell(2.69*(v-.5))+.126*bell(4.25*(u-.5))-.109*bell(13*seam(u*6))));
// Chamfered composite cladding, ceramic shields and vents.
swatch(8,(u,v,d,w)=>{
  const a=fract(2*u), b=fract(v*2);
  const e=min(seam(a),seam(b),(seam(a)+seam(b)-.107)*.707);
  const slit=a>.564&&a<.864?bell((b-.17)*32):0;
  const clip=bell((seam(a)-.166)*32)*bell((seam(b)-.093)*37);
  const trim=(a>.17&&a<.39)?bell((b-.896)*38):0;
  const edge=1-smooth(e*23);
  const stain=streaks(u,v)*exp(-b*1.89)*.42;
  const rust=oxide(u,v)*(edge+.25*exp(-a*8));
  return paint([201-31*rust,201-74*rust,203-97*rust],.992+.621*w+.078*d-.695*edge-stain
    +.177*bell((e-.053)*53)-.678*slit-.42*trim-.45*clip);
});
// Board formed concrete with dark formwork ties and runoff.
swatch(9,(u,v,d,w)=>{
  const a=fract(3*u),b=fract(v*3), bolt=hypot(seam(a)-.16,seam(b)-.16);
  const barring=field(13*u,162*v)*.121;
  const light=.931+.116*hash(floor(u*3),floor(v*3))+w*1.24+d*.232+barring
    -.33*bell(19*seam(b))-.21*bell(27*seam(a))-.63*bell(26*bolt)
    +.135*bell((b-.953)*26)-.081*bell((b-.061)*26)
    -(.089+.45*exp(-b*3))*streaks(u,v);
  const stain=oxide(u,v)*bell((seam(a)-.146)*28)*smooth(b*4);
  return paint([181-32*stain,176-51*stain,164-55*stain],light);
});
// Curved roof leaves and bead seams.
swatch(10,(u,v,d,w)=>{
  const a=seam(u*16);
  const age=oxide(u,v)*.76;
  return paint([193-56*age,185-26*age,168-34*age],.935+w*.58+d*.08+.175*bell((a-.13)*8)
    -.368*bell(7*a)+.17*bell((v-.35)*5)-.187*bell(17*seam(v*4))-.25*streaks(u,v));
});
// Greenhouse glazing with hydroponic rows reflected through it.
swatch(11,(u,v,d,w)=>{
  const a=seam(12*u),b=seam(4*v);
  const foliage=v*22+w*5, leaf=.6+.4*sin(foliage*3)+.33*d;
  const q=smooth((v-.18)*2);
  const trans=[102+19*leaf,139+41*leaf,165-78*q];
  return paint(trans,.95+.35*w+.08*sin(u*76+v*9)-.54*bell(a*13)
    -.54*bell(b*19)+.23*bell((a-.075)*17));
});
// Glass lattice of furnace bays. Amber panes are lit from within.
swatch(12,(u,v,d,w)=>{
  const x=5*u, y=4*v;
  const frame=smooth(8*seam(x))*smooth(8*seam(y));
  const soot=streaks(u,v)*.52+field(47*u,8*v)*.17;
  const heat=.261+smooth((v-.05)*1.4)*.71+.153*hash(floor(x),floor(y))+w-soot;
  const burn=bell((u-.53)*2.98)*smooth(v*3);
  return paint([246+32*burn,142+51*burn,64+32*burn],(.14+.86*frame)*(heat+.049*d));
});
swatch(13,(u,v,d,w)=>{
  const x=16*u+.068*w, a=fract(x), b=fract(3*v+.012*w);
  const age=oxide(u,v)*(.51+.4*exp(-b*4));
  const roll=.076*cos(a*6.283)+.139*sin(a*6.283)+.158*cos(a*12.56);
  const edging=.049*hash(floor(x/4),floor(3*v))-.21*bell(16*seam(x/4));
  return paint([146-15*age,152-66*age,157-91*age],.901+roll+edging
    -.316*bell(b*11)+.132*bell((b-.937)*16)+w+.104*d-.147*streaks(u,v));
});
// Dried reed roofs. The folds and cut ends belong to larger bound bundles.
swatch(14,(u,v,d,w)=>{
  const x=u+.0021*sin(17*v+field(16*u,4*v)*3);
  const straws=field(118*x,4*v)*.364+field(251*x,7*v)*.317;
  const bind=seam(x*9+.145*w);
  const course=fract(v*2.6+.157*field(33*x,2*v)+.133);
  const light=.984+w+straws+.144*d-.37*bell(15*bind)+.135*bell(18*(bind-.094))
    -.339*bell(course*6)+.146*bell(16*(course-.94));
  return paint([196,153,95],light);
});
swatch(15,(u,v,d,w)=>{
  const e=min(seam(u),seam(v));
  const depth=fract(11*v);
  const k=e<.07?.89+.091*d:.169+.757*pow(depth,3);
  return paint([156,159,158],k+.38*w);
});

mkdirSync("public/assets/eras",{recursive:true});
await sharp(pixels,{raw:{width:n,height:n,channels:3}})
  .resize(n/2,n/2,{kernel:"lanczos3"})
  .webp({quality:91,effort:6}).toFile("public/assets/eras/masonry.webp");
