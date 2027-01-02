import { atlasEarlyTrim } from "./originalAtlasEarlyTrim";
import { atlasFamiliarBody,atlasFamiliarHead,atlasFamiliarEquipment } from "./originalAtlasFamiliarTrim";
import { atlasHeroCape } from "./originalAtlasHeroTrim";
import { atlasTrim } from "./originalAtlasTrim";
import { coiffure, profile, seatHead } from "./profiles";
import { cut, doublet, gait, sleeve as fittedSleeve, type Cut } from "./anatomy";
import { futureInsignia, visor } from "./future";
import { carapace, helm, shells, shod, yoke } from "./carapace";
import { headdress, packBadge, uniform } from "./uniforms";
import { Surface } from "./surfaces";
import { embroidery, mantle } from "./mantles";
import { plume, regalia } from "./regalia";
import { BREATHE, BOTH, FLIGHT, Form, OPEN, REST, SIDES, TOP, dye, tint,
  type Point, type Section } from "./form";
import { equipment, type Grip } from "./equipment";
import type { Costume, Look } from "./wardrobe";

const LEATHER=0x4a3223, BLOND=0xd0b379;
const CLOAK=0x4f493d, IVORY=0xe5d6ae, VISOR=0x152434;

function placket(f:Form,x:number,y:number,z:number,ink:number):void {
  f.panel([[x-.036,y+.106,z],[x-.156,y+.113,z-.01],[x+.122,y-.181,z],[x+.182,y-.152,z]],ink);
}

// Coats, tunics and long priestly garments are cut over the same
// underlying shoulder/hip stations. Width is measured before build
// variation, so a heavy and a lean uniform can share a material.
type Garment=[hem:number,radius:number,jacket:number,edge?:number];
const patterns:Record<string,Garment>={
  psi_splicer:[.124,.317,0x334258,0x663769],
  flint_spearman:[.522,.258,0x937053], shortbowman:[.632,.224,0x87653c,0x57372a],
  storm_caller:[.19,.335,0x515770,0x435271], copper_axeman:[.546,.259,0x5c3627],
  alloy_phalanx:[.497,.271,0x966137,0x873931], composite_bow:[.501,.245,0x652736],
  scout_hound:[.651,.224,0x82653e], merc_sellsword_pike:[.537,.261,0x685647],
  temple_oracle:[.129,.316,0xd2b070,0x674750], merc_veiled_blade:[.593,.218,0x544235],
  legionary:[.583,.243,0x927550,0x832920], elder_prophet:[.079,.335,0x887d6e],
  bastion_swordsman:[.478,.265,0x39455e,0x18273e], heavy_crossbow:[.551,.251,0x675034],
  merc_apothecary_hitman:[.457,.252,0x4e3151,0x34213c],field_chaplain:[.192,.266,0x352938],
  halberdier:[.487,.261,0x513126,0x795b29], matchlock_gunner:[.598,.264,0x623626,0x944439],
  merc_privateer_sapper:[.522,.286,0x264956,0x203340],merc_silenced_hitman:[.426,.231,0x292628],
  field_medic:[.211,.297,0xeed9b3,0xb44232],line_musketeer:[.533,.237,0x213d59,0xa83a29],
  assault_grenadier:[.562,.221,0x9d2e25,0x352c41],sharpshooter:[.646,.204,0x3b4734,0x5b5832],
  breech_rifleman:[.598,.252,0x283349,0x223955],aa_gun_squad:[.624,.215,0x6a6659],
  at_rifleman:[.606,.243,0x4c4b32,0x3f3627],trench_rifleman:[.537,.234,0x8b7855,0x685233],
  merc_contract_marksman:[.427,.267,0x685442],heavy_mg:[.683,.228,0x5b5f41],
  merc_shock_flamer:[.623,.221,0x594232,0x9b5120],trench_stormtrooper:[.607,.254,0x4d504f],
  merc_venom_hitman:[.51,.233,0x3c3042],bazooka_squad:[.648,.228,0x6f704b],
  smg_trooper:[.716,.218,0x756444,0x514734],trauma_team:[.614,.223,0x739080,0x3b5349],
  modern_sniper:[.55,.213,0x506147],autocannon_squad:[.683,.227,0x404852],
  assault_marine:[.713,.206,0x3d4b42],manpads_squad:[.633,.225,0x6e6856,0x526455],
};
const officerHem:readonly number[]=[0,0,.475,.138,.496,0,0,.138,0,.3,.599,.578,.677,.567,.427,.138,.296,.236,.214];
const portraitHem:Partial<Record<number,number>>={9:.431,10:.667,11:.667,12:.667,13:.616,14:.583};

function torso(f:Form,l:Look,role:Costume,c:Cut,mounted:boolean):void {
  const breadth=c.weight;
  const r=l.period;
  const cloak=role==="leader" || role==="oracle" || role==="avatar" || role==="assassin" ||
    role==="marksman" || l.id==="merc_void_corsair" || l.id==="legionary" || l.id==="singularity_vanguard" ||
    l.id==="bastion_swordsman" || l.id==="alloy_phalanx" || l.id==="heavy_crossbow" ||
    l.id==="merc_silenced_hitman" || l.id==="merc_contract_marksman";
  const robes=role==="oracle" || role==="avatar" || l.id==="hero_a3" || l.id==="hero_a7" ||
    l.id==="hero_a15" || l.id==="hero_a18" || l.id==="field_medic";
  const mail=role==="shield" || role==="blade" || role==="spear" && r>=4 || r>=13 && !robes;
  const officer=role==="leader",lean=c.look;
  const fit=patterns[l.id];
  const jacket=fit?.[2] ?? (officer?r===18 || r===15 || r===4?l.shell:r===2?IVORY:l.cloth:
    role==="assassin"?tint(l.cloth,.678):role==="marksman"?CLOAK:
    role==="avatar" || l.id==="singularity_harmonizer"?l.shell:mail?tint(l.shell,.93):l.cloth);
  const sash=l.id==="scout_hound"?0x874324:l.id==="flint_spearman"?0x9d7341:
    r===8 || r===3?IVORY:r>=13?l.metal:LEATHER;
  const height=fit?.[0] ?? (mounted?.687:officer?(f.inspection?portraitHem[r]:undefined) ?? officerHem[r]!:
    robes?r===18?.214:.138:r<10?.547:.665);
  const w=breadth*(fit?.[1] ?? (robes?r===7?.388:r>14?.392:.335:
    officer?r===9?.326:r===10?.22:.296:r<6?.258:r>=10?.227:.252));
  const hem=fit?.[3] ?? tint(jacket,.78);
  f.pose=BREATHE;
  const tailored=officer && r>=13;
  // Where no outer coat or strap is needed at formation distance, the
  // free edge of the continuous garment catches the same stride.
  const movable=!f.close && !cloak && (role==="healer" || role==="heavy" || role==="launcher" ||
    role==="bow" || role==="longarm" || l.id==="flint_spearman" || l.id==="merc_privateer_sapper");
  const cloth=robes?l.id==="field_medic"?Surface.Tunic:Surface.Mantle:
    l.id==="legionary"?Surface.Grain:l.id==="heavy_crossbow"?Surface.Check:mail ? r>=13 ? Surface.Ceramic : Surface.Scale :
    r>=10 ? Surface.Webbing : Surface.Tunic;
  const shell=r>=13 && !officer?shells[l.id]:undefined;
  if(f.close && shell && shell.hem<.3)shod(f,shell,c.reach);
  else gait(f,l,role,c,robes);
  f.pose=BREATHE;
  if(f.close && shell)carapace(f,l,shell,c.weight,c.look);
  else doublet(f,l,c,height,w,jacket,officer?l.trim:r>=13?l.lining:0x75482c,hem,cloth,robes,movable);
  if(cloak) mantle(f,l,role,mounted);
  if(!f.close) return;
  if(!shell && (r<9 || mail || robes) && !f.inspection) {
    const apron=f.mark;
    const ceremonial=officer || robes || r===6;
    const skirt=l.id==="scout_hound"?0x906141:l.id==="temple_oracle"?0x361d46:l.id==="field_medic"?0x458178:
      l.id==="elder_prophet"?0x7b7665:l.id==="field_chaplain"?0x87592a:r===18?0x273b62:l.id==="hero_a7"?0xa6422c:l.id==="psi_splicer"?0x11657c:l.id==="hero_a2"?0x21818c:l.id==="bastion_swordsman"?0xf9eacb:l.id==="shortbowman"?0x705541:l.id==="legionary"?0x9f3124:l.cloth;
    const hemY=height-(robes?.018:l.id==="heavy_crossbow"?.063:ceremonial?.142:.058);
    const width=l.id==="psi_splicer"?.086:l.id==="storm_caller"?.106:l.id==="field_medic"?.069:l.id==="field_chaplain"?.061:
      l.id==="heavy_crossbow"?.095:l.id==="hero_a2"?.227:l.id==="hero_a7"?.093:ceremonial?.152:l.id==="shortbowman"?.066:.103;
    f.surface=ceremonial ? embroidery(l) : Surface.Tunic;
    if(l.id==="storm_caller") {
      // The old bell belt clears an offset storm-silk panel.
      f.surface=Surface.Palmette;
      f.ribbon([[[ -.14,.164,.247],[-.08,.178,.267],0x998552,0xad9f7e],
        [[-.16,.288,.236],[.04,.297,.265],0x496583,0x677590],
        [[-.067,.757,.195],[.131,.741,.197],dye(0x557796,2),l.trim]],false);
    } else if(l.id==="temple_oracle"){
      f.surface=Surface.Mantle;
      for(const s of SIDES){
        const silk:[Point,Point,number,number][]=[
          [[s*.059,.129,.273],[s*.19,.218,.198],0xe1bb66,0xb28547],
          [[s*.023,.365,.259],[s*.164,.431,.193],0x237376,0x0d415a],
          [[s*.071,.829,.158],[s*.126,.844,.173],0x23857c,dye(0x764d2c,2)],
        ];
        f.ribbon(s<0?silk.reverse():silk,false);
      }
    } else if(l.id==="elder_prophet"){
      f.surface=Surface.Rosette;
      f.ribbon([[[.133,.163,.229],[.233,.216,.202],0x9a8952,l.trim],
        [[.025,.361,.249],[.153,.394,.242],0xcabe91,0xa08059],
        [[-.131,.804,.181],[.047,.827,.173],dye(0xcac3aa,3),0x6e6c62]],false);
    } else if(tailored) {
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
  if(!officer && !shell && l.id!=="legionary" && l.id!=="shortbowman" && !robes && l.id!=="scout_hound")placket(f,0,1.087,.137+lean,dye(sash,2));
  if(l.id==="line_musketeer" || l.id==="assault_grenadier" || l.id==="breech_rifleman") {
    f.panel([[-.183,.926,.185],[-.118,.906,.194],[.17,1.291,.164],[.112,1.312,.164]],sash);
    f.panel([[.121,.925,-.174],[.181,.942,-.174],[-.118,1.293,-.172],[-.171,1.264,-.172]],sash,true);
  }
  if(!cloak && r>=8 && role!=="healer" && l.id!=="merc_shock_flamer") {
    f.surface=r>=13?Surface.Ceramic:Surface.Webbing;
    const pack=f.mark;
    const canvas=dye(r>12?l.metal:tint(l.cloth,.773),r<=12?4:2);
    f.loft("y",[[0,.864,-.128,.139,.077,tint(canvas,.709)],[0,1.129,-.151,.154,.106,canvas],
      [0,1.242,-.162,.109,.078,r<10?0xb6a584:l.lining]],4,TOP);
    packBadge(f,l);
    f.drape(pack,1.23,.42);
  }
  if(robes && !officer && !shell) {
    // A raised, keyed neckline under the chin. The outer uniform is
    // assembled separately so the breastplate can intersect its seams.
    const temple=l.id==="temple_oracle",elder=l.id==="elder_prophet";
    const radius=temple?.26:elder?.283:l.id==="field_medic"?.203:.286;
    f.surface=temple?Surface.Grain:elder?Surface.Pelt:Surface.Mantle;
    f.loft("y",[
      [0,elder?1.104:1.177,lean,radius,.197,dye(temple?0x18827a:elder?0x967d69:tint(l.cloth,.87),2)],
      [0,temple?1.29:1.323,lean,temple?.114:.143,.114,temple?0xf9c960:elder?0xc5c1b7:BLOND],
    ],6,OPEN);
  }
}

function arms(f:Form,l:Look,role:Costume,grip:Grip,c:Cut):void {
  const breadth=c.weight,skin=c.skin;
  f.surface=l.period>=13?Surface.Ceramic:Surface.Gaiter;
  const bare=l.period<=5 && role!=="leader" && role!=="oracle" && role!=="spear" && role!=="shield";
  const tailored=role==="leader" && l.period>=13;
  const armor=l.period>=13 || role==="shield" || role==="spear" && l.period>=4 || role==="blade";
  const field=l.period>=7 && l.period<=12 && !c.royal;
  const shell=l.period>=13 && !c.royal?shells[l.id]:undefined;
  const jacket=patterns[l.id]?.[2];
  const sleeve=l.id==="legionary"?0x8b3427:l.id==="temple_oracle"?0xd6b478:l.id==="elder_prophet"?0xc7bfa6:
    bare || l.id==="hero_a2"?skin:
    shell?shell.enamel:field && jacket!==undefined && !armor?jacket:tailored && l.period===17?l.cloth:
    armor?l.shell:role==="marksman"?CLOAK:l.cloth;
  const glove=shell?shell.shade:l.id==="legionary"?skin:armor || l.period>=11 ? l.lining : skin;
  const w=breadth*(armor?1.06:1);
  for(const s of SIDES) {
    const shoulder:Point=[s*(armor?.211:.196)*breadth,1.232,.042];
    const armStart=f.mark, mode=s>0?grip.leftMode:grip.rightMode;
    const hand=s>0 ? grip.left : grip.right;
    f.pose=BREATHE;
    f.surface=bare || l.id==="legionary"? Surface.Grain : l.period>=13 ? Surface.Ceramic : Surface.Gaiter;
    const cuff=l.id==="temple_oracle"?0x187879:l.id==="storm_caller"?0xbba176:l.id==="elder_prophet"?0x624e3d:
      l.id==="legionary"?0x7e4e31:l.id==="atgm_squad"?0xf38432:shell?shell.verge:role==="healer"?0x32473c:
      l.id==="matchlock_gunner"?0xd7a261:l.id==="line_musketeer"?0xa93b21:l.id==="assault_grenadier"?0x29496e:
      l.id==="merc_silenced_hitman"?0x9b8365:l.id==="manpads_squad"?0x92c2cd:
      role==="leader"?l.trim:armor?l.metal:bare?0x64371c:tint(sleeve,.77);
    const elbowInk=bare?sleeve:l.id==="hero_a2"?0xd08b53:l.id==="hero_a7"?0x8e201c:
      tailored?l.lining:l.id==="legionary"?skin:shell && f.close?dye(shell.shade,2):(field || c.civil) && f.close?tint(sleeve,s>0?.87:1.167):dye(sleeve,4);
    if(role==="leader" && l.period<13)f.surface=l.period===2 ? Surface.Grain:l.period===9 || l.period===10 ? Surface.Tunic:embroidery(l);
    if(l.id==="matchlock_gunner" && s<0 || l.id==="assault_grenadier")f.surface=Surface.Check;
    const ink=(bare || l.id==="hero_a2") && f.close?sleeve:tailored && f.close?dye(sleeve,1):
      (field || c.civil) && f.close?dye(sleeve,s>0?3:2):dye(bare?l.cloth:sleeve,4);
    const elbow=fittedSleeve(f,l,role,c,s,{hand,shoulder,armor,bare,mounted:false,cuff,elbowInk,glove,
      sleeve:ink,tile:f.surface});
    const wrist=(amount:number):Point=>[
      hand[0]+(hand[0]-elbow[0])*amount,
      hand[1]+(hand[1]-elbow[1])*amount,
      hand[2]+(hand[2]-elbow[2])*amount,
    ];
    if(f.close && l.id==="hero_a10" && s<0) {
      f.surface=Surface.Knot;
      f.shaft(wrist(-.48),wrist(-.206),.089,0x6d4d32,.089,0xd9974c,5,OPEN);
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
      const point=(t:number):Point=>[shoulder[0]+t*(elbow[0]-shoulder[0]),
        shoulder[1]+t*(elbow[1]-shoulder[1]),shoulder[2]+t*(elbow[2]-shoulder[2])];
      f.surface=Surface.Grain;
      f.shaft(point(.341),point(.579),.105*breadth,IVORY,.097*breadth,0xe5ce9e,4,OPEN);
    }
    if(l.id==="singularity_avatar")f.avatarArticulate(armStart,shoulder);
    else if(mode) f.articulate(armStart,mode,shoulder[1],shoulder[2]);
    if(f.close && shell){
      yoke(f,l,shell,s,c.weight);
      continue;
    }
    if(f.close && (role==="leader" ? !f.inspection && l.period<13 && ![2,3,7,10].includes(l.period) : armor)) {
      f.pose=BREATHE;
      const commander=role==="leader", royal=commander && l.period<9;
      const plate=l.id==="bastion_swordsman" && s<0;
      const radius=w*(plate?.132:commander && !royal?.093:.087);
      const cap=royal?l.cloth:l.id==="bastion_swordsman"?0x314969:l.id==="legionary"?0xa4916e:sleeve;
      const rim=plate || royal ? l.trim : commander?l.lining:l.id==="legionary"?0x826852:l.metal;
      f.surface=commander?embroidery(l):l.period>=13?Surface.Ceramic:Surface.Scale;
      // The top ring tapers towards the collar. An asymmetric raised bell
      // reads as armour, a narrow stepped cap as an officer's epaulette.
      f.loft("y",[
        [s*.252*breadth,plate?1.103:1.138,.058,radius*.933,radius*1.127,rim],
        [s*.242*breadth,1.252,.041,radius*1.137,radius*1.282,dye(cap,l.id==="legionary"?1:4)],
        [s*.189*breadth,plate?1.364:1.317,.036,0,0,rim],
      ],commander?6:5,OPEN);
    }
  }
}

function head(f:Form,l:Look,role:Costume,c:Cut):void {
  const skin=c.skin;
  const p=l.period, hero=role==="leader", priest=role==="oracle" || role==="avatar";
  const shell=p>=13?shells[l.id]:undefined;
  if(shell && f.close) {
    f.pose=BREATHE;
    helm(f,l,shell);
    visor(f,l);
    return;
  }
  const operative=role==="assassin" || role==="shooter";
  const hood=operative || role==="marksman" || l.id==="flint_spearman" || l.id==="heavy_crossbow" ||
    l.id==="merc_desert_raider" || l.id==="singularity_harbinger" || l.id==="singularity_harmonizer";
  const modern=p>=10 && p<=12, exo=p>12 && !priest && !hero;
  const antique=p>=4 && p<=6 && (role==="spear" || role==="blade");
  const helmet=exo || antique || modern && !hero || l.id==="halberdier" || l.id==="hero_a11";
  const fur=l.id==="assault_grenadier", turban=l.id==="hero_a7";
  const hat=!hood && !helmet && !priest && !fur && !turban && p>=7 && p<=9 && !hero;
  const hair=c.hair;
  const cap=role==="avatar" || l.id==="hero_a2" ? 0xefe3ce : hood ? p>12 ? l.lining : operative ? l.cloth : CLOAK :
    l.id==="temple_oracle"?0x6e3725:l.id==="elder_prophet"?0xb7b1a1:l.id==="storm_caller"?0x68533e:
    priest && p<7 || turban ? 0xe0cba9 :
    exo ? l.shell : helmet ? p>5 ? l.shell : l.metal : hat ? l.cloth : hair;
  const chin=l.id==="bastion_swordsman"?0x253344:exo ? 0x373236 : operative ? tint(l.cloth,.716) : skin;
  const z=hood?.103:.064;
  const front=hood && p<13?tint(skin,1.081):exo?VISOR:tint(chin,1.126);
  const high=fur;
  const crest=l.id==="trench_stormtrooper" || l.id==="merc_shock_flamer";
  const corsair=l.id==="merc_void_corsair";
  const braid=l.id==="hero_a13" || l.id==="hero_a16" || l.id==="hero_a18";
  const wide=hood || helmet;
  const bastion=l.id==="bastion_swordsman", legion=l.id==="legionary";
  const early=modern && p===10 && !hero && !crest;
  const medic=l.id==="field_medic", driver=l.id==="aa_gun_squad";
  const brimmed=early || l.id==="smg_trooper", modernCap=l.id==="trauma_team";
  const guard=p===12 && !hero || l.id==="trench_stormtrooper";
  const vest=l.id==="heavy_mg" || l.id==="at_rifleman";
  const hatInk=driver?0x475055:medic?0xe4e0c4:l.id==="trench_rifleman"?0x817053:
    l.id==="trench_stormtrooper"?0x464844:vest?0x6b6847:l.id==="bazooka_squad"?0x68724b:
    modernCap?0x49766d:l.id==="smg_trooper"?0x58604a:l.id==="autocannon_squad"?0x414954:
    l.id==="assault_marine"?0x454f46:l.id==="manpads_squad"?0x576048:cap;
  const brow=brimmed?driver?.193:vest?.185:.21:guard?.181:modernCap?.169:medic?.166:
    hat?p===8?.211:.179:legion?.156:bastion?.182:wide?.168:.147;
  const brim=brimmed?.237:guard?.214:hat?.208:helmet?bastion?.209:.192:hood?.19:.166;
  const crease=early?.137:modernCap?.148:guard?.146:hat && p===8?.121:brow*.753;
  const crown=medic?1.693:early?driver?1.673:vest?1.608:1.593:modernCap?1.624:guard?1.691:
    high?1.753:bastion?1.736:legion?1.652:l.id==="halberdier"?1.706:
    l.id==="merc_veiled_blade"?1.734:l.id==="heavy_crossbow"?1.617:l.id==="storm_caller"?1.669:
    hood || l.id==="temple_oracle"?1.666:l.id==="hero_a17"?1.676:helmet?1.658:hero || hat?1.614:1.597;
  const covered=hero && p<=12 && p!==4 || fur ||
    l.id==="line_musketeer" || l.id==="matchlock_gunner" || l.id==="sharpshooter" ||
    l.id==="composite_bow" || l.id==="breech_rifleman";
  f.pose=BREATHE;
  if(f.close) {
    const masked=exo || crest || l.id==="bastion_swordsman";
    if(!masked)profile(f,l,c,z);
    else f.loft("y",[
      [0,1.282,z+.039,.079,.104,tint(chin,.772)],
      [0,1.367,z+.031,.124,.142,chin],
      [0,1.506,z+.008,.14,.159,front],
    ],5,OPEN,Surface.Helmet);
    const rim=medic?0x588981:guard?tint(hatInk,.518):helmet?tint(l.metal,.836):
      hero && p<8?l.trim:tint(hatInk,.854);
    if(!covered) {
      const dome:Section[]=[
        [0,modernCap?1.457:1.472,z,brow,brim,rim],
        [modernCap?-.057:0,crown-(bastion?.106:legion?.064:.042),z-.02,crease,
          hood || guard?.153:.124,hatInk],
        [modernCap?-.104:hood?-.025:medic?.054:0,crown,z-(medic?.076:.034),0,0,tint(hatInk,1.233)],
      ];
      // Keep raised bands on hard helmets and hats. A cowl falls
      // directly from the crown to its contrasting sewn edge.
      if(helmet || hat || hero)dome.splice(1,0,[0,brimmed?1.5:1.512,z,
        brimmed?.153:brow-.006,brimmed?.176:brim-.009,hat || antique?dye(hatInk,3):guard?0x41443d:hatInk]);
      const tile=medic || modernCap?Surface.Gaiter:helmet || hat?Surface.Helmet:Surface.Pelt;
      f.loft("y",dome,f.inspection?11:hood || helmet && exo && !c.machine?5:6,OPEN,tile);
    }
  } else {
    f.loft("y",[
      [0,1.281,z+.012,.083,.086,shell?.shade ?? chin],
      [0,1.466,z,(shell?.width ?? brow)*.88,brim*.86,shell?.glass ?? front],
      [0,(shell?.height ?? crown)-.022,z+(shell?.sweep ?? -.022),crease*.94,.115,shell?.enamel ?? cap],
    ],4,TOP,shell?Surface.Ceramic:Surface.Face);
  }
  f.surface=Surface.Pelt;
  if(f.close && !helmet && !hat && (priest || hood || p===16 && hero)) {
    // Hair or cowl reaches the back of the neck, leaving the face open.
    f.loft("y",[
      [0,priest || hero && p>12 ? 1.106:1.255,z-.123,.122,.075,tint(cap,.64)],
      [0,1.524,z-.082,.16,.112,cap],
    ],4,OPEN);
  }
  if(f.close && (hood || helmet && !modernCap && l.id!=="hero_a11" || priest && p<7)) {
    // A cowl extends to the collar, while cheek plates end at the jaw.
    const wide=hood || priest;
    const edge=wide?tint(cap,.871):legion?0x917953:modern?tint(hatInk,.633):l.metal;
    for(const s of SIDES) {
      const x=s*brow;
      f.panel([[x*(wide?.678:.61),wide?1.232:legion?1.282:1.307,z+(wide?.093:.088)],
        [x*1.041,wide?1.25:1.364,z-.019],[x*.963,1.538,z+.053],[x*.678,1.489,z+.119]],edge,s<0);
    }
  }
  if(l.id==="temple_oracle") {
    f.loft("y",[[0,1.551,z-.021,.161,.176,l.trim],[0,1.692,z-.03,.109,.107,0x8f482d],
      [0,1.806,z-.068,0,0,IVORY]],f.close?6:3,TOP,Surface.Grain);
  }
  if(crest) {
    f.loft("z",[[0,1.38,z+.081,.101,.121,0x453d35],
      [0,1.339,z+.179,.084,.088,0x312e29],[0,1.327,z+.237,.069,.054,l.metal]],f.close?5:3,TOP,Surface.Rib);
    if(f.close) for(const s of SIDES) f.shaft([s*.064,1.436,z+.099],[s*.063,1.431,z+.159],.057,0x392f25,.046,l.trim,4,TOP);
  } else if(hero) {
    coiffure(f,l);
  } else if(priest && p<=7) {
    const oracle=l.id==="temple_oracle", storm=l.id==="storm_caller";
    if(oracle && !f.close) {
      f.loft("y",[[0,1.26,z-.089,.095,.081,hair],[0,1.51,z-.071,.153,.139,hair]],3,OPEN);
    } else if(!oracle){
      const beard=l.id==="elder_prophet"?0xdad7c7:storm?0xb5a38a:0x563b29;
      f.loft("y",[[0,storm?1.218:1.101,z+.169,0,0,beard],
        [0,1.346,z+.087,.119,.096,beard]],5,OPEN,Surface.Pelt);
    }
    if(f.close && oracle)for(const s of SIDES){
      f.surface=Surface.Grain;
      f.bend([[[s*.121,1.502,z+.109],.021,l.trim],
        [[s*.146,1.347,z+.127],.035,0x479c88],
        [[s*.161,1.261,z+.094],.017,l.trim]],3,OPEN);
    }
  } else if(f.close && operative) {
    if(l.id==="merc_apothecary_hitman") {
      f.loft("z",[[0,1.389,z+.073,.118,.088,l.metal],[0,1.337,z+.358,0,0,0x402c21]],5);
    } else f.loft("y",[[0,1.269,z+.068,.079,.121,dye(tint(l.cloth,.485),1)],
      [0,1.388,z+.069,.132,.134,tint(l.cloth,.928)]],5,OPEN,Surface.Mantle);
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
  if(f.close && hat && !medic) {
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
      f.shaft([s*.075,1.459,.067],[s*.162,1.463,.044],.077,VISOR,.047,l.glass,5,TOP);
      f.shaft([s*.151,1.474,.038],[s*.137,1.253,-.086],.022,l.glass,.018,l.metal,3,OPEN);
      f.surface=Surface.Grain;
      const band:[Point,Point,number,number][]=[
        [[s*.144,1.451,.137],[s*.143,1.476,.146],0x1b526e,l.glass],
        [[s*.089,1.527,.154],[s*.081,1.574,.124],0xc37e98,0x234055],
        [[s*.036,1.581,.071],[s*.011,1.592,.064],l.glass,0xe7d4b6],
      ];
      f.ribbon(s<0?band.reverse():band,false);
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
    f.loft("y",[[0,1.558,-.052,.071,.069,hair],[0,1.671,-.112,.12,.146,hair],
      [0,1.782,-.09,.065,.058,l.lining]],6);
    f.shaft([-.189,1.654,-.145],[.23,1.724,-.121],.019,l.metal,.023,l.trim,4);
    f.shaft([.183,1.697,-.119],[.26,1.756,-.108],.046,l.glass,0,l.trim,4,OPEN);
  }

}

export function figure(f:Form,l:Look,role:Costume,mounted=false):void {
  const c=cut(l,role);
  const start=f.mark;
  torso(f,l,role,c,mounted);
  const torsoEnd=f.mark;
  if(!mounted){atlasTrim(f,l.id,start,torsoEnd);atlasHeroCape(f,l.id,start,torsoEnd);atlasFamiliarBody(f,l.id,start,torsoEnd);}
  const gripStart=f.mark;
  const grip=equipment(f,l,role,mounted);
  const gripEnd=f.mark;
  if(!mounted)atlasFamiliarEquipment(f,l.id,gripStart,f.mark);
  const armsStart=f.mark;
  arms(f,l,role,grip,c);
  if(!mounted)atlasTrim(f,l.id,armsStart,f.mark,false,true);
  const armsEnd=f.mark;
  const gaze=f.mark;
  head(f,l,role,c);
  headdress(f,l);
  seatHead(f,l,c,gaze);
  if(!mounted)atlasFamiliarHead(f,l.id,gaze,f.mark);
  const headEnd=f.mark;
  uniform(f,l);
  if(c.royal)regalia(f,l);
  else if(l.period>=13)futureInsignia(f,l);
  if(!mounted)atlasEarlyTrim(f,l.id,{body:[start,torsoEnd],arm:[armsStart,armsEnd],head:[gaze,headEnd],equipment:[gripStart,gripEnd]});
  f.pose=REST;
  if(role==="avatar" || l.id==="merc_void_corsair") {
    f.fit(start,1,0,.235);
    f.floatFrom(start,FLIGHT);
  } else if(c.royal && !mounted) f.fit(start,1.07);
}
