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
  const inside:Point=[s*.138,1.304,-.06];
  const outside:Point=[s*.415,1.241,-.102];
  if(f.close) {
    const cloth:[Point,Point,number,number][]=[[[s*.21,1.12,.148],[s*.373,1.145,.136],edge,edge],
      [[s*.184,1.313,.115],[s*.423,1.297,.071],field,field],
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
    const brim=id==="line_musketeer"?.302:.253;
    f.surface=Surface.Gaiter;
    f.loft("y",[[0,1.489,.054,brim,.214,0x261e20],[0,1.573,.054,brim*.79,.158,l.trim],
      [0,1.675,.018,.137,.144,l.lining]],f.close?5:3,TOP);
  }
  if(!f.close)return;
  switch(id) {
    case "copper_axeman":
      f.loft("y",[[0,1.464,.066,.147,.165,0x94642a],[0,1.522,.061,.163,.171,0x28776e]],
        6,OPEN,Surface.Check);
      streamer(f,[-.101,1.502,-.032],.447,.078,0x249382,l.trim,-.246);
      break;
    case "bastion_swordsman":
      // A slotted faceplate set below the open brow.
      f.surface=Surface.Helmet;
      f.ribbon([[[-.081,1.295,.222],[.082,1.294,.221],l.metal,l.shell],
        [[-.126,1.378,.23],[.121,1.378,.23],0x52667c,0x94a4b7]],false);
      f.surface=Surface.Grain;
      f.panel([[-.115,1.397,.23],[.115,1.397,.23],[.116,1.448,.219],[-.116,1.451,.219]],0x182338);
      break;
    case "merc_veiled_blade":
      badge(f,[0,1.556,.296],.084,PALE,0x935e47,Surface.Knot);
      f.surface=Surface.Mantle;
      f.panel([[-.123,1.398,.327],[.091,1.393,.326],[.104,1.413,.326],[-.116,1.421,.328]],PALE);
      break;
    case "breech_rifleman": case "aa_gun_squad":
      badge(f,[0,1.536,.255],.053,PALE,l.trim,Surface.Wings);break;
    case "trench_stormtrooper":
      badge(f,[-.081,1.538,.225],.061,0xf69041,0x283326,Surface.Wings);break;
    case "modern_sniper": case "assault_marine":
      f.surface=Surface.Grain;
      f.ribbon([[[-.114,1.414,.241],[.103,1.421,.241],0x11383b,0x152322],
        [[-.115,1.446,.236],[.108,1.461,.24],0x60bba9,0x94ede1]],false);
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
        epaulette(f,-1,l.trim,l.lining,Surface.Check);
        f.surface=Surface.Check;
        f.ribbon([[[-.152,.855,.157],[.135,.85,.155],0xe9a235,0xfada85],
          [[-.198,1.149,.219],[.104,1.16,.22],0x79462a,0x966032],
          [[-.187,1.27,.167],[-.052,1.27,.203],0xfaca59,l.trim]],false);
      }
      break;
    case "copper_axeman":
      epaulette(f,1,l.metal,0xffcb70,Surface.Sun);
      if(f.close)badge(f,[.286,1.249,.188],.133,0xe6884c,0x9d522c,Surface.Sun);
      break;
    case "composite_bow":
      if(f.close) {
        kerchief(f,l,RED,PALE);
        arc(f,[.164,1.242,.223],.122,.121,.046,2.4,6.45,l.trim,4);
      }
      break;
    case "scout_hound":
      kerchief(f,l,0xac4933,PALE,true);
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
      if(f.close)kerchief(f,l,0xbcb8b4,l.trim,true);
      break;
    case "legionary":
      if(f.close) {
        f.surface=Surface.Rib;
        f.ribbon([[[ -.165,.921,.138],[.165,.921,.138],0x51433a,0x51433a],
          [[-.203,1.153,.203],[.203,1.153,.203],l.metal,l.metal],
          [[-.146,1.273,.156],[.146,1.273,.156],l.trim,l.trim]],false);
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
        badge(f,[-.282,1.234,.29],.128,l.trim,0x405576,Surface.Wings);
        kerchief(f,l,0x232433,PALE);
      }
      break;
    }
    case "heavy_crossbow":
      if(f.close)epaulette(f,1,0xa36b42,l.trim,Surface.Check);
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
  f.panel([[-.126,.905,-.283],[.126,.905,-.283],[.146,1.187,-.299],[-.144,1.187,-.299]],patch[1],true);
}
