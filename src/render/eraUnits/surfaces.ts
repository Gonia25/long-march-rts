import * as THREE from "three";
import { faceRelief } from "../characterRelief";
import { machineSwatch } from "./machineSwatches";
import { vesselSwatch } from "./vesselSwatches";

// Every swatch shares one 256-square R8 sampler. A whole mip chain
// occupies 87,381 bytes, including the replicated gutters.
export const SIZE=256;
export const SWATCH_BYTES=(4*SIZE*SIZE-1)/3;
export const enum Surface {
  Grain, Tunic, Scale, Webbing, Face, Helmet, Gaiter, Mantle,
  Rivet, Tread, Timber, Wheel, Ceramic, Rib, Alloy, Pelt,
  Sun, Palmette, Laurel, Check, Rosette, Star, Orbit, Knot, Wings,
  Canvas, Skin, Port, Casing,
}
// Two rows of smaller cuts sit below twelve full panels. The last
// 32 lines describe distance to embroidered thread. They can project
// onto a shield or a saddlecloth without growing the shared sampler.
const compact=[Surface.Grain,Surface.Helmet,Surface.Gaiter,Surface.Pelt,Surface.Canvas,Surface.Skin,Surface.Port,Surface.Casing];
let full=0;
const atlas=Array.from({length:Surface.Casing+1},(_,tile)=>{
  if(tile>=Surface.Sun && tile<=Surface.Wings)
    return {x:(tile-Surface.Sun)*28,y:224,width:28,height:32,pad:2};
  const index=compact.indexOf(tile);
  if(index>=0)return {x:index*32,y:192,width:32,height:32,pad:2};
  const i=full++;
  return {x:(i%4)*64,y:(i>>2)*64,width:64,height:64,pad:4};
});
function clamp(n:number):number { return Math.min(1,Math.max(0,n)); }
export function swatchU(tile:Surface,u:number):number {
  const box=atlas[tile]!;
  return box.x+box.pad+Math.round((box.width-2*box.pad-1)*clamp(u));
}
export function swatchV(tile:Surface,v:number):number {
  const box=atlas[tile]!;
  return box.y+box.pad+Math.round((box.height-2*box.pad-1)*clamp(v));
}

/** Relief print of a single crest, in the same coordinates as the other
 * fabrics. A positive distance is inside the thread. The narrow fade in
 * March resolves a clean edge even on an extremely foreshortened shield. */
function tapestry(tile:Surface,x:number,y:number):number {
  const a=Math.abs(x),b=Math.abs(y),r=Math.hypot(a,b);
  const fan=Math.atan2(y,a);
  const border=Math.max(a,b);
  const diamond=(u:number,v:number,w:number,h:number)=>
    Math.min(w,h)*(1-Math.abs(u)/w-Math.abs(v)/h);
  let d=-16;
  switch(tile){
    case Surface.Sun: {
      const ray=5.6*Math.cos(8*fan);
      d=Math.max(5.3-r,Math.min(14.4+ray-r,r-8.3));
      break;
    }
    case Surface.Palmette: {
      // Reed leaves gathered around the spine, open at the foot.
      const leaf=(offset:number)=>diamond(a-11,y-.54*a-offset,10.5,4.5);
      d=Math.max(leaf(-11.8),leaf(.2),diamond(x,y-8,4.4,14.5),diamond(x,y+11,6,6.8));
      break;
    }
    case Surface.Laurel: {
      // Tied laurel. Let the stems narrow at the apex. Leaves angle
      // back from the stem in pairs, leaving room for a real boss.
      const k=a+.026*y*y;
      d=Math.min(2.3-Math.abs(k-12.4),16-b);
      for(let j=-1;j<=1;j++){
        const off=y+9.4*j;
        d=Math.max(d,diamond(a-13.4,off-.58*(a-14),6.7,4.1));
      }
      d=Math.max(d,diamond(x,y+15,8.4,4.6),diamond(x,y-13,5.2,6.4));
      break;
    }
    case Surface.Check: {
      const u=(x+67.5)%15-7.5, v=(y+67.5)%15-7.5;
      d=6.58-Math.abs(u)-Math.abs(v);
      break;
    }
    case Surface.Rosette: {
      d=Math.max(4.78-r,Math.min(r-8.3,14.7+5.5*Math.cos(6*fan)-r));
      break;
    }
    case Surface.Star:
      d=Math.max(diamond(x,y,5.9,21.8),diamond(x,y,21.8,5.9),
        Math.min(2.5-Math.abs(a-b),16.3-r));
      break;
    case Surface.Orbit:
      d=Math.max(4.63-r,2.25-Math.abs(r-12.7),Math.min(19-a,2.9-Math.abs(b-.434*a)));
      break;
    case Surface.Knot:
      d=Math.max(3.32-Math.abs(Math.abs(a-8.2)+b-10.4),diamond(x,y,3.6,17.7));
      break;
    case Surface.Wings: {
      const feather=(offset:number)=>diamond(a-11,y-.6*a-offset,11.4,4.3);
      d=Math.max(feather(-11.5),feather(.35),diamond(x,y+6,5.6,13.3));
      break;
    }
  }
  const line=Math.max(1.91-Math.abs(border-23.37),Math.min(d,20.6-border));
  return Math.round(Math.max(13,Math.min(255,134+57*line)));
}

// Local pattern coordinates span 56 pixels. The same drawing can serve a
// brow under a bronze helm, a wood panel or a broad machined armour plate.
// All pigments and faction colours live on the mesh, so even the darkest
// material can share these height and value changes.
function sample(tile:Surface,x:number,y:number):number {
  const x0=x-27.5,y0=y-27.5;
  if(tile>=Surface.Sun && tile<=Surface.Wings) return tapestry(tile,x0,y0);
  const u=Math.abs(x0),v=Math.abs(y0);
  const edge=27.5-Math.max(u,v);
  const hash=Math.imul((x+y*97+981) ^ (x*3467+y*8134),0x781be5bd)>>>0;
  const speckle=(hash>>>24)/255-.5;
  let base=165;
  switch(tile) {
    case Surface.Grain: {
      base+=7*Math.sin(x*.51+y*.19)+speckle*32;
      break;
    }
    case Surface.Tunic: {
      // Draped linen. Pin the vertical folds beneath a separate
      // diagonal load-bearing strap and a turned, stitched belt.
      const pin=x0*(.95+.003*y)+Math.sin(y*.19+.38*x)*.56;
      const seam=Math.abs(x0+(y-34)*.768);
      const cord=Math.abs(Math.cos(pin*.348-.82));
      const warp=Math.sin(2.41*x+y*.29);
      const fold=14*Math.cos(pin*.649+.17)-22*cord**8;
      const weave=speckle*14+warp*4+Math.cos(y*1.781-.3*x)*3;
      base=173+fold+weave;
      if(y>42) {
        const neck=u-.94*(y-44);
        base=neck<0 ? 82 : neck<1.2?211:neck<2.8?107:base;
      }
      if(y<27)base+=Math.sin(x*.234+y*.099)*13;
      if(seam<3.46) base=seam>2.73?72:seam>1.78?185:117+weave;
      if(seam<1.1 && y%5<2)base+=34;
      if(y===29 || y===35) base=76;
      if(y>29 && y<35)base=u<5.4 ? u<2.5 && y===32?106:221 : 124+weave;
      if(y<5)base=y<1?98:y===1?214:y===3&&x%4<2?198:139;
      break;
    }
    case Surface.Scale: {
      // Overlapping lamellae with a dark undercut, turned edge,
      // rounded face and an offset pin. Every other row is staggered.
      const j=Math.floor(y/9), dx=(x+5*(j%2))%10-4.5;
      const lip=(y%9)-dx*dx*.122;
      const bevel=1-Math.abs(dx)/4.5;
      const pin=Math.hypot(Math.abs(dx)-2.5,y%9-6.5);
      base=lip<-.35 ? 94 : lip<1.07 ? 213 : 146+bevel*46-4*lip;
      if(Math.abs(dx)>4.1 && lip>0)base=89;
      if(pin<=1)base=y%9>6.5?208:118;
      if(u>24)base=u>26?84:207;
      if(y<4 || y>=52)base=y===3 || y===52 ? 77 : y%2?212:174;
      base+=speckle*17;
      break;
    }
    case Surface.Webbing: {
      // Gusseted pouches and flat webbing, with the flap held by the
      // same post as the clasp. Break up the pockets with a bent edge.
      const strap=Math.abs(u-15-y*.058);
      base=153+speckle*23+12*Math.sin(x*.64+y*.198);
      if(y>=45 && u<.82*(y-45)+3) base=71;
      if(strap<5)base=strap<3.25?154+19*Math.cos(x*1.74):89;
      if(strap<1.5 && (y===38 || y===43))base=220;
      if(y>17 && y<35 && u<23){
        const a=Math.abs(u%11-5.5), lip=y-a*.38;
        base=160-8*a+speckle*14;
        if(a>4.5 || y===18 || y===34)base=69;
        else if(lip>26)base=lip<27.2 ? 203 : 182-4.5*a;
        else if(lip>24)base=83;
        if(a<1.7 && y>=25 && y<=30)base=y===26?206:111;
      }
      if(y>10 && y<16)base=u<5?210:116;
      if(y===16 || y===9 || u<.8)base=64;
      break;
    }
    case Surface.Face:
      base=faceRelief(x,y)+speckle*5;
      break;
    case Surface.Helmet: {
      // The lower rim doubles as the visor. One crest seam changes
      // direction over the brow instead of striping the entire skull.
      const rim=y-.11*u;
      const dome=9*Math.cos(x*.195+y*.083)+6*Math.sin(y*.426);
      base=168+speckle*11+dome;
      if(rim<19)base-=31;
      if(rim>17 && rim<24)base=rim<20?79:207;
      if(u<2.5 && y>24)base=u<1.5?202:122;
      if(y>45 && u>20)base-=29;
      if(rim>10 && rim<18 && u>3 && u<22)base=u>18?89:42;
      if(Math.hypot(u-13,y-26)<2.7)base=y>26?213:97;
      break;
    }
    case Surface.Gaiter: {
      const boot=146+speckle*15+12*Math.cos(x*.193+y*.07);
      const wrap=(y+.324*u+7)%9;
      const cord=(y-.429*u+17)%16;
      base=boot;
      if(y<28){
        base=wrap<1.77?103:wrap<3.47?186:boot;
        if(cord<4)base=cord<1.88?203:81;
      }
      if(y===26 || y===31 || y===42 || y===5)base=83;
      if(y===27 || y===32 || y===43 || y===6)base=198;
      if(u<2.5 && y<27)base=88;
      if(u<6 && y%6<2 && y<26)base=198;
      break;
    }
    case Surface.Mantle: {
      // Pinched velvet under a raised double braid. Leave the highest
      // values to the crests, using the garment colour on the hem.
      const tuck=x0*(1+.0027*y)+.715*Math.sin(.095*y+.203*x);
      const bend=Math.cos(tuck*.572-.82);
      const lustre=1-Math.abs(Math.sin(tuck*.572-.17));
      const satin=149+29*bend+22*lustre*lustre+speckle*17;
      const pick=Math.cos(x*2.31+y*.45);
      const trim=Math.min(27.5-u,y*.6875);
      const run=(trim===27.5-u ? y : x);
      if(trim<.65)return 97;
      if(trim<1.6)return 229;
      if(trim<2.3)return 84;
      if(trim<4.44) {
        const knot=Math.abs((run+3)%7-3);
        return knot+Math.abs(trim-3.4)<2.18?232:124;
      }
      if(trim<5.32)return 232;
      if(trim<6.6)return 94;
      base=satin+7*pick+Math.sin((x*.37+y)*1.66)*4;
      break;
    }
    case Surface.Rivet: case Surface.Wheel: case Surface.Tread:
    case Surface.Rib: case Surface.Timber: case Surface.Casing:
      return machineSwatch(tile,x,y);
    case Surface.Canvas: case Surface.Skin: case Surface.Port:
      return vesselSwatch(tile,x,y);
    case Surface.Ceramic: {
      const inset=u*.719+v;
      const band=Math.abs(v+.196*x0-18);
      base=171+speckle*14+13*Math.sin((x+y)*.094);
      if(edge<2 || inset>36) base=49;
      else if(edge<3.5 || inset>34) base=212;
      else if(band<1.54) base=band<.931?56:238;
      if(inset<15) base=141;
      if(inset<12 && u<9) base=u>6 || v>5 ? 55 : 219;
      if(u>17 && v<9) base=x%5<3?53:184;
      break;
    }
    case Surface.Alloy: {
      // Rolled edge and double-headed fasteners on a brushed plate.
      // Broad, uninterrupted flat faces need little marking in the centre.
      const groove=Math.abs(u-20.5);
      const stud=Math.hypot(u-23.5,y%11-5);
      const sweep=.51*x+y;
      base=165+speckle*13+7*Math.sin(sweep*.17)+3*Math.cos(2.76*y+.08*x);
      if(edge<2.6)base=edge<1.1?88:207;
      else if(stud<2.1)base=stud<1.25?209-(y%11-5)*27:67;
      else if(groove<1.11)base=u>20.5?186:100;
      else if(v>21 && u<18)base=v>22?157:121;
      else if(u<18)base+=6*Math.sin(y*.09);
      break;
    }
    case Surface.Pelt: {
      const stripe=x+Math.sin(y*.133+x*.17)*1.863;
      const tuft=Math.cos(stripe*.516+y*.413);
      base=162+speckle*24+Math.sin(stripe*.864+y*.166)*10+tuft*8;
      if(y>48)base-=16;
      break;
    }
  }
  // The top of the range is reserved for metallic jacquard thread.
  return Math.max(10,Math.min(232,Math.round(base)));
}

export function swatches():THREE.DataTexture {
  const pixels=new Uint8Array(SIZE*SIZE);
  for(let t=0;t<atlas.length;t++) {
    const {x,y,width,height,pad}=atlas[t]!;
    const spanX=width-2*pad-1,spanY=height-2*pad-1;
    const crest=t>=Surface.Sun && t<=Surface.Wings;
    const start=x+y*SIZE;
    for(let j=0;j<height;j++) {
      const v=55*clamp((j-pad)/spanY);
      for(let i=0;i<width;i++) {
        const u=55*clamp((i-pad)/spanX);
        pixels[start+j*SIZE+i]=crest ? sample(t,u,v) : sample(t,Math.round(u),Math.round(v));
      }
    }
  }
  const map=new THREE.DataTexture(pixels,SIZE,SIZE,THREE.RedFormat,THREE.UnsignedByteType);
  map.name="March · cloth, wood, skin and alloys";
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}
