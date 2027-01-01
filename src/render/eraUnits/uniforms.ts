import { BREATHE, Form, OPEN, SIDES, TOP, dye, tint, type Point } from "./form";
import { badge, streamer } from "./mantles";
import { arc, plume } from "./regalia";
import { Surface } from "./surfaces";
import type { Look } from "./wardrobe";

const PALE=0xffecc8, RED=0x9c202a, LEATHER=0x523a28;

/** An offset shawl, with a knot deliberately opposite its trailing tip. */
function kerchief(f:Form,l:Look,color:number,tip:number,long=false):void {
  const mark=f.mark;
  f.surface=Surface.Mantle;
  f.ribbon([[[.016,1.055,.248],[.107,1.122,.205],color,tip],
    [[-.248,1.251,.14],[.216,1.243,.143],color,color],
    [[-.166,1.303,.071],[.137,1.302,.069],tip,color]],false);
  f.drape(mark,1.29,.29);
  if(long)streamer(f,[-.193,1.285,-.062],.578,.099,color,tip,-.302,
    l.id==="merc_contract_marksman"?Surface.Check:Surface.Mantle);
}

/** Shoulder decoration remains on the yoke as the arm swings past it. */
function epaulette(f:Form,s:number,field:number,edge:number,pattern:Surface):void {
  f.surface=pattern;
  const cap=f.mark;
  const inside:Point=[s*.112,1.283,-.048];
  const outside:Point=[s*.304,1.228,-.086];
  if(f.close) {
    const cloth:[Point,Point,number,number][]=[[[s*.145,1.119,.142],[s*.283,1.157,.111],edge,edge],
      [[s*.122,1.286,.138],[s*.307,1.264,.071],field,field],
      [inside,outside,field,edge]];
    f.ribbon(s<0?cloth.reverse():cloth,false);
  } else f.fabric([[s*.182,1.183,.149],outside,inside],field);
  f.drape(cap,1.269,.177);
}

function windCrown(f:Form,l:Look):void {
  const start=f.mark;
  for(const s of SIDES) {
    const fork:Point=[s*.196,1.764,.041];
    f.surface=Surface.Timber;
    f.shaft([s*.092,1.506,.04],fork,.055,LEATHER,.039,0xcc9d65,3,OPEN);
    f.shaft(fork,[s*.307,1.893,-.05],.039,0xc49767,0,PALE,3,OPEN);
    if(f.close){
      f.shaft(fork,[s*.171,1.972,.061],.029,l.trim,0,PALE,3,OPEN);
      f.surface=Surface.Mantle;
      f.fabric([fork,[s*.319,1.495,-.239],[s*.231,1.687,-.069]],PALE);
    }
  }
  f.drape(start,1.519,-.446,"plume");
}

/** These pieces are part of the head, so a cap brim, hood and the
 * visible eyes all turn around the same point. */
export function headdress(f:Form,l:Look):void {
  const id=l.id;
  if(id==="storm_caller") windCrown(f,l);
  if(id==="composite_bow") {
    // Layered scarlet felt comes to a forward-leaning point.
    f.loft("y",[[0,1.475,.06,.153,.177,0xdcad61],[.008,1.596,.034,.163,.164,RED],
      [-.042,1.804,.154,0,0,0xb63831]],f.close?6:3,OPEN,Surface.Pelt);
    if(f.close)badge(f,[-.056,1.541,.225],.054,l.trim,0x8f171d,Surface.Wings);
  }
  if(id==="breech_rifleman"){
    f.loft("y",[[0,1.481,.072,.159,.178,0x3a2521],[0,1.534,.076,.176,.175,l.trim],
      [0,1.657,.052,.151,.154,0x1d2949]],f.close?6:3,TOP,Surface.Tunic);
  }
  if(id==="matchlock_gunner") plume(f,PALE,1.559,.221,.324,RED,-.19);
  if(id==="assault_grenadier") {
    f.loft("y",[[0,1.467,.043,.173,.192,l.trim],[0,1.681,.019,.18,.194,0x2d2726],
      [0,1.793,-.039,.13,.138,0x51423b]],f.close?6:3,TOP,Surface.Pelt);
    if(f.close)badge(f,[0,1.606,.241],.084,l.trim,RED,Surface.Sun);
  }
  if(id==="line_musketeer" || id==="matchlock_gunner" || id==="sharpshooter") {
    const line=id==="line_musketeer",match=id==="matchlock_gunner";
    const brim=line?.296:match?.257:.225;
    const felt=line?0x1d2435:match?0x58402c:0x394436;
    f.surface=Surface.Gaiter;
    f.loft("y",[[0,1.484,.054,brim,line?.244:.223,0x261e20],
      [match?.039:0,line?1.59:1.543,.042,brim*(line?.778:.669),.152,line?l.trim:tint(felt,1.391)],
      [match?-.041:0,match?1.71:1.647,.016,.139,.147,felt]],f.close?5:3,TOP);
    if(line && f.close) {
      f.surface=Surface.Grain;
      f.ribbon([[[-.245,1.51,.081],[.251,1.51,.096],felt,felt],
        [[-.304,1.603,.122],[.302,1.603,.124],felt,felt],
        [[-.314,1.631,.13],[.314,1.631,.13],l.trim,l.trim]],false);
    }
  }
  if(!f.close)return;
  switch(id) {
    case "legionary":
      // The crest rises from a narrow bronze rail on the crown.
      f.surface=Surface.Grain;
      f.ribbon([[[ -.046,1.519,.251],[.046,1.519,.251],0x9b7043,l.trim],
        [[-.039,1.679,.087],[.039,1.679,.087],l.trim,0x925f32],
        [[-.024,1.577,-.109],[.023,1.577,-.109],0xb17431,l.trim]],false);
      break;
    case "copper_axeman":
      f.loft("y",[[0,1.464,.066,.147,.165,0x94642a],[0,1.522,.061,.163,.171,0x28776e]],
        6,OPEN,Surface.Check);
      streamer(f,[-.101,1.502,-.032],.447,.078,0x249382,l.trim,-.246);
      break;
    case "bastion_swordsman":
      // The face of the great helm turns at its centre. A bright
      // ridge, a single deep sight slit, then a raked helmet comb.
      f.surface=Surface.Grain;
      for(const s of SIDES) {
        const side:[Point,Point,number,number][]=[
          [[0,1.256,.213],[s*.096,1.291,.162],0x375274,0x3c4860],
          [[0,1.336,.293],[s*.139,1.342,.167],0xb7cad2,0x6c8295],
          [[0,1.397,.273],[s*.131,1.419,.177],l.metal,0x344761],
          [[0,1.421,.269],[s*.134,1.438,.181],0x152135,0x111a31],
          [[0,1.467,.273],[s*.143,1.477,.173],l.trim,0xa4986d],
          [[0,1.529,.254],[s*.131,1.554,.164],0x657c92,0x3c5474],
          [[0,1.739,.047],[s*.052,1.69,.015],l.metal,0x667c92],
        ];
        f.ribbon(s<0?side.reverse():side,false);
      }
      break;
    case "merc_veiled_blade":
      badge(f,[0,1.556,.296],.084,PALE,0x935e47,Surface.Knot);
      f.surface=Surface.Mantle;
      f.panel([[-.123,1.398,.327],[.091,1.393,.326],[.104,1.413,.326],[-.116,1.421,.328]],PALE);
      break;
    case "breech_rifleman": case "aa_gun_squad":
      badge(f,[0,1.539,id==="breech_rifleman"?.255:.273],.051,PALE,l.trim,Surface.Wings);break;
    case "field_medic":
      f.surface=Surface.Grain;
      f.panel([[ -.055,1.539,.255],[.051,1.535,.255],[.051,1.575,.236],[-.055,1.575,.236]],0x256650);
      f.panel([[ -.022,1.497,.277],[.02,1.497,.277],[.02,1.61,.231],[-.022,1.61,.231]],0x236969);
      break;
    case "trench_stormtrooper":
      badge(f,[-.081,1.538,.225],.061,0xf69041,0x283326,Surface.Wings);break;
    case "modern_sniper": case "assault_marine":
      f.surface=Surface.Grain;
      f.ribbon([[[ -.124,1.452,.151],[-.118,1.405,.174],0x243a32,0x152322],
        [[-.063,1.452,.238],[-.059,1.409,.244],0x57a992,0x11383b],
        [[.063,1.452,.238],[.059,1.409,.244],0xa2e6d4,0x152322],
        [[.124,1.452,.151],[.119,1.409,.174],0x35453e,0x152322]],false);
      break;
  }
}

/** Role-specific clothing over the common gait. These are attached at
 * the same cost as any other part of the actor, including in stealth. */
export function uniform(f:Form,l:Look):void {
  const {id}=l;
  f.pose=BREATHE;
  switch(id) {
    case "flint_spearman": {
      if(!f.close)break;
      // Two arcs of flint beads lie flat against the wrapped collar.
      f.surface=Surface.Grain;
      for(const s of SIDES) {
        f.ribbon([[[s*.157,1.279,.157],[s*.162,1.279,.184],PALE,LEATHER],
          [[s*.123,1.218,.214],[s*.088,1.216,.222],0x9b7a52,PALE],
          [[0,1.114,.208],[0,1.161,.212],PALE,0x6e4728]]);
      }
      const hem=f.mark;
      f.surface=Surface.Palmette;
      for(const s of [-1,0,1]) {
        const x=s*.112;
        f.panel([[x,.383+.072*Math.abs(s),.234],[x+.053,.684,.206],
          [x+.041,.864,.168],[x-.048,.852,.17],[x-.065,.644,.207]],s?0xc59057:0xf0dda8);
      }
      f.drape(hem,.84,.467);
      epaulette(f,1,0x9e7547,PALE,Surface.Tunic);
      break;
    }
    case "shortbowman":
      if(f.close) {
        // Small woven shoulder roll, bound with the same ochre tape
        // as the quiver. The vest closes on a diagonal under the draw.
        f.surface=Surface.Gaiter;
        f.ribbon([[[ -.113,1.254,-.012],[-.229,1.271,-.059],0x815026,0xa9732f],
          [[-.137,1.279,.09],[-.271,1.266,.08],0xb36e2a,0xd39544],
          [[-.18,1.154,.158],[-.293,1.166,.091],0x834526,0x62371d]],false);
        f.surface=Surface.Mantle;
        f.ribbon([[[.024,.887,.161],[.11,.921,.149],dye(0x775029,1),0xb46f34],
          [[-.119,1.149,.217],[.027,1.117,.224],dye(0x6a4224,1),0xb9883c],
          [[-.178,1.259,.13],[-.111,1.291,.139],dye(0x826039,1),0xdfa458]],false);
      }
      break;
    case "copper_axeman":
      epaulette(f,1,l.metal,0xffcb70,Surface.Sun);
      if(f.close){
        badge(f,[.266,1.236,.148],.114,0xe78a4f,0x94471e,Surface.Sun);
        const mark=f.mark;
        f.surface=Surface.Check;
        f.ribbon([[[ -.21,.738,.171],[-.18,.756,.199],0x236d62,0xe5b163],
          [[-.086,.769,.224],[.036,.872,.172],0xbb612c,0x3f8978],
          [[.114,.811,.219],[.174,.877,.147],0xedb555,0x954126]],false);
        f.drape(mark,.878,.162);
      }
      break;
    case "composite_bow":
      if(f.close) {
        kerchief(f,l,dye(RED,4),PALE);
        arc(f,[.164,1.242,.223],.122,.121,.046,2.4,6.45,l.trim,4);
      }
      break;
    case "scout_hound":
      kerchief(f,l,f.close?dye(0xac4933,3):0xac4933,PALE,true);
      break;
    case "merc_sellsword_pike":
      epaulette(f,1,0xb42e27,l.trim,Surface.Check);
      if(f.close)epaulette(f,-1,0x2c7274,0xeacc9a,Surface.Timber);
      break;
    case "temple_oracle":
      if(f.close) {
        badge(f,[0,.846,.191],.147,l.trim,0xc98032,Surface.Sun);
        epaulette(f,1,0xd18c45,0xf6d8a4,Surface.Rosette);
      }
      break;
    case "storm_caller":
      if(f.close) {
        const bells=f.mark;
        for(const s of [-1,0,1]){
          f.shaft([s*.132,.858,.139],[s*.157,.713,.202],.018,LEATHER,.043,l.trim,3,TOP);
        }
        f.drape(bells,.862,.151);
      }
      break;
    case "elder_prophet":
      if(f.close){
        kerchief(f,l,0xbcb8b4,l.trim,true);
        const hem=f.mark;
        f.surface=Surface.Rosette;
        f.ribbon([[[ -.232,.091,.214],[.237,.113,.226],0xccb579,0xc5b88e],
          [[-.225,.196,.215],[.234,.193,.218],0x5d675e,l.lining]],false);
        f.drape(hem,.23,.136);
      }
      break;
    case "legionary":
      if(f.close) {
        f.surface=Surface.Grain;
        // Curved brass edging over the plated tunic. Turn the edges
        // under the armpits instead of mounting a flat chest square.
        for(const s of SIDES){
          const rib:[Point,Point,number,number][]=[
            [[0,.9,.166],[s*.164,.922,.124],0x604531,0x654130],
            [[0,.989,.192],[s*.179,1.008,.134],0x908478,0x756252],
            [[0,1.036,.199],[s*.192,1.051,.134],0xc6bcaa,0x7a6b52],
            [[0,1.087,.21],[s*.201,1.097,.14],0x726655,0x695a4b],
            [[0,1.188,.241],[s*.189,1.21,.146],0xbeb7ac,0x977957],
            [[0,1.248,.217],[s*.124,1.289,.151],l.trim,0xb78f4d],
          ];
          f.ribbon(s<0?rib.reverse():rib,false);
        }
      }
      break;
    case "bastion_swordsman": {
      f.surface=Surface.Knot;
      const tabard=f.mark;
      f.ribbon([[[-.195,.221,.224],[-.011,.204,.234],l.trim,0x21395e],
        [[-.166,.575,.218],[-.01,.555,.244],0x304b74,l.cloth],
        [[-.107,.872,.163],[-.008,.858,.173],l.cloth,l.trim]],false);
      f.drape(tabard,.881,.69);
      if(f.close) {
        f.surface=Surface.Grain;
        // One fluted blue bell carries a raised heraldic breast.
        f.ribbon([[[ -.379,1.031,.173],[-.294,1.018,.183],0x354960,l.trim],
          [[-.483,1.152,.063],[-.211,1.171,.221],0x375487,0x1f3659],
          [[-.447,1.284,.099],[-.15,1.267,.178],0x66819e,0x395e85],
          [[-.382,1.369,.053],[-.189,1.315,.149],0xe4bc76,0xb59664],
          [[-.312,1.378,-.096],[-.127,1.322,-.004],0x455a79,0x243d62]],false);
        badge(f,[-.311,1.224,.202],.108,l.trim,0x405576,Surface.Wings);
        kerchief(f,l,0x232433,PALE);
      }
      break;
    }
    case "heavy_crossbow":
      if(f.close){
        epaulette(f,1,0xa36b42,l.trim,Surface.Check);
        badge(f,[.173,1.205,.192],.049,0xe4bf78,0x714824,Surface.Knot);
      }
      break;
    case "line_musketeer":
      if(f.close) {
        badge(f,[.071,1.544,.249],.069,l.trim,RED,Surface.Wings);
        const flap=f.mark;
        f.surface=Surface.Wings;
        f.ribbon([[[.116,.485,.13],[.246,.573,.097],l.trim,RED],
          [[.102,.877,.132],[.2,.841,.127],dye(l.cloth,3),RED]],false);
        f.drape(flap,.851,.371);
      }
      break;
    case "assault_grenadier":
      if(f.close) {
        for(const s of SIDES) {
          const lapel:[Point,Point,number,number][]=[
            [[s*.03,.922,.166],[s*.084,.922,.168],l.trim,RED],
            [[s*.054,1.128,.221],[s*.143,1.137,.202],RED,PALE],
            [[s*.131,1.289,.165],[s*.225,1.28,.154],l.trim,RED]];
          f.surface=Surface.Gaiter;
          f.ribbon(s<0?lapel.reverse():lapel,false);
        }
      }
      break;
    case "field_chaplain":
      if(f.close) {
        const stole=f.mark;
        f.surface=Surface.Rosette;
        for(const s of SIDES){
          f.ribbon([[[s*.131-.061,.308,.241],[s*.131+.061,.308,.241],l.trim,l.trim],
            [[s*.091-.045,.814,.181],[s*.091+.045,.814,.181],l.cloth,l.cloth],
            [[s*.129-.067,1.277,.212],[s*.129+.067,1.277,.212],l.trim,l.cloth]],false);
        }
        f.drape(stole,1.247,.941);
        badge(f,[0,1.148,.244],.091,l.trim,PALE,Surface.Rosette);
      }
      break;
    case "merc_apothecary_hitman": case "merc_venom_hitman":
      if(f.close) {
        const charm=f.mark;
        const x=.21;
        f.loft("y",[[x,.663,.147,0,0,0x53336b],[x,.741,.147,.084,.085,0xbd79e4],
          [x,.864,.167,.039,.037,l.trim]],4,TOP,Surface.Grain);
        f.drape(charm,.872,.214);
        epaulette(f,-1,0x723596,PALE,Surface.Laurel);
      }
      break;
    case "halberdier":
      if(f.close)streamer(f,[.147,.882,-.13],.479,.326,RED,PALE,.314,Surface.Wings);
      break;
    case "matchlock_gunner":epaulette(f,-1,RED,PALE,Surface.Check);break;
    case "merc_privateer_sapper":
      if(f.close)streamer(f,[.146,.84,-.167],.426,.313,0xa63727,PALE,.261,Surface.Check);
      break;
    case "field_medic":
      if(f.close)kerchief(f,l,0x39847c,0xeacfba);
      break;
    case "sharpshooter":kerchief(f,l,0xc66831,0xcaa776,true);break;
    case "merc_contract_marksman":kerchief(f,l,0xa78a69,0xf3daaa,true);break;
    case "smg_trooper":kerchief(f,l,0x2b5584,PALE,true);break;
    case "trench_stormtrooper": case "merc_shock_flamer":
      epaulette(f,-1,id==="merc_shock_flamer"?0xe17336:0xb76f41,l.trim,Surface.Check);break;
    case "at_rifleman": case "autocannon_squad":
      epaulette(f,1,0x34506b,PALE,id==="at_rifleman"?Surface.Check:Surface.Wings);break;
    case "heavy_mg": case "trench_rifleman":
      if(f.close) {
        const roll=f.mark;
        const canvas=id==="heavy_mg"?0x767455:0x9f7d52;
        f.surface=id==="heavy_mg"?Surface.Gaiter:Surface.Tunic;
        f.shaft([-.224,1.233,-.185],[.231,1.212,-.196],.085,canvas,.092,tint(canvas,1.17),5);
        f.drape(roll,1.314,.18);
      }
      break;
    case "trauma_team":
      if(f.close) {
        const sling=f.mark;
        f.surface=Surface.Webbing;
        f.ribbon([[[.135,1.315,-.151],[.213,1.266,-.162],0x67bcc6,0xc4e4e6],
          [[.003,1.047,-.173],[.099,1.067,-.179],0x9edce4,0xdff3ed],
          [[-.176,.843,-.155],[-.072,.824,-.158],0x8ccccd,0x99dbdb]],false);
        f.drape(sling,1.261,.267);
      }
      break;
  }
}

/** Sewn tabs on a pack share the canvas's motion and have no reverse
 * faces against the covered surface. */
const badges:Readonly<Record<string,[Surface,number]>>={
  line_musketeer:[Surface.Wings,0xe6c79c], assault_grenadier:[Surface.Sun,0xc98038],
  breech_rifleman:[Surface.Check,0xdd9c5e], trench_rifleman:[Surface.Palmette,0xbba56d],
  trench_stormtrooper:[Surface.Wings,0xbf7241], heavy_mg:[Surface.Check,0x938873],
  aa_gun_squad:[Surface.Sun,0x89bbdb], bazooka_squad:[Surface.Wings,0xdbbc8b],
  smg_trooper:[Surface.Knot,0xbcc4bd], autocannon_squad:[Surface.Wings,0x264574],
  assault_marine:[Surface.Knot,0x6a7852], manpads_squad:[Surface.Sun,0x80b9e8],
  atgm_squad:[Surface.Rosette,0xd4804e], pulse_vanguard:[Surface.Orbit,0x55dace],
  de_aa_squad:[Surface.Star,0xbfbaff], synth_construct:[Surface.Knot,0x927ac8],
  merc_rogue_exo:[Surface.Palmette,0xc14433], exo_trooper:[Surface.Wings,0x6c8084],
};
export function packBadge(f:Form,l:Look):void {
  const patch=badges[l.id];
  if(!patch)return;
  f.surface=patch[0];
  f.panel([[-.104,.946,-.247],[.104,.946,-.247],[.114,1.126,-.274],[-.114,1.126,-.274]],patch[1],true);
}
