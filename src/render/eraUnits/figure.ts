import { Surface } from "./surfaces";
import { BREATHE, BOTH, FLIGHT, Form, OPEN, REST, SIDES, TOP, dye, tint,
  type Motion, type Point, type Section } from "./form";
import { equipment, type Grip } from "./equipment";
import type { Costume, Look } from "./wardrobe";

const LEATHER=0x4a3223, SOLE=0x281d18, BLOND=0xd0b379, HAIR=0x35231c;
const CLOAK=0x4f493d, IVORY=0xe5d6ae, VISOR=0x152434;

function boots(f:Form,l:Look,role:Costume,breadth:number,mounted:boolean):void {
  f.surface=Surface.Gaiter;
  const early=l.period<=5, exo=l.period>=13, bent=role==="marksman" || role==="assassin";
  const cuff=exo && !bent ? l.shell : l.period===6 ? l.metal : early ? 0x9a714e : LEATHER;
  const pant=exo ? l.lining : early ? 0xb98059 : l.period<10 ? l.lining : tint(l.cloth,.84);
  for(const side of SIDES) {
    const leg:Motion=mounted?BREATHE:[side*.25,.131,0];
    const knee:Motion=mounted?BREATHE:[side*.126,.066,.022];
    const foot=mounted?side*.289:side*(bent?.21:.161);
    const toe=mounted?.106:side*(bent?.148:.093);
    const arch=mounted?.227:.009;
    const barrel=breadth*(mounted?.89:1);
    const ankle:Section=[foot,arch+.092,toe,.062*barrel,.067,LEATHER,leg];
    const rows:Section[]=[[foot,arch,toe+.047,.073*barrel,.119,SOLE,leg]];
    if(f.close) rows.push(ankle);
    rows.push(
      [foot*.934,mounted?.51:.424,toe*.72+.063,.079*barrel,.086,early ? cuff : dye(cuff,1),knee],
      [side*(mounted?.184:.105),.827,-.026,.11*barrel,.124,pant,BREATHE],
    );
    f.loft("y",rows,f.close?5:3,OPEN);
  }
}

function placket(f:Form,x:number,y:number,z:number,ink:number):void {
  f.panel([[x-.036,y+.106,z],[x-.156,y+.113,z-.01],[x+.122,y-.181,z],[x+.182,y-.152,z]],ink);
}

function mantle(f:Form,l:Look,role:Costume,mounted:boolean):void {
  f.surface=Surface.Mantle;
  const hero=role==="leader", priest=role==="oracle" || role==="avatar";
  const cold=role==="marksman" || role==="assassin";
  const h=mounted?.554:hero || priest?.177:cold?.377:.524;
  const depth=mounted?-.566:-.352;
  const edge=hero || priest ? l.trim : l.period>=13 ? l.metal : LEATHER;
  const cloth=dye(role==="avatar" ? l.shell : cold ? (l.period>=13 ? l.lining : CLOAK) : l.cloth,cold?1:3);
  const tattered=l.id==="merc_void_saboteur" || l.id==="merc_phantom_saboteur" ||
    l.id==="singularity_harbinger" || l.id==="rail_sniper";
  const flare=priest?.408:hero?.361:.314;
  const point:Point=[0,1.324,-.084];
  for(const s of SIDES) {
    const shoulder:Point=[s*.295,1.234,-.116];
    const lower:Point=[s*flare,h+.064*s,depth];
    const trail:Point=[s*.069,h-.054,depth-.083];
    if(f.close) {
      if(tattered) for(const i of [0,1]) {
        const x=s*(.21+.061*i), y=1.13-.186*i;
        f.fabric([[x*.57,y+.104,-.202],[x*1.346,y+.067,-.191],
          [x*1.797,y-.531-i*.162,depth-.187]],i?cloth:tint(cloth,1.23));
      }
      const fold:Point=[s*.22,h+.09,depth+.074];
      f.fabric([point,shoulder,lower,fold],cloth);
      f.fabric([point,fold,trail,[0,h-.02,depth-.067]],tint(cloth,.69));
      f.fabric([shoulder,[s*(flare+.026),h+.029*s,depth],lower],edge);
    } else f.fabric([point,shoulder,lower,[0,h,depth]],cloth);
  }
}

function torso(f:Form,l:Look,role:Costume,breadth:number,mounted:boolean):void {
  const r=l.period;
  const cloak=role==="leader" || role==="oracle" || role==="avatar" || role==="assassin" ||
    role==="marksman" || l.id==="merc_void_corsair" || l.id==="legionary" || l.id==="singularity_vanguard";
  const robes=role==="oracle" || role==="avatar" || l.id==="hero_a3" || l.id==="hero_a7" || l.id==="field_medic";
  const mail=role==="shield" || role==="blade" || role==="spear" && r>=4 || r>=13 && !robes;
  const jacket=role==="assassin" ? tint(l.cloth,.678) : role==="marksman" ? CLOAK :
    role==="avatar" || l.id==="singularity_harmonizer" ? l.shell : mail ? tint(l.shell,.93) : l.cloth;
  const sash=r===8 || r===3 ? IVORY : r>=13 ? l.metal : LEATHER;
  const lean=role==="marksman" || role==="assassin" ? .116 : .058;
  const height=mounted?.687:robes?.084:r===6 || role==="leader"?.435:r<10?.553:.652;
  const w=breadth*(robes?.301:.241);
  const hem=l.id==="field_medic" ? IVORY : tint(jacket,.78);
  f.pose=BREATHE;
  const profile:Section[]=[
    [0,height,robes?-.046:-.019,w,robes?.248:.181,dye(hem,2)],
    [0,.859,-.012,breadth*.169,.129,dye(tint(jacket,.58),2)],
    [0,1.218,lean,.24*breadth,.162,dye(jacket,2)],
  ];
  if(f.close) {
    profile.splice(1,0,[0,height+.046,robes?-.042:-.019,w*.962,robes?.233:.175,
      role==="leader" || robes || r<6 ? l.trim : dye(tint(hem,.92),1)]);
    profile.push([0,1.313,lean,.138,.122,tint(jacket,.72)]);
  }
  f.surface = robes ? Surface.Mantle : mail ? r>=13 ? Surface.Ceramic : Surface.Scale :
    r>=10 ? Surface.Webbing : Surface.Tunic;
  f.loft("y",profile,f.close?6:4,TOP,f.surface,Surface.Grain);
  if(cloak) mantle(f,l,role,mounted);
  if(!f.close) return;
  f.surface=Surface.Gaiter;
  // Wrap belt, split front flap and shoulder baldric. Projections clear the
  // widest part of the garment, so cloth and cupro-alloy remain distinct.
  f.loft("y",[
    [0,.814,-.011,.188*breadth,.156,dye(LEATHER,2)],
    [0,.883,-.009,.19*breadth,.155,role==="leader"?l.trim:dye(0x745035,2)],
  ],6,OPEN);
  if(r<9 || mail || robes) {
    f.panel([[-.081,height-.039,.209],[.083,height-.007,.202],[.061,.821,.161],[-.06,.821,.161]],dye(l.cloth,4));
  }
  placket(f,0,1.087,.152+lean,dye(sash,3));
  if(l.id==="line_musketeer" || l.id==="assault_grenadier" || l.id==="breech_rifleman") {
    f.panel([[-.183,.926,.185],[-.118,.906,.194],[.17,1.291,.164],[.112,1.312,.164]],sash);
    f.panel([[.121,.925,-.174],[.181,.942,-.174],[-.118,1.293,-.172],[-.171,1.264,-.172]],sash,true);
  }
  if(!cloak && r>=8 && role!=="healer" && l.id!=="merc_shock_flamer") {
    f.surface=r>=13?Surface.Ceramic:Surface.Webbing;
    f.block(0,1.064,-.169,.312,.361,.179,dye(r>12?l.metal:tint(l.cloth,.66),2),.884);
    f.block(0,1.202,-.215,.341,.101,.155,r<10 ? 0xb6a584 : l.lining,.89);
  }
  if(role==="leader" || role==="oracle" || role==="avatar") {
    f.loft("y",[
      [0,1.164,lean,.293,.207,dye(tint(l.cloth,.78),3)],
      [0,1.252,lean,.268,.187,role==="leader"?l.trim:BLOND],
      [0,1.326,lean,.142,.112,tint(l.lining,.83)],
    ],6,OPEN);
    if(l.id==="singularity_harbinger" || l.id==="hero_a13" || l.id==="hero_a17") {
      f.surface=Surface.Pelt;
      const fur=l.id==="singularity_harbinger" ? l.shell : l.trim;
      for(const s of SIDES) f.loft("y",[
        [s*.281,1.191,.022,.118,.154,l.lining],
        [s*.234,1.321,-.019,.126,.143,fur],
        [s*.18,1.382,-.095,.107,.098,tint(fur,1.143)],
      ],4);
    }
  }
}

function arms(f:Form,l:Look,role:Costume,grip:Grip,skin:number,breadth:number):void {
  f.surface=l.period>=13?Surface.Ceramic:Surface.Gaiter;
  const bare=l.period<=5 && role!=="leader" && role!=="oracle" && role!=="spear";
  const armor=l.period>=13 || role==="shield" || role==="spear" && l.period>=4 || role==="blade";
  const sleeve=bare ? skin : armor ? l.shell : role==="marksman" ? CLOAK : l.cloth;
  const glove=armor || l.period>=11 ? l.lining : skin;
  const w=breadth*(armor?1.06:1);
  for(const s of SIDES) {
    const shoulder:Point=[s*.234*breadth,1.232,.042];
    const armStart=f.mark, mode=s>0?grip.leftMode:grip.rightMode;
    const hand=s>0 ? grip.left : grip.right;
    const aimed=hand[2]>.315;
    const elbow:Point=[s*(aimed?.229:.318)*breadth,s>0 && aimed?1.027:.973,aimed?.306:.084];
    if(s<0 && role==="bow") { elbow[0]=-.464; elbow[1]=1.15; elbow[2]=-.064; }
    if(role==="avatar") { elbow[0]=s*.418; elbow[1]=1.082; }
    f.pose=BREATHE;
    f.surface=bare ? Surface.Grain : l.period>=13 ? Surface.Ceramic : Surface.Gaiter;
    f.shaft(shoulder,elbow,.093*w,bare && f.close ? sleeve : dye(bare?l.cloth:sleeve,4),.069*w,
      bare ? sleeve : dye(sleeve,4),f.close?5:3,f.close?2:OPEN);
    if(bare && f.close) {
      f.loft("y",[[s*.284*breadth,1.047,.062,.086,.092,dye(l.cloth,4)],
        [s*.273*breadth,1.113,.049,.097,.102,dye(l.cloth,4)]],5,OPEN,Surface.Tunic);
    }
    f.surface=l.period>=13 ? Surface.Ceramic : Surface.Gaiter;
    f.shaft(elbow,hand,.073*w,armor?l.metal:tint(sleeve,.82),.058*w,glove,f.close?5:3,TOP,grip.motion);
    if(f.close) {
      f.pose=grip.motion;
      f.surface=Surface.Grain;
      f.shaft([hand[0],hand[1]-.032,hand[2]-.016],
        [hand[0],hand[1]+.045,hand[2]+.025],.066*w,glove,.052*w,tint(glove,1.26),3,BOTH);
    }
    if(f.close && role==="healer") {
      f.pose=BREATHE;
      f.loft("y",[[s*.276*breadth,1.02,.064,.096,.096,IVORY],[s*.266*breadth,1.114,.046,.098,.094,IVORY]],
        5,OPEN,Surface.Grain);
    }
    if(mode) f.articulate(armStart,mode,shoulder[1],shoulder[2]);
    if(f.close) {
      if(armor || role==="leader") {
        f.pose=BREATHE;
        f.surface=l.period>=13?Surface.Ceramic:Surface.Scale;
        f.loft("y",[
          [s*.264*breadth,1.129,.052,.114*w,.126,dye(tint(sleeve,.72),4)],
          [s*.248*breadth,1.265,.03,.117*w,.121,dye(sleeve,4)],
          [s*.233*breadth,1.319,.022,.077*w,.074,l.metal],
        ],4);
      }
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
  const hat=!hood && !helmet && !priest && !fur && !turban && (p>=7 && p<=9 || modern && hero);
  const hair=l.id==="hero_a4" ? 0x9e7543 : l.id==="hero_a17" ? 0x685a4b : l.id==="psi_splicer" ? skin : HAIR;
  const cap=role==="avatar" || l.id==="hero_a2" ? 0xefe3ce : hood ? p>12 ? l.lining : operative ? l.cloth : CLOAK :
    l.id==="temple_oracle"? 0xb18448 : l.id==="elder_prophet" ? 0xafad9b : priest && p<7 || turban ? 0xe0cba9 :
    exo ? l.shell : helmet ? p>5 ? l.shell : l.metal : hat ? p===10 ? 0x613a26 : l.cloth : hair;
  const chin=exo ? 0x373236 : operative ? tint(l.cloth,.716) : skin;
  const z=hood?.124:.064;
  const front=hood && p<13 ? 0xc88e67 : exo ? VISOR : tint(chin,1.126);
  const high=fur || l.id==="hero_a2" || turban;
  const crest=l.id==="trench_stormtrooper" || l.id==="merc_shock_flamer";
  const corsair=l.id==="merc_void_corsair";
  const braid=l.id==="hero_a13" || l.id==="hero_a14" || l.id==="hero_a16" || l.id==="hero_a18";
  const wide=hood || helmet || turban;
  const brow=hat ? p===8 ? .211 : .179 : wide?.161:.138;
  const brim=hat || helmet || hood ? .189 : .156;
  const crease=hat && p===8 ? .121 : brow*.84;
  const crown=high?1.753:hood || l.id==="temple_oracle"?1.666:1.628;
  f.pose=BREATHE;
  if(f.close) {
    const masked=exo;
    f.loft("y",[
      [0,1.282,z+.039,.079,.104,tint(chin,.772)],
      [0,1.367,z+.031,.124,.142,chin],
      [0,1.506,z+.008,.14,.159,front],
    ],masked?6:8,OPEN,masked ? Surface.Helmet : Surface.Face);
    const rim=helmet ? l.metal : hero && p<8 ? l.trim : tint(cap,.781);
    f.loft("y",[
      [0,1.472,z,brow,brim,rim],
      [0,1.519,z,brow,brim,hat || antique?dye(cap,3):cap],
      [0,crown-.042,z-.021,crease,.119,cap],
      [hood?-.025:0,crown,z-.034,0,0,tint(cap,1.249)],
    ],helmet || !hero && !priest ? 8 : 6,OPEN,helmet || hat ? Surface.Helmet : Surface.Pelt);
  } else {
    f.loft("y",[
      [0,1.281,z+.012,.081,.087,chin],
      [0,1.466,z,brow,brim,exo?l.glass:front],
      [0,crown-.032,z-.022,crease,.127,cap],
    ],5,TOP,exo ? Surface.Helmet : Surface.Face);
  }
  f.surface=Surface.Pelt;
  if(f.close && !helmet && !hat && l.id!=="psi_splicer") {
    // Hair or cowl reaches the back of the neck, leaving the face open.
    f.loft("y",[
      [0,priest || hero && p>12 ? 1.106:1.255,z-.123,.122,.075,tint(cap,.64)],
      [0,1.524,z-.082,.16,.112,cap],
    ],5);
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
  if(l.id==="temple_oracle" || l.id==="hero_a2") {
    f.loft("y",[[0,1.551,z-.021,.152,.157,l.trim],[0,1.691,z-.026,.087,.096,l.id==="hero_a2"?IVORY:l.trim],
      [0,1.784,z-.055,0,0,IVORY]],f.close?5:3,TOP,Surface.Grain);
  }
  if(crest) {
    f.loft("z",[[0,1.38,z+.081,.101,.121,0x453d35],
      [0,1.339,z+.179,.084,.088,0x312e29],[0,1.327,z+.237,.069,.054,l.metal]],f.close?5:3,TOP,Surface.Rib);
    if(f.close) for(const s of SIDES) f.shaft([s*.064,1.436,z+.099],[s*.063,1.431,z+.159],.057,0x392f25,.046,l.trim,4,TOP);
  } else if(exo || hood && p>=13) {
    if(f.close) {
      f.block(0,1.429,z+.127,.229,.065,.042,VISOR,.871);
      f.panel([[-.089,1.414,z+.157],[.089,1.414,z+.157],[.103,1.447,z+.157],[-.103,1.447,z+.157]],l.glass);
    }
  } else if(priest && p<=7 || hero && (p===3 || p===6 || p===9 || p===17)) {
    f.loft("y",[[0,priest?1.113:1.224,z+.147,0,0,priest?BLOND:hair],
      [0,1.362,z+.077,.114,.093,priest?cap:hair]],5);
  } else if(f.close && operative) {
    if(l.id==="merc_apothecary_hitman") {
      f.loft("z",[[0,1.389,z+.073,.118,.088,l.metal],[0,1.337,z+.358,0,0,0x402c21]],5);
    } else f.block(0,1.353,z+.112,.211,.103,.152,tint(l.cloth,.753),.956);
  } else if(f.close) {
    f.shaft([0,1.415,z+.149],[0,1.382,z+.197],.024,tint(skin,.77),0,skin);
  }
  if(hero && p<7 || p<=3 && !hood && !priest) {
    f.loft("y",[
      [0,1.471,z-.007,.146,.164,hero?l.metal:LEATHER],
      [0,hero?1.561:1.503,z-.007,.153,.163,hero?l.trim:dye(l.metal,4)],
    ],f.close?6:4,OPEN,Surface.Grain);
  }
  if(antique && p<=5 || l.id==="halberdier" || fur) {
    f.loft("z",[
      [0,1.57,z-.326,0,0,tint(l.cloth,.57)],
      [0,1.707,z-.08,.043,.107,dye(l.cloth,5)],
      [0,1.672,z+.109,.036,.081,dye(l.cloth,5)],
    ],f.close?4:3);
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
    f.shaft([0,1.5,-.085],[-.057,1.568,-.204],.064,HAIR,.104,tint(HAIR,1.18),5);
    f.shaft([-.058,1.578,-.176],[-.135,1.288,-.298],.097,HAIR,.029,HAIR,4);
  }
  if(f.close && l.id==="hero_a15") {
    f.loft("y",[[0,1.558,-.052,.071,.069,HAIR],[0,1.671,-.112,.12,.146,HAIR],
      [0,1.782,-.09,.065,.058,l.lining]],6);
  }
  if(role==="avatar") {
    const count=f.close?15:8;
    const point=(i:number,r:number):Point=>[Math.cos(i*2*Math.PI/count)*r,1.423+Math.sin(i*2*Math.PI/count)*r,-.198];
    f.surface=Surface.Grain;
    for(let i=0;i<count;i++) {
      if(i===2 || i===9) continue;
      f.fabric([point(i,.402),point(i,.434),point(i+1,.434),point(i+1,.402)],l.glass);
    }
  }
}

export function figure(f:Form,l:Look,role:Costume,mounted=false):void {
  const hero=role==="leader", powered=role==="shield" || role==="heavy";
  const skin=role==="avatar" ? 0xeed3b8 : l.id==="hero_a15" ? 0x965c39 :
    l.id==="hero_a16" || l.period<6 ? 0xb9774b : l.id==="hero_a17" ? 0xae7657 : 0xcb916e;
  const start=f.mark;
  const breadth=powered ? 1.19 : hero ? 1.081 : role==="assassin" || role==="avatar" ? .898 : 1;
  boots(f,l,role,breadth,mounted);
  torso(f,l,role,breadth,mounted);
  const grip=equipment(f,l,role,mounted);
  arms(f,l,role,grip,skin,breadth);
  head(f,l,role,skin);
  f.pose=REST;
  if(role==="avatar" || l.id==="merc_void_corsair") {
    f.fit(start,1,0,.235);
    f.floatFrom(start,FLIGHT);
  } else if(hero && !mounted) f.fit(start,1.07);
}
