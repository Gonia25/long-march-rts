import { BREATHE, Form, OPEN, SIDES, TOP, dye, tint, type Point } from "./form";
import { Surface } from "./surfaces";
import type { Look } from "./wardrobe";

// Embroidered court attire. These detail surfaces reuse the same
// packed geometry, yaw, plume, garment and insignia channels as the
// smaller cuts. They are never evaluated as part of an animation tick.
const gilt=0xe2b45e, pale=0xffdf99, blue=0x253455, damask=0x8e242a;

export function broadCollar(f:Form,l:Look):void {
  const n=16;
  const bands=[gilt,0x743211,dye(0x104d60,3),dye(0x217d83,2),l.trim,
    0x10475b,dye(0x276483,2),0xf1cb79];
  for(let j=0;j<bands.length;j++){
    const t=j/(bands.length-1);
    const r=.294-.197*t;
    for(let i=0;i<n;i++){
      const x=Math.sin(2*Math.PI*i/n),z=Math.cos(2*Math.PI*i/n);
      const dip=Math.max(0,z);
      const y=1.205+.118*t-.189*Math.pow(dip,2.3)*(1-t);
      const d=.234-.145*t+.033*Math.sin(t*Math.PI);
      const v=f.vertex(r*x,y,.032+d*z,bands[j]!,1+.073*z,BREATHE,
        .5+.455*x,t,Surface.Grain,j===2 || j===3?0:3);
      if(!j)continue;
      const w=i===n-1?v-n+1:v+1;
      f.patch([v-n,w-n,v,w-n,w,v]);
    }
  }
  // Small alternating pins on the wide bronze lip.
  for(let i=0;i<6;i++) {
    const angle=(i-2.5)*.432;
    const x=Math.sin(angle),z=Math.cos(angle);
    const at:Point=[.284*x,1.208-.179*z**2.3,.038+.229*z];
    f.shaft(at,[at[0]+x*.017,at[1]+.011,at[2]+z*.018],.016,
      i%2?pale:0xb27228,0,gilt,4,OPEN);
  }
}

export function crownTrim(f:Form,l:Look):void {
  const p=l.period;
  f.surface=Surface.Grain;
  if(p===2){
    f.loft("y",[[0,1.484,.052,.169,.193,0x4c3028],
      [0,1.506,.052,.172,.191,gilt]],12,OPEN);
  } else if(p===3){
    f.loft("y",[[0,1.491,.045,.178,.2,0x7f411f],
      [0,1.514,.045,.183,.207,gilt],
      [0,1.548,.045,.18,.202,0x263658]],10,OPEN);
    // A braided fan below the chin, with bronze bindings.
    for(let i=-2;i<=2;i++){
      const a=Math.abs(i),x=i*.03;
      f.bend([[[x,1.316,.261-.011*a],.026,0x352327],
        [[x*1.31,1.221,.316-.024*a],.022,i%2?0x402b22:0x24161a],
        [[x*1.08,1.114,.356-.021*a],.017,gilt]],3,OPEN);
    }
  } else if(p===4){
    f.loft("y",[[0,1.481,.059,.164,.181,0x6a3921],
      [0,1.503,.055,.171,.188,gilt],
      [0,1.596,.039,.132,.168,0xaa7443],[0,1.663,.013,0,0,pale]],
      12,OPEN,Surface.Grain);
    for(const s of SIDES)f.ribbon([[[s*.034,1.504,.244],[s*.114,1.501,.186],gilt,pale],
      [[s*.018,1.597,.199],[s*.095,1.616,.132],gilt,l.trim],
      [[s*.026,1.663,.137],[s*.047,1.673,.102],pale,pale]]);
  } else if(p===5){
    // Outward-facing leaves share a raised midrib. They sit along the
    // oblique wreath between the two temples and the back of the head.
    for(const s of SIDES)for(let i=0;i<6;i++){
      const t=i/5,angle=.219+1.998*t;
      const x=Math.sin(angle),z=Math.cos(angle);
      const base:Point=[s*.185*x,1.493+.037*t,.067+.199*z];
      const tip:Point=[s*(.214*x+.066*z),1.658+.048*x-.096*t,.066+.208*z-.093*x];
      const mid:Point=[(base[0]+tip[0])*.5+s*x*.042,
        (base[1]+tip[1])*.5,.5*(base[2]+tip[2])+.036*z];
      const a=f.vertex(...base,0x784325,.882,BREATHE,.5,0,Surface.Grain,3);
      f.vertex(mid[0]+s*z*.032,mid[1],mid[2]-.039*x,gilt,1.131,BREATHE,0,.5,Surface.Grain,3);
      f.vertex(...mid,pale,1.221,BREATHE,.5,.5,Surface.Grain,3);
      f.vertex(mid[0]-s*z*.034,mid[1],mid[2]+.043*x,0xa66a2e,.992,BREATHE,1,.5,Surface.Grain,3);
      f.vertex(...tip,gilt,1,BREATHE,.5,1,Surface.Grain,3);
      if(s<0)f.patch([a,a+3,a+2,a,a+2,a+1,a+1,a+2,a+4,a+2,a+3,a+4]);
      else f.patch([a,a+1,a+2,a,a+2,a+3,a+2,a+1,a+4,a+3,a+2,a+4]);
    }
  } else if(p===6) {
    f.loft("y",[[0,1.494,.052,.19,.205,0x754325],
      [0,1.518,.049,.193,.207,gilt],[0,1.542,.049,.191,.2,0xc68b39]],11,OPEN);
    for(const s of SIDES)f.shaft([s*.131,1.548,.193],[s*.132,1.548,.219],
      .033,0x233457,.018,l.trim,6,TOP);
  } else if(p===7) {
    // Successive silk bands roll diagonally in opposite directions.
    for(const s of SIDES){
      const rows:[Point,Point,number,number][]=[];
      for(let i=0;i<=11;i++){
        const a=(i-5.5)*Math.PI/10,x=Math.sin(a),z=Math.cos(a);
        const y=1.548+s*x*.073+(s>0?.013:.089);
        rows.push([ [.237*x,y,.052+.239*z],[.225*x,y+.068,.061+.238*z],
          0xb89875,0xfff0d5 ]);
      }
      f.ribbon(rows.reverse(),false);
    }
  } else if(p===8){
    for(const s of SIDES){
      f.bend([[[-.405,1.611,.067*s],.012,gilt],
        [[-.153,1.785,.038+.142*s],.016,pale],[[.075,1.803,.038+.15*s],.014,gilt],
        [[.369,1.626,.069*s],.009,0x9e622e]],4,OPEN);
    }
  } else if(p===9 || p===10 || p===11 || p===12){
    const band=p===9?0x533728:p===10?0x654b2d:p===11?0x544d2d:0xab8553;
    const height=p===9?1.547:1.503;
    f.loft("y",[[0,height,.056,.178,.203,band],
      [0,height+.022,.053,.179,.209,tint(band,1.497)]],12,OPEN);
  }
}

// Officer's front seam, high collar and epaulettes. The moving
// shoulder and sleeve sit underneath this stationary tailored yoke.
export function courtDress(f:Form,l:Look):void {
  const p=l.period;
  f.pose=BREATHE;
  if(p===2 || p===3 || p===6 || p===7 || p>=13)return;
  const fitted=p>=8;
  const ground=p===4?0x9c6234:p===5?damask:p===8?blue:
    p===9?0x1e283d:p===10?0x604c38:p===11?0x50513a:0x9b8258;
  const rim=p===12?0xcaaa71:p===11?0x836e49:gilt;
  f.surface=Surface.Grain;
  if(fitted){
    f.loft("y",[[0,1.238,.027,.138,.136,ground],
      [0,1.291,.034,.121,.118,tint(ground,1.372)],
      [0,1.309,.033,.12,.119,rim]],10,OPEN);
    for(const s of SIDES){
      const fold: [Point,Point,number,number][]=[
        [[s*.019,.89,.178],[s*.052,.886,.168],ground,ground],
        [[s*.042,1.173,.217],[s*.172,1.227,.152],ground,tint(ground,1.36)],
        [[s*.084,1.303,.124],[s*.173,1.267,.118],rim,ground],
      ];
      f.ribbon(s<0?fold.reverse():fold,false);
      if(p!==12)for(let i=0;i<4;i++){
        const y=.942+.069*i,z=.167+.012*i;
        f.shaft([s*.069,y,z],[s*.069,y,z+.024],.014,tint(rim,.72),.012,rim,5,TOP);
      }
    }
  }
  if(p===5)return;
  f.surface=p===4?Surface.Scale:Surface.Gaiter;
  for(const s of SIDES) {
    const a=s*(p===8?.2:.219);
    const finish=p===4?0x996335:p===8?0xd5a047:ground;
    if(p===11 || p===12){
      // Light field tabs tuck into the seam. A pointed upper return
      // takes a discreet metal stud at the base of the neck.
      f.surface=Surface.Webbing;
      const canvas=p===12?0xb39969:0x595633;
      const cord=p===11?0xc29d51:0x815438;
      const strap:[Point,Point,number,number][]=[
        [[s*.103,1.291,.071],[s*.12,1.293,-.03],cord,canvas],
        [[s*.212,1.327,.085],[s*.205,1.316,-.026],dye(canvas,2),cord],
        [[s*.291,1.297,.086],[s*.29,1.282,-.012],canvas,canvas],
        [[s*.341,1.23,.083],[s*.332,1.252,-.009],tint(canvas,.556),cord],
      ];
      f.ribbon(strap);
      f.shaft([s*.164,1.286,.038],[s*.161,1.327,.036],.021,0x715533,.017,0xf3c06e,5,TOP);
      if(p===12){
        // A short gusseted pocket on the service jacket.
        f.loft("y",[[s*.121,.959,.184,.069,.028,0x79674a],
          [s*.127,1.089,.193,.071,.031,canvas],
          [s*.122,1.117,.191,.067,.022,0xd2b47a]],4,TOP,Surface.Tunic);
      }
      continue;
    }
    if(p===10){
      f.surface=Surface.Knot;
      f.loft("y",[[s*.253,1.198,.036,.089,.104,0x3a2e21],
        [s*.23,1.284,.037,.094,.112,dye(0x624733,2)],
        [s*.18,1.302,.031,.077,.09,0xaf8a5a]],6,TOP);
      continue;
    }
    f.loft("y",[
      [a*1.173,p===4?1.139:1.194,.042,.087,.112,tint(finish,.72)],
      [a*1.083,1.251,.034,.108,.129,dye(finish,3)],
      [a,1.301,.023,.077,.092,rim],[a*.861,1.316,.012,0,0,ground],
    ],7,OPEN);
    if(p===8 || p===9){
      // A curved row of tassels, longer on the dress bicorne coat.
      const length=p===8?.087:.054;
      const thread=p===8?0xd2953e:0xbc8337;
      f.surface=Surface.Grain;
      for(let i=0;i<7;i++){
        const t=i*.445+.183;
        const x=a+s*.106*Math.sin(t),z=.038+.132*Math.cos(t);
        const y=1.228-.022*Math.sin(t);
        f.bend([[[x,y,z],.011,0xffde8c],
          [[x+s*.017,y-length,z-.008],.015,p===8 && i%3===0?dye(0x783727,1):i%2?thread:0xae732b]],3,OPEN);
      }
    }
  }
}

// Swept collars for the six late leaders. A folded return, a narrow
// luminous fillet and a sculpted edge curve from the throat to the
// shoulder. The two sides can end at different heights.
export function mantleGuard(f:Form,l:Look,height:number,extent:number,
  shell:number,accent:number,asymmetric:boolean):void {
  const root=f.mark, p=l.period;
  const fitted=p===13 || p===14;
  const tall=p===17 || p===16;
  for(const s of SIDES) {
    // The early field coats use a single raised gorget or a
    // folded triangular lapel. Later cuts flare into a high petal,
    // an open swept fin, a stepped slab and a half-orbit.
    const reach=asymmetric && s>0?p===13?.38:p===16?.333:.574:1;
    const w=extent*reach;
    const h=height*reach;
    const y=1.262+h;
    const depth=p===16?-.303:p===18?-.333:p===13?-.114:p===17?-.191:-.166;
    const point:Point=[s*w,y,depth];
    const arc=(x:number,t:number):Point=>{
      const high=t*t,mid=4*t*(1-t),gap=1-t;
      const crest=(.082+(fitted?.138:.168)*x)*gap*gap+mid*(.099+x*(fitted?.087:.141))+
        high*(.097+(w-.097)*x);
      const plate=1.172-(p===17?.104:p===14?.152:p===13 && s>0?.067:0)+.051*x;
      const lip=1.299+x*(y-1.299);
      const bevel=p===13?-.013:p===14?.044:p===15?.122:p===16?.028:p===17?.053:.138;
      const roll=p===15 || p===18?Math.sin(Math.PI*x)*.054:
        p===17?x>.7?.06:-.023:p===13?.072*Math.sin(x*4.313):.016;
      const rise=plate+(lip-plate)*t+bevel*mid+roll*t;
      const z=.226-.12*x+(depth-.226+.137*x)*high-
        .052*Math.sin(x*Math.PI)*mid+.061*gap*mid;
      const channel=p===14?Math.abs(.5-x)*.053:p===17?.041*Math.cos(x*9.415):0;
      const elbow=p===15?.095:p===17?.134:p===18?.109:p===13?.058:.021;
      return [s*(crest+elbow*mid*x*reach),rise,z+channel-.023*mid];
    };
    for(const reverse of [false,true]){
      const start=f.mark;
      for(const t of [0,.204,.487,.717,.912,1]){
        for(let i=0;i<5;i++){
          const u=i*.25;
          const [x,y,z]=arc(u,t);
          const edge=i===4 || t===1;
          const value=reverse?tint(shell,.603):edge?accent:
            i===1?dye(tint(shell,1.187),3):i===3?tint(shell,.747):shell;
          const a=f.vertex(x,y,z-(reverse?.019:0),value,
            1+.119*Math.sin(u*Math.PI),BREATHE,u,t,p===13?Surface.Mantle:p===14?Surface.Webbing:Surface.Ceramic,fitted?0:2);
          if(i===0 || a-start<5)continue;
          if((s<0)!==reverse)f.patch([a-6,a-1,a-5,a-1,a,a-5]);
          else f.patch([a-6,a-5,a-1,a-5,a,a-1]);
        }
      }
    }
    f.surface=Surface.Grain;
    const edge:[Point,Point,number,number][]=[];
    for(const t of [0,.204,.487,.717,.912,1]) {
      const [x,y,z]=arc(1,t);
      edge.push([[x,y,z+.004],[x,y,z-.02],accent,tint(accent,.748)]);
    }
    f.ribbon(s<0?edge.reverse():edge);
    if(p===15 || tall || p===18){
      f.surface=p===15?Surface.Rosette:Surface.Orbit;
      const tintA=p===18?0xffffc0:p===15?0xffcfac:l.glass;
      const blade:[Point,Point,number,number][]=[
        [[s*.149,1.063,.187],[s*.196,1.081,.159],tintA,shell],
        [[s*.226,1.203,.166],[s*(p===16?.234:p===17?.433:.357),1.151,.062],shell,dye(shell,2)],
        [[s*.179,1.307,.007],[s*(w+.042),y-.071,depth+.052],accent,tintA],
        [[s*.188,1.326,-.077],point,shell,accent],
      ];
      f.ribbon(blade);
    }
  }
  f.drape(root,1.224,-height,"plume");
}
