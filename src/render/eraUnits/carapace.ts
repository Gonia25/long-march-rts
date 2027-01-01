import { BREATHE, Form, OPEN, SIDES, dye, tint, type Motion, type Point } from "./form";
import { Surface } from "./surfaces";
import type { Look } from "./wardrobe";

// The later field suits share the March garment and shoulder sockets.
// Forehead rake, cheek projection and the cut of the torso are paired
// with each role, from industrial overalls to a spun ceremonial shell.
type Crown="cowl"|"field"|"crested"|"petal"|"spire"|"resonator";
interface Shell {
  mask:Crown;
  shade:number;
  enamel:number;
  verge:number;
  glass:number;
  width:number;
  height:number;
  sweep:number;
  hem:number;
  flare:number;
  inset:number;
}
function cut(mask:Crown,shade:number,enamel:number,verge:number,glass:number,
  width:number,height:number,sweep:number,hem:number,flare:number,inset:number):Shell {
  return {mask,shade,enamel,verge,glass,width,height,sweep,hem,flare,inset};
}

export const shells:Readonly<Partial<Record<string,Shell>>>={
  merc_bionanite_saboteur:cut("cowl",0x14252c,0x30594f,0x92ca95,0x76f4c3,.16,1.676,-.108,.591,.235,-.063),
  exo_breacher:cut("field",0x252933,0x725647,0xe69b3e,0xffc562,.182,1.643,-.027,.686,.263,.042),
  exo_trooper:cut("field",0x293137,0x5d7172,0xa6a78a,0x74d3ec,.161,1.634,-.11,.709,.214,-.019),
  atgm_squad:cut("field",0x292931,0x695348,0xc57848,0xffcc92,.172,1.657,-.053,.632,.228,.024),
  merc_phantom_saboteur:cut("cowl",0x231f2b,0x555363,0x807985,0xe5e8f3,.167,1.694,-.157,.51,.216,.082),
  merc_rogue_exo:cut("crested",0x342c2a,0x805340,0xbe7d51,0xff944e,.19,1.705,-.033,.637,.279,-.094),
  pulse_vanguard:cut("crested",0x19302f,0x527575,0xdfc692,0x74f9db,.182,1.76,-.14,.626,.277,.061),
  rail_sniper:cut("cowl",0x162932,0x3b5951,0x93ad99,0xbaf9c9,.15,1.651,-.205,.433,.271,.116),
  de_aa_squad:cut("field",0x292338,0x555e83,0xb8b5cf,0x8fcbef,.17,1.622,-.103,.68,.229,-.052),
  synth_construct:cut("resonator",0x262035,0x65537f,0xe1d1bb,0xe998ff,.185,1.85,-.162,.676,.29,.057),
  rail_lance_inf:cut("crested",0x302a36,0x6d6577,0xedc984,0xe0cbff,.166,1.807,-.231,.568,.248,-.064),
  singularity_harbinger:cut("spire",0x170f23,0x34223d,0x884494,0xff82de,.126,1.877,-.158,.22,.363,-.149),
  singularity_harmonizer:cut("petal",0x283646,0xbdd0bd,0xf0d0a2,0xa0f9db,.117,1.793,-.074,.113,.334,.095),
  merc_singularity_saboteur:cut("spire",0x23182d,0x37283f,0xa46b9a,0x91dbff,.143,1.731,-.187,.532,.239,.115),
  singularity_vanguard:cut("crested",0x18172b,0x4a3966,0xc78c60,0xefb3fa,.169,1.828,-.181,.507,.31,-.091),
  merc_void_corsair:cut("cowl",0x31233b,0x4c325c,0xb78069,0xf6b36d,.179,1.677,-.114,.539,.249,-.094),
  merc_void_saboteur:cut("cowl",0x1a1526,0x342849,0xa780cb,0xd5a5ff,.153,1.743,-.162,.422,.241,-.114),
  bio_restorer:cut("petal",0x284647,0xb0c7ac,0xe1c997,0x80e9ae,.153,1.723,-.143,.511,.244,.053),
  phase_sniper:cut("spire",0x162037,0x493b67,0x9777c3,0x8de6ed,.145,1.731,-.268,.449,.256,.112),
  singularity_avatar:cut("resonator",0x293152,0xd2c5b0,0xebc67d,0xfff1bb,.133,1.789,-.086,.147,.34,.042),
};

function lace(f:Form,first:number,n:number):void {
  for(let i=0;i<n;i++){
    const a=first+i,b=first+(i+1)%n;
    f.patch([a-n,b-n,a,b-n,b,a]);
  }
}
type Band=[Point,Point,number,number][];

// Compact shell, optical recess, folded cheek returns and crest.
// The profile travels with the existing head joint. Unlike a second
// helmet painted over a face, each layer is an actual visible plane.
export function helm(f:Form,l:Look,h:Shell):void {
  const {mask,shade,enamel,verge,glass,width:w,height:top,sweep}=h;
  const {id}=l, folded=mask==="cowl", spire=mask==="spire";
  const fins=mask==="crested" || mask==="resonator";
  const organic=mask==="petal";
  const humanoid=id==="singularity_avatar" || id==="singularity_harmonizer";
  const z=folded?.099:mask==="field"?.073:.062;
  const chin=spire?1.216:folded?1.227:1.267;
  const cheek=spire?.17:folded?.156:humanoid?.13:.162;
  const peak=humanoid?0:mask==="crested"?.063:spire?.031:.012;
  const n=6;
  const field=mask==="field", arc=mask==="resonator";
  const drone=id==="synth_construct", guard=id==="singularity_vanguard";
  // Keep the head free from the small scale pattern of the articulated
  // plates. A swept, celadon-to-charcoal return frames the optical area.
  f.surface=folded?Surface.Mantle:field?Surface.Helmet:Surface.Grain;
  // Begin the front ring at the ridge of the chin. Flare the
  // temples backwards under the raked plate and stop under the jaw.
  const base=f.mark;
  function ring(y:number,width:number,front:number,back:number,offset:number,
    ink:number,fold:number,v:number){
    const start=f.mark;
    for(let i=0;i<n;i++){
      const x=i===0 || i===3?0:i<3?1:-1;
      const aft=i>1 && i<5;
      const optical=v>.251 && v<.4;
      const crown=v>.82;
      const radial=i===3?-back:aft?-.611*back:i===0?front:(arc?.683:organic?.574:.498)*front;
      const rise=i===0?-fold:aft?.027:guard && x<0 && crown?.077:0;
      const draw=aft?.794:1;
      const pigment=aft?dye(tint(ink,.65),2):optical?tint(shade,.422):
        crown && !x && (arc || organic)?verge:!x && !spire?ink:tint(ink,.842);
      const light=aft?.873:x===1?.864:1.082;
      const lateral=crown && !aft && (guard || folded)?h.inset*.534:0;
      f.vertex(x*width*draw+lateral,y+rise,z+offset+radial,pigment,light,
        BREATHE,.5+x*.452,v,f.surface,folded?0:2);
    }
    if(start!==base)lace(f,start,n);
  }
  ring(chin,w*.504,.125,.088,.019,shade,spire?.054:.006,.037);
  ring(1.392,w*.929,cheek,.157,.003,humanoid?enamel:shade,.066,.316);
  ring(1.536,w,.178,.181,0,field || organic?verge:enamel,peak,.617);
  const brow=drone?.947:spire?.466:folded?.881:field?.782:organic?.612:.726;
  const height=top-(top-1.536)*(arc?.161:spire?.353:field?.291:.402);
  ring(height,w*brow,drone?.19:.12,.128,
    sweep*(arc?.337:.457),folded?dye(enamel,3):enamel,peak*.413,.951);
  const apex=f.vertex(folded || guard?.61*h.inset:0,top,z+sweep,tint(enamel,1.286),
    1,BREATHE,.5,.994,f.surface,folded?0:2);
  for(let i=0;i<n;i++)f.triangle(apex-n+i,apex-n+(i+1)%n,apex);

  // The eye is either a reversed chevron, divided vertical opening or
  // a narrow off-axis streak. Curve the glass around both temples.
  const narrow=id==="merc_phantom_saboteur" || id==="phase_sniper";
  const split=mask==="resonator" || spire || organic;
  const slant=id==="rail_sniper"?.052:narrow?-.039:0;
  const dark=tint(shade,.269);
  const rim=id==="exo_breacher"?.061:split?.036:.046;
  const lead=arc?.152:organic?.139:.128;
  const eye=f.mark;
  // The upper lip angles under the brow. The lower face projects
  // outward to catch light, including at a high camera pitch.
  for(const i of [-1,0,1]){
    const x=i<0 && narrow?-.036:i*.918*w;
    const tilt=organic?.036:spire?-.036:drone?.016:guard?.061:.024;
    const y=(field?1.448:1.432)+slant*i+(i===0?-peak*.371:tilt);
    const d=z+(i===0?.205:narrow && i<0?.203:lead);
    const a=f.vertex(x,y+rim,d-.016,dark,1,BREATHE,.47,.443,Surface.Grain,2);
    f.vertex(x,y+.376*rim,d+.009,i===0?glass:tint(glass,.847),
      1.128,BREATHE,.415,.532,Surface.Grain,3);
    f.vertex(x,y-rim*(i?organic?.49:.333:1.087),d+.015,
      i===0 && split?glass:dark,1,BREATHE,.51,.579,Surface.Grain,i===0 && split?3:2);
    if(a!==eye)f.patch([a-3,a-2,a, a-2,a+1,a, a-2,a-1,a+1, a-1,a+2,a+1]);
  }
  f.surface=Surface.Grain;
  if(split){
    const y=spire?1.277:humanoid?1.319:1.341;
    const r=spire?.047:drone?.066:.039;
    f.ribbon([[[ -.007,y,z+.146],[.007,y,z+.146],shade,glass],
      [[-r,1.452,z+.226],[r,1.452,z+.226],verge,glass],
      [[-.007,drone?1.697:1.607,z+.163],[.007,drone?1.697:1.607,z+.163],glass,enamel]],false);
  }
  if(id==="merc_void_corsair"){
    f.loft("y",[[0,1.538,z,.245,.214,shade],
      [0,1.588,z-.041,.286,.239,verge],
      [0,1.668,z-.07,.141,.116,enamel]],6,OPEN,Surface.Mantle);
  } else if(folded || fins || organic){
    for(const s of SIDES){
      const x=s*w;
      const high=fins?top+(id==="singularity_vanguard" && s<0?.187:.044):organic?top-.011:1.423;
      const at:Point=folded?[x*1.287,1.18,z-.061]:
        [x*(organic?2.061:drone?1.711:1.412),high,z+sweep-.053];
      f.panel([[x*.841,1.356,z+.126],[x*1.036,1.537,z+.033],at],s>0?verge:enamel,s<0);
      f.panel([[x*1.036,1.537,z+.033],[x*.767,1.402,z-.128],at],tint(enamel,.756),s<0);
    }
  }
}

// Long robes have two separate pointed shoes instead of unseen knees,
// thighs and hip plates. Both still follow their original diagonal.
export function shod(f:Form,h:Shell,stride:number):void {
  f.surface=Surface.Ceramic;
  for(const s of SIDES){
    const sole:Motion=[s*.25,.131,0];
    const k=s*stride;
    f.loft("y",[
      [s*.143,-.024,k+.027,.082,.149,h.shade,sole],
      [s*.149,.101,k-.008,.058,.078,h.verge,sole],
      [s*.121,.452,k*.364,.081,.134,h.shade,[s*.119,.064,.018]],
    ],3,OPEN);
  }
}

// Separate hip, ribs and collar. The widest part just touches each
// shoulder cup. The folded rear spine meets the existing fabric cape
// or equipment pack, so no second body or overlay is required.
export function carapace(f:Form,l:Look,h:Shell,weight:number,lean:number):void {
  const {enamel,shade,verge,mask,hem,flare,inset,glass}=h;
  const {id}=l;
  const synthetic=id==="synth_construct", spire=id==="singularity_harbinger";
  const avatar=id==="singularity_avatar", song=id==="singularity_harmonizer";
  const hard=mask==="field" || synthetic || id==="singularity_vanguard";
  const draped=hem<.3;
  const flexible=mask==="cowl";
  const n=6;
  const base=f.mark;
  f.surface=flexible?Surface.Mantle:hard?Surface.Ceramic:Surface.Grain;
  const soft=mask==="petal" || avatar;
  f.pose=BREATHE;
  function panel(y:number,w:number,d:number,center:number,tilt:number,ink:number,
    accent:number,pose:Motion,v:number){
    const start=f.mark;
    for(let i=0;i<n;i++){
      const s=i===0 || i===3?0:i<3?1:-1;
      const flank=i===1 || i===5;
      const aft=i>1 && i<5;
      const end=1-v;
      const turn=flank?1:.806;
      const lift=i===0?-tilt:aft?-.027:tilt*.423;
      const z=i===0?d:i===3?-d:flank?.423*d:-.709*d;
      const color=i===0?accent:aft?tint(ink,.643):ink;
      f.vertex(s*w*turn+inset*end*end,y+lift+inset*s*.736*end,center+z-.04*s*end,
        color,.89+(i===0?.248:flank?.134:.031),pose,.5+s*.489,v,f.surface,flexible?0:2);
    }
    if(start!==base)lace(f,start,n);
  }
  const edge=f.freeEdge(Math.min(.388,.821-hem));
  const dip=spire?.143:song?.062:avatar?.099:hard?.04:.079;
  const trim=soft?verge:spire?tint(h.glass,.584):tint(enamel,.936);
  panel(hem,flare,draped?.267:.188,.023,dip,dye(shade,2),trim,edge,.024);
  if(draped){
    panel(hem+.109,flare*.924,.243,.028,dip*.791,dye(enamel,3),shade,BREATHE,.159);
  }
  panel(.859,.153*weight,.146,.01,hard?.057:.089,dye(shade,4),verge,BREATHE,.397);
  panel(1.217,(hard?.235:.209)*weight,hard?.184:.168,lean,
    mask==="crested"?.123:.073,dye(enamel,3),soft?enamel:shade,BREATHE,.827);
  panel(1.343,.089*weight,.108,lean+.016,spire?.064:.039,shade,verge,BREATHE,.987);

  // Long lapels join at a luminous point on the centre line. Shorter
  // armour keeps a single coloured return that frames the role crest.
  if(draped || id==="singularity_vanguard" || synthetic){
    const y=draped?hem-.029:hem-.068;
    for(const s of SIDES){
      const x=flare*s;
      const low=y+(spire?s<0?.26:.055:song?.088:avatar?.122:.034);
      const wing:Band=[
        [[inset+x*.319,low-.036,.246],[inset+x*.41,low,.234],trim,shade],
        [[inset*.686+x*.21,.421+(draped?0:.291),.259],
          [inset*.649+x*.819,.493+(draped?0:.221),.165],enamel,dye(shade,3)],
        [[s*.035,.884,.183],[s*.145,.823,.108],verge,dye(enamel,2)],
      ];
      if(!draped)wing.splice(1,1);
      f.ribbon(s<0?wing.reverse():wing,false);
    }
  }
  if(hard || id==="merc_void_saboteur" || id==="pulse_vanguard" || avatar) {
    f.surface=Surface.Grain;
    const edgeTint=avatar?glass:tint(verge,.812);
    for(const s of SIDES) {
      const x=.199*s*weight;
      const jaw:Band=[
        [[s*.017,.899,.163],[x*.86,1.046,.135],shade,tint(enamel,.578)],
        [[s*.009,1.087,lean+.191],[x*1.097,1.261,lean+.103],enamel,edgeTint],
        [[s*.017,1.21,lean+.167],[x*.814,1.297,lean+.061],shade,enamel],
      ];
      f.ribbon(s<0?jaw.reverse():jaw,false);
    }
  }
}

// Shoulder caps are slanted away from the jaw so neither the head
// motion nor the readied hand can dislodge the character silhouette.
export function yoke(f:Form,l:Look,h:Shell,s:number,weight:number):void {
  const {mask,shade,enamel,verge,glass}=h;
  const {id}=l;
  const broad=id==="exo_breacher" && s>0 || id==="merc_rogue_exo" && s<0;
  const raised=id==="pulse_vanguard" || id==="singularity_vanguard" || id==="synth_construct";
  const soft=mask==="petal" || mask==="cowl";
  const flank=.249*s*weight;
  const max=(broad?.412:raised?.344:soft?.279:.314)*weight;
  const high=broad?1.416:raised?s>0?1.374:1.419:soft?1.283:1.337;
  const lower=soft?1.128:raised?1.057:1.096;
  const shell=broad?verge:enamel;
  f.surface=soft?Surface.Mantle:Surface.Ceramic;
  f.pose=BREATHE;
  // The upper and lower returns fold over the moving deltoid. The
  // outward ridge is higher on the side carrying the role emblem.
  const bottom:Point=[flank*1.12,lower,.082];
  const rows:Band=[
    [[flank*.706,1.181,.157],bottom,shade,dye(shade,3)],
    [[flank*.671,1.306,.117],[s*max,1.241,.132],dye(shell,3),shell],
    [[flank*.627,1.295,-.022],[s*max*.947,high,-.008],
      tint(enamel,.734),mask==="resonator"?glass:verge],
    [[flank*.66,1.228,-.09],[flank*1.119,1.168,-.113],shade,shell],
  ];
  f.ribbon(s<0?rows.reverse():rows,false);
  f.panel([bottom,[s*max,1.241,.132],[s*max*.947,high,-.008],
    [flank*1.119,1.168,-.113]],tint(enamel,.913),s>0);
}
