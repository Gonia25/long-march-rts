import { Surface } from "./surfaces";

// Pressed, turned and carved relief. The masters are drawn directly into
// their shared cells once, never on an instance or per frame.
function fastener(x:number,y:number,background:number):number {
  const r=x*x+y*y;
  if(r<1.3)return 186-51*x+37*y;
  if(r<3.2)return 69-9*x+9*y;
  return r<5.7 ? background+13*x-12*y : background;
}

function hub(x:number,y:number,grain:number):number {
  const r=Math.hypot(x,y);
  const a=Math.atan2(y,x);
  const light=Math.sin(a-.79), spec=light*light;
  // The outer rolled flange and recessed inner rim have opposite shines.
  // The half-shaded facets in the central rose turn with the actual hub.
  if(r>25.7)return 49+grain;
  if(r>23.3)return 122-41*light+grain;
  if(r>22.18)return 212-17*light;
  if(r>20.97)return 69+13*light;
  const phase=a*4;
  const arm=Math.abs(Math.sin(phase))*r;
  if(r>17.9) {
    if(arm<1.27&&Math.abs(r-19.6)<1.29)return r>20 ? 227 : 88;
    return 137+18*spec+grain*.4;
  }
  if(r>16.5)return 46-16*light;
  if(r>15.4)return 200+27*light;
  if(r>8.28) {
    if(arm<6.28)return Math.sin(phase*2)<0?162:227;
    if(arm<7.94)return 39;
    return 89-17*spec+grain*.7;
  }
  if(r>6.91)return 45+11*light;
  if(r>5.89)return 210-21*light;
  if(r>4.02)return 118+grain+27*light;
  if(r>3.31)return 67;
  return 176-x*17+y*12;
}

/** The edge dirt and seams repeat in the direction of travel, with
 * independent returns at both shoulders of the belt. */
function link(x:number,v:number,grain:number):number {
  const pitch=(x+Math.floor(Math.max(0,v-12)*.23))%8;
  if(v>24.5)return 92+grain*.348+(pitch===1?17:0);
  if(v>22)return 207+grain;
  if(v>17) {
    if(pitch===0)return 41;
    if(pitch===1)return 111;
    return fastener(pitch-4,v-20,161+grain);
  }
  if(v>15)return 66+grain;
  if(pitch===0)return 32;
  if(pitch===1)return 225+grain*.51;
  if(pitch===2)return 179+grain;
  if(pitch===3)return 91;
  return 139+grain+(v<4?19:-4);
}

function boards(x:number,y:number,u:number,v:number,grain:number):number {
  const offset=Math.sin(x*.18+.37*y)+Math.sin(.74*y-.053*x);
  const cut=(y+.083*offset)%14;
  const knot=Math.hypot((x-22)*.25,y-33);
  const curl=Math.max(0,4.9-knot);
  const fiber=Math.sin(y*4.49+offset*.63+curl*2.35);
  const stave=14*Math.sin(y*.37+.37*Math.cos(x*.16));
  let n=164+stave+grain*.79+fiber*16-3.6*curl;
  if(cut<.81 || cut>13.79)n=76+grain;
  else if(cut<1.87)n=193+grain;
  // Iron nails sunk into the two ends of each board.
  if(u>20)n=fastener(u-23.84,cut-7,n);
  if(u>26 || v>26)n-=19;
  return n;
}

// The crown of each rivet catches the same angled key. Larger clouds
// of rubbed oil and grit survive mip filtering when individual scratches
// are smaller than a pixel. The pattern is fixed in the shared R8 sheet.
function tarnish(x:number,y:number,edge:number,grain:number):number {
  const p=x+.28*y,q=y-.16*x;
  const patch=Math.sin(.31*p+.8*Math.cos(.62*q))+Math.cos(.513*q+.27*p);
  const worn=Math.max(0,5.3-edge+.83*patch);
  const chip=grain>12&&patch>.66?42:grain< -13&&patch<-.226?-56:0;
  const scrape=Math.abs(.47*x+y-39.35);
  const scratch=scrape<.46&&x>12&&x<31?grain<0?-36:48:0;
  return 158+patch*11+grain*1.32+chip+scratch-worn*(grain>13?-8:10);
}

function grille(x:number,y:number,u:number,v:number,grain:number):number {
  const bevel=Math.max(u,v);
  if(bevel>26.63)return 74+grain;
  if(bevel>25.28)return x+y<55?213:134;
  const lip=Math.max(u*.867,v,.63*u+.57*v-2);
  if(lip<13.6){
    const slat=y%5;
    return (slat===0?44:slat===1?76:slat===2?217:slat===3?158:125)+grain*.42;
  }
  if(lip<15.18)return 75+grain*.3;
  if(lip<16.42)return x+y>55?205:145;
  const n=tarnish(x,y,25.5-bevel,grain);
  return fastener(u-21,v-21,n);
}

function ribs(x:number,y:number,u:number,v:number,grain:number):number {
  if(u>26||v>26)return 87+grain;
  if(u>25||v>25)return 184+grain;
  if(v<1.7 || y===8 || y===46)return 74;
  if(v<2.7 || y===9 || y===47)return 206;
  if(y>36&&y<46){
    const slot=x%7;
    if(slot<4)return y===45?190:56+grain;
    if(slot===4)return 207;
  }
  const metal=tarnish(x,y,25-Math.max(u,v),grain);
  const studs=y<10?y-4.6:y<=36?((y-10)%10)-4.5:y-50.1;
  if(y>36||y<10)return fastener((x%12-5.5)*.76,studs,metal);
  if(u>22.7&&u<24)return 80+grain;
  return fastener((u-20.3)*.83,studs*.853,metal);
}

/** Hand-cut flutes on pale ceremonial armour. Local Y follows the long
 * axis of each greave, wing or pauldron. Two mirrored, curving channels
 * leave a raised centre ridge and a fine polished lip. */
function casing(x:number,y:number,grain:number):number {
  // Use grooves wide enough to survive the compact swatch's mip chain.
  // The curved outer seam converges on a V, with a pale return just
  // inside its shadow and a smaller, counter-curving chase in the centre.
  const t=y/55,u=Math.abs(x-27.5);
  const sweep=9.4+8.13*Math.sin(3.06*t+.139);
  const inner=u-3.06-4.12*t*t;
  const outer=u-sweep;
  const crown=27*Math.exp(-.077*u*u);
  const groove=81*Math.exp(-.167*(outer-.532)**2);
  const rim=46*Math.exp(-.171*(outer+2.846)**2);
  const returnCut=35*Math.exp(-.272*inner*inner);
  const lip=43*Math.exp(-.229*(u-23.12)**2);
  return 157+crown+rim-groove-returnCut+lip+grain*.431-
    19*Math.max(0,u-23.64)+15*Math.sin(.27*u-2.11*t);
}

export function machineSwatch(tile:Surface,x:number,y:number):number {
  const a=x-27.5,b=y-27.5,u=Math.abs(a),v=Math.abs(b);
  const salt=Math.imul((x+y*151+981) ^ (x*3467+y*8134),0x781be5bd);
  const grain=((salt>>>24)-128)*.13;
  const value=tile===Surface.Casing?casing(x,y,grain):tile===Surface.Wheel?hub(a,b,grain):
    tile===Surface.Tread?link(x,v,grain):
    tile===Surface.Timber?boards(x,y,u,v,grain):
    tile===Surface.Rivet?grille(x,y,u,v,grain):ribs(x,y,u,v,grain);
  return Math.round(Math.max(12,Math.min(232,value)));
}
