import { broadCollar, courtDress, crownTrim, mantleGuard } from "./finery";
import { seatHead } from "./profiles";
import { cut } from "./anatomy";
import { BREATHE, Form, OPEN, SIDES, TOP, dye, tint, type Point } from "./form";
import { badge, embroidery } from "./mantles";
import { Surface } from "./surfaces";
import type { Look } from "./wardrobe";

const GOLD=0xffce68, PALE=0xffebc3, DARK=0x1d1925, CARMINE=0xb62234;
type Strip=[Point,Point,number,number][];

/** Curved, open metalwork. Taper the ends so even paired arcs still read
 * as a crescent rather than a solid disc at battle scale. */
export function arc(f:Form,at:Point,rx:number,ry:number,width:number,
  from:number,to:number,color:number,segments:number,skew=0,inset=false):void {
  const [x,y,z]=at, rows:Strip=[];
  for(let i=0;i<=segments;i++){
    const t=i/segments, angle=from+(to-from)*t;
    const px=Math.cos(angle), py=Math.sin(angle);
    const w=width*(.23+.77*Math.sin(Math.PI*t));
    const depth=z+skew*px;
    rows.push([[x+px*rx,y+py*ry,depth],[x+px*(rx-w),y+py*(ry-w),depth],
      color,i%2?tint(color,.66):tint(color,1.3)]);
  }
  f.surface=Surface.Grain;
  if(inset)f.ribbon(rows.reverse(),false);
  else f.ribbon(rows);
}

/** A plume bent aft in three elliptical sections. The socket remains
 * attached to the crown. The tip responds to acceleration and stride. */
export function plume(f:Form,ink:number,y:number,height:number,reach:number,
  base=GOLD,lean=-.08):void {
  const mark=f.mark;
  f.surface=Surface.Pelt;
  const root:Point=[0,y,.051], mid:Point=[lean*.37,y+height,-.06];
  const tip:Point=[lean,y+height*.48,-reach];
  if(f.inspection) {
    // Rachis and two feather edges. The narrow plume of a general
    // sweeps out wider and turns down later than a low laurel spray.
    const size=height/.31, hue=tint(ink,1.142);
    const widths=[.03,.057,.077,.074,.058,.033,.013];
    const rows:[Point,Point,number,number][]=[];
    for(let j=0;j<7;j++) {
      const t=j/6;
      const x=lean*(.942*t+.195*Math.sin(t*Math.PI));
      const z=.051-(reach+.051)*t;
      const h=1-(t<.5?Math.pow(1-2*t,3):.52*(2*t-1)**2);
      const center=y+h*height;
      const radius=widths[j]!;
      const fletching=radius*(.832+size*.64);
      rows.push([[x-radius*.31,center-fletching,z],[x+radius*.25,center+fletching,z-.059],
        j===0?base:tint(ink,.548),t>.88?tint(ink,.745):hue]);
    }
    for(const s of SIDES) {
      const barbs:[Point,Point,number,number][]=[];
      for(let j=0;j<rows.length;j++){
        const [a,b,c,d]=rows[j]!;
        const shaft:Point=[a[0]+s*widths[j]!,a[1]*.51+b[1]*.49,a[2]-.017];
        const rootColor=j===0?base:tint(ink,j%2===1?.969:1.071);
        barbs.push([shaft,b,rootColor,d],[a,shaft,c,rootColor]);
      }
      for(let i=0;i<2;i++){
        const strips=barbs.filter((_,j)=>j%2===i);
        f.ribbon(s<0?strips.reverse():strips,false);
      }
    }
  } else if(f.close) {
    f.loft("z",[[...tip,0,0,tint(ink,.68)],
      [lean*.81,y+height*.95,-reach*.59,.051,.08,ink],
      [...mid,.061,.092,tint(ink,1.21)],[...root,.042,.033,base]],f.inspection?6:3,TOP);
  } else f.loft("z",[[...tip,0,0,ink],[...mid,.071,.11,ink],[...root,0,0,base]],3);
  f.drape(mark,.051,reach+.051,"flag");
}

/** Raised collars and pauldrons use a peaked upper edge instead of the
 * square shoulder blocks shared by the old infantry and commander rigs. */
function wings(f:Form,l:Look,height:number,extent:number,
  shell:number,accent:number,asymmetric=false):void {
  if(f.inspection)return mantleGuard(f,l,height,extent,shell,accent,asymmetric);
  const mark=f.mark, p=l.period;
  const wide=p===17, fitted=p===13 || p===14;
  for(const s of SIDES) {
    f.surface=Surface.Ceramic;
    const reach=asymmetric && s>0?.57:1;
    const x=s*extent*reach;
    const y=1.247+height*reach;
    const point:Point=[x,y,p===16?-.291:p===18?-.231:-.157];
    const front:Point=[s*(fitted?.112:.138),wide?1.106:1.175,.213];
    const edge:Point=[s*(wide?.488:fitted?.338:.413),wide?1.146:1.214,.062];
    const nape:Point=[s*(wide?.17:.117),1.348,-.065];
    if(f.close) {
      f.ribbon([[front,edge,shell,tint(shell,.55)],
        [[s*.163,1.318,.025],[x*(wide?.971:.862),y-(fitted?.026:.072),-.075],accent,shell],
        [nape,point,tint(shell,.81),accent]]);
      f.surface=Surface.Grain;
      f.fabric([point,[x*.857,y-.069,-.047],edge],accent);
      if(wide || p===15) {
        f.surface=p===15?Surface.Rosette:Surface.Star;
        f.ribbon([[[s*.239,1.083,.177],[s*.429,1.035,.116],shell,accent],
          [[s*.225,1.237,.159],[s*(wide?.562:.503),1.246,.067],accent,shell],
          [nape,[x*1.08,y-.123,-.129],shell,accent]]);
      }
    } else f.fabric([front,edge,point],shell);
  }
  f.drape(mark,1.224,-height,"plume");
}

/** Small floating quadrilateral stars. The shared ornament joint supplies
 * the quiet drift and the expansion during a confirmed gesture. */
export function jewel(f:Form,at:Point,r:number,ink:number):void {
  const [x,y,z]=at, start=f.mark;
  f.surface=Surface.Grain;
  f.loft("y",[[x,y-r,z,0,0,ink],[x,y,z,r*.594,r*.597,tint(ink,1.27)],[x,y+r,z,0,0,ink]],3);
  f.drape(start,y,r,"ornament");
}

function astrolabe(f:Form,l:Look):void {
  // A tilted orbit breaks behind the shoulder, then continues as an
  // angular constellation. The two crescents sit ahead of that plane.
  const mark=f.mark;
  const light=0xffedc9, moon=0xffd26d;
  arc(f,[0,1.542,-.258],.724,.412,.046,-.568,3.407,l.glass,f.inspection?24:f.close?9:4,.22);
  f.drape(mark,1.365,.3,"ornament");
  if(f.close) {
    const filigree=f.mark;
    arc(f,[-.132,1.753,.163],.213,.218,.065,1.574,5.626,moon,f.inspection?15:5,-.076);
    arc(f,[-.033,1.704,.176],.177,.172,.045,1.909,5.917,light,f.inspection?13:4,-.062);
    f.drape(filigree,1.539,-.33,"plume");
    jewel(f,[-.554,1.822,-.417],.087,l.glass);
    jewel(f,[.655,1.739,-.078],.083,light);
  }
  jewel(f,[0,1.996,-.247],.151,light);
}

/** Tailored command uniforms, independent of names, likenesses or stats. */
export function regalia(f:Form,l:Look):void {
  const p=l.period;
  const crown=f.mark;
  f.pose=BREATHE;
  f.surface=Surface.Helmet;
  switch(p) {
    case 2: {
      // Interlocking red and pale crowns, with a turquoise front inlay.
      f.loft("y",[[0,1.493,.03,.164,.174,GOLD],[-.046,1.682,-.036,.14,.121,CARMINE],
        [-.053,1.828,-.084,.092,.057,CARMINE]],f.inspection?9:f.close?5:3,TOP,Surface.Mantle);
      f.loft("y",[[.027,1.525,.107,.099,.131,PALE],[.011,1.823,.061,.068,.071,0xfffcdd],
        [.018,1.93,.085,0,0,GOLD]],f.inspection?9:f.close?4:3,TOP,Surface.Grain);
      if(f.close)badge(f,[.021,1.617,.223],.06,GOLD,0x299eab,Surface.Palmette);
      break;
    }
    case 3: {
      f.loft("y",[[0,1.488,.038,.171,.194,l.trim],[0,1.607,.031,.173,.172,0xa96a47],
        [0,1.726,-.064,.102,.127,0x26456c]],f.inspection?10:f.close?6:4,TOP,Surface.Knot);
      if(f.close)for(const s of SIDES) {
        f.surface=Surface.Pelt;
        f.bend([[[s*.116,1.546,.032],.079,0x2c1817],[[s*.163,1.349,.027],.071,0x463331],
          [[s*.204,1.205,.108],.057,l.trim],[[s*.173,1.094,.157],.029,0x2f1e18]],3);
        f.surface=Surface.Grain;
        f.panel([[s*.05,1.51,.238],[s*.126,1.495,.167],[s*.108,1.56,.171],
          [s*.012,1.556,.239]],GOLD,s<0);
      }
      break;
    }
    case 4:
      plume(f,CARMINE,1.585,.343,.561,PALE);
      if(f.close)plume(f,0xffd2a4,1.573,.209,.516,GOLD,.077);
      if(f.close)for(const s of SIDES) {
        f.fabric([[s*.073,1.304,.186],[s*.17,1.45,.052],[s*.158,1.563,.181]],l.trim);
      }
      break;
    case 5: {
      plume(f,dye(0x47267a,1),1.564,.243,.493,PALE,-.119);
      f.surface=Surface.Laurel;
      for(const s of SIDES) {
        const a:Point=[s*.016,1.496,.254], b:Point=[s*.178,1.491,.093];
        const laurel:Strip=[[a,[s*.044,1.636,.237],GOLD,PALE],
          [b,[s*.232,1.708,.054],l.metal,GOLD],
          [[s*.074,1.546,-.103],[s*.088,1.594,-.129],GOLD,PALE]];
        if(f.close) {
          laurel.splice(1,0,[[s*.116,1.491,.197],[s*.151,1.591,.184],l.metal,GOLD]);
          laurel.splice(3,0,[[s*.157,1.505,-.019],[s*.217,1.616,-.041],GOLD,PALE]);
        }
        f.ribbon(laurel);
      }
      break;
    }
    case 6: {
      f.loft("y",[[0,1.469,.061,.175,.183,GOLD],[0,1.601,.044,.18,.181,0x405072],
        [0,1.686,.025,.146,.119,GOLD]],f.inspection?10:f.close?6:4,TOP,Surface.Scale);
      for(const s of [-1,0,1]){
        const end:Point=[s*.281,s?1.839:1.996,-.062];
        if(f.close)f.loft("y",[[s*.118,1.627,.045,.058,.047,l.metal],
          [s*.208,s?1.754:1.861,.021,.093,.069,GOLD],[...end,0,0,PALE]],f.inspection?6:3,OPEN);
        else f.shaft([s*.098,1.61,.045],end,.091,GOLD,0,PALE,3,OPEN);
      }
      break;
    }
    case 7: {
      f.loft("y",[[0,1.487,.067,.178,.196,0xb58257],[0,1.601,.061,.246,.246,0xffefd7],
        [0,1.738,.049,.186,.17,0xeccd99],[0,1.814,.057,.12,.099,CARMINE]],f.inspection?14:f.close?7:4,TOP,Surface.Mantle);
      plume(f,PALE,1.697,.297,.317,GOLD,-.178);
      if(f.close) {
        f.surface=Surface.Mantle;
        // A broad white fold wraps diagonally into the ruby crown.
        f.ribbon([[[.199,1.686,.177],[.139,1.776,.161],0xfff0d7,0xc79962],
          [[-.034,1.617,.315],[-.079,1.758,.236],0xffe6c1,0xfffbef],
          [[-.169,1.539,.24],[-.182,1.642,.167],0xe1b786,0xffebce]],false);
        badge(f,[-.074,1.646,.328],.081,GOLD,dye(0x207486,5),Surface.Rosette);
      }
      break;
    }
    case 8: {
      // Bicorne with swept corners, raised central bow and turned gold edge.
      const hat=0x161b2f;
      for(const s of SIDES) {
        f.surface=Surface.Grain;
        f.ribbon([
          [[-.426,1.586,s*.045],[ -.413,1.627,s*.061],hat,GOLD],
          [[-.15,1.489,s*.176+.044],[-.102,1.812,s*.132+.035],hat,hat],
          [[.14,1.489,s*.176+.044],[.076,1.815,s*.134+.035],hat,hat],
          [[.393,1.586,s*.045],[.389,1.627,s*.061],hat,GOLD],
        ]);
      }
      if(f.close) {
        f.surface=Surface.Grain;
        f.ribbon([[[-.393,1.624,.078],[-.398,1.587,.078],l.trim,GOLD],
          [[-.102,1.814,.176],[-.112,1.772,.182],GOLD,0x8d5725],
          [[.076,1.816,.178],[.081,1.772,.183],GOLD,0x8d5725],
          [[.385,1.631,.076],[.389,1.601,.072],l.trim,GOLD]],false);
        f.surface=Surface.Helmet;
        f.loft("y",[[0,1.608,.046,.16,.154,hat],[0,1.797,.046,.115,.141,hat]],f.inspection?8:4);
        badge(f,[.078,1.705,.221],.066,CARMINE,PALE,Surface.Sun);
      }
      break;
    }
    case 9:
      if(f.inspection){
        // Pinch the front of the crown and roll up the outer brim.
        // There is a small reverse curve before the line of the band.
        const n=13,root=f.mark;
        f.surface=Surface.Grain;
        for(const [height,rx,rz,ink] of [
          [1.51,.28,.278,0x362623],[1.531,.29,.282,0x583427],
          [1.556,.164,.163,0x3d2926],[1.667,.148,.137,0x34242a],[1.736,.132,.126,0x211926],
        ] as const) {
          const start=f.mark;
          for(let i=0;i<n;i++){
            const angle=i*2*Math.PI/n,x=Math.sin(angle),z=Math.cos(angle);
            const brim=height<1.55;
            const curl=brim?.047*x*x+.027*z*z-.018*z:0;
            const pinch=brim?0:Math.max(0,z)*.011;
            f.vertex(rx*x-.026,height+.031*x-.006*z+curl,
              .056+rz*z-pinch,ink,.899+.124*z,BREATHE,.5+x*.462,.5+z*.462);
            const a=start+i,b=start+(i+1)%n;
            if(start>root)f.patch([a-n,b-n,a, b-n,b,a]);
          }
        }
        const tip=f.vertex(-.023,1.709,.023,0x392825,1,BREATHE);
        for(let i=0;i<n;i++)f.triangle(tip-n+i,tip-n+(i+1)%n,tip);
      } else f.loft("y",[[0,1.503,.059,.287,.283,DARK],[-.009,1.533,.061,.291,.302,0x302637],
        [-.018,1.549,.044,.159,.143,0x6a4625],[-.032,1.721,.024,.141,.136,0x29253e]],
        f.close?7:4,TOP,Surface.Gaiter);
      if(f.close){
        f.loft("y",[[-.023,1.552,.044,.177,.154,l.trim],
          [-.021,1.592,.039,.171,.156,0x9a6636]],7,OPEN,Surface.Check);
        badge(f,[.049,1.626,.182],.048,GOLD,0x845326,Surface.Wings);
      }
      break;
    case 10:
      f.loft("y",[[0,1.508,.046,.16,.184,0x201c1f],[.008,1.633,.048,.211,.213,0x2c2526],
        [.013,1.793,.057,.183,.187,0x564032]],f.inspection?12:f.close?7:4,TOP,Surface.Pelt);
      if(f.close) {
        f.loft("y",[[0,1.499,.051,.172,.181,0x745244],[0,1.541,.046,.187,.198,0xbe8e58]],
          f.inspection?11:7,OPEN,Surface.Knot);
        badge(f,[.013,1.609,.246],.071,0x986635,0xa11e26,Surface.Star);
      }
      break;
    case 11:
      if(f.close) {
        f.loft("y",[[0,1.469,.054,.163,.187,0x25231c],[0,1.518,.058,.172,.192,0x524f37],
          [-.007,1.611,.069,.218,.225,0x595b3a],[-.017,1.653,.036,.183,.16,0x34382a]],
          f.inspection?12:7,TOP,Surface.Tunic);
        f.surface=Surface.Grain;
        f.ribbon([[[ -.157,1.474,.139],[-.154,1.492,.149],0x191818,0x54432a],
          [[-.083,1.468,.319],[-.078,1.498,.249],0x291e19,0x705527],
          [[.09,1.469,.312],[.089,1.498,.249],0x291e19,0x705527],
          [[.155,1.474,.144],[.159,1.494,.151],0x191818,0x54432a]]);
        badge(f,[.003,1.572,.299],.052,PALE,GOLD,Surface.Star);
      }
      break;
    case 12:
      f.loft("y",[[0,1.488,.053,.17,.212,0x594c32],[-.004,1.546,.048,.213,.223,0xb89663],
        [.026,1.636,.031,.151,.149,0xaf9c74]],f.inspection?10:f.close?6:3,TOP,Surface.Tunic);
      if(f.close) {
        f.surface=Surface.Webbing;
        f.fabric([[-.168,1.518,.149],[.168,1.518,.149],[.137,1.476,.352],[-.137,1.476,.352]],0x907646);
      }
      break;
    case 13:
      wings(f,l,.342,.32,0x572a50,0x94d8ff,true);
      if(f.close) {
        badge(f,[-.269,1.338,.123],.081,0xe7d59b,0x8cdfeb,Surface.Star);
        f.surface=Surface.Grain;
        f.fabric([[-.31,1.531,-.139],[-.217,1.33,.095],[-.145,1.364,.164]],GOLD);
      }
      break;
    case 14:
      wings(f,l,.154,.337,0x16645a,GOLD);
      if(f.close){
        const knot=f.mark;
        badge(f,[0,.847,.179],.102,0xf5d792,0x96edff,Surface.Knot);
        f.drape(knot,.937,.195);
        f.surface=Surface.Grain;
        for(const s of SIDES) {
          f.fabric([[0,1.128,.286],[s*.156,1.298,.197],[s*.11,1.166,.239]],GOLD);
          f.fabric([[0,1.128,.286],[s*.11,1.166,.239],[s*.037,1.033,.263]],0xb07d32);
        }
      }
      break;
    case 15:
      wings(f,l,.265,.548,0x7d315a,PALE);
      if(f.close)badge(f,[-.107,1.276,.216],.09,GOLD,l.glass,Surface.Knot);
      break;
    case 16:
      wings(f,l,.427,.448,0x114b56,l.glass,true);
      arc(f,[.046,1.181,.268],.127,.128,.057,1.89,5.796,GOLD,f.close?5:3);
      if(f.close) {
        const stars=f.mark;
        f.surface=Surface.Grain;
        for(const s of SIDES) {
          f.panel([[s*.09,1.126,-.264],[s*.243,1.292,-.148],[s*.205,1.219,-.209]],PALE,s>0);
          f.panel([[s*.106,1.153,-.257],[s*.269,.946,-.378],[s*.209,.948,-.378]],l.glass,s<0);
        }
        f.drape(stars,1.269,1.174);
      }
      break;
    case 17:
      wings(f,l,.389,.568,0x40235b,GOLD);
      for(const s of SIDES) {
        jewel(f,[s*.432,1.531,-.001],.116,l.glass);
        if(f.close)jewel(f,[s*.527,1.387,.098],.068,GOLD);
      }
      break;
    case 18:
      astrolabe(f,l);
      wings(f,l,.207,.548,0x293564,0xffd18a,true);
      break;
  }
  if(f.inspection)crownTrim(f,l);
  if(p<=12)seatHead(f,l,cut(l,"leader"),crown);
  if(!f.close)return;
  if(f.inspection)courtDress(f,l);
  if(p<=12) {
    dress(f,l);
    return;
  }
  // Two independent arcs frame the medallion and leave the chin visible.
  f.surface=embroidery(l);
  const sash=l.metal, facing=l.glass;
  for(const s of SIDES) {
    const chain:[Point,Point,number,number][]=[[[s*(p===13?.008:.012),p===17?.986:1.026,.218],
        [s*(p===17?.133:p===14?.036:.072),p===14?.962:1.021,.215],sash,l.trim],
      [[s*(p===13?.092:p===14?.158:.184),p===18?1.284:1.202,.213],
        [s*(p===15?.316:p===18?.269:.242),1.22,.16],facing,sash],
      [[s*.146,1.307,.104],[s*.245,1.302,.074],l.trim,sash]];
    f.ribbon(s<0?chain.reverse():chain,false);
  }
  // Individually fitted hero insignia, never a body resculpt or reclassification.
  const insignia=f.mark;f.surface=Surface.Grain;
  if(p===13)arc(f,[.082,1.052,.247],.083,.087,.032,.18,2.01,0xd7e9f2,4,.024);
  else if(p===14){
    f.ribbon([[[.193,1.29,.189],[.25,1.32,.147],0xb8deeb,PALE],
      [[.248,1.37,.094],[.303,1.41,.023],PALE,0x97e2e8],[[.315,1.39,-.06],[.353,1.42,-.079],0xc2eced,GOLD]],false);
  }else if(p===15){
    for(let i=0;i<7;i++){const a=i*2*Math.PI/7+.22,x=.068*Math.cos(a),y=.984+.068*Math.sin(a);
      f.fabric([[x,y+.025,.253],[x+.018,y,.259],[x,y-.025,.253]],i%2?PALE:GOLD);
    }
  }else if(p===16){
    for(let i=0;i<3;i++){const x=.105+i*.047,y=1.14+i*.046;
      f.fabric([[x-.039,y-.04,.218],[x+.021,y+.04,.221],[x+.049,y+.065,.19],[x+.015,y-.014,.232]],i===1?PALE:0x7cc6ab);
    }
  }else if(p===17){
    for(let i=0;i<3;i++){const a=i*2*Math.PI/3;
      arc(f,[0,1.031,.247],.10,.10,.043,a+.1,a+1.8,i===0?PALE:GOLD,i===0?1:2,.012);
    }
  }else if(p===18){
    for(const [x,y,w,h] of [[-.071,1.12,.038,.061],[0,1.137,.045,.082],[.068,1.113,.036,.051]])
      f.fabric([[x!-w!,y!,.253],[x!,y!+h!,.259],[x!+w!,y!,.254]],x===0?PALE:GOLD);
  }
  f.drape(insignia,1.16,.165,"ornament");
}

/** Shoulder to hip, clear of the moving elbow. A loose lower edge can
 * lift on a stride while the fixed brooch remains pinned to the coat. */
function baldric(f:Form,field:number,edge:number,reverse=false):void {
  const s=reverse?-1:1, start=f.mark;
  f.surface=Surface.Mantle;
  const rows:Strip=[
    [[s*.068,.797,.17],[s*.184,.845,.135],edge,field],
    [[-s*.139,1.087,.218],[s*.029,1.141,.249],field,field],
    [[-s*.247,1.261,.155],[-s*.119,1.298,.162],edge,field],
  ];
  f.ribbon(reverse?rows.reverse():rows,false);
  f.drape(start,1.249,.52);
}

function dress(f:Form,l:Look):void {
  const p=l.period;
  switch(p) {
    case 2:
      f.surface=Surface.Palmette;
      // Successive bright and dark concentric tiers, broad over the
      // shoulder and narrow against the throat.
      if(f.inspection)broadCollar(f,l);
      else f.loft("y",[[0,1.055,.046,.253,.194,l.trim],
        [0,1.109,.046,.307,.214,0x069591],
        [0,1.201,.031,.376,.207,dye(0x056375,3)],
        [0,1.279,.022,.28,.189,PALE],
        [0,1.321,.037,.13,.141,l.trim]],7,OPEN);
      badge(f,[0,1.093,.261],.076,GOLD,0x1f586a,Surface.Sun);
      break;
    case 3: {
      baldric(f,dye(0x203b70,4),l.metal,true);
      f.surface=Surface.Wings;
      f.loft("y",[[0,1.167,.018,.298,.189,0x653c32],
        [0,1.283,.018,.325,.155,l.metal],[0,1.342,-.027,.154,.118,0xffd088]],f.inspection?12:7,OPEN);
      const knot=f.mark;
      badge(f,[-.068,.829,.187],.122,l.trim,dye(0x303677,5),Surface.Rosette);
      f.drape(knot,.943,.23);
      break;
    }
    case 4:
      baldric(f,0x7d181f,GOLD);
      badge(f,[-.218,1.258,.254],.122,GOLD,0x69212d,Surface.Star);
      break;
    case 5:
      f.surface=Surface.Mantle;
      f.loft("y",[[-.247,1.157,.015,.109,.126,0x892428],
        [-.211,1.239,.006,.139,.167,CARMINE],[-.151,1.319,-.039,0,0,GOLD]],f.inspection?10:4,OPEN);
      baldric(f,0x9f202c,0xec4342);
      badge(f,[-.212,1.226,.202],.123,GOLD,0xd19339,Surface.Sun);
      break;
    case 6:
      f.surface=Surface.Knot;
      for(const s of SIDES) {
        const trim:Strip=[[[s*.198,1.138,.126],[s*.339,1.118,.103],l.trim,l.trim],
          [[s*.127,1.308,.159],[s*.412,1.292,.032],l.cloth,l.cloth],
          [[s*.158,1.309,-.052],[s*.322,1.224,-.128],l.trim,l.metal]];
        f.ribbon(s<0?trim.reverse():trim,false);
      }
      badge(f,[0,1.113,.212],.107,l.trim,dye(0x224572,3),Surface.Knot);
      break;
    case 7: {
      const cloak=f.mark;
      for(const s of SIDES) {
        const panel:Strip=[
          [[s*.091,.104,.255],[s*.321,.139,.088],GOLD,l.trim],
          [[s*.079,.691,.199],[s*.307,.715,.127],0x742124,dye(0x562334,3)],
          [[s*.101,1.208,.246],[s*.321,1.167,.119],l.trim,0x442f30],
          [[s*.156,1.321,.116],[s*.276,1.297,-.091],l.metal,0x704132],
        ];
        f.surface=Surface.Rosette;
        f.ribbon(s<0?panel.reverse():panel,false);
      }
      f.drape(cloak,1.269,1.2);
      badge(f,[-.177,1.21,.273],.104,0x5a2931,dye(0x17365a,4),Surface.Rosette);
      arc(f,[-.184,1.232,.292],.134,.141,.066,1.72,5.354,GOLD,5,0,true);
      break;
    }
    case 8:
      baldric(f,CARMINE,0xe1423c,true);
      badge(f,[.114,1.141,.246],.081,GOLD,PALE,Surface.Sun);
      break;
    case 9:
      baldric(f,0x82232d,0xecab45);
      for(const i of [-1,0,1]) {
        f.loft("z",[[.101+i*.064,1.169,.197,.038,.049,0xb8893e],
          [.101+i*.064,1.169,.242,0,0,GOLD]],5,OPEN,Surface.Grain);
      }
      break;
    case 10:
      f.surface=Surface.Tunic;
      for(const s of SIDES) {
        const front:Strip=[
          [[s*.014,.754,.177],[s*.163,.693,.119],l.lining,l.lining],
          [[s*.012,1.077,.203],[s*.123,1.115,.194],0x817561,l.lining],
          [[s*.111,1.298,.167],[s*.203,1.26,.146],0x9c835d,0x715b46],
        ];
        f.ribbon(s<0?front.reverse():front,false);
      }
      badge(f,[0,1.189,.246],.098,0xc28b46,0x4c382a,Surface.Star);
      break;
    case 11:
      baldric(f,0x704226,0x442918,true);
      for(const s of SIDES)badge(f,[s*.113,1.241,.224],.057,PALE,l.lining,Surface.Star);
      badge(f,[-.291,1.173,.138],.099,l.trim,dye(0x8c4129,5),Surface.Wings);
      badge(f,[0,.861,.164],.068,GOLD,l.lining,Surface.Knot);
      break;
    case 12:
      f.surface=Surface.Webbing;
      f.ribbon([[[-.216,.836,.121],[.207,.835,.125],l.lining,l.lining],
        [[-.223,1.113,.183],[.219,1.114,.176],0x9e8d69,0xb69b69],
        [[-.143,1.252,.225],[.176,1.222,.213],l.cloth,l.cloth]],false);
      badge(f,[.247,1.251,.161],.096,l.trim,0x64462f,Surface.Sun);
      badge(f,[-.122,1.174,.24],.068,PALE,0xfff1bd,Surface.Check);
      badge(f,[.124,1.171,.244],.078,l.trim,dye(0x446557,5),Surface.Wings);
      break;
  }
}
