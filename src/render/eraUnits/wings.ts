import { Form, OPEN, SIDES, dye, type Point, type Section } from "./form";
import { Surface } from "./surfaces";
import { enamel, inlay, type Strip } from "./filigree";
import { glazing, seam, shell } from "./vesselForm";
import type { Look } from "./wardrobe";

type Rib=[x:number,aft:number,fore:number,height:number,camber:number,paint:number];
const graphite=0x2d3140, pearl=0xeddcbc, vitreous=0x172339;

/** One continuous cambered skin per half-wing. The dorsal crease runs
 * through the same stations as the folds in the leading and trailing
 * edges. A separate underside keeps its normal through a steep bank.
 * Markings follow exactly these points, even on the cranked airframes. */
function airfoil(f:Form,ribs:Rib[],s:number,y:number,tile:Surface,tip:number,blade?:"ivory"|"amethyst"):void{
  const first=f.mark;
  const ivory=blade==="ivory", amethyst=blade==="amethyst";
  const n=f.close?blade?6:3:blade?3:2;
  // The light is the folded edge of the wing itself. Give the edge
  // its pulse and let the inner ribs take the lag of a turn. Sharing
  // the seam keeps the two surfaces together even at maximum bank.
  const pose=(mark:number,accent=false)=>{
    if(blade)f.ornament(mark,accent?"radiance":"flex");
  };
  for(let k=0;k<ribs.length;k++){
    const [x,a,b,h,r,skin]=ribs[k]!;
    const u=.041+.918*k/(ribs.length-1);
    const start=f.mark;
    pose(f.vertex(x*s,y+h,a,ivory?0x191c83:skin,.76,f.pose,u,.06,tile),ivory);
    if(ivory&&f.close)pose(f.vertex(x*s,y+h+r*.245+.009,a*.88+b*.12,0x6079e9,1.07,f.pose,u,.159,tile),true);
    if(blade){
      // Pinch the skin into a return fold. All three zones share their
      // edges so the bright upper blade cannot lift off in a bank.
      const inner=k===0?graphite:ivory?0x706286:0x271849;
      const outer=ivory?0xddc692:0x7650ad;
      if(f.close){
        pose(f.vertex(x*s,y+h+r*.55,a*.641+b*.359,inner,.53,f.pose,u,.35,tile));
        pose(f.vertex(x*s,y+h+r+.061,a*.552+b*.448,inner,1.069,f.pose,u,.43,tile));
        pose(f.vertex(x*s,y+h+r*.71,a*.211+b*.789,outer,1.113,f.pose,u,.762,tile,ivory?3:2));
      }else{
        const c=ivory?.237:.716;
        pose(f.vertex(x*s,y+h+r+.015,a*(1-c)+b*c,outer,1.077,f.pose,u,c,tile));
      }
    }else if(f.close)f.vertex(x*s,y+h+r,a*.38+b*.62,skin,1.108,f.pose,u,.59,tile);
    if(amethyst&&f.close)pose(f.vertex(x*s,y+h+r*.423+.022,a*.128+b*.872,0x37107e,1,f.pose,u,.847,tile),true);
    const edge=amethyst?0xb387e9:k===ribs.length-1?tip:skin;
    pose(f.vertex(x*s,y+h+.016,b,edge,1,f.pose,u,.94,tile),amethyst);

    if(k)seam(f,start-n,start,n,s<0);
  }
  for(let k=0;k<ribs.length;k++){
    const [x,a,b,h,,skin]=ribs[k]!,p=f.mark;
    pose(f.vertex(s*x,y+h,a,skin,.48),ivory);
    pose(f.vertex(s*x,y+h+.016,b,skin,.69),amethyst);
    if(k)seam(f,p-2,p,2,s>0);
  }
  if(n>2){
    const e=first+n*(ribs.length-1);
    // Close the narrow tip where the two skins meet.
    for(let j=1;j<n-1;j++){
      if(s>0)f.triangle(e,e+j,e+j+1);
      else f.triangle(e,e+j+1,e+j);
    }
  }
}

function stroke(f:Form,ribs:Rib[],s:number,y:number,t:number,width:number,
    a:number,b:number,taper=false):void{
  const rows:Strip=[];
  for(let i=0;i<ribs.length;i++){
    const [x,tail,fore,h,r]=ribs[i]!;
    const p=(v:number):Point=>{
      const apex=.62, rise=f.close?r:.016*apex;
      const arch=v<apex?rise*v/apex:rise+(.016-rise)*(v-apex)/(1-apex);
      return [s*x,y+h+arch+.009,tail+(fore-tail)*v];
    };
    rows.push([p(t),p(t+width),a,b]);
  }
  const save=f.surface;
  f.surface=Surface.Grain;
  if(s<0)rows.reverse();
  if(taper){
    // Both ends of the tactical flying-wing stripe finish in a point.
    for(let i=0;i<rows.length;i++){
      const [left,right]=rows[i]!, p=f.mark;
      if(i===0)f.vertex(...left,a);
      else if(i===rows.length-1){
        f.vertex(...right,b);
        f.triangle(p-2,p-1,p);
      }else{
        f.vertex(...left,a);
        f.vertex(...right,b);
        if(i===1)f.triangle(p-1,p+1,p);
        else seam(f,p-2,p,2);
      }
    }
  }else f.ribbon(rows,false);
  f.surface=save;
}

interface Plan {
  tip:number;
  body:number;
  length:number;
  tail:number;
  stations:Rib[];
}

function plan(l:Look):Plan{
  switch(l.id){
    case "supersonic_jet":return {
      tip:0xe8ded1,body:0xa5adb7,length:1.371,tail:-1.052,
      stations:[
        [.069,-.847,.802,-.047,.122,dye(0x788394,2)],
        [.391,-.716,.217,-.059,.107,0x6d7987],
        [.742,-.777,-.232,-.023,.058,dye(0xb2bcca,2)],
        [1.021,-.888,-.579,-.006,.038,0x223550],
      ],
    };
    case "stealth_bomber":return {
      tip:0x7895a1,body:0x343d4e,length:.953,tail:-.813,
      stations:[
        [0,-.833,.913,-.018,.164,dye(0x3a4355,2)],
        [.379,-.447,.531,-.012,.119,0x343a48],
        [.662,-.796,.261,-.021,.086,dye(0x4b5361,3)],
        [.977,-.609,-.036,-.011,.062,0x343b45],
        [1.591,-.962,-.739,.049,.043,0x1e2330],
      ],
    };
    case "stealth_fighter":return {
      tip:pearl,body:0x4d5560,length:1.277,tail:-.985,
      stations:[
        [.069,-.802,.721,-.031,.124,dye(0x565860,2)],
        [.411,-.726,.332,-.014,.111,0x333d49],
        [.735,-.489,.028,.022,.071,dye(0x454e58,3)],
        [1.14,-.774,-.372,.058,.051,0x667183],
      ],
    };
    case "orbital_bomber":return {
      tip:0xd7c4b1,body:0x5b536c,length:1.306,tail:-1.171,
      stations:[
        [.047,-1.017,1.012,-.039,.189,dye(0x484058,3)],
        [.495,-.719,.396,-.028,.192,0xa4938d],
        [.866,-.445,.122,.048,.116,dye(0x6e627c,3)],
        [1.231,-.692,-.121,.137,.119,0x534769],
        [1.459,-1.125,-.471,.306,.063,0x725e79],
      ],
    };
    default:return {
      tip:0xa56ddf,body:0x272234,length:1.482,tail:-1.104,
      stations:[
        [.072,-.619,.963,-.043,.136,dye(0x251d38,2)],
        [.386,-.512,.387,-.025,.155,0x352849],
        [.632,-.722,-.108,.017,.108,dye(0x38274d,3)],
        [1.134,-1.416,-1.011,.233,.041,0x261c38],
      ],
    };
  }
}

export function jet(f:Form,l:Look,y:number):void{
  const {id}=l;
  const stealth=id==="stealth_bomber", orbital=id==="orbital_bomber", deep=id==="void_interceptor";
  const fighter=id==="stealth_fighter",steel=id==="supersonic_jet";
  const {body,tail,length,stations,tip}=plan(l);
  const glow=deep?0x7541bd:orbital?0x5364ff:steel?0x6c798d:0x2c3543;
  const frame:Section[]=[
    [0,y,tail,.137,.088,glow],
    [0,y,tail*.597,.262,.156,dye(body,2)],
    [0,y,length*.354,.152,.131,body],
    [0,y-.046,length,0,0,deep?0xd7b57f:tip],
  ];
  if(!f.close&&!stealth)frame[0]=[0,y,tail,0,0,glow];
  if(orbital&&f.close)frame.splice(2,0,[0,y+.047,-.123,.301,.19,dye(0xb6a8a4,1)]);
  if(stealth){
    // A flying wing with a single low fairing, without a conventional tail.
    glazing(f,[[.01,y+.093,.173,.081,0x272f3b],[.427,y+.093,.145,.125,0x8e806a],
      [.87,y+.017,.057,.064,0x3f4957]],0x19202b);
  }else{
    shell(f,frame,Surface.Skin,f.close?6:3,2);
    const crest=deep?0x947fe2:orbital?0x866ecc:steel?0x657f96:0xb88558;
    glazing(f,[
      [length*.032,y+.097,.125,.052,graphite],
      [length*.334,y+.106,.137,.135,crest],
      [length*.697,y+.017,.043,.036,vitreous],
    ],vitreous);
  }
  if(!f.close&&!stealth)stations.splice(1,1);
  for(const s of SIDES){
    const m=f.mark;
    airfoil(f,stations,s,y,Surface.Skin,tip,deep?"amethyst":orbital?"ivory":undefined);
    if(steel){
      stroke(f,stations,s,y,.62,.16,0x15223c,0x24405d);
      stroke(f,stations,s,y,.78,.127,pearl,0xfdf3d6);
    }else if(stealth){
      stroke(f,stations,s,y,.69,.128,0x506379,0x8895a8,!f.close);
      if(f.close)stroke(f,stations,s,y,.871,.091,0x293748,0x8292a5);
    }else if(fighter){
      stroke(f,stations,s,y,.893,.101,0x606c7a,0xebeee2);
      if(f.close)stroke(f,stations,s,y,.057,.071,0x91a4be,0x2c3746);
    }
    if(deep&&f.close){ // Void Feather on its existing visible wing surface.
      const trim=f.mark;
      stroke(f,stations,s,y,.78,.045,0xe8def6,0xc0adf0);
      if(s>0)stroke(f,stations,s,y,.84,.026,0xd3c2ff,0xf5ebff);
      f.ornament(trim,"radiance");
    }
    if(!deep&&!orbital)f.ornament(m,"flex");
    if(!stealth&&!orbital) {
      const fin=f.mark;
      const canted=fighter?.521:steel?.184:.543;
      f.surface=steel?Surface.Check:Surface.Skin;
      const vane:Point[]=[[s*.136,y+.033,-.289],[s*canted,y+(deep?.33:steel?.493:.396),tail*.881],
        [s*.214,y+.039,tail*.891]];
      if(f.close)vane.splice(2,0,[s*(canted+.032),y+(deep?.269:steel?.44:.352),tail*1.047]);
      f.fabric(vane,steel?(s<0?0xf1ebd8:0x303342):dye(body,4));
      f.ornament(fin,"flex");
      f.surface=Surface.Skin;
    }
    if(f.close&&(steel||fighter)) {
      // Join the two tail fins to the cheeks of the fuselage.
      f.loft("z",[[s*.212,y+.027,tail+.042,.082,.077,glow],
        [s*.286,y+.039,tail*.5,.136,.123,dye(body,2)],
        [s*.104,y+.012,length*.558,0,0,graphite]],3,2,Surface.Skin);
    }

  }
  if(deep||orbital||fighter){
    const frame=f.mark;
    const level=y+(fighter?.173:orbital?.26:.216);
    inlay(f,"y",[0,level,fighter?-.431:.266],fighter?.154:.209,fighter?.29:.391,
      fighter?.31:.154,orbital?0xd39245:deep?0xb279ff:0x55728a,0xfef1d4,f.close?fighter?4:9:4,
      orbital?.028:0,orbital?.472:1);
    f.ornament(frame,deep||orbital?"radiance":"flex");
    if((deep||orbital)&&f.close){
      const star=f.mark;
      const lift=orbital?.104:0;
      if(orbital){ // Orchid Canopy Eclipse on the real visible shell.
        enamel(f,"y",[[-.17,y+.293,-.18],[0,y+.277,-.52],[.05,y+.259,-.78],[-.05,y+.277,-.43]],0xc5acdc);
        enamel(f,"y",[[.035,y+.298,-.19],[.15,y+.259,-.53],[.05,y+.259,-.78],[.084,y+.275,-.48]],0xf8e7d4);
      }else enamel(f,"y",[[0,y+.193+lift,-.085],[-.077,y+.171+lift*.56,-.563],[0,y+.119,-1.084],
        [.077,y+.171+lift*.56,-.563]],0x7542ba,Surface.Star);
      f.ornament(star,"radiance");
    }
  }
}

/** Exposed wooden blades get a broader, lighter tip. These are the
 * original pivot tags, shared by both close and combat geometry. */
export function rotor(f:Form,hub:Point,r:number,vertical=false):void {
  const [x,y,z]=hub;
  const start=f.mark, previous=f.surface;
  f.surface=Surface.Grain;
  if(vertical){
    if(f.close)f.ribbon([
      [[x-r,y+.004,z],[x-r*.927,y+.067,z],0xe6bd67,0x5b3f29],
      [[x,y-.033,z],[x,y+.033,z],0x271e1a,0x513b29],
      [[x+r*.927,y-.067,z],[x+r,y-.004,z],0x65482f,0xe6bd67],
    ]);
    else f.fabric([[x-r,y-.023,z],[x+r,y-.034,z],[x+r,y+.023,z],[x-r,y+.034,z]],graphite);
  }else{
    if(f.close){
      const grey=0x181e28, ochre=0xcaa45e;
      // Taper away from the hub and keep a dark central edge.
      f.ribbon([
        [[x-r,y,z-.038],[x-r,y,z+.011],ochre,grey],
        [[x,y,z-.047],[x,y,z+.047],grey,grey],
        [[x+r,y,z-.011],[x+r,y,z+.038],grey,ochre],
      ]);
      f.fabric([[x-.014,y+.004,z-r],[x-.047,y+.004,z+r],
        [x+.013,y+.004,z+r],[x+.049,y+.004,z-r]],0x333943);
    }else f.fabric([[x-r,y,z-.013],[x+r,y,z-.048],[x+r,y,z+.018],[x-r,y,z+.047]],0x22232a);
  }
  f.rotor(start,hub,vertical);
  f.surface=previous;
}

function propMark(f:Form,s:number,bomber:boolean,bi:boolean,ribs:Rib[],y:number):void{
  const x=s*ribs[ribs.length-1]![0];
  if(bomber){
    // Hand-painted annuli on the twin decks. The later gull-wing
    // carries a winged roundel on a field of old ivory.
    const z=bi?.017:.039;
    const low=bi?.073:.039,high=bi?.092:.131;
    enamel(f,"y",[[x*.64,y+low,z],[x*.668,y+low+.009,.411],
      [x*.876,y+high,.349],[x*.851,y+high+.005,.067]],bi?0x6a2a1b:0x264867,
      bi?Surface.Orbit:Surface.Wings);
  }else if(bi){
    enamel(f,"y",[[x*.761,y+.071,-.024],[x*.791,y+.09,.403],
      [x*.866,y+.091,.373],[x*.853,y+.078,-.003]],0xe8daba);
    if(f.close){
      enamel(f,"y",[[x*.122,y+.081,.419],[x*.432,y+.076,.311],
        [x*.381,y+.077,.092],[x*.311,y+.061,.143]],0xffcb4e);
      enamel(f,"y",[[x*.353,y+.082,.214],[x*.638,y+.079,.02],[x*.462,y+.083,.31]],0xffcf59);
    }else enamel(f,"y",[[x*.147,y+.047,.419],[x*.649,y+.062,.163],
      [x*.397,y+.049,.112]],0xffcf59);
  }else{
    stroke(f,ribs,s,y,.759,.164,0x8d4a1c,0xffd27e);
  }
}

export function airscrew(f:Form,l:Look,y:number):void{
  const bomber=l.id==="biplane_bomber"||l.id==="dive_bomber", bi=l.period===10;
  const span=bomber?1.427:1.121, length=bomber?1.123:.944;
  const paint=bi?(bomber?0x79634a:0x9b3c28):bomber?0x45586a:0x616744;
  const outer=bi?bomber?0xc9af75:0xd04529:bomber?0xd7a346:0xe4dcc5;
  const canvas=bi?Surface.Canvas:Surface.Skin;
  const aft=bi?bomber?0x283038:0x873e2f:bomber?0x1d3758:0x363d30;
  const nose=bi?bomber?0x795134:0xc7582b:bomber?0x425166:0xe79c33;
  const sections:Section[]=[
    [0,y+.078,-length,.022,.052,dye(aft,3)],
    [0,y,-length*.263,.146,.139,paint],
    [0,y,length*.527,.173,.171,dye(paint,2)],
    [0,y,length*.786,.17,.165,nose],
    [0,y,length*.884,.061,.084,bi?0x76442b:bomber?0x405366:pearl],
  ];
  if(!f.close){
    sections.splice(3,1);
    sections[0]=[0,y+.061,-length,0,0,dye(aft,3)];
  }
  shell(f,sections,canvas,f.close?6:4,1);
  glazing(f,[
    [-.376,y+.127,.097,.029,0x2e2a24],
    [bi?-.174:.071,y+.136,.114,bi?.054:.117,bi?0x653d2b:0x62919c],
    [bi?.011:.327,y+.11,.072,.046,vitreous],
  ],bi?0x231b16:vitreous);
  for(const s of SIDES){
    const m=f.mark;
    const base=bi?y-.069:y-.047;
    for(let i=0;i<(bi?2:1);i++){
      const x=bi&&i===0?span*.918:span;
      const h=base+i*.433;
      const cloth=i===1?bomber?0xb6a579:0x9a3e27:paint;
      const ribs:Rib[]=[
        [0,i===1?.135:-.166,.567,0,.069,dye(cloth,1)],
        [x*.389,-.107,.518,bi?.011:bomber?-.127:.006,.063,cloth],
        [x*.741,-.049,.416,bi?.012:bomber?.029:.053,.055,dye(cloth,2)],
        [x,.069,.321,bi?.049:bomber?.145:.102,.027,outer],
      ];
      if(!f.close){
        // Retain the downward break at the engine of the gull wing.
        if(!bi&&bomber)ribs.splice(2,1);
        else ribs.splice(1,2);
      }
      else if(bi&&i===0)ribs.splice(1,1);
      airfoil(f,ribs,s,h,canvas,outer);
      if(!bi||i===1)propMark(f,s,bomber,bi,ribs,h);
      if(bi&&i===1&&bomber&&f.close)stroke(f,ribs,s,h,.227,.124,0x704127,0xb2854a);
    }
    if(bi){
      // Raked V struts between the two decks.
      f.shaft([s*span*.692,base,.128],[s*span*.724,base+.467,.377],.023,0x34261f,.017,0x674327,3,OPEN);
      if(f.close){
        f.shaft([s*span*.69,base,.121],[s*span*.724,base+.466,.026],.021,0x34261f,.014,0x483827,3,OPEN);
        f.shaft([s*.074,y+.109,.189],[s*.26,base+.461,.289],.018,0x322419,0,graphite,3,OPEN);
      }
      if(bomber&&f.close)f.shaft([s*.552,y-.167,-.109],[s*.552,y-.153,.457],.076,graphite,.081,0x825f38,4);
    }
    f.ornament(m,"flex");
    if(bomber&&!bi){
      const x=s*.523;
      if(f.close)f.loft("z",[[x,y-.181,-.268,0,0,graphite],
        [x,y-.147,.399,.143,.153,0x26354a],
        [x,y-.126,.636,.115,.117,0xc78a32]],6,1,Surface.Grain);
      else f.shaft([x,y-.126,.634],[x,y-.174,-.136],.141,0xb08142,0,0x29333d,3);
      rotor(f,[x,y-.111,.657],.361,true);
    }
  }
  if(!bomber||bi)rotor(f,[0,y,length*.897],.418,true);
  const tail=f.mark;
  f.surface=bomber?Surface.Check:canvas;
  const tip=(s:number):Strip[number]=>[
    [s*.425,y+.064,-length*.937],[s*.378,y+.063,-length*.761],aft,outer,
  ];
  f.ribbon([tip(-1),[[0,y+.074,-length],[0,y+.071,-length*.566],paint,paint],tip(1)]);
  f.surface=bomber?Surface.Check:Surface.Wings;
  f.fabric([[0,y+.059,-length*1.092],[0,y+.336,-length*1.042],[0,y+.366,-length*.91],
    [0,y+.068,-length*.583]],dye(bomber?0x756f60:0x992a1c,4));
  f.ornament(tail,"flex");
  if(f.close&&!bi)enamel(f,"y",[[-.07,y+.127,-.553],[.07,y+.127,-.553],
    [.073,y+.144,-.36],[-.073,y+.144,-.36]],bomber?0xe8b65e:0xb79a65,bomber?Surface.Sun:Surface.Laurel);
}
