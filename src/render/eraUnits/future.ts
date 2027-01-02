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
        // Mothwing Lacquer: unequal dark-jade facets tucked into the shoulder.
        const moth=f.mark;f.surface=Surface.Ceramic;
        f.panel([[.18,1.255,.16],[.27,1.39,.095],[.37,1.34,.10],[.24,1.25,.185]],0x235c49);
        f.panel([[.27,1.39,.102],[.41,1.405,.025],[.37,1.33,.102]],0x68a991);
        f.drape(moth,1.33,.15,"ornament");
      }
      break;
    case "exo_breacher":
      collar(f,1,1.508,0xf7b63d,NIGHT);
      if(f.close) {
        f.surface=Surface.Ceramic;
        // Counterweight Apron: articulated local lower plate, not a weapon.
        const apron=f.mark;
        f.panel([[-.19,1.16,.244],[-.145,.84,.231],[.025,.78,.26],[.18,.99,.25],[.145,1.16,.247]],0xbf7a35);
        f.panel([[-.13,.91,.257],[.025,.81,.282],[.12,.96,.272],[.015,.968,.281]],0xf8c275);
        f.drape(apron,1.16,.32);
      }
      break;
    case "exo_trooper":
      collar(f,-1,1.437,0x294757,glass);
      if(f.close){
        // Ceramic Hinge Notch, three connected steps on the exposed elbow-side plate.
        const notch=f.mark;f.surface=Surface.Ceramic;
        for(let i=0;i<3;i++){const x=.22+i*.056,y=1.16-i*.065;
          f.panel([[x-.035,y,.202],[x+.065,y,.20],[x+.08,y-.035,.213],[x-.025,y-.035,.215]],i===1?PEARL:0x9caeae);
        }
        f.drape(notch,1.14,.13,"ornament");
      }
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
        const gem=f.mark;f.surface=Surface.Grain;
        for(let i=0;i<3;i++){const x=-.32+i*.06,y=1.25-i*.07;
          f.fabric([[x,y+.055,.218],[x+.04,y,.228],[x,y-.055,.239],[x-.04,y,.228]],i===1?PEARL:glass);
        }
        f.drape(gem,1.22,.16,"ornament");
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
      if(f.close){
        const fold=f.mark;f.surface=Surface.Ceramic;
        f.panel([[.13,1.16,.23],[.24,1.18,.25],[.26,1.35,.17],[.17,1.32,.194]],0x80728e);
        f.panel([[.24,1.18,.25],[.34,1.16,.16],[.38,1.29,.115],[.26,1.35,.17]],0xbab5cc);
        f.drape(fold,1.25,.12,"ornament");
      }
      break;
    case "merc_rogue_exo":
      collar(f,-1,1.437,0x8e3724,0xf5dbc3);
      if(f.close) {
        // Contractor's Foldback: a copper zig-zag on the actual shoulder.
        const clasp=f.mark;f.surface=Surface.Ceramic;
        f.panel([[-.34,1.26,.17],[-.15,1.34,.18],[-.24,1.41,.12],[-.31,1.34,.14]],0xcf8150);
        f.panel([[-.24,1.41,.12],[-.46,1.40,.05],[-.39,1.31,.10],[-.31,1.34,.14]],0xf1ce9b);
        f.drape(clasp,1.33,.16,"ornament");
      }
      break;
    case "pulse_vanguard":
      if(f.close) {
        const lamp=f.mark;
        // Pulse-Cuff Mosaic: four tiny fitted turquoise squares instead of a halo.
        for(let i=0;i<4;i++){const x=-.35+(i%2)*.072,y=1.21+Math.floor(i/2)*.065;
          f.panel([[x-.026,y-.025,.25],[x+.026,y-.025,.25],[x+.026,y+.025,.25],[x-.026,y+.025,.25]],i%2?0xa4fff0:0x41bdb4);
        }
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
        // A paired interlocking L inlay, fitted to the chest, not another badge.
        const clasp=f.mark;f.surface=Surface.Ceramic;
        for(const side of SIDES){const h=side*.035;
          f.panel([[side*.035,1.05+h,.259],[side*.166,1.05+h,.239],[side*.166,1.09+h,.246],[side*.035,1.09+h,.266]],side>0?PEARL:0xbb84f0);
          f.panel([[side*.124,1.08+h,.246],[side*.166,1.08+h,.24],[side*.166,1.23+h,.225],[side*.124,1.23+h,.241]],side>0?PEARL:0xbb84f0);
        }
        f.drape(clasp,1.14,.12,"ornament");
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
      if(f.close){
        const folds=f.mark;f.surface=Surface.Ceramic;
        for(let i=0;i<3;i++){const y=1.245+i*.095,x=-.30+i*.045;
          f.panel([[x-.16,y-.075,.225],[x+.035,y-.015,.28],[x+.13,y+.09,.216],[x-.025,y+.045,.198]],i===1?0x9e57be:0x493262);
        }
        f.drape(folds,1.39,.26,"ornament");
      }
      break;
    }
    case "singularity_harmonizer":
      fragments(f,l,true);
      if(f.close) {
        // Watermark in the porcelain chest, three leaf-shaped reflections.
        const leaf=f.mark;f.surface=Surface.Ceramic;
        for(const side of SIDES)f.panel([[0,1.05,.293],[side*.13,1.14,.273],[side*.08,1.264,.262],[side*.017,1.16,.298]],side>0?0x75eddf:PEARL);
        f.fabric([[-.05,1.16,.302],[0,1.282,.285],[.05,1.16,.302]],0xe9f9e3);
        f.drape(leaf,1.16,.12,"ornament");
        for(const s of SIDES)filigree(f,s,GOLD,.272);
      }
      break;
    case "merc_singularity_saboteur": {
      if(!f.close)break;
      const spiral=f.mark;
      // Obsidian Hem Stitch: visible aligned cloth-edge seam details.
      for(let i=0;i<5;i++){const x=-.15+i*.035,y=.94+i*.067;
        f.fabric([[x,y,.263],[x+.025,y+.012,.269],[x+.016,y+.036,.272],[x-.006,y+.023,.269]],i%2?0x9d8dbb:0x6c5a91);
      }
      f.drape(spiral,1.152,.18,"ornament");
      badge(f,[.289,1.223,.235],.089,NIGHT,PEARL,Surface.Orbit);
      break;
    }
    case "singularity_vanguard": {
      foil(f,[-.108,1.163,.111],[-.612,1.525,-.316],.171,0x634271,glass);
      const moon=f.mark;
      arc(f,[0,.907,.205],.287,.188,.071,3.08,6.09,glass,f.close?6:3,-.036);
      f.drape(moon,.91,.186,"ornament");
      if(f.close){
        const fan=f.mark;f.surface=Surface.Ceramic;
        for(let i=0;i<3;i++){
          const ox=.28+i*.08,oy=1.20+i*.07;
          f.panel([[.14,1.10,.228],[ox+.11,oy,.205],[ox+.075,oy+.125,.158],[ox-.027,oy+.05,.214]],i%2?0xa9d2cd:PEARL);
        }
        f.drape(fan,1.19,.25,"ornament");
      }
      break;
    }
    case "merc_void_corsair":
      streamer(f,[-.186,1.284,-.162],.87,.252,0x723f93,GOLD,-.344,Surface.Orbit);
      if(f.close) {
        const pennon=f.mark;
        // Corsair's broken medal: two incomplete octagonal arcs on its cowl.
        arc(f,[-.454,1.158,-.711],.12,.123,.038,1.34,3.55,GOLD,3,.047);
        arc(f,[-.454,1.158,-.711],.117,.12,.034,3.9,5.43,PEARL,2,.047);
        f.drape(pennon,-.162,.87,"flag");
        filigree(f,-1,GOLD);
      }
      break;
    case "merc_void_saboteur": {
      if(!f.close)break;
      const clasp=f.mark;
      f.surface=Surface.Grain;
      // Void Jacquard: crossed charcoal-lilac textile inlays on exposed kit.
      for(const s of SIDES){
        f.fabric([[s*.018,1.155,-.266],[s*.211,1.351,-.232],[s*.179,1.238,-.269],[s*.049,1.079,-.34]],0x665881);
        f.fabric([[s*.035,1.338,-.242],[s*.211,1.16,-.284],[s*.179,1.126,-.292],[s*.018,1.304,-.252]],0xb88aec);
      }
      f.drape(clasp,1.167,.216,"ornament");
      break;
    }
    case "bio_restorer":
      blossom(f,l);
      if(f.close) {
        const knot=f.mark;f.surface=Surface.Ceramic;
        for(const side of SIDES)f.panel([[side*.12,1.01,.231],[0,1.08,.258],[-side*.11,1.25,.236],[side*.045,1.20,.267]],side>0?0x81dca2:PEARL);
        f.drape(knot,1.15,.15,"ornament");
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
