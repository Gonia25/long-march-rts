import * as THREE from "three";

// The sixteen swatches share one 256-square R8 sampler, including a
// replicated four-texel border. A whole mip chain occupies 87,381 bytes.
export const SIZE=256;
export const SWATCH_BYTES=(4*SIZE*SIZE-1)/3;
export const enum Surface {
  Grain, Tunic, Scale, Webbing, Face, Helmet, Gaiter, Mantle,
  Rivet, Tread, Timber, Wheel, Ceramic, Rib, Alloy, Pelt,
}
const SIDE=64;
const EDGE=4;
const INNER=SIDE-2*EDGE;
function clamp(n:number):number { return Math.min(1,Math.max(0,n)); }
export function swatchU(tile:Surface,u:number):number {
  return (tile%4)*SIDE+EDGE+Math.round((INNER-1)*clamp(u));
}
export function swatchV(tile:Surface,v:number):number {
  return (tile>>2)*SIDE+EDGE+Math.round((INNER-1)*clamp(v));
}

// Local pattern coordinates span 56 pixels. The same drawing can serve a
// brow under a bronze helm, a wood panel or a broad machined armour plate.
// All pigments and faction colours live on the mesh, so even the darkest
// material can share these height and value changes.
function sample(tile:Surface,x:number,y:number):number {
  const x0=x-27.5,y0=y-27.5;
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
      const seam=Math.abs(x0+(y-33)*.78);
      base+=Math.cos(x*.985+Math.sin(y*.32))*14+speckle*32;
      if(y>43 && u<(y-43)*.951) base=77;
      if(y<39) base+=Math.sin(u*.693+y*.142)*24;
      if(y<26 && (x%9===0 || x%9===1)) base-=29;
      if(seam<3.7) base=seam>2.48 ? 67 : 112;
      if(seam<1.5 && y%5<2) base+=29;
      if(y===29 || y===35) base=51;
      if(y>29 && y<35) base=u<5?215:91;
      if(y<4) base=y<2?201:59;
      break;
    }
    case Surface.Scale: {
      const row=Math.floor(y/8), dx=(x+row%2*4)%9-4;
      const lip=y%8-dx*dx*.153;
      base=lip<.8?53:lip<2.1?223:178-lip*5;
      if(u<2 || u>24) base=u>26 ? 55 : 218;
      if(y<4 || y>=52) base=y===3 || y===52 ? 56 : 214;
      base+=speckle*21;
      break;
    }
    case Surface.Webbing: {
      const strap=Math.abs(u-15-y*.058);
      base=148+speckle*46+19*Math.sin(x*.64+y*.198);
      if(y>=45 && u<.82*(y-45)+3) base=47;
      if(strap<5) base=strap<3.25?172:62;
      if(strap<1.5 && (y===38 || y===43)) base=237;
      if(y>17 && y<35 && u<23) {
        const a=u%11;
        base=a<1.4 || y===18 || y===34 ? 47 : y>29 ? 196 : y===29 ? 67 : 137+speckle*27;
        if(Math.abs(a-5.3)<.9 && y>24 && y<32) base=98;
      }
      if(y>10 && y<16) base=u<5?221:86;
      if(y===16 || y===9 || u<.8) base=48;
      break;
    }
    case Surface.Face: {
      y*=.697;
      const temple=clamp((u-14)*.062);
      base=192-41*temple+speckle*13;
      if(y>30) base-=24;
      if(y<6+u*.23) base-=26;
      if(y<2 || u>25) base=83;
      const socket=Math.hypot((u-9)*.74,(y-22)*1.261);
      if(socket<7) base-=75*(1-socket/7);
      const lid=y-21.87-.061*u;
      if(Math.abs(lid)<1.2 && u>=5 && u<=14) base=211;
      if(Math.abs(lid)<1.64 && Math.abs(u-8.5)<2.196) base=35;
      if(Math.abs(lid-1.431)<.83 && u>=4 && u<=14) base=52;
      if(Math.abs(y-26-.091*u)<1.15 && u>3 && u<16) base=63;
      if(y<21 && y>13 && u<3.1) base=212;
      if(Math.abs(y-13)<.81 && u>1.25 && u<4.251 || Math.abs(y-9)<.68 && u<6.31) base=91;
      if(Math.abs(y-7)<.68 && u<4.111) base=211;
      break;
    }
    case Surface.Helmet: {
      const cross=Math.abs(u-18+y*.067);
      base=170+speckle*26+Math.sin(x*.152+y*.161)*12;
      if(y<19) base-=33;
      if(y>17 && y<24) base=y<21 ? 47 : 205;
      if(cross<1.5) base=cross<.786?94:206;
      if(y>45 && u>20) base-=39;
      if(y>13 && y<19 && u>3 && u<22) base=u>17?117:44;
      break;
    }
    case Surface.Gaiter: {
      base=139+speckle*29+17*Math.cos(x*.321+y*.07);
      if(y<29) base+=Math.sin(y*1.427+u*.19)*31;
      if(y===26 || y===31 || y===42 || y===5) base=51;
      if(y===27 || y===32 || y===43 || y===6) base=207;
      if(u<2.5 && y<27) base=72;
      if(u<6 && y%6<2 && y<26) base=193;
      break;
    }
    case Surface.Mantle: {
      base=171+Math.sin(x*.568+Math.cos(y*.14))*29+speckle*33;
      if(u>21 || y<6) base=214;
      if(u>25 || y<2 || (y===7 || y===9)) base=82;
      if(y>35) base+=17*Math.cos((u+Math.abs(y-32))*.217);
      if(y<6 && (x+y)%7<2) base=88;
      break;
    }
    case Surface.Rivet: {
      base=163+speckle*31+12*Math.sin((x+y)*.226);
      if(u<17 && v<17) base=143+speckle*21;
      if(u<17 && v<13) {
        base=(y%5)<2 ? 51 : y%5===2 ? 209 : 133;
      }
      if(Math.max(u,v)===17.5 || edge<2) base=58;
      if(Math.max(u,v)===18.5 || edge===3) base=211;
      const r=Math.hypot(u-21,v-21);
      if(r<2.73) base=r<1.89 ? 224 : 58;
      break;
    }
    case Surface.Tread: {
      const beat=(x+Math.trunc(v*.391))%8;
      base=beat<2 ? 51 : beat<4 ? 192 : 123+speckle*32;
      if(v>21) base=v>24?76:192;
      if(u<3) base-=26;
      break;
    }
    case Surface.Timber: {
      const row=(y+Math.trunc(Math.sin(x*.15)))%12;
      base=157+Math.sin(x*.113+y*2.841)*23+speckle*38;
      if(row<2) base=49;
      if(row===2) base=204;
      if(u>19 && u<24) base=u<21?68:116;
      if(u>=21 && u<23 && row>5 && row<9) base=235;
      break;
    }
    case Surface.Wheel: {
      const radius=Math.hypot(x0,y0);
      const spoke=Math.abs(Math.cos(Math.atan2(y0,x0)*5));
      base=radius>24 ? 82+speckle*48 : radius>21 ? 207 :
        radius>19 ? 38 : radius<5 ? 208 : spoke<.4 ? 173 : 62;
      break;
    }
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
    case Surface.Rib: {
      base=155+speckle*25+18*Math.sin(x*.38);
      if(y<5 || v<1 || y>47) base=66;
      if(y===6 || y===30 || y===48) base=231;
      if(y>38 && y<47) base=x%7<4?52:163;
      if(u>25) base*=.74;
      break;
    }
    case Surface.Alloy: {
      base=165+speckle*19+12*Math.sin(x*.246+y*.269);
      const diagonal=(x+(y>>1))%26;
      if(y%19<2 || diagonal===0 || edge<1.46) base=87;
      if(y%19===2 || diagonal===1 || edge===2) base=206;
      if(y%19===4 && x%7<2) base=84;
      if(u>9 && u<17 && v<6) base=y%4<2?65:165;
      break;
    }
    case Surface.Pelt: {
      const stripe=x+Math.sin(y*.124)*1.463;
      base=146+speckle*38+Math.sin(stripe*.864+y*.13)*21+Math.sin(stripe*1.883-y*.047)*22;
      if(y>48) base-=31;
      break;
    }
  }
  return Math.max(10,Math.min(250,Math.round(base)));
}

export function swatches():THREE.DataTexture {
  const pixels=new Uint8Array(SIZE*SIZE);
  for(let t=0;t<16;t++) {
    const start=(t%4)*SIDE+(t>>2)*SIDE*SIZE;
    for(let j=0;j<SIDE;j++) {
      const y=Math.min(INNER-1,Math.max(0,j-EDGE));
      for(let i=0;i<SIDE;i++) {
        const x=Math.min(INNER-1,Math.max(0,i-EDGE));
        pixels[start+j*SIZE+i]=sample(t,x,y);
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
