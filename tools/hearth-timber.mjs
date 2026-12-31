/**
 * Bake the Hearth building sheet. All dimensions and cuts match atlas.ts.
 * One mip chain for structures and stockpiles. Keep the older craft sheet
 * intact as the ram's source and for the original stone, hide and supply UVs.
 * Run from the project root after npm ci.
 */
import sharp from "sharp";
import { join } from "node:path";

const path = "public/assets/age1/buildings";
const craft = join(path,"craft.webp");
const { sin, cos, abs, floor, exp, max, min, PI } = Math;
let seed = 15891;
function random() {
  seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
  return seed / 4294967296;
}
const fract = x => x-floor(x);
const mix = (a,b,t) => a+(b-a)*t;
const ramp = (lo,hi,x) => min(1,max(0,(x-lo)/(hi-lo)));
const bell = x => exp(-x*x);
const values = Float32Array.from({length:65536},()=>random()-.5);
function noise(x,y) {
  const i=floor(x), j=floor(y), u=fract(x), v=fract(y);
  const k=(j*239+i)&65535;
  return mix(mix(values[k],values[(k+1)&65535],u),mix(values[(k+239)&65535],values[(k+240)&65535],u),v);
}
function pixel(a,i,v) {
  for(let k=0;k<3;k++)a[i+k]=min(255,max(0,Math.round(v[k])));
}
const ash=(v,w=1)=>[v*1.19,v*(.958+.04*w),v*(.70+.05*w)];
const honey=(v,w=1)=>[v*1.175,v*(.965+.035*w),v*(.625+.066*w)];
const layers=[];
function area(left,top,width,height,paint) {
  const data=Buffer.alloc(width*height*3);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
    pixel(data,3*(x+width*y),paint(x,y));
  }
  layers.push({input:data,raw:{width,height,channels:3},left,top});
  // Paint a curved tapered strand or brush stroke on the surface.
  return (p,q,r,thick,tone,end=.15)=>{
    const steps=Math.ceil(1.6*(Math.hypot(p[0]-q[0],p[1]-q[1])+Math.hypot(q[0]-r[0],q[1]-r[1])));
    for(let j=0;j<=steps;j++){
      const t=j/steps,c=1-t;
      const x=c*c*p[0]+2*c*t*q[0]+t*t*r[0];
      const y=c*c*p[1]+2*c*t*q[1]+t*t*r[1];
      const rad=thick*mix(1,end,t);
      for(let b=max(0,floor(y-rad));b<=min(height-1,y+rad);b++)
        for(let a=max(0,floor(x-rad));a<=min(width-1,x+rad);a++)
          if((a-x)**2+(b-y)**2<=rad*rad)pixel(data,(a+b*width)*3,tone);
    }
  };
}

// Layer reed sheaves across the slope. A sheaf opens out at its foot.
// Uneven individual stems overlap the darker bases in the row below.
function thatch() {
  const w=768,h=216;
  const film=Float32Array.from({length:w*h},()=>29+random()*34);
  const tint=new Float32Array(w*h);
  for(let layer=0;layer<4;layer++) {
    const n=[32,24,33,27][layer], gap=w/n;
    for(let i=0;i<n;i++) {
      const cx=(i+.5+random()*.48)*gap;
      const sway=(random()-.5)*10;
      const spread=gap*(.56+random()*.41);
      const base=221-layer*12+28*(random()-.46);
      const brightness=134+25*random(),warm=random();
      const blades=floor(spread*1.45);
      for(let j=0;j<blades;j++) {
        const side=(j/blades-.5)*2;
        const root=cx+side*spread*.60;
        const reach=side*(spread*.46)+sway;
        const foot=base+(random()-.5)*27-abs(side)*8;
        const stroke=brightness+(random()-.5)*74;
        const width=.74+random()*2.17;
        const bow=random()*3-1.5;
        const offset=random()*PI*2;
        const phase=random()*40;
        for(let y=0;y<min(h,foot);y++){
          const t=y/h;
          const x=root+reach*t+sin(PI*t)*bow+.51*sin(.078*y+offset);
          const r=width*min(1,(foot-y)*.22+.06);
          const value=stroke+7*sin(phase+y*.08)+5*sin(phase+y*.5)-24*side*side;
          for(let k=floor(x-r);k<=x+r;k++){
            const idx=y*w+((k+w)%w), a=(k-x)/r;
            if(a < -1)continue;
            const v=value-40*a*a+26*a+9*(random()-.5)+26*bell((y-foot+6)/5);
            film[idx]=v;
            tint[idx]=warm;
          }
        }
      }
    }
  }
  area(0,0,w,h,(x,y)=>{
    const t=y/h;
    const thatch=film[y*w+x];
    // Ragged shadow of a higher course, dry exposed flanks and a frayed
    // end. Several scales of clumping survive after the fine reeds mip out.
    const drift=noise(x*.034,y*.01);
    const seam=t+.135*drift+.05*noise(x*.24,y*.015);
    const shadow=.59+.41*ramp(.005,.342,seam);
    const slits=bell((noise(x*.043,y*.008)-.33)*15);
    const tips=ramp(.89,1.04,seam+.03*noise(x*.2,y*.06));
    const value=(thatch+15+29*drift+15*noise(x*.085,y*.029)
      -25*slits)*shadow*(1-.28*tips);
    return [value*1.16,value*(.965+.052*tint[y*w+x]),value*(.776+.055*tint[y*w+x])];
  });
}
thatch();

// Bark cracks split around a knot. A pale lip picks up the sun at the cut.
// The boards follow the same grain with coarse trimmed seams between them.
function oak(x,y,boards) {
  const width=boards?37.33:25.6;
  const knot=(y-126)/17;
  const dx=x-98;
  const u=x+7*noise(x*.024,y*.012)+3*noise(x*.013,y*.021)+.7*noise(x*.2,y*.04)
     +7*bell(knot*.61)*Math.sign(dx)*bell(dx/18);
  const log=x/width+(boards?.021:.152)*noise(x/54,y/86);
  const seam=fract(log),grain=fract(u*.13+1.19*noise(u*.18,y*.032));
  const ragged=noise(u*.41,y*.066), line=noise(u*.092,y*.021);
  const dark=38*bell(grain*9)*ramp(-.4,.1,line);
  const open=66*bell((seam-.046)*14), edge=41*bell((seam-.142)*17);
  const depth=boards?open+21*bell((1-seam)*10)+9*bell(seam*3)-edge : open*.33-edge*.35;
  let v=103+43*noise(floor(log)*23,0)+35*line+23*ragged+32*noise(u*.71,y*.025)-depth-dark;
  v+=12*cos(u*1.5+ragged)+35*noise(u*.73,y*.51)+19*noise(u*.2,y*.31);
  if(boards){
    const board=floor(log);
    const peg=Math.hypot(37*(seam-.53),y-248-13*cos(board*16));
    v+=17*cos(board*4.7)-58*bell(peg/3.14)+39*bell((peg-3.7)/1.25);
  } else {
    // Broad, split plates of bark with broken pale curls along their lips.
    const split=fract((u+1.43*noise(u*.14,y*.038))/12.9+.17*line);
    const fall=ramp(-.45,.11,noise(u*.053,y*.017));
    const fissure=bell((split-.15)*7.4);
    const curl=bell((split-.384)*8.4)*ramp(-.23,.19,noise(u*.37,y*.047));
    const chips=ramp(.12,.45,noise(u*.106,y*.16))*bell((split-.48)*5.);
    v+=24*noise(u*.23,y*.018)+35*line-15*ramp(219,296,y)
      +(68*curl-79*fissure)*fall+43*chips+8;
  }
  const eye=Math.hypot(dx,knot*8);
  v+=bell(eye/15)*25*sin(eye*2.5)-47*bell(eye/5);
  return ash(v,noise(x*.03,y*.02)+.6);
}
area(0,216,256,296,(x,y)=>oak(x,y,false));
area(256,216,224,296,(x,y)=>oak(x,y,true));
area(624,216,144,144,(x,y)=>{
  const r=Math.hypot(x-69,y-67),a=Math.atan2(y-67,x-69);
  const ring=r+1.25*sin(a*4)+2*noise(x*.04,y*.06);
  const check=abs(fract(a*.82+.04+noise(x*.04,y*.13)*.016)-.5);
  const v=161+20*sin(1.38*ring)+18*noise(x*.38,y*.34)-57*ramp(58,69,r)
      -86*bell(check*120)*ramp(25,50,r)-39*bell(r/10);
  return ash(v,1.23);
});
// Plaited rush rope and wattle. Light falls across the braid rather than
// following the wall, so the lashings still separate at a few pixels high.
area(480,360,288,152,(x,y)=>{
  const turn=fract(y/36+.028*cos(.06*x)+.0032*x);
  const braid=fract(.072*x+.063*y+.24*sin(PI*turn));
  const value=79+83*sin(turn*PI)+23*sin(2*PI*turn)+29*sin(braid*PI)
    -42*bell(braid*6)+9*sin(braid*32)+random()*14;
  return honey(value,1.34);
});
area(480,216,144,144,(x,y)=>{
  const post=fract((x+1.2*sin(y*.09))/18);
  const reed=y/11+.24*sin(x*.085)+.1*noise(x,y);
  const over=(floor(reed)+floor(x/18))%2;
  const weft=sin(PI*fract(reed));
  const v=68+57*weft+31*sin(post*PI)*(over?1:-1)+18*random()
    -29*bell(post*6)-20*bell(weft*4);
  return honey(v,1.6);
});
area(896,256,128,256,(x,y)=>{
  const smudge=noise(x*.065,y*.036)*29+noise(x*.02,y*.013)*55;
  const rim=min(x,127-x,y,255-y)+2*sin(.209*y);
  return ash(166+smudge+random()*14-61*bell(rim/11)+21*bell((rim-10)/1.7),.96);
});

// One cultivated ridge, seen across its width. Young shoots grow down
// the line of the crest. All of this stays within the existing farm.
const shoot=area(880,0,144,256,(x,y)=>{
  const z=(x-73)/55+noise(x/35,y/42)*.19;
  const v=58+noise(x*.082,y*.074)*32+random()*31+noise(x*.5,y*.46)*24
      +33*bell((z-.42)*1.4)-34*bell((z+.83)*1.59);
  return [v*1.22,v*.87,v*.60];
});
for(let i=0;i<6;i++){
  const x=70+random()*9,y=25+i*42+random()*5;
  for(let k=0;k<6;k++){
    const a=(k+random())*1.047,u=cos(a),v=sin(a),r=16+random()*18;
    const c=71+random()*68;
    shoot([x-4,y+6],[x+u*12,y+v*8],[x+r*u-5,y+r*.64*v+7],6,[48,38,17]);
    shoot([x,y],[x+u*17,y+v*8-3],[x+r*u,y+r*.64*v],6,[c*.69,c+8,c*.41]);
    shoot([x,y],[x+u*17-2,y+v*8-4],[x+r*u,y+r*.64*v],3,[c*1.12,c+49,c*.53]);
  }
}
// A stand has both a dense, shadowed green understorey and dry outer
// ears. Split each seed with a glint on the hull and let its awn trail.
const straw=area(768,0,112,256,(x,y)=>{
  const v=113-.23*y+noise(x/6,y/41)*61;
  return [v*1.16,v,v*.62];
});
for(let layer=0;layer<3;layer++){
  for(let i=0;i<13;i++){
    const x=(i+random())*9;
    const y=50+layer*19+random()*50;
    const lean=19*random()-8, width=2.4+random();
    const sun=108+random()*49+layer*7;
    const dx=(k)=>x+lean*k/130;
    straw([x+lean,259],[x,y+55],[x,y],width+1,[66,51,27]);
    straw([x+lean,259],[x,y+55],[x,y],width,honey(sun,.67));
    for(const side of [-1,1]){
      const far=x+side*(15+random()*19);
      const h=132+random()*46;
      const green=69+random()*51;
      straw([x+lean,259],[x+lean,h+9],[far,h],5,[green*.69,green*.74,green*.27]);
      straw([x+lean,259],[x+lean-2,h+7],[far,h],3.4,[green,green+16,green*.49]);
      for(let j=0;j<7;j++){
        const root=y-j*6-(side>0?3:0), u=dx(-6*j);
        const tip=u+side*(6-.5*j), v=root-9-random()*6;
        const lit=sun+(side<0?33:2)+random()*21-9;
        straw([u,root],[tip,root-5],[tip,v],3.9,honey(lit*.51,.66));
        straw([u,root-1],[tip,root-7],[tip,v-1],2.76,honey(lit,.61));
        straw([u,root-1],[tip,root-7],[tip+side*4,v-13],.96,honey(lit+35,.94));
      }
    }
  }
}
// Broken highlights and gaps between the longer stems survive minification.
const stalks=layers.at(-1).input;
for(let y=0;y<256;y++)for(let x=0;x<112;x++){
  const index=3*(112*y+x);
  const channel=fract((x+2*noise(x/17,y/27)+y*.036)/8.4);
  const value=(.982+.25*noise(x/6,y/28)+.11*noise(x/4,y/3)+.17*(random()-.5)
       -.459*bell((channel-.22)*8)+.218*bell((channel-.46)*7))*(1-.24*ramp(158,251,y));
  for(let k=0;k<3;k++)stalks[index+k]=min(255,Math.round(stalks[index+k]*value));
}
// Wound rush target. Pigment skips the deepest grooves of the braid.
// The old printed banner cell is free because the game now lays the
// civilization's own embroidered insignia over a folded cloth panel.
area(768,896,128,128,(x,y)=>{
  const a=Math.atan2(y-63.5,x-63.5), radius=Math.hypot(y-63.5,x-63.5);
  const coil=(radius+a*.81+noise(x*.11,y*.17))*.196;
  const strand=sin(PI*fract(coil));
  const nap=sin(a*floor(radius*.69)+coil*3)*11+sin(coil*25)*9+random()*18;
  const r=(radius+noise(x*.41,y*.32)*2+sin(7*a)*.48)/60;
  const pigment=112+strand*61+nap-62*bell(strand*7)+23*bell((r-.81)*32);
  if(r<.206) return [pigment*1.156,pigment*.481,pigment*.143];
  if(r<.302 || (r>.472 && r<.657) || (r>.864 && r<.949)){
    return [pigment*.424,pigment*.235,pigment*.151];
  }
  return honey(pigment,1.06);
});
const old=sharp(craft);
const grain=await old.clone().extract({left:276,top:4,width:144,height:420}).resize(128,256,{fit:"fill"}).png().toBuffer();
layers.push({input:grain,left:768,top:256});
await old.composite(layers).webp({quality:87,effort:6}).toFile(join(path,"timberwork.webp"));
