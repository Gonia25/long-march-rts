import { BREATHE, Form, SIDES, dye, tint, type Point } from "./form";
import { badge, streamer } from "./mantles";
import { arc, jewel } from "./regalia";
import { Surface } from "./surfaces";
import type { Look } from "./wardrobe";

const NIGHT=0x191724, PEARL=0xffeed9, GOLD=0xffc971;
type Strip=[Point,Point,number,number][];

/** Secondary cut into the faceplate. The shell supplies the primary
 * opening and bevel. The additional inlay turns with the same head. */
export function visor(f:Form,l:Look):void {
  const id=l.id;
  f.surface=Surface.Grain;
  if(id==="merc_void_saboteur" || id==="merc_phantom_saboteur"){
    const voidMask=id==="merc_void_saboteur";
    arc(f,[voidMask?0:.041,1.467,.309],voidMask?.139:.078,.111,.037,
      voidMask?3.16:1.55,voidMask?6.23:4.83,voidMask?0xd4acf9:PEARL,5,voidMask?0:-.024);
  } else if(id==="merc_rogue_exo" || id==="exo_breacher"){
    const cheek=id==="merc_rogue_exo"?0x7f3327:0xd89d3b;
    f.ribbon([[[ -.106,1.369,.161],[-.128,1.418,.175],NIGHT,cheek],
      [[-.042,1.297,.207],[-.047,1.383,.228],0x4b4440,cheek],
      [[.058,1.298,.208],[.067,1.381,.213],NIGHT,0x6c6058]],false);
  } else if(id==="rail_sniper" || id==="phase_sniper"){
    const ghost=id==="phase_sniper";
    const point:Point=ghost?[.247,1.556,-.192]:[-.201,1.554,-.173];
    f.fabric([[.129,1.413,.242],[.061,1.482,.291],point],ghost?0xb584ff:0x96dfce);
  }
}

/** Independent pieces suspended in an open, oblique arc. The varying
 * heights and depths keep the crown readable from above and in profile. */
function fragments(f:Form,l:Look,petals:boolean):void {
  const n=petals?f.close?7:4:f.close?9:5;
  for(let i=0;i<n;i++) {
    const t=-.264+(petals?3.62:4.25)*i/(n-1);
    const x=Math.cos(t), y=Math.sin(t);
    const at:Point=[x*(petals?.298:.332),1.568+y*(petals?.291:.253),-.091+x*.176];
    const radius=petals?.073+(i%2?.018:0):.034+i%3*.011;
    const ink=i%2===0?l.glass:petals?PEARL:0xff94d2;
    if(petals && f.close)jewel(f,at,radius,ink);
    else {
      const [a,b,c]=at;
      const start=f.mark;
      f.surface=Surface.Grain;
      f.fabric([[a-radius,b,c-.014],[a,b-radius,c+.024],[a+radius,b,c+.011],[a,b+radius,c-.023]],ink);
      f.drape(start,b,radius,"ornament");
    }
  }
}

/** Fold a pointed foil above one shoulder or pin a pair of opposed
 * leaves around a clasp. The fixed edge has zero motion weight. */
function foil(f:Form,at:Point,end:Point,width:number,core:number,edge:number):void {
  const [x,y,z]=at, [a,b,c]=end;
  const dx=b-y, dy=x-a, len=width/Math.max(.001,Math.hypot(dx,dy));
  const midX=x*.57+a*.43, midY=y*.57+b*.43, midZ=z*.57+c*.43;
  const start=f.mark;
  f.surface=Surface.Ceramic;
  if(f.close) {
    f.ribbon([[at,[x+.026,y+.018,z+.027],core,edge],
      [[midX-dx*len,midY-dy*len,midZ],[midX+dx*len,midY+dy*len,midZ+.043],core,edge],
      [[a-.01,b-.01,c-.015],end,edge,core]]);
  } else f.fabric([at,[midX+dx*len,midY+dy*len,midZ+.043],end],core);
  f.drape(start,y,y-b,"plume");
}

/** Raised asymmetrical collar; one broad plane catches the light and a
 * narrower turned edge supplies the colour of the lining. */
function collar(f:Form,s:number,tip:number,shell:number,edge:number):void {
  const start=f.mark;
  const point:Point=[s*.355,tip,-.154];
  const base:Point=[s*.067,1.073,.251];
  const corner:Point=[s*.407,1.276,.082];
  f.surface=Surface.Ceramic;
  if(f.close)f.ribbon([[base,[s*.11,1.076,.248],edge,shell],
    [[s*.196,1.302,.162],corner,shell,dye(shell,4)],
    [[s*.178,tip-.094,-.073],point,tint(shell,.62),edge]]);
  else f.fabric([base,corner,point],shell);
  f.drape(start,1.224,1.224-tip,"plume");
}

function blossom(f:Form,l:Look):void {
  const n=f.close?5:3;
  const center:Point=[-.392,1.424,-.039];
  for(let i=0;i<n;i++) {
    const t=2*Math.PI*i/n+.25;
    foil(f,center,[-.392+.244*Math.cos(t),1.424+.244*Math.sin(t),-.168+.079*Math.cos(t)],.069,
      i%2?0xa9dca2:PEARL,l.glass);
  }
  jewel(f,[-.392,1.424,-.026],.095,0x93f6bd);
}

/** Two unequal, broken elliptical paths cross in projection. The central
 * disc stays clear so the face is still framed at combat distance. */
function aureole(f:Form,l:Look):void {
  const ring=f.mark;
  arc(f,[.014,1.412,-.251],.507,.492,.074,.248,3.54,PEARL,f.close?7:4,.124);
  arc(f,[.014,1.412,-.251],.504,.492,.068,3.884,6.127,GOLD,f.close?5:3,.124);
  if(f.close) {
    arc(f,[-.01,1.413,-.231],.423,.419,.042,-.438,2.116,l.glass,5,-.116);
    arc(f,[-.01,1.413,-.231],.423,.419,.033,2.4,4.841,l.metal,5,-.116);
  }
  f.drape(ring,1.414,.45,"ornament");
  jewel(f,[.018,1.951,-.249],.118,GOLD);
  if(f.close)for(const s of SIDES) {
    jewel(f,[s*.532,1.428,-.228+s*.108],.096,PEARL);
    foil(f,[s*.126,1.049,.241],[s*.423,1.52,-.088],.12,l.shell,GOLD);
  }
}

/** The shortest row of each inlay is against the belt. Alternate the
 * direction on the opposite side to keep both outward faces. */
function filigree(f:Form,s:number,ink:number,z=.243):void {
  f.surface=Surface.Grain;
  const edge:Strip=[
    [[s*.008,.883,.151],[s*.043,.888,.15],ink,tint(ink,.55)],
    [[s*.11,1.056,z-.028],[s*.159,1.095,z-.032],ink,ink],
    [[s*.121,1.224,z],[s*.174,1.241,z-.036],PEARL,ink],
    [[s*.253,1.31,.117],[s*.326,1.304,.113],ink,PEARL],
  ];
  f.ribbon(s<0?edge.reverse():edge,false);
}

/** Wearable specialisations by role. None adds a renderer instance,
 * material, simulation hook or per-unit animation clock. */
export function futureInsignia(f:Form,l:Look):void {
  const {id,shell,metal,glass}=l;
  f.pose=BREATHE;
  switch(id) {
    case "merc_bionanite_saboteur":
      foil(f,[.241,1.257,.013],[.418,1.473,-.162],.127,0x1e6658,glass);
      if(f.close) {
        foil(f,[-.064,1.041,.261],[.117,1.31,.282],.081,0x06917b,glass);
        filigree(f,-1,0x7fe2b1,.297);
      }
      break;
    case "exo_breacher":
      collar(f,1,1.508,0xf7b63d,NIGHT);
      if(f.close) {
        f.surface=Surface.Ceramic;
        f.panel([[-.17,1.242,.224],[-.051,1.002,.214],[.057,1.136,.247]],0xe9a12b);
        f.panel([[-.007,.948,.192],[.176,1.184,.226],[.068,1.096,.244]],NIGHT);
        f.panel([[-.014,1.241,.245],[.113,1.114,.242],[.151,1.274,.222]],metal);
      }
      break;
    case "exo_trooper":
      collar(f,-1,1.437,0x294757,glass);
      if(f.close)filigree(f,1,metal);
      break;
    case "atgm_squad":
      if(f.close) {
        collar(f,1,1.374,0x63442e,0xe68c43);
        badge(f,[-.259,1.201,.207],.101,NIGHT,metal,Surface.Orbit);
      }
      break;
    case "psi_splicer":
      fragments(f,l,false);
      for(const s of SIDES)collar(f,s,1.531,l.lining,glass);
      if(f.close){
        // Three raised curves share a single recessed centre. Their
        // returning ends continue the narrow light seam into the skirt.
        const gem=f.mark;
        for(let i=0;i<3;i++){
          const a=Math.PI*(.5+2*i/3);
          const tip=(r:number,d:number,z:number):Point=>
            [r*Math.cos(a)-d*Math.sin(a),1.114+r*Math.sin(a)+d*Math.cos(a),z];
          f.surface=Surface.Grain;
          f.ribbon([[tip(.012,.023,.288),tip(.012,-.023,.288),PEARL,glass],
            [tip(.082,.06,.266),tip(.082,-.06,.266),0x103e53,glass],
            [tip(.164,.01,.237),tip(.164,-.01,.237),glass,PEARL]],false);
        }
        f.drape(gem,1.114,.166,"ornament");
        for(const s of SIDES){
          const seam:Strip=[
            [[s*.151,.183,.252],[s*.198,.26,.211],0xc67299,glass],
            [[s*.177,.471,.208],[s*.21,.519,.178],glass,0x15324b],
            [[s*.013,.948,.211],[s*.086,.97,.18],PEARL,0x2b9ba4],
          ];
          f.ribbon(s<0?seam.reverse():seam,false);
        }
      }
      break;
    case "merc_phantom_saboteur":
      collar(f,1,1.374,0x665c70,PEARL);
      if(f.close)badge(f,[.241,1.206,.224],.083,PEARL,NIGHT,Surface.Check);
      break;
    case "merc_rogue_exo":
      collar(f,-1,1.437,0x8e3724,0xf5dbc3);
      if(f.close) {
        f.pose=[.126,.066,.022];
        badge(f,[.151,.568,.225],.092,0x7a2825,0xe03734,Surface.Star);
      }
      break;
    case "pulse_vanguard":
      if(f.close) {
        const lamp=f.mark;
        badge(f,[-.293,1.258,.217],.127,0x1e423d,0x6ee5d0,Surface.Sun);
        arc(f,[-.293,1.258,.241],.122,.117,.034,.353,5.786,0x77ffee,7);
        f.drape(lamp,1.257,.12,"ornament");
      }
      jewel(f,[-.302,1.27,.249],.082,glass);
      break;
    case "rail_sniper":
      foil(f,[.213,1.246,.04],[.418,1.456,-.263],.079,0x918350,glass);
      if(f.close)filigree(f,-1,0xa9c9b2,.267);
      break;
    case "de_aa_squad":
      if(f.close) {
        badge(f,[0,1.156,.249],.119,metal,0xd1e9fa,Surface.Wings);
        collar(f,-1,1.436,0x465686,glass);
      }
      break;
    case "synth_construct":
      for(const s of SIDES)collar(f,s,1.455,0x2b2541,PEARL);
      if(f.close) {
        for(const s of SIDES)filigree(f,s,metal);
        badge(f,[0,1.139,.244],.161,0xbb84f0,0x312c5a,Surface.Knot);
      }
      jewel(f,[0,1.14,.278],.124,glass);
      break;
    case "rail_lance_inf":
      for(const s of SIDES)foil(f,[-.288,1.229,-.056],[-.459+s*.129,1.567,-.462+s*.11],.067,shell,glass);
      if(f.close) {
        f.surface=Surface.Grain;
        f.panel([[-.134,.917,.166],[-.086,.892,.161],[.216,1.248,.234],[.134,1.26,.237]],0xf8d995);
      }
      break;
    case "singularity_harbinger": {
      const mark=f.mark;
      arc(f,[.031,1.747,-.109],.403,.274,.14,-.393,2.924,NIGHT,f.close?7:4,.091);
      if(f.close)arc(f,[.031,1.748,-.102],.416,.289,.036,-.372,2.99,0xe091ff,7,.091);
      f.drape(mark,1.749,.3,"ornament");
      collar(f,-1,1.672,0x39263e,0xc17afe);
      if(f.close)filigree(f,-1,0xaf59c1,.297);
      break;
    }
    case "singularity_harmonizer":
      fragments(f,l,true);
      if(f.close) {
        badge(f,[0,1.154,.285],.145,PEARL,0x75eddf,Surface.Rosette);
        for(const s of SIDES)filigree(f,s,GOLD,.272);
      }
      break;
    case "merc_singularity_saboteur": {
      if(!f.close)break;
      const spiral=f.mark;
      arc(f,[-.012,1.145,.289],.143,.136,.041,1.153,6.653,0xc4edff,7);
      arc(f,[-.006,1.133,.3],.066,.063,.029,-.01,4.589,GOLD,4);
      f.drape(spiral,1.152,.18,"ornament");
      badge(f,[.289,1.223,.235],.089,NIGHT,PEARL,Surface.Orbit);
      break;
    }
    case "singularity_vanguard": {
      foil(f,[-.108,1.163,.111],[-.612,1.525,-.316],.171,0x634271,glass);
      const moon=f.mark;
      arc(f,[0,.907,.205],.287,.188,.071,3.08,6.09,glass,f.close?6:3,-.036);
      f.drape(moon,.91,.186,"ornament");
      if(f.close)filigree(f,1,PEARL);
      break;
    }
    case "merc_void_corsair":
      streamer(f,[-.186,1.284,-.162],.87,.252,0x723f93,GOLD,-.344,Surface.Orbit);
      if(f.close) {
        const pennon=f.mark;
        arc(f,[-.454,1.158,-.711],.128,.134,.061,1.342,5.43,GOLD,6,.053);
        f.drape(pennon,-.162,.87,"flag");
        filigree(f,-1,GOLD);
      }
      break;
    case "merc_void_saboteur": {
      if(!f.close)break;
      const clasp=f.mark;
      f.surface=Surface.Grain;
      for(const s of SIDES)f.fabric([[s*.018,1.155,-.266],[s*.211,1.351,-.232],
        [s*.206,1.238,-.269],[s*.049,1.079,-.34]],0xb88aec);
      f.drape(clasp,1.167,.216,"ornament");
      break;
    }
    case "bio_restorer":
      blossom(f,l);
      if(f.close) {
        badge(f,[0,1.156,.245],.154,0x4ca677,glass,Surface.Palmette);
        for(const s of SIDES)filigree(f,s,0x379064);
      }
      break;
    case "phase_sniper":
      foil(f,[.204,1.224,-.06],[.432,1.407,-.274],.096,0x583e7d,glass);
      jewel(f,[.392,1.46,-.2],.084,PEARL);
      if(f.close) {
        badge(f,[.284,1.27,.212],.103,0x7d67bc,glass,Surface.Star);
        filigree(f,1,0xda95ff,.272);
      }
      break;
    case "singularity_avatar":
      aureole(f,l);
      if(f.close) {
        for(const s of SIDES)filigree(f,s,GOLD,.282);
        badge(f,[0,1.169,.272],.124,PEARL,GOLD,Surface.Orbit);
      }
      break;
  }
}
