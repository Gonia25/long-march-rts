import { BALLOON_LIFT, flightLevel } from "./air";
import { wheelFace } from "./chassis";
import { RAM_STROKE } from "./engines";
import { assassinGesture, leaderGesture } from "./equipment";
import { hullMotion } from "./fleet";
import { BREATHE, FLIGHT, RECOIL, REST, SIDES, Form, OPEN, dye, tint, type ArmMotion } from "./form";
import { mountedRole } from "./riders";
import type { Costume, Look } from "./wardrobe";
import { walkerProfile } from "./walkerProfiles";

/** Keep the gripping shoulder and the business end of the silhouette.
 * A seated rider reuses the same socket transform as the combat mesh. */
function equipment(f:Form,l:Look,role:Costume,mounted=false):void {
  const grip=f.mark;
  // A staff or bow can be farther from the body than the width of
  // the far silhouette. Keep a visible sleeve attached during the arc.
  const sleeve=(side:number,x:number,y:number,z:number)=>{
    f.fabric([[side*.228,1.153,.042],[side*.182,1.276,.042],[x,y,z]],l.shell);
  };
  let kind:ArmMotion;
  switch(role) {
    case "spear":
      if(mounted) f.shaft([-.291,.746,.104],[-.439,2.4,1.012],.093,l.metal,0,l.trim,3,OPEN);
      else f.loft("y",[
        [-.293,.127,.097,0,0,l.metal],[-.341,1.061,.244,.079,.077,l.metal],[-.424,2.26,.526,0,0,l.trim],
      ],3);
      sleeve(-1,-.341,1.061,mounted?.272:.244);
      kind="thrust";break;
    case "bow":
      if(mounted) f.shaft([.082,.785,.446],[.186,1.723,.551],.103,l.shell,0,l.trim,3,OPEN);
      else f.loft("y",[
        [.03,.65,.436,0,0,l.trim],[.116,1.179,.665,.079,.098,l.shell],[.201,1.706,.436,0,0,l.trim],
      ],3);
      sleeve(1,.116,1.179,mounted?.48:.665);
      kind="bow";break;
    case "longarm": case "marksman": case "launcher": case "heavy":
    case "shooter": case "crossbow": case "shield":
      f.shaft([-.126,1.092,.063],[-.123,role==="launcher"?1.461:1.079,1.063],.104,l.metal,0,l.shell,3,OPEN);
      kind=role==="crossbow"?"bow":"recoil";break;
    case "oracle": case "healer": case "avatar":
      if(role==="oracle" && l.period<13 && l.id!=="field_chaplain") {
        f.loft("y",[
          [-.365,.087,.216,0,0,l.metal],[-.365,1.129,.216,.087,.079,l.metal],[-.365,2.041,.216,0,0,l.trim],
        ],3);
        sleeve(-1,-.365,1.129,.216);
      } else {
        const s=role==="oracle"?1:-1;
        f.shaft([s*.214,1.232,.042],[s*.531,1.058,.362],.141,l.shell,0,l.glass,3,OPEN);
        if(role==="avatar") f.shaft([.214,1.232,.042],[.531,1.058,.362],.141,l.shell,0,l.glass,3,OPEN);
      }
      kind="cast";break;
    default:
      kind=role==="leader"?leaderGesture(l.period):role==="scout"?"thrust":
        role==="assassin"?assassinGesture(l.id):"slash";
      if(mounted) {
        f.shaft([-.219,1.185,.06],[-.416,kind==="slash"?1.552:.976,.68],.118,l.metal,0,l.trim,3,OPEN);
      } else {
        const y=kind==="recoil"?.976:l.id==="hero_a15"?1.961:kind==="slash"?1.552:1.272;
        f.loft("z",[
          [-.231,1.232,.042,0,0,l.shell],[-.304,.944,.244,.101,.099,l.metal],
          [-.416,y,l.id==="hero_a15"?.279:.68,0,0,l.trim],
        ],3);
      }
      break;
  }
  f.articulate(grip,kind,mounted?1.225:1.232,mounted?.043:.042);
  if(mounted) f.fit(grip,.797,0,.489,-.103);
}

function flight(f:Form,l:Look,team:number):void {
  f.pose=FLIGHT;
  const s=l.model==="drone"?.539:1, y=flightLevel(l);
  f.loft("z",[[0,y+.027,-.941*s,0,0,l.metal],[0,y,-.231*s,.277*s,.229*s,team],
    [0,y-.079,s,0,0,l.shell]],4);
  const z=l.model==="jet"?-.497:-.159;
  f.fabric([[-1.11*s,y,z*s],[1.11*s,y,z*s],[0,y,.448*s]],l.shell);
  if(l.model==="rotor" && l.id!=="orbital_gunship") {
    const tilt=l.id==="stealth_gunship";
    for(const x of tilt?[-.734,.734]:[0]) {
      const blade=f.mark, r=tilt?.552:1.088;
      f.fabric([[x-r,y+.483,-.077],[x+r,y+.483,-.077],[x,y+.483,.086]],team);
      f.rotor(blade,[x,y+.483,0],false);
    }
  } else f.fabric([[0,y-.035,-.789*s],[0,y+.349,-.897*s],[0,y+.032,-.277*s]],team);
  if(l.model==="prop") {
    const blade=f.mark;
    f.fabric([[-.413,y-.064,.781],[.413,y-.064,.781],[0,y+.089,.781]],l.metal);
    f.rotor(blade,[0,y,.781],true);
  }
  if(l.id==="nano_medic") {
    const arms=f.mark;
    for(const s of SIDES) f.shaft([s*.118,y-.061,0],[s*.235,y-.385,.232],.08,l.shell,0,l.glass,3,OPEN);
    f.articulate(arms,"floatCast",y-.061,0);
  }
}

function fleet(f:Form,l:Look,team:number,shadow:number):void {
  f.pose=hullMotion(l);
  const carrier=l.model==="carrier", wood=l.period<9;
  const z=carrier?1.756:l.model==="raft"?.847:1.306;
  const fishing=l.id==="fishing_raft" || l.id==="fishing_boat" || l.id==="steam_trawler" || l.id==="auto_harvester_ship";
  const rowing=!fishing && wood && l.period<7;
  f.loft("z",[[0,.211,-z,.32,.144,shadow],[0,.211,z*.505,carrier?.5:.397,.172,team],
    [0,.213,z,0,0,l.metal]],4,fishing||rowing?OPEN:2);
  if(l.model==="sail") {
    f.fabric([[-.522,.31,.011],[.522,.31,.011],[.416,1.757,.133],[-.416,1.757,.133]],0xe7d1a2);
  } else f.loft("y",[[0,.303,0,.246,.311,wood?l.trim:l.shell],[0,l.model==="sub"?.61:.961,0,0,0,team]],4);
  if(fishing) {
    const gear=f.mark;
    f.shaft([.135,.338,-.404],[.584,.913,-.586],.092,l.metal,0,l.trim,3,OPEN);
    f.rigMotion(gear,.338,-.404,94);
  } else if(rowing) {
    const oars=f.mark;
    for(const s of SIDES) f.fabric([[s*.287,.274,.021],[s*.829,.064,-.447],[s*.829,.051,-.254]],l.trim);
    f.rigMotion(oars,.274,.021,91);
  }
}

function machine(f:Form,l:Look,shadow:number):void {
  const hover=l.model==="hover", warCart=l.id==="copper_war_cart";
  f.pose=hover?[0,-.042,-.067]:[0,.021,-.042];
  if(warCart) {
    f.stance([0,.583,0,.454,.753,dye(l.shell,3)],[0,.861,-.18,0,0,l.metal],
      [0,.317,0],[.287,.026,.306],.182,.087,shadow);
  } else f.loft("y",[[0,hover?.206:.039,0,.523,.899,shadow],
    [0,.583,0,.454,.753,dye(l.shell,3)],[0,.861,-.18,0,0,l.metal]],4);
  if(!hover) {
    const compact=l.model==="engine" || l.id==="weather_controller";
    for(const s of SIDES) wheelFace(f,s*.532,.228,warCart?-.344:0,.19,shadow,compact);
  }
  const tool=f.mark;
  f.pose=RECOIL;
  if(l.id==="weather_controller") {
    f.loft("z",[[0,1.037,-.559,0,0,l.shell],[0,1.189,-.293,.483,.347,l.metal]],3);
    f.swing(tool,[0,1.037,-.559],"dish");
  } else if(l.model==="engine") {
    const high=l.id==="trebuchet";
    f.shaft([0,high?.66:.574,high?-1.196:-.844],[0,high?1.774:1.451,high?.679:.461],.178,l.trim,.113,l.shell,3,OPEN);
    f.swing(tool,[0,high?1.47:.964,.144],high?"counterweight":"torsion");
  } else if(warCart) {
    f.shaft([.241,.714,-.163],[.331,1.724,-.126],.112,l.metal,0,l.trim,3,OPEN);
    f.articulate(tool,"thrust",.969,-.482);
  } else if(l.id!=="hover_carrier") {
    if(l.id==="battering_ram") f.pose=RAM_STROKE;
    if(hover) f.pose=[0,-.042,-.142];
    f.shaft([0,.636,.058],[0,.69,1.278],.123,l.metal,0,shadow,3,OPEN);
  }
}

/** At 55+ tiles, preserve the silhouette and movement within 20 triangles.
 * All parts still use a single instanced draw per archetype. */
export function strategic(l:Look):Form {
  const f=new Form(false), team=dye(l.cloth,4), shadow=tint(l.lining,.61);
  switch(l.model) {
    case "balloon":
      f.pose=FLIGHT;
      f.loft("y",[[0,.601,0,0,0,shadow],[0,1.526,0,.674,.673,team],
        [0,2.085,0,.561,.559,0xdbc697],[0,2.421,0,0,0,l.trim]],4);
      f.fit(0,1,0,BALLOON_LIFT);
      break;
    case "jet": case "prop": case "rotor": case "drone": flight(f,l,team);break;
    case "sail": case "raft": case "steamer": case "sub": case "warship": case "carrier":
      fleet(f,l,team,shadow);break;
    case "armor": case "truck": case "hover": case "engine": case "cart": case "carriage":
      machine(f,l,shadow);break;
    case "walker": {
      const h=l.period>=17?1.314:l.id==="plasma_suppressor"?.649:
        l.id==="laser_aa_walker" || l.id==="aa_mech" || l.id==="siege_walker"?.796:1;
      const fist=l.id==="singularity_colossus" || l.id==="swarm_titan";
      // Preserve the actual stride of the close mesh after chassis scaling.
      const {step}=walkerProfile(l.id);
      f.pose=BREATHE;
      f.stance([0,1.342*h,0,.618*h,.394*h,dye(l.shell,2)],[0,1.885*h,.031,0,0,l.metal],
        [0,.756*h,0],[.418*h,.026,.093],step/64,.153*h,shadow);
      if(fist) {
        const arms=f.mark;
        for(const s of SIDES) f.shaft([s*.462*h,1.52*h,0],[s*.603*h,.752*h,.465*h],.204*h,l.shell,0,l.glass,3,OPEN);
        f.articulate(arms,"gauntlet",1.52*h,0);
      } else {
        const start=f.mark;
        f.pose=RECOIL;
        f.shaft([0,1.291*h,.299*h],[0,1.294*h,.951*h],.177*h,l.glass,0,l.metal,3,OPEN);
        if(l.id==="combat_walker" || l.id==="stellar_siege_titan") f.articulate(start,"bracer",1.52*h,0);
      }
      break;
    }
    case "horse":
      f.pose=BREATHE;
      f.stance([0,.895,0,.33,.652,0x835138],[0,1.838,-.063,0,0,team],
        [0,.542,0],[.213,.026,.314],.283,.134,shadow);
      f.shaft([0,.729,.398],[0,1.587,.933],.263,team,0,tint(l.shell,.677),3,OPEN);
      equipment(f,l,mountedRole(l.id),true);
      break;
    default: {
      const floating=l.model==="avatar" || l.id==="merc_void_corsair";
      const cloak=l.model==="oracle" || l.model==="leader" || l.model==="marksman";
      f.pose=BREATHE;
      const crown=l.period>=13?l.shell:l.trim;
      if(floating) f.loft("y",[[0,.097,0,0,0,shadow],[0,1.222,.019,.321,.204,team],[0,1.719,.076,0,0,crown]],4);
      else f.stance([0,1.222,.019,.321,.204,team],[0,1.719,.076,0,0,crown],
        [0,cloak?.319:.619,cloak?-.178:0],[.164,.026,.093],.25,.131,shadow);
      equipment(f,l,l.model);
      if(floating) {
        f.fit(0,1,0,.235);
        f.floatFrom(0,FLIGHT);
      } else if(l.model==="leader") f.fit(0,1.07);
      break;
    }
  }
  f.pose=REST;return f;
}
