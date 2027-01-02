import { atlasEarlyTrim } from "./originalAtlasEarlyTrim";
import { atlasFamiliarBody,atlasFamiliarHead,atlasFamiliarEquipment,legionaryShieldFar } from "./originalAtlasFamiliarTrim";
import { atlasHeroCape, atlasHeroFrontFar, atlasHeroCrownFar, atlasMountedHeroFar } from "./originalAtlasHeroTrim";
import { atlasPlatformTrim } from "./originalAtlasPlatformTrim";
import { atlasTrim } from "./originalAtlasTrim";
import { BALLOON_LIFT, flightLevel } from "./air";
import { cut } from "./anatomy";
import { wheelFace } from "./chassis";
import { RAM_STROKE } from "./engines";
import { assassinGesture, leaderGesture } from "./equipment";
import { hullMotion } from "./fleet";
import { BREATHE, FLIGHT, RECOIL, REST, SIDES, Form, OPEN, dye, tint, type ArmMotion } from "./form";
import { mountedRole } from "./riders";
import { transportTravel } from "./transportTravel";
import { Surface } from "./surfaces";
import type { Costume, Look } from "./wardrobe";
import { walkerProfile } from "./walkerProfiles";

/** Keep the gripping shoulder and the business end of the silhouette.
 * A seated rider reuses the same socket transform as the combat mesh. */
function equipment(f:Form,l:Look,role:Costume,mounted=false):void {
  if(l.id==="singularity_avatar"){
    for(const s of SIDES){
      const start=f.mark;
      const shoulder:[number,number,number]=[s*.214,1.232,.042];
      f.shaft(shoulder,[s*.531,1.058,.362],.141,l.shell,0,l.glass,3,OPEN);
      f.avatarArticulate(start,shoulder);
    }
    return;
  }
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
      // Long barrels, upright tubes and square shields need different
      // outlines even when the arm is only a few pixels wide.
      if(role==="shield") f.shaft([-.23,1.257,.22],[-.41,.532,.35],.285,l.shell,0,l.trim,3,OPEN);
      else {
        const rifle=role==="marksman" || role==="longarm";
        const length=role==="marksman"?1.393:rifle?1.178:role==="shooter"?.682:.944;
        const height=role==="launcher"?1.668:role==="heavy"?.966:1.108;
        f.shaft([-.155,1.107,.055],[-.145,height,length],rifle?.091:role==="heavy"?.165:.132,l.metal,0,
          l.period>=13?l.glass:l.shell,3,OPEN);
      }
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
      } else if(role==="leader" && l.id!=="hero_a15"){
        f.shaft([-.183,1.163,.044],[-.445,kind==="slash"?1.675:1.04,.723],.154,l.metal,0,l.trim,3,OPEN);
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
  else {atlasFamiliarEquipment(f,l.id,grip,f.mark,true);if(l.id==="legionary")legionaryShieldFar(f);}
}

function flight(f:Form,l:Look,team:number):void {
  f.pose=FLIGHT;
  const satellite=l.id==="recon_satellite", orbital=l.id==="orbital_gunship";
  const deep=l.id==="void_interceptor", bomber=l.id.endsWith("_bomber");
  const s=satellite?.85:l.model==="drone"?.539:bomber?1.134:1, y=flightLevel(l);
  const nose=deep?1.38:l.model==="jet"?1.17:orbital?1.07:.96;
  const span=satellite?1.38:bomber?1.344:deep?1.1:l.model==="rotor"?.808:1.084;
  const sweep=deep?-1.1:l.model==="jet"?-.674:orbital?-.706:-.125;
  const width=orbital?.454:bomber?.331:.267;
  if(satellite || l.model==="drone"){
    f.loft("z",[[0,y+.045,-.941*s,0,0,l.metal],[0,y,-.217*s,width*s,.222*s,team],
      [0,y-.045,nose*s,0,0,l.shell]],4);
  } else {
    const aft=f.vertex(0,y+.045*s,-.941*s,l.metal);
    const port=f.vertex(-width*s,y-.146*s,-.217*s,team,.854);
    const starboard=f.vertex(width*s,y-.146*s,-.217*s,team,.94);
    const canopy=f.vertex(0,y+.237*s,-.131*s,l.glass);
    const tip=f.vertex(0,y-.045*s,nose*s,l.shell);
    f.patch([port,starboard,tip,starboard,canopy,tip,canopy,port,tip,
      starboard,port,aft,canopy,starboard,aft,port,canopy,aft]);
  }
  if(satellite) {
    f.fabric([[-span*s,y,-.218],[span*s,y,-.218],[span*s,y,.218],[-span*s,y,.218]],l.metal);
  } else {
    const dihedral=(l.period>=13?.188:.023)*s;
    if(l.model==="prop" || l.model==="drone" || l.model==="rotor"){
      // Broad, straight leading edges on the early planes. A tapered
      // trailing edge separates rotor outriggers and survey platforms.
      const half=span*s,tip=y+dihedral;
      const start=sweep*s, end=start+(l.model==="prop"?.478:.268)*s;
      const inner=half*(l.model==="prop"?.931:.518);
      f.ribbon([[[-inner,tip,start],[inner,tip,start],l.shell,l.shell],
        [[-half,y,end],[half,y,end],l.trim,team]]);
    } else {
      // Break the single triangle at the spine. The inward cut at
      // the tail gives flying wings and interceptors different plans.
      const tail=deep?-.631:orbital?-.55:l.id==="stealth_bomber"?-.247:-.489;
      for(const side of SIDES){
        f.fabric([[0,y+.041*s,tail*s],[side*span*s,y+dihedral,sweep*s],
          [0,y,(deep?.848:orbital?.297:.581)*s]],l.shell);
      }
    }
  }
  if(l.model==="rotor" && l.id!=="orbital_gunship") {
    const tilt=l.id==="stealth_gunship";
    for(const x of tilt?[-.734,.734]:[0]) {
      const blade=f.mark, r=tilt?.552:1.088;
      f.fabric([[x-r,y+.483,-.077],[x+r,y+.483,-.077],[x,y+.483,.086]],team);
      f.rotor(blade,[x,y+.483,0],false);
    }
  } else if(orbital || deep || l.id==="stealth_bomber"){
    // The orbital gunship's high twin vanes flank its spine. Swept
    // interceptors and flying wings carry their mark out at the tips.
    for(const side of SIDES) {
      const vane=f.mark;
      const x=side*span*s;
      f.fabric([[x,y+.188*s,sweep*s],[.77*x,y+.478*s,(sweep-.196)*s],
        [.418*x,y+.079*s,(deep?.026:-.135)*s]],l.glass);
      f.ornament(vane,"radiance");
    }
  } else f.fabric([[0,y-.035,-.789*s],[0,y+.349,-.897*s],[0,y+.032,-.277*s]],team);
  if(l.model==="prop") {
    if(l.id.startsWith("biplane_")){
      f.fabric([[-span*s,y+.352,-.039],[span*s,y+.352,-.039],[0,y+.364,.543]],0xe4c695);
    }
    const twin=l.id==="dive_bomber";
    for(const x of twin?[-.483,.483]:[0]){
      const blade=f.mark;
      const r=twin?.356:.413, z=twin?.642:.781;
      f.fabric([[x-r,y-.064,z],[x+r,y-.064,z],[x,y+.089,z]],l.metal);
      f.rotor(blade,[x,y,z],true);
    }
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
  const capital=carrier || l.id==="dreadnought_bb" || l.id==="plasma_sea_fortress";
  const galley=l.id.endsWith("galley") || l.id.endsWith("reme");
  const z=capital?1.762:l.model==="raft"?.847:l.model==="sub"?1.158:galley?1.424:1.306;
  const fishing=l.id==="fishing_raft" || l.id==="fishing_boat" || l.id==="steam_trawler" || l.id==="auto_harvester_ship";
  const rowing=!fishing && wood && l.period<7;
  const beam=capital?.569:galley?.33:l.model==="sub"?.243:.411;
  f.hull(z,beam*(carrier?1.05:galley?.672:.845),beam,wood?.208:carrier?.01:.081,
    team,dye(l.shell,2),wood?l.trim:l.metal,shadow);
  if(l.model==="sail") {
    const r=galley?.572:.655, h=fishing?1.042:galley?1.418:1.926;
    // A dyed yard and an ivory belly stay visible from either side.
    f.surface=Surface.Mantle;
    f.ribbon([[[-r,.364,.194],[r,.364,.194],0xd1ad76,0xf8ebc6],
      [[-r*.914,h,-.135],[r*.723,h,-.135],team,0xf5eac8]]);
    f.surface=Surface.Grain;
    if(!fishing && !rowing) {
      const pennant=f.mark;
      f.fabric([[0,h,-.135],[0,h-.269,-.074],[0,h+.062,-.833]],team);
      f.drape(pennant,-.135,.698,"flag");
    }
  } else {
    const sub=l.model==="sub", steam=l.model==="steamer", raft=l.model==="raft";
    const x=carrier?.317:0, h=sub?.648:raft?.684:steam?1.208:carrier?.898:1.081;
    const cabin=carrier?-.481:sub?.112:raft?-.212:-.252;
    f.loft("y",[[x,.317,cabin,steam?.15:sub?.144:.246,steam?.15:.345,wood?l.trim:l.shell],
      [x,h,cabin-(steam?.164:.038),0,0,steam?shadow:team]],4);
  }
  if(fishing) {
    const gear=f.mark;
    f.shaft([.135,.338,-.404],[.584,.913,-.586],.092,l.metal,0,l.trim,3,OPEN);
    f.rigMotion(gear,.338,-.404,94);
  } else if(rowing) {
    const oars=f.mark;
    for(const s of SIDES) f.fabric([[s*.287,.274,.021],[s*.829,.064,-.447],[s*.829,.051,-.254]],l.trim);
    f.rigMotion(oars,.274,.021,91);
  }
  // Preserve the furthest-tier 20-triangle limit and all original gear.
  // Only the larger copper curl / gold feather silhouette is representable.
  if(f.triangleCount+2<=20){
    if(l.id==="river_galley")f.fabric([[0,.35+(wood?.208:.081),z],[0,.91,z+.09],[0,.77,z-.13]],0xf4b464);
    else if(l.id==="war_trireme")f.fabric([[0,.32,-z],[0,1.03,-z-.12],[0,.79,-z+.17]],0xe4b857);
  }
}

function machine(f:Form,l:Look,shadow:number):void {
  const hover=l.model==="hover", warCart=l.id==="copper_war_cart";
  const heavy=l.id==="hover_dreadnought" || l.id==="landship_tank" || l.id==="heavy_he_tank";
  const scout=l.id==="fast_hover_skimmer" || l.id==="grav_skimmer" || l.id==="recon_jeep";
  const carriage=l.model==="carriage", cart=l.model==="cart" || l.model==="engine";
  const width=heavy?.652:scout?.412:carriage?.387:.523;
  const length=heavy?1.106:scout?.749:carriage?.682:.899;
  const high=cart || l.model==="truck" && !scout;
  f.pose=hover?[0,-.042,-.067]:[0,.021,-.042];
  if(warCart) {
    // Pull the chariot up into the bronze crew's crested outline.
    f.stance([0,.641,0,.481,.837,dye(l.shell,3)],[0,1.252,-.33,0,0,0xdc7f4e],
      [0,.317,0],[.287,.026,.306],.182,.087,shadow);
  } else {
    // Use a sloping glacis, swept shoulders on skimmers and a high
    // cab on wagons. The eight corners share wheel wells, nose and
    // rear deck. A wider stance below the cab keeps the hubs visible.
    const y=hover?.206:.039, w=width*(hover?.62:1), t=length;
    const prow=hover?.35:scout?.81:.944;
    const top=width*(hover?1.157:carriage?.65:.875);
    const front=top*(hover?.327:high?.874:scout?.75:.927);
    const deck=high?.942:scout?.702:carriage?.514:heavy?.803:.751;
    const lip=high?.636:hover?.519:scout?.389:carriage?.371:.544;
    const rail=dye(l.shell,4), trim=hover?l.glass:cart?l.trim:l.metal;
    f.surface=cart ? Surface.Grain : hover ? Surface.Ceramic : Surface.Alloy;
    const a=f.vertex(-w,y,-t,shadow,.79,f.pose,0,0);
    const b=f.vertex(w,y,-t,shadow,.86,f.pose,1,0);
    const c=f.vertex(-w*prow,y,t,shadow,.94,f.pose,0,1);
    const d=f.vertex(w*prow,y,t,shadow,1,f.pose,1,1);
    const e=f.vertex(-top,deck,-.74*t,rail,.85,f.pose,0,.116);
    const h=f.vertex(top,deck,-.74*t,rail,1.176,f.pose,1,.116);
    const g=f.vertex(-front,lip,hover?1.17*t:.914*t,trim,1.035,f.pose,0,.904);
    const j=f.vertex(front,lip,hover?1.17*t:.914*t,rail,.862,f.pose,1,.904);
    f.patch([a,e,b,b,e,h, a,c,e,e,c,g, b,h,d,h,j,d, c,d,g,d,j,g, e,g,h,g,j,h]);
  }
  if(!hover) {
    const compact=l.model==="engine" || l.id==="weather_controller";
    for(const s of SIDES) wheelFace(f,s*(width+.009),.228,warCart?-.344:high?-.248:0,.19,shadow,compact);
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
    f.shaft([.241,.714,-.28],[.331,1.786,.174],.112,l.metal,0,l.trim,3,OPEN);
    f.articulate(tool,"thrust",.969,-.482);
  } else if(l.id!=="hover_carrier") {
    if(l.id==="battering_ram") f.pose=RAM_STROKE;
    if(hover) f.pose=[0,-.042,-.142];
    const raised=l.id==="rocket_artillery" || l.id==="mobile_sam" || l.id==="mobile_flak";
    const reach=l.id==="relativistic_cannon" || l.id==="railgun_tank"?1.729:carriage?1.483:scout?.928:1.286;
    f.shaft([0,.636,.058],[0,raised?1.614:carriage?.889:.69,raised?.764:reach],
      raised?.233:carriage?.163:.123,l.metal,0,hover?l.glass:shadow,3,OPEN);
  }
}

/** Above a formation the eye sees the rounded shoulder line, the
 * crown and one boot passing the other. Split a triangular coat into
 * two leg fans. The free vertex behind the waist makes the coat hang
 * clear of the feet. Eight facets leave a short ridge for the helm. */
function silhouette(f:Form,l:Look,shadow:number,team:number) {
  if(l.model==="horse" || l.model==="walker")return;
  const role=l.model as Costume;
  const c=cut(l,role);
  const cloak=c.civil||c.royal||role==="marksman";
  const height=c.crouch?1.168:c.royal?1.312:1.271;
  const width=(c.mail?.349:c.royal?.36:.312)*c.weight;
  const seam=cloak?-.328:c.crouch?-.281:-.236;
  const forward=c.crouch?.377:role==="heavy"?.349:.274;
  const dark=tint(l.lining,.681);
  const collar=c.mail?l.metal:c.exo?l.shell:cloak?l.trim:l.cloth;
  f.surface=c.machine?Surface.Alloy:Surface.Tunic;
  const torsoStart=f.mark;
  const a=f.vertex(width,height,-.128,dye(team,5),.88,f.pose,.845,.74);
  const b=f.vertex(-width,height-.018,-.128,dye(team,5),1.09,f.pose,.136,.74);
  const chest=f.vertex(0,height+.025,forward,collar,.976,f.pose,.517,.892);
  const hem=f.vertex(0,cloak?.34:.617,seam,dark,.974,f.pose,.534,.237);
  const step=c.broad?.196:.162;
  const left=f.vertex(-step,.005,-.071,shadow,.75,[-.25,.131,0],.165,.15);
  const right=f.vertex(step,.005,.154,shadow,.75,[.25,.131,0],.864,.15);
  f.patch([a,b,chest,b,a,hem, chest,b,left,b,hem,left,chest,left,hem,
    a,chest,right,a,right,hem,chest,hem,right]);
  atlasTrim(f,l.id,torsoStart,f.mark,true);
  atlasHeroFrontFar(f,l.id,torsoStart,f.mark);
  atlasFamiliarBody(f,l.id,torsoStart,f.mark,true);
  const ridge=f.mark;
  const crest=c.royal||role==="oracle"||l.id==="legionary"||l.id==="alloy_phalanx"||
    l.id==="assault_grenadier"||l.id==="halberdier";
  const hardy=c.mail || c.exo || l.period>=10;
  const brim=c.royal?l.metal:c.crouch?l.lining:hardy?l.shell:c.hair;
  const peak=crest?l.trim:c.machine?l.glass:hardy?tint(l.metal,1.08):tint(c.hair,1.35);
  const neck=c.crouch?.09:.018;
  const w=c.broad?.203:c.soft?.148:.167;
  f.surface=Surface.Grain;
  const x=f.vertex(w,height-.009,neck-.11,brim,.72);
  const y=f.vertex(-w,height-.009,neck-.11,brim,.926);
  const z=f.vertex(0,height+.014,neck+.221,c.machine?l.glass:c.skin,.816);
  const crown=f.vertex(0,height+(crest?.547:c.crouch?.36:.431),neck+.029,peak,1.136);
  f.patch([x,y,crown, y,z,crown, z,x,crown]);
  f.glance(ridge,0,neck);
  atlasHeroCrownFar(f,l.id,ridge,f.mark);
  atlasFamiliarHead(f,l.id,ridge,f.mark,true);
  return {body:[torsoStart,ridge] as [number,number],head:[ridge,f.mark] as [number,number]};
}

/** The saddle and arch of the neck share an edge. A separate small
 * rider keeps the commander's colour distinct from the horse's hide. */
function destrier(f:Form,l:Look,team:number,shadow:number):void {
  const command=l.id.startsWith("hero_");
  const armoured=l.id==="cataphract"||l.id==="bastion_knight"||l.id==="cuirassier";
  const pale=l.id==="hero_a5"||l.id==="hero_a8"||l.id==="merc_desert_raider";
  const hide=pale?0xc9b697:armoured?0x543a2d:0x894e2d;
  const size=armoured?.367:.301;
  const tack=armoured?l.metal:l.lining;
  f.surface=Surface.Pelt;
  const right=f.vertex(size,.981,.268,l.id==="scout_rider"?0x349789:tack);
  const left=f.vertex(-size,.981,.268,l.id==="scout_rider"?0x23756c:hide);
  const rump=f.vertex(0,1.069,-.722,hide);
  const belly=f.vertex(0,.478,-.031,shadow);
  const front=f.vertex(.187,.014,.423,shadow,1,[.283,.134,0]);
  const back=f.vertex(-.187,.014,-.421,shadow,1,[-.283,.134,0]);
  f.patch([left,right,rump,right,left,front,left,belly,front,right,front,belly,
    rump,right,back,right,belly,back,rump,back,belly,left,rump,belly]);
  const poll=f.vertex(0,1.473,.655,armoured?l.trim:hide);
  const nose=f.vertex(0,1.116,.994,l.id==="cataphract"?0x8e592d:l.lining);
  f.patch([right,left,poll, left,nose,poll, nose,right,poll, right,nose,left]);
  const rider=command?2.088:1.818;
  f.surface=Surface.Grain;
  const riderStart=f.mark;
  f.loft("y",[[0,.918,-.07,.365,.431,dye(l.id==="horse_archer"?0x9d293d:team,5)],[0,rider,-.01,0,0,l.id==="horse_archer"?0xffe6c1:command?l.trim:l.metal]],3,OPEN);
  atlasMountedHeroFar(f,l.id,riderStart,f.mark);
}

/** At 55+ tiles, preserve the silhouette and movement within 20 triangles.
 * All parts still use a single instanced draw per archetype. */
export function strategic(l:Look):Form {
  const f=new Form(false), team=dye(l.cloth,4), shadow=tint(l.lining,.61);
  f.surface=l.period<9 ? Surface.Grain : l.period<13 ? Surface.Alloy : Surface.Ceramic;
  switch(l.model) {
    case "balloon":
      f.pose=FLIGHT;
      // A dark suspended basket reads separately from the ivory envelope.
      f.fabric([[-.218,.482,0],[.218,.482,0],[0,.947,0]],shadow);
      f.fabric([[0,.482,-.218],[0,.482,.218],[0,.947,0]],shadow);
      f.ornament(0,"flex");
      f.loft("y",[[0,.819,0,0,0,0x922d1a],[0,1.522,0,.642,.641,team],
        [0,1.985,0,.674,.668,0xeed4a7],[0,2.429,0,0,0,l.trim]],4);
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
      const {step,variant}=walkerProfile(l.id);
      const tower=variant===5 || variant===6, titan=variant===1 || variant===2;
      const width=(titan?.726:variant===3?.851:tower?.519:.618)*h;
      f.pose=BREATHE;
      f.stance([0,1.342*h,0,width,.394*h,dye(l.shell,3)],
        [0,(tower?2.16:titan?2.008:1.803)*h,tower?-.291:.031,0,0,titan?l.trim:l.metal],
        [0,.756*h,0],[.418*h,.026,.093],step/64,.153*h,shadow);
      if(fist) {
        const arms=f.mark;
        for(const s of SIDES) f.shaft([s*.462*h,1.52*h,0],[s*.603*h,.752*h,.465*h],.204*h,l.shell,0,l.glass,3,OPEN);
        f.articulate(arms,"gauntlet",1.52*h,0);
      } else {
        const start=f.mark;
        f.pose=RECOIL;
        f.shaft([0,1.291*h,.299*h],[0,(tower?2.28:1.294)*h,(variant===4?1.423:.984)*h],.177*h,l.glass,0,l.metal,3,OPEN);
        if(l.id==="combat_walker" || l.id==="stellar_siege_titan") f.articulate(start,"bracer",1.52*h,0);
      }
      break;
    }
    case "horse": {
      f.pose=BREATHE;
      destrier(f,l,team,shadow);
      equipment(f,l,mountedRole(l.id),true);
      break;
    }
    default: {
      const floating=l.model==="avatar" || l.id==="merc_void_corsair";
      f.pose=BREATHE;
      const leader=l.model==="leader", hood=l.model==="assassin" || l.model==="marksman";
      const crown=leader?l.trim:hood?l.lining:l.period>=13?l.shell:l.trim;
      const height=leader?1.951:hood?1.586:l.model==="oracle"?1.864:1.731;
      let atlasRange:ReturnType<typeof silhouette>=undefined;
      if(floating) f.loft("y",[[0,.097,-.172,0,0,shadow],[0,1.222,.019,.391,.215,team],[0,height,.076,0,0,crown]],4);
      else atlasRange=silhouette(f,l,shadow,team);
      const equipmentStart=f.mark;
      equipment(f,l,l.model);
      if(atlasRange)atlasEarlyTrim(f,l.id,{...atlasRange,equipment:[equipmentStart,f.mark]},true);
      if(leader) {
        const tail=f.mark;
        f.fabric([[-.312,1.31,-.142],[.326,1.31,-.142],[l.period>=13?.562:.346,.36,-.781]],tint(l.cloth,1.21));
        f.drape(tail,1.31,.95);
        atlasHeroCape(f,l.id,tail,f.mark,true);
      }
      if(floating) {
        f.fit(0,1,0,.235);
        f.floatFrom(0,FLIGHT);
      } else if(l.model==="leader") f.fit(0,1.07);
      break;
    }
  }
  atlasPlatformTrim(f,l.id,true);
  transportTravel(f,l.id,true);
  f.pose=REST;return f;
}
