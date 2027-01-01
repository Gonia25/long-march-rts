import { coiffure, profile } from "./profiles";
import { futureInsignia, visor } from "./future";
import { headdress, packBadge, uniform } from "./uniforms";
import { Surface } from "./surfaces";
import { embroidery, mantle } from "./mantles";
import { plume, regalia } from "./regalia";
import { BREATHE, BOTH, FLIGHT, Form, OPEN, REST, SIDES, TOP, dye, tint,
  type Motion, type Point, type Section } from "./form";
import { equipment, type Grip } from "./equipment";
import type { Costume, Look } from "./wardrobe";

const LEATHER=0x4a3223, SOLE=0x281d18, BLOND=0xd0b379, HAIR=0x35231c;
const CLOAK=0x4f493d, IVORY=0xe5d6ae, VISOR=0x152434;

function boots(f:Form,l:Look,role:Costume,breadth:number,mounted:boolean):void {
  f.surface=Surface.Gaiter;
  const early=l.period<=5, exo=l.period>=13, bent=role==="marksman" || role==="assassin";
  const dress=role==="avatar" || role==="oracle" || l.id==="hero_a3" || l.id==="hero_a7" ||
    l.id==="hero_a15" || l.id==="hero_a18" || l.id==="field_medic";
  const cuff=role==="leader" && l.period>12 ? l.metal : exo && !bent ? l.shell : l.period===6 ? l.metal : early ? 0x9a714e : LEATHER;
  const pant=exo ? l.lining : early ? 0xb98059 : l.period<10 ? l.lining : tint(l.cloth,.84);
  for(const side of SIDES) {
    const leg:Motion=mounted?BREATHE:[side*.25,.131,0];
    const knee:Motion=mounted?BREATHE:[side*.126,.066,.022];
    const foot=mounted?side*.289:side*(bent?.21:l.id==="hero_a17" || l.id==="hero_a2"?.218:l.id==="hero_a9"?.138:.161);
    const toe=mounted?.106:side*(bent?.148:l.id==="hero_a4" || l.id==="hero_a10"?.168:l.id==="hero_a7"?.048:.093);
    const arch=mounted?.227:.009;
    const barrel=breadth*(mounted?.89:f.close?.877:1.074);
    const ankle:Section=[foot,arch+.092,toe,.062*barrel,.067,exo?l.lining:LEATHER,leg];
    const rows:Section[]=[[foot,arch,toe+.047,.073*barrel,.119,SOLE,leg]];
    if(f.close) rows.push(ankle);
    rows.push(
      [foot*.934,mounted?.51:.424,toe*.72+.063,.079*barrel,.086,early ? cuff : dye(cuff,1),knee],
    );
    // The hem overlaps the joint at its full travel. Stop inside the
    // garment, avoiding a hidden pair of thighs and their intersections.
    if(!dress || !f.close)rows.push([side*(mounted?.184:.105),.827,-.026,.11*barrel,.124,pant,BREATHE]);
    // A fitted square cuff keeps a flat sole and a long readable toe.
    // The knee is still an independent ring on both moving tiers.
    f.loft("y",rows,f.close?4:3,OPEN);
    if(f.close && (l.id==="exo_trooper" || l.id==="assault_marine")) {
      const strip=l.id==="exo_trooper" ? l.glass : l.trim;
      f.pose=knee;
      f.surface=Surface.Ceramic;
      f.panel([[foot-.042,.328,toe*.72+.157],[foot+.042,.328,toe*.72+.157],
        [foot+.029,.44,toe*.72+.149],[foot-.019,.44,toe*.72+.149]],side<0?strip:l.lining);
    }
  }
}

function placket(f:Form,x:number,y:number,z:number,ink:number):void {
  f.panel([[x-.036,y+.106,z],[x-.156,y+.113,z-.01],[x+.122,y-.181,z],[x+.182,y-.152,z]],ink);
}

function torso(f:Form,l:Look,role:Costume,breadth:number,mounted:boolean):void {
  const r=l.period;
  const cloak=role==="leader" || role==="oracle" || role==="avatar" || role==="assassin" ||
    role==="marksman" || l.id==="merc_void_corsair" || l.id==="legionary" || l.id==="singularity_vanguard" ||
    l.id==="bastion_swordsman" || l.id==="alloy_phalanx" || l.id==="heavy_crossbow" ||
    l.id==="merc_silenced_hitman" || l.id==="merc_contract_marksman";
  const robes=role==="oracle" || role==="avatar" || l.id==="hero_a3" || l.id==="hero_a7" ||
    l.id==="hero_a15" || l.id==="hero_a18" || l.id==="field_medic";
  const mail=role==="shield" || role==="blade" || role==="spear" && r>=4 || r>=13 && !robes;
  const jacket=role==="leader"?r===18 || r===15 || r===4 ? l.shell : r===2?IVORY:l.cloth:role==="assassin" ? tint(l.cloth,.678) : role==="marksman" ? CLOAK :
    role==="avatar" || l.id==="singularity_harmonizer" ? l.shell : mail ? tint(l.shell,.93) : l.cloth;
  const sash=l.id==="hero_a7"?0xb14034:r===8 || r===3 ? IVORY : r>=13 ? l.metal : LEATHER;
  const officer=role==="leader";
  const lean=role==="marksman" || role==="assassin" ? .116 :
    l.id==="hero_a2" || l.id==="hero_a4" ? .026 : l.id==="hero_a9" ? .084 : .058;
  const height=mounted?.687:robes?r===18?.214:.138:r===6?.392:officer?r===2?.475:r===4?.496:
    r===9?.3:r===10?.599:r===11?.578:r===12?.677:r===13?.567:r===14?.427:r===16?.296:r===17?.236:.427:r<10?.553:.652;
  const w=breadth*(robes?r===7?.388:r>14?.392:.335:officer?r===9?.326:r===10?.22:.296:.241);
  const hem=l.id==="field_medic" ? 0xb44232 : tint(jacket,.78);
  f.pose=BREATHE;
  const tailored=officer && r>=13;
  // Where no outer coat or strap is needed at formation distance, the
  // free edge of the continuous garment catches the same stride.
  const movable=!f.close && !cloak && (role==="healer" || role==="heavy" || role==="launcher" ||
    role==="bow" || role==="longarm" || l.id==="flint_spearman" || l.id==="merc_privateer_sapper");
  const edge=movable?f.freeEdge(Math.min(.361,.854-height)):BREATHE;
  const profile:Section[]=[
    [0,height,robes?-.046:-.019,w,robes?.248:.181,tailored?hem:dye(hem,2),edge],
    [0,.859,-.012,breadth*(r===18?.14:.169),.129,dye(tint(jacket,.58),tailored?1:2)],
    [0,1.218,lean,.242*breadth,.17,tailored?l.cloth:dye(jacket,2)],
  ];
  if(f.close) {
    // Sew the belt into the two waist rings. There is no occluded
    // extra layer of tunic or armour left underneath the belt.
    if(!tailored && role!=="avatar"){
      profile.splice(1,1,[0,.819,-.011,.185*breadth,.15,dye(LEATHER,2)],
        [0,.879,-.009,.187*breadth,.15,officer?l.trim:dye(0x66442d,2)]);
    }
    if(robes || r<=8 || officer)profile.splice(1,0,[0,height+.046,robes?-.042:-.019,w*.962,robes?.233:.175,
      tailored ? dye(l.trim,4) : role==="leader" || robes || r<6 ? l.trim : dye(tint(hem,.92),1)]);
    profile.push([0,1.313,lean,.138,.122,tint(jacket,.72)]);
  }
  f.surface = robes ? Surface.Mantle : mail ? r>=13 ? Surface.Ceramic : Surface.Scale :
    r>=10 ? Surface.Webbing : Surface.Tunic;
  f.loft("y",profile,f.close?6:4,f.close?OPEN:TOP,f.surface,Surface.Grain);
  if(cloak) mantle(f,l,role,mounted);
  if(!f.close) return;
  if(r<9 || mail || robes) {
    const apron=f.mark;
    const ceremonial=officer || robes || r===6;
    const skirt=r===18?0x273b62:l.id==="hero_a7"?0xa6422c:l.id==="hero_a2"?0x21818c:l.id==="bastion_swordsman"?0xf9eacb:l.cloth;
    const hemY=height-(robes?.018:ceremonial?.142:.058);
    const width=l.id==="hero_a2"?.227:l.id==="hero_a7"?.093:ceremonial?.152:.102;
    f.surface=ceremonial ? embroidery(l) : Surface.Tunic;
    if(tailored) {
      f.ribbon([[[-width*.79,hemY,.246],[width,hemY+.147,.242],l.trim,skirt],
        [[-.151,.572,.224],[.136,.657,.206],skirt,dye(skirt,4)],
        [[-.161,.891,.163],[.103,.877,.167],dye(skirt,4),l.trim]],false);
    } else if(l.id==="bastion_swordsman") {
      f.ribbon([[[.009,.231,.239],[.182,.271,.221],skirt,0xdfb66f],
        [[.008,.858,.173],[.105,.87,.163],dye(skirt,4),l.trim]],false);
    } else f.ribbon([[[-width,hemY,.234],[width,hemY+.037,.234],ceremonial?l.trim:skirt,dye(skirt,4)],
      [[-.083,.821,.168],[.082,.821,.168],dye(skirt,4),ceremonial?l.trim:skirt]],false);
    f.drape(apron,.821,.821-hemY);
  }
  f.surface=Surface.Mantle;
  if(!officer)placket(f,0,1.087,.152+lean,dye(sash,3));
  if(l.id==="line_musketeer" || l.id==="assault_grenadier" || l.id==="breech_rifleman") {
    f.panel([[-.183,.926,.185],[-.118,.906,.194],[.17,1.291,.164],[.112,1.312,.164]],sash);
    f.panel([[.121,.925,-.174],[.181,.942,-.174],[-.118,1.293,-.172],[-.171,1.264,-.172]],sash,true);
  }
  if(!cloak && r>=8 && role!=="healer" && l.id!=="merc_shock_flamer") {
    f.surface=r>=13?Surface.Ceramic:Surface.Webbing;
    const pack=f.mark;
    const canvas=dye(r>12?l.metal:tint(l.cloth,.78),2);
    f.loft("y",[[0,.814,-.174,.135,.077,tint(canvas,.72)],[0,1.147,-.191,.169,.101,canvas],
      [0,1.243,-.184,.149,.084,r<10?0xb6a584:l.lining]],4,TOP);
    packBadge(f,l);
    f.drape(pack,1.23,.42);
  }
  if(robes && !officer) {
    // A raised, keyed neckline under the chin. The outer uniform is
    // assembled separately so the breastplate can intersect its seams.
    f.surface=Surface.Mantle;
    f.loft("y",[
      [0,1.18,lean,.291,.204,dye(tint(l.cloth,.87),3)],
      [0,1.307,lean,.164,.124,BLOND],
    ],6,OPEN);
  }
}

function arms(f:Form,l:Look,role:Costume,grip:Grip,skin:number,breadth:number):void {
  f.surface=l.period>=13?Surface.Ceramic:Surface.Gaiter;
  const bare=l.period<=5 && role!=="leader" && role!=="oracle" && role!=="spear";
  const tailored=role==="leader" && l.period>=13;
  const armor=l.period>=13 || role==="shield" || role==="spear" && l.period>=4 || role==="blade";
  const sleeve=bare || l.id==="hero_a2" ? skin : tailored && l.period===17 ? l.cloth : armor ? l.shell : role==="marksman" ? CLOAK : l.cloth;
  const glove=armor || l.period>=11 ? l.lining : skin;
  const w=breadth*(armor?1.06:1);
  for(const s of SIDES) {
    const shoulder:Point=[s*(armor?.23:.202)*breadth,1.232,.042];
    const armStart=f.mark, mode=s>0?grip.leftMode:grip.rightMode;
    const hand=s>0 ? grip.left : grip.right;
    const aimed=hand[2]>.315;
    const elbow:Point=[s*(aimed?.229:.318)*breadth,s>0 && aimed?1.027:.973,aimed?.306:.084];
    if(role==="leader"){
      elbow[0]=s*(Math.abs(hand[0])>.395?.346:l.period===12?.312:.298)*breadth;
      elbow[1]=Math.min(1.054,hand[1]+(hand[2]>.311?-.028:.025));
      elbow[2]=hand[2]*.308-.03;
    }
    if(s<0 && role==="bow") { elbow[0]=-.464; elbow[1]=1.15; elbow[2]=-.064; }
    if(role==="avatar") { elbow[0]=s*.418; elbow[1]=1.082; }
    f.pose=BREATHE;
    f.surface=bare ? Surface.Grain : l.period>=13 ? Surface.Ceramic : Surface.Gaiter;
    const cuff=l.id==="atgm_squad"?0xf38432:role==="healer"?0x32473c:
      role==="leader"?l.trim:armor?l.metal:bare?0x64371c:tint(sleeve,.77);
    const elbowInk=bare?sleeve:l.id==="hero_a2"?0xd08b53:l.id==="hero_a7"?0x8e201c:
      tailored?l.lining:dye(sleeve,4);
    // Shape the glove around the exact authored socket. Both the grip
    // and all the continuous rings below follow the same shoulder joint.
    const wrist=(amount:number):Point=>[
      hand[0]+(hand[0]-elbow[0])*amount,
      hand[1]+(hand[1]-elbow[1])*amount,
      hand[2]+(hand[2]-elbow[2])*amount,
    ];
    const arm:[Point,number,number][]=[
      [shoulder,.093*w,(bare || l.id==="hero_a2") && f.close?sleeve:tailored&&f.close?dye(sleeve,1):dye(bare?l.cloth:sleeve,4)],
      [elbow,.081*w,elbowInk],
    ];
    if(f.close) {
      const flared=l.id==="hero_a7" || l.id==="hero_a3";
      const royal=l.id==="hero_a2" || l.id==="hero_a10";
      arm.push([wrist(royal?-.52:-.313),flared?.126*w:royal || tailored?.077*w:.061*w,tailored?dye(cuff,4):cuff]);
      if(royal)arm.push([wrist(-.121),.076*w,l.trim]);
    }
    arm.push([wrist(.138),.052*w,glove]);
    if(role==="leader" && l.period<13)f.surface=l.period===2 ? Surface.Grain:l.period===9 || l.period===10 ? Surface.Tunic:embroidery(l);
    if(l.id==="matchlock_gunner" && s<0 || l.id==="assault_grenadier")f.surface=Surface.Check;
    f.bend(arm,f.close?4:3,f.close && !armor && role!=="leader"?BOTH:TOP);
    if(f.close && l.id==="hero_a10" && s<0) {
      f.surface=Surface.Knot;
      f.shaft(wrist(-.48),wrist(-.206),.089,0x6d4d32,.089,0xd9974c,5,OPEN);
    }
    if(bare && f.close) {
      f.loft("y",[[s*.284*breadth,1.047,.062,.086,.092,dye(l.cloth,4)],
        [s*.273*breadth,1.113,.049,.097,.102,dye(l.cloth,4)]],4,OPEN,Surface.Tunic);
    }
    if(f.close && l.id==="merc_rogue_exo" && s<0){
      f.surface=Surface.Grain;
      f.ribbon([[[-.437,.941,.194],[-.374,.962,.196],IVORY,IVORY],
        [[-.299,1.051,.193],[-.258,1.092,.194],IVORY,IVORY],
        [[-.446,1.131,.219],[-.372,1.113,.226],IVORY,IVORY],
        [[-.363,1.263,.221],[-.31,1.273,.226],IVORY,IVORY]],false);
    }
    if(f.close && role==="healer") {
      f.pose=BREATHE;
      f.loft("y",[[s*.276*breadth,1.02,.064,.096,.096,IVORY],[s*.266*breadth,1.114,.046,.098,.094,IVORY]],
        5,OPEN,Surface.Grain);
    }
    if(mode) f.articulate(armStart,mode,shoulder[1],shoulder[2]);
    if(f.close && (role==="leader" ? l.period<13 && ![2,3,7,10].includes(l.period) : armor)) {
      f.pose=BREATHE;
      const commander=role==="leader", royal=commander && l.period<9;
      const plate=l.id==="bastion_swordsman" && s<0 || l.id==="exo_breacher" && s>0;
      const radius=w*(plate?.186:commander && !royal?.105:.128);
      const shell=l.id==="exo_breacher" && plate?0xf9b833:
        royal?l.cloth:l.id==="bastion_swordsman"?0x314969:sleeve;
      const rim=plate || royal ? l.trim : commander?l.lining:l.metal;
      f.surface=commander?embroidery(l):l.period>=13?Surface.Ceramic:Surface.Scale;
      // The top ring tapers towards the collar. An asymmetric raised bell
      // reads as armour, a narrow stepped cap as an officer's epaulette.
      f.loft("y",[
        [s*.281*breadth,plate?1.062:1.133,.059,radius,radius*1.155,rim],
        [s*.264*breadth,1.238,.034,radius*1.093,radius*1.24,dye(shell,4)],
        [s*.211*breadth,plate?1.397:1.345,.023,0,0,rim],
      ],commander?6:5,OPEN);
    }
  }
}

function head(f:Form,l:Look,role:Costume,skin:number):void {
  const p=l.period, hero=role==="leader", priest=role==="oracle" || role==="avatar";
  const operative=role==="assassin" || role==="shooter";
  const hood=operative || role==="marksman" || l.id==="flint_spearman" || l.id==="heavy_crossbow" ||
    l.id==="merc_desert_raider" || l.id==="singularity_harbinger" || l.id==="singularity_harmonizer";
  const modern=p>=10 && p<=12, exo=p>12 && !priest && !hero;
  const antique=p>=4 && p<=6 && (role==="spear" || role==="blade");
  const helmet=exo || antique || modern && !hero || l.id==="halberdier" || l.id==="hero_a11";
  const fur=l.id==="assault_grenadier", turban=l.id==="hero_a7";
  const hat=!hood && !helmet && !priest && !fur && !turban && p>=7 && p<=9 && !hero;
  const hair=l.id==="hero_a4"?0x9e7543:l.id==="hero_a13"?0x391c24:l.id==="hero_a14"?0x593120:
    l.id==="hero_a16"?0xe1e4dc:l.id==="hero_a17"?0x756859:l.id==="hero_a18"?0x1e1828:
    l.id==="psi_splicer"?skin:HAIR;
  const cap=role==="avatar" || l.id==="hero_a2" ? 0xefe3ce : hood ? p>12 ? l.lining : operative ? l.cloth : CLOAK :
    l.id==="temple_oracle"? 0xb18448 : l.id==="elder_prophet" ? 0xafad9b : priest && p<7 || turban ? 0xe0cba9 :
    exo ? l.shell : helmet ? p>5 ? l.shell : l.metal : hat ? l.cloth : hair;
  const chin=exo ? 0x373236 : operative ? tint(l.cloth,.716) : skin;
  const z=hood?.124:.064;
  const front=hood && p<13 ? 0xc88e67 : exo ? VISOR : tint(chin,1.126);
  const high=fur;
  const crest=l.id==="trench_stormtrooper" || l.id==="merc_shock_flamer";
  const corsair=l.id==="merc_void_corsair";
  const braid=l.id==="hero_a13" || l.id==="hero_a16" || l.id==="hero_a18";
  const wide=hood || helmet;
  const brow=hat ? p===8 ? .211 : .179 : wide?.161:.138;
  const brim=hat || helmet || hood ? .189 : .156;
  const crease=hat && p===8 ? .121 : brow*.84;
  const crown=high?1.753:hood || l.id==="temple_oracle"?1.666:l.id==="hero_a17"?1.676:1.628;
  const covered=hero && p<=12 && p!==4 && p!==11 || fur ||
    l.id==="line_musketeer" || l.id==="matchlock_gunner" || l.id==="sharpshooter" ||
    l.id==="composite_bow" || l.id==="breech_rifleman";
  f.pose=BREATHE;
  if(f.close) {
    const masked=exo;
    if(hero)profile(f,l,skin);
    else f.loft("y",[
      [0,1.282,z+.039,.079,.104,tint(chin,.772)],
      [0,1.367,z+.031,.124,.142,chin],
      [0,1.506,z+.008,.14,.159,front],
    ],6,OPEN,masked ? Surface.Helmet : Surface.Face);
    const rim=helmet ? l.metal : hero && p<8 ? l.trim : tint(cap,.781);
    if(!covered) {
      const dome:Section[]=[
        [0,1.472,z,brow,brim,rim],
        [0,crown-.042,z-.021,crease,.119,cap],
        [hood?-.025:0,crown,z-.034,0,0,tint(cap,1.249)],
      ];
      // Keep raised bands on hard helmets and hats. A cowl falls
      // directly from the crown to its contrasting sewn edge.
      if(helmet || hat || hero)dome.splice(1,0,[0,1.519,z,brow,brim,hat || antique?dye(cap,3):cap]);
      f.loft("y",dome,6,OPEN,helmet || hat ? Surface.Helmet : Surface.Pelt);
    }
  } else {
    f.loft("y",[
      [0,1.281,z+.012,.083,.086,chin],
      [0,1.466,z,brow*.88,brim*.86,exo?l.glass:front],
      [0,crown-.022,z-.022,crease*.94,.115,cap],
    ],4,TOP,exo ? Surface.Helmet : Surface.Face);
  }
  f.surface=Surface.Pelt;
  if(f.close && !helmet && !hat && l.id!=="psi_splicer" && (!hero || p===16)) {
    // Hair or cowl reaches the back of the neck, leaving the face open.
    f.loft("y",[
      [0,priest || hero && p>12 ? 1.106:1.255,z-.123,.122,.075,tint(cap,.64)],
      [0,1.524,z-.082,.16,.112,cap],
    ],4,OPEN);
  }
  if(f.close && (hood || helmet || priest && p<7)) {
    // A cowl extends to the collar, while cheek plates end at the jaw.
    const wide=hood || priest;
    const edge=wide ? tint(cap,.849) : l.metal;
    for(const s of SIDES) {
      const x=s*brow;
      f.panel([[x*.642,wide?1.215:1.328,z+(wide?.081:.042)],
        [x*1.112,wide?1.252:1.398,z-.013],[x*.981,1.54,z+.066],[x*.647,1.487,z+.131]],edge,s<0);
    }
  }
  if(l.id==="temple_oracle") {
    f.loft("y",[[0,1.551,z-.021,.152,.157,l.trim],[0,1.691,z-.026,.087,.096,l.trim],
      [0,1.784,z-.055,0,0,IVORY]],f.close?5:3,TOP,Surface.Grain);
  }
  if(crest) {
    f.loft("z",[[0,1.38,z+.081,.101,.121,0x453d35],
      [0,1.339,z+.179,.084,.088,0x312e29],[0,1.327,z+.237,.069,.054,l.metal]],f.close?5:3,TOP,Surface.Rib);
    if(f.close) for(const s of SIDES) f.shaft([s*.064,1.436,z+.099],[s*.063,1.431,z+.159],.057,0x392f25,.046,l.trim,4,TOP);
  } else if(exo || hood && p>=13) {
    visor(f,l,z);
  } else if(hero) {
    coiffure(f,l);
  } else if(priest && p<=7) {
    f.loft("y",[[0,1.113,z+.147,0,0,BLOND],
      [0,1.362,z+.077,.114,.093,cap]],5);
  } else if(f.close && operative) {
    if(l.id==="merc_apothecary_hitman") {
      f.loft("z",[[0,1.389,z+.073,.118,.088,l.metal],[0,1.337,z+.358,0,0,0x402c21]],5);
    } else f.block(0,1.353,z+.112,.211,.103,.152,tint(l.cloth,.753),.956);
  } else if(f.close) {
    f.shaft([0,1.415,z+.149],[0,1.382,z+.197],.024,tint(skin,.77),0,skin);
  }
  if(f.close && (l.id==="hero_a4" || p<=3 && !hood && !priest && !hero && l.id!=="copper_axeman")) {
    f.loft("y",[
      [0,1.471,z-.007,.146,.164,hero?l.metal:LEATHER],
      [0,hero?1.561:1.503,z-.007,.153,.163,hero?l.trim:dye(l.metal,4)],
    ],f.close?6:4,OPEN,Surface.Grain);
  }
  if(antique && p<=5 || l.id==="halberdier" || fur) {
    plume(f,dye(l.cloth,5),1.574,fur?.249:.177,fur?.173:.36,l.trim);
  }
  if(f.close && hat) {
    f.panel([[-brow,1.5,z+.102],[-.071,1.488,z+.254],[.071,1.488,z+.254],[brow,1.5,z+.102]],0x2b2521);
    f.panel([[-.029,1.513,z+.17],[.029,1.513,z+.17],[0,1.575,z+.153]],l.trim);
  }
  if(corsair || l.id==="merc_privateer_sapper") {
    f.loft("y",[
      [0,1.517,.061,.257,.239,l.lining],
      [0,1.575,.067,.28,.264,l.trim],
      [0,1.627,.045,.15,.113,l.cloth],
    ],f.close?6:4,BOTH,Surface.Pelt);
  }
  if(f.close && l.id==="psi_splicer") {
    for(const s of SIDES) {
      f.shaft([s*.072,1.466,.072],[s*.165,1.462,.032],.071,VISOR,.055,l.glass,5,TOP);
      f.shaft([s*.151,1.474,.038],[s*.142,1.257,-.086],.021,l.glass,.025,l.metal,3,OPEN);
    }
  }
  if(f.close && braid) {
    const ponytail=f.mark;
    const x=p===16?.151:p===18?-.151:-.035;
    const h=p===16?1.321:p===18?1.177:1.384;
    const reach=p===18?-.596:p===16?-.467:-.26;
    f.bend([[[0,1.538,-.031],.072,hair],[[x*.44,1.638,-.164],.113,tint(hair,1.18)],
      [[x,1.496,-.282],.089,hair],[[x*1.541,h,reach],.034,tint(hair,1.14)]],3);
    f.drape(ponytail,1.559,1.559-h,"plume");
  }
  if(f.close && hero && p>=13) {
    // Hand-cut hairlines and ties belong to the neck; the loose length
    // of the braid just behind them has its own moving tip.
    f.surface=Surface.Pelt;
    const slant=p===13 || p===17?1:-1;
    f.ribbon([[[slant*.084,1.467,.199],[slant*.146,1.362,.139],hair,tint(hair,.63)],
      [[slant*.072,1.556,.208],[slant*.155,1.518,.109],hair,hair],
      [[-slant*.062,1.616,.138],[-slant*.029,1.625,-.015],tint(hair,1.28),hair]]);
    if(p===13) {
      f.shaft([-.011,1.591,-.086],[-.046,1.631,-.194],.102,0xce9b54,.085,l.glass,5,OPEN);
      f.fabric([[-.162,1.449,.069],[-.159,1.37,.097],[-.144,1.414,.138]],l.trim);
    } else if(p===14 || p===17) {
      const locks=p===17?0x5e4937:hair;
      f.loft("y",[[0,1.423,-.024,.151,.117,locks],[0,1.589,-.04,.154,.144,hair],
        [-.032,1.697,p===17?-.138:-.068,0,0,tint(hair,1.51)]],5,OPEN);
      if(p===14) {
        f.bend([[[.08,1.531,-.022],.055,locks],[[.169,1.346,-.074],.044,locks],
          [[.249,1.075,.068],.021,l.trim]],3);
      } else {
        for(const s of SIDES)f.shaft([s*.106,1.383,.146],[s*.078,1.282,.206],.042,locks,.016,l.metal,3,OPEN);
      }
    } else if(p===16) {
      f.loft("y",[[-.036,1.493,.071,.122,.161,hair],[-.044,1.604,.003,.149,.124,hair],
        [-.107,1.734,-.204,0,0,0xeafffb]],5,OPEN);
      f.surface=Surface.Grain;
      f.fabric([[-.153,1.458,.102],[-.169,1.598,.067],[-.042,1.622,.175]],l.trim);
    } else if(p===18) {
      f.shaft([-.013,1.578,-.099],[-.058,1.641,-.178],.088,l.metal,.099,l.trim,4,OPEN);
    }
  }
  if(f.close && l.id==="hero_a15") {
    f.loft("y",[[0,1.558,-.052,.071,.069,HAIR],[0,1.671,-.112,.12,.146,HAIR],
      [0,1.782,-.09,.065,.058,l.lining]],6);
    f.shaft([-.189,1.654,-.145],[.23,1.724,-.121],.019,l.metal,.023,l.trim,4);
    f.shaft([.183,1.697,-.119],[.26,1.756,-.108],.046,l.glass,0,l.trim,4,OPEN);
  }

}

export function figure(f:Form,l:Look,role:Costume,mounted=false):void {
  const hero=role==="leader", powered=role==="shield" || role==="heavy";
  const skin=role==="avatar" ? 0xeed3b8 : l.id==="hero_a15" ? 0x965c39 :
    l.id==="hero_a2" ? 0x9d542c : l.id==="hero_a3" ? 0xb16d41 : l.id==="hero_a4" ? 0xdb995c :
    l.id==="hero_a7" ? 0xbd784b : l.id==="hero_a9" ? 0xcc8660 : l.id==="hero_a10" ? 0xd79c6b :
    l.id==="hero_a16" || l.period<6 ? 0xb9774b : l.id==="hero_a17" ? 0xae7657 : 0xcb916e;
  const start=f.mark;
  const breadth=powered ? 1.19 : hero ? l.period===18?.926:l.period===17 || l.period===7 || l.period===12?1.161:l.period===9?1.118:l.period===13 || l.period===2 || l.period===10?.972:1.06 :
    role==="assassin" || role==="avatar" ? .898 : 1;
  boots(f,l,role,breadth,mounted);
  torso(f,l,role,breadth,mounted);
  const grip=equipment(f,l,role,mounted);
  arms(f,l,role,grip,skin,breadth);
  const gaze=f.mark;
  head(f,l,role,skin);
  headdress(f,l);
  f.glance(gaze);
  uniform(f,l);
  if(hero)regalia(f,l);
  else if(l.period>=13)futureInsignia(f,l);
  f.pose=REST;
  if(role==="avatar" || l.id==="merc_void_corsair") {
    f.fit(start,1,0,.235);
    f.floatFrom(start,FLIGHT);
  } else if(hero && !mounted) f.fit(start,1.07);
}
