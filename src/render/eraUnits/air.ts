import { MARCH_LIFT } from "./motion";
import { Surface } from "./surfaces";
import { petalPose } from "./ornamentMotion";
import { arch, enamel, inlay, pennant, type Strip } from "./filigree";
import { BOTH, FLIGHT, Form, OPEN, REST, SIDES, dye, tint, type Point, type Section } from "./form";
import { hasEraUnit, lookFor, type Look } from "./wardrobe";

const GLASS=0x2a3843, RUBBER=0x252322, ENGINE=0x3e4047;

function rotor(f:Form,hub:Point,r:number,vertical=false):void {
  const [x,y,z]=hub;
  const start=f.mark;
  const axes=f.close && !vertical ? 2 : 1;
  for(let i=0;i<axes;i++) {
    if(vertical) f.fabric([[x-r,y-.023,z],[x+r,y-.034,z],[x+r,y+.023,z],[x-r,y+.034,z]],ENGINE);
    else if(i===0) f.fabric([[x-r,y,z-.036],[x+r,y,z-.052],[x+r,y,z+.034],[x-r,y,z+.041]],RUBBER);
    else f.fabric([[x-.037,y,z-r],[x-.051,y,z+r],[x+.031,y,z+r],[x+.044,y,z-r]],ENGINE);
  }
  f.rotor(start,hub,vertical);
}

export const BALLOON_LIFT=1.414;
function balloon(f:Form,l:Look):void {
  const start=f.mark;
  const sail=0xeed4a7, red=0x9d4529;
  f.block(0,.614,0,.349,.269,.347,0x926140,1.175,BOTH,Surface.Check);
  f.ornament(start,"flex");
  const bags=f.mark;
  if(f.close)for(const s of SIDES)f.loft("y",[[s*.212,.438,0,.048,.067,0xd1935a],
    [s*.193,.67,0,.031,.042,0x855536]],4,2,Surface.Mantle);
  f.ornament(bags,"wave");
  f.loft("y",[
    [0,.902,0,.103,.103,0x76512d],
    [0,1.403,0,.571,.56,dye(l.cloth,4)],
    [0,1.547,0,.636,.633,dye(red,4)],
    [0,1.939,0,.664,.665,sail],
    [0,2.322,0,.391,.388,0xe7d1a8],
    [0,2.429,0,0,0,l.trim],
  ],f.close?10:6,BOTH,Surface.Mantle);
  f.surface=Surface.Mantle;
  if(f.close) {
    // Match the envelope's ten gores. This chevron runs above the
    // equator where even a high camera can see its alternating folds.
    const belt:Strip=[];
    for(let i=0;i<=10;i++) {
      const t=(i+.5)*Math.PI*.2;
      const at=(y:number):Point=>[Math.cos(t)*(.646+.071*(y-1.547)),y,
        Math.sin(t)*(.646+.071*(y-1.547))];
      const h=i%2?1.758:1.923;
      belt.push([at(h-.126),at(h),i%2?0x692c22:0xd15225,dye(red,4)]);
    }
    f.ribbon(belt,false);
  }
  for(const s of SIDES) {
    // A cable's fixed end travels with the envelope, its other end
    // follows the basket pendulum during a turn.
    for(const i of SIDES) {
      const foot=f.shaft([s*.443,1.56,i*.429],[s*.142,.662,i*.14],.023,0x755136,0,0x382921,3,OPEN);
      f.ornament(foot,"flex");
    }
    if(f.close)pennant(f,[s*.594,1.697,-.172],.576,.159,dye(l.cloth,5),l.trim);
  }
  // Faceted compass rose follows the envelope instead of hovering
  // above it as a billboard. The shorter rays alternate in red.
  for(let i=0;i<8;i+=f.close?1:2) {
    const t=i*Math.PI/4;
    const r=i%2?.309:.48;
    enamel(f,"y",[[0,2.444,0],[Math.cos(t-.607)*.162,2.414,Math.sin(t-.607)*.162],
      [Math.cos(t)*r,i%2?2.379:2.24,Math.sin(t)*r],
      [Math.cos(t+.607)*.162,2.414,Math.sin(t+.607)*.162]],i%2?red:dye(l.cloth,4));
  }
  f.fit(start,1,0,BALLOON_LIFT);
}

function canopy(f:Form,l:Look,y:number,z:number,w:number,d:number):void {
  // A single curved crown shares its front and rear tips with the hull.
  // Keep the glazed finish separate from the panel texture of the skin.
  f.loft("z",[
    [0,y-w*.31,z-d,0,0,l.metal],
    [0,y+.021,z,w*1.16,w*.908,GLASS],
    [0,y-w*.536,z+d,0,0,l.glass],
  ],f.close?6:3,OPEN,Surface.Grain);
  if(f.close)enamel(f,"y",[[-w*.57,y+w*.713,z-.019],[-w*.186,y+w*.226,z+d*.611],
    [w*.093,y+w*.89,z]],0x557c9c);
}

/** Clear the canopy and keep the same flight level across all three
 * tiers. The short-range medic stays beside the troops it repairs. */
export function flightLevel(l:Look):number {
  if(l.model==="balloon") return 1.754+BALLOON_LIFT;
  if(l.model==="prop") return 2.948;
  if(l.model==="jet") return l.id==="stealth_bomber" || l.id==="orbital_bomber" ? 3.087 : 3.263;
  if(l.model==="rotor") return 2.652;
  if(l.model==="drone") return l.id==="recon_satellite" ? 3.176 : l.id==="nano_medic" ? .893 : 2.449;
  return 0;
}

/** The small ground medic hovers by its squad. Only true air units have
 * a displaced selection centre and a second target at their ground ring. */
export function airAnchor(id:string):number {
  if(!hasEraUnit(id) || id==="nano_medic") return 0;
  const y=flightLevel(lookFor(id));
  return y>0 ? y+MARCH_LIFT : 0;
}

/** A single folded cloth or metal skin spans the wing, including the
 * leading edge and the crease where the outer panel changes sweep. */
function foil(f:Form,rows:Strip,s:number):void {
  const panel=f.mark;
  f.ribbon(s<0?rows.reverse():rows);
  f.ornament(panel,"flex");
}

function airscrew(f:Form,l:Look):void {
  const bomber=l.id==="biplane_bomber" || l.id==="dive_bomber";
  const bi=l.period===10;
  const span=bomber?1.427:1.074, length=bomber?1.086:.876, y=flightLevel(l);
  const paint=bi?(bomber?0x73684e:0xbda577):bomber?0x536275:0x667143;
  const outer=bi?bomber?0xe1ce99:0xb83f25:bomber?0xffdb64:0xeac292;
  const rows:Section[]=[
    [0,y+.031,-length,.059,.079,dye(l.shell,3)],
    [0,y,-length*.199,.168,.162,paint],
    [0,y,length*.667,.189,.176,dye(paint,2)],
    [0,y,length*.838,.12,.128,bi?ENGINE:outer],
  ];
  if(f.close&&!bi)rows.splice(3,0,[0,y,length*.761,.179,.172,bomber?GLASS:0xe49227]);
  if(!f.close)rows[0]=[0,y+.031,-length,0,0,dye(l.shell,3)];
  f.loft("z",rows,f.close?6:4,BOTH,bi?Surface.Mantle:Surface.Alloy);
  canopy(f,l,y+.151,.089,.129,.312);
  for(let i=0;i<(bi?2:1);i++) {
    // At combat zoom the camber folds over three shared sections across
    // the whole span. The wing has a real underside even in a steep bank.
    const h=y-.053+i*.389;
    const edge=(s:number):Section=>[s*span,h+.033,.213,.027,bi?.21:.188,dye(outer,4)];
    const wing:Section[]=[
      edge(-1),[0,h,.234,.036,.398,dye(paint,2)],edge(1),
    ];
    if(f.close) {
      const shoulder=(s:number):Section=>[s*span*.626,h-.002,.246,.024,bi?.342:bomber?.376:.334,paint];
      const stripe=(s:number):Section=>[s*span*.914,h+.024,.219,.023,.24,outer];
      wing.splice(1,0,stripe(-1),shoulder(-1));
      wing.splice(4,0,shoulder(1),stripe(1));
    }
    const panel=f.mark;
    f.loft("x",wing,3,BOTH,bi?Surface.Mantle:Surface.Alloy);
    f.ornament(panel,"flex");
    if(!bi||i===1) {
      for(const s of SIDES) {
        const tip=span*s;
        const trim=f.mark;
        enamel(f,"y",[[tip*.676,h+.034,.014],[tip*.689,h+.046,.437],
          [tip*.902,h+.053,.398],[tip*.883,h+.051,.051]],bomber?0xf9dfab:0xffe6c1,
          bomber?(bi?Surface.Orbit:Surface.Wings):Surface.Grain);
        if(bi&&!bomber&&f.close) {
          enamel(f,"y",[[tip*.143,h+.049,.394],[tip*.507,h+.045,.291],[tip*.373,h+.051,.144]],0xf47824);
          enamel(f,"y",[[tip*.355,h+.054,.217],[tip*.637,h+.049,.087],[tip*.413,h+.048,.329]],0xf89a2c);
        }else if(!bi&&!bomber) {
          enamel(f,"y",[[tip*.177,h+.057,.461],[tip*.704,h+.066,.442],
            [tip*.881,h+.067,.421],[tip*.194,h+.061,.536]],dye(0xfaa03d,5));
        }
        f.ornament(trim,"flex");
      }
    }
  }
  f.surface=bomber?Surface.Check:Surface.Mantle;
  const tailEnd=(s:number):Strip[number]=>[
    [s*.46,y+.059,-length*.974],[s*.397,y+.021,-length*.767],
    dye(bomber?0xc0ad8e:paint,3),dye(bomber?0xc0ad8e:paint,3),
  ];
  f.ribbon([tailEnd(-1),[[0,y,-length],[0,y,-length*.555],paint,paint],tailEnd(1)]);
  f.surface=Surface.Alloy;
  for(const s of SIDES) {
    const tip=span*s;
    if(bi)f.shaft([tip*.701,y-.081,.187],[tip*.701,y+.366,.165],.026,ENGINE,.021,ENGINE,3,OPEN);
    if(bomber&&bi&&f.close) {
      f.shaft([s*.516,y-.157,-.119],[s*.516,y-.159,.457],.098,ENGINE,.073,l.shell,4);
      f.shaft([s*.846,y-.077,.231],[s*1.091,y+.355,.251],.018,ENGINE,.014,ENGINE,3,OPEN);
    }
    if(bomber&&!bi) {
      f.shaft([s*.483,y-.035,.039],[s*.483,y-.017,.617],.132,paint,.105,ENGINE,f.close?5:3);
      rotor(f,[s*.483,y-.014,.642],.356,true);
    }
  }
  if(!bomber||bi)rotor(f,[0,y,length*.881],.408,true);
  const tail=f.mark;
  f.surface=bomber?Surface.Check:Surface.Wings;
  f.fabric([[0,y,-length],[0,y+.371,-length*1.036],[0,y+.344,-length*.898],
    [0,y+.032,-length*.534]],bomber?0xdccaaa:dye(0xb47246,5));
  f.ornament(tail,"flex");
  if(f.close&&!bi)enamel(f,"y",[[-.116,y+.166,-.516],[.116,y+.166,-.516],[.088,y+.189,-.276],[-.088,y+.189,-.276]],
    outer,bomber?Surface.Sun:Surface.Laurel);
}

function jet(f:Form,l:Look):void {
  const {id}=l;
  const stealth=id==="stealth_bomber", orbital=id==="orbital_bomber", deep=id==="void_interceptor";
  const fighter=id==="stealth_fighter", steel=id==="supersonic_jet";
  const x=orbital?1.432:stealth?1.554:steel?.936:deep?1.122:1.179;
  const z=orbital?1.186:stealth?.917:deep?1.228:steel?1.184:1.027, y=flightLevel(l);
  const skin=steel?0x9ca3a9:orbital?0x8c7fac:deep?0x39314e:fighter?0x42474a:0x323640;
  const light=steel?0x39658c:orbital?0x8e74ff:deep?0xab73fb:fighter?0xd3dccb:0x778698;
  f.loft("z",[
    [0,y,-z*.891,.172,.088,steel?ENGINE:l.glass],
    [0,y,-z*.561,.253,.146,dye(skin,2)],
    [0,y,z*.411,.154,.121,skin],
    [0,y-.062,z*1.166,0,0,tint(l.metal,1.126)],
  ],f.close?6:4,BOTH,deep||orbital?Surface.Ceramic:Surface.Alloy);
  canopy(f,l,y+.134,z*.281,.122,.426);
  for(const s of SIDES) {
    const tip=s*x;
    const wing:Strip=[
      [[s*.093,y-.037,-z*.702],[s*.076,y+.005,z*.787],dye(skin,3),skin],
      [[tip*.533,y+.072,-z*(stealth?.661:fighter?.711:.458)],
        [tip*.533,y+.047,z*(stealth?.058:steel?.016:.112)],skin,dye(skin,2)],
      [[tip,y+.083,-z*(deep?1.133:fighter?.629:.884)],
        [tip,y+.096,-z*(orbital?.288:fighter?.322:.605)],dye(light,4),light],
    ];
    if(orbital || f.close) {
      const bend=orbital?.752:.716;
      wing.splice(2,0,[[tip*bend,y+.024,-z*(orbital?.469:fighter?.576:.827)],
        [tip*bend,y+.038,-z*(orbital?.023:.234)],dye(skin,3),skin]);
    }
    foil(f,wing,s);
    const wash=f.mark;
    if(steel) {
      enamel(f,"y",[[tip*.31,y+.074,.107],[tip*.946,y+.101,-.732],
        [tip*.431,y+.088,-.214]],0x313947);
      enamel(f,"y",[[tip*.413,y+.076,.111],[tip*.984,y+.103,-.702],
        [tip*.521,y+.087,-.137]],0xf8f2d5);
    }else if(stealth) {
      enamel(f,"y",[[tip*.123,y+.092,.363],[tip*.662,y+.081,-.474],
        [tip*.623,y+.084,-.249],[tip*.147,y+.097,.572]],light);
      if(f.close)enamel(f,"y",[[tip*.243,y+.098,.302],[tip*.823,y+.101,-.519],
        [tip*.65,y+.09,-.217]],0x667076);
    }else if(fighter) {
      enamel(f,"y",[[tip*.541,y+.079,.108],[tip,y+.115,-.332],[tip,y+.11,-.429]],light);
      if(f.close)enamel(f,"y",[[tip*.483,y+.089,-.711],[tip,y+.116,-.631],[tip*.764,y+.113,-.538]],0x899aa6);
    }else if(orbital) {
      const line:Strip=[
        [[s*.159,y+.059,-.719],[s*.205,y+.059,-.838],0xc79fff,0x474ccb],
        [[tip*.581,y+.097,-.479],[tip*.584,y+.094,-.587],0x8d99ff,0x2b36bd],
        [[tip*.997,y+.104,-.984],[tip*.987,y+.107,-1.043],0xc0bafd,0x6462ff],
      ];
      f.ribbon(s>0?line.reverse():line,false);
    }else {
      enamel(f,"y",[[tip*.266,y+.091,.421],[tip*.397,y+.108,-.011],
        [tip*.997,y+.121,-1.291],[tip*.591,y+.094,-.041]],light);
    }
    f.ornament(wash,deep||orbital?"radiance":"flex");
    if(!stealth&&!orbital) {
      const fin=f.mark;
      f.surface=steel?Surface.Check:Surface.Alloy;
      f.fabric([[s*.151,y+.028,-z*.312],[s*(fighter?.526:steel?.211:.349),y+(deep?.286:steel?.459:.347),-z*.934],
        [s*.207,y+.031,-z*.847]],steel?(s<0?0xede9db:0x464957):dye(skin,4));
      f.ornament(fin,"flex");
      f.surface=Surface.Alloy;
    }
    if(f.close&&(!stealth||orbital)) {
      f.loft("z",[[s*.274,y,-z*.939,.089,.082,steel?ENGINE:light],
        [s*.315,y,-z*.441,.146,.119,skin],[s*.164,y+.028,z*.374,0,0,GLASS]],3,2);
    }
  }
  if(deep||orbital||fighter) {
    const frame=f.mark;
    inlay(f,"y",[0,y+(fighter?.178:.232),fighter?-.491:.247],fighter?.165:.229,fighter?.271:.422,
      fighter?.31:.173,orbital?0xffc267:light,0xfef1d4,f.close?fighter?4:9:4,orbital?.031:0,orbital?.469:1);
    f.ornament(frame,deep||orbital?"radiance":"flex");
    if(deep&&f.close) {
      const star=f.mark;
      enamel(f,"y",[[0,y+.161,-.011],[-.091,y+.143,-.536],[0,y+.118,-1.061],
        [.091,y+.143,-.536]],0xca9ffe,Surface.Star);
      f.ornament(star,"radiance");
    }
  }
}

/** A dark, tapered centre, pale return blades and an optical arch at
 * the canopy seam. The separate light brackets ride the bank at the
 * outer shoulders, leaving clear air between them and the engines. */
function orbital(f:Form,l:Look,y:number):void {
  const pearl=0xe1cfac, warm=0xd49351, shell=0x5d637b, glass=0x223454, light=0x72a3fe;
  const rows:Section[]=[
    [0,y+.151,-1.018,.092,.183,light],
    [0,y+.044,-.489,.347,.321,dye(shell,3)],
    [0,y-.038,.234,.354,.267,shell],
    [0,y-.117,.988,.082,.084,warm],
  ];
  if(f.close)rows.splice(3,0,[0,y-.083,.68,.197,.191,dye(pearl,1)]);
  f.loft("z",rows,f.close?6:4,BOTH,Surface.Alloy,Surface.Rivet);
  f.loft("z",[[0,y+.133,.171,.221,.178,dye(glass,2)],
    [0,y+.115,.491,.179,.146,glass],[0,y-.057,.928,0,0,0x5384d1]],
    f.close?5:3,OPEN,Surface.Grain);
  if(f.close) {
    for(const s of SIDES) {
      f.loft("z",[[s*.096,y+.287,-.886,0,0,warm],[s*.199,y+.261,-.331,.126,.112,dye(pearl,3)],
        [s*.269,y+.069,.182,.059,.079,warm],[s*.066,y-.033,.93,0,0,pearl]],3,OPEN,Surface.Grain);
    }
    const ridge=f.mark;
    for(const i of [-1,0,1]) {
      const x=i*.101;
      enamel(f,"y",[[x-.026,y+.348,-.603],[x-.024,y+.331,.106],[x+.024,y+.331,.106],
        [x+.026,y+.369,-.487]],i===0?0xc0eaff:light);
    }
    f.ornament(ridge,"radiance");
  }
  for(const s of SIDES) {
    const x=s*.808;
    const link:Section[]=[[s*.199,y+.056,-.088,.094,.237,dye(l.shell,2)],
      [x,y+.093,-.126,.074,.149,shell]];
    if(s<0)link.reverse();
    f.loft("x",link,4,OPEN,Surface.Rib);
    const thruster:Section[]=[
      [x,y-.053,-.493,.126,.119,light],
      [x,y+.046,-.216,.211,.251,dye(shell,4)],
      [x,y+.019,.259,.157,.147,0x36364a],
    ];
    if(f.close)thruster.splice(2,0,[x,y+.042,.141,.182,.223,pearl]);
    f.loft("z",thruster,f.close?6:4,BOTH,Surface.Alloy,Surface.Rivet);
    const glow=f.mark;
    if(f.close) {
      enamel(f,"z",[[x-.067,y-.069,.266],[x+.067,y-.069,.266],
        [x+.061,y+.116,.266],[x-.061,y+.116,.266]],light,Surface.Rib);
      f.loft("y",[[x,y-.286,-.089,.094,.112,light],[x,y-.107,-.089,.16,.197,0x345fae]],4,2,Surface.Grain);
    }
    f.ornament(glow,"radiance");
    const rim=f.mark;
    const bracket:Strip=[
      [[s*.919,y+.025,.273],[s*.935,y+.021,.249],warm,warm],
      [[s*1.137,y+.021,.105],[s*1.191,y+.021,.102],light,0xc0e3ff],
      [[s*1.148,y+.021,-.231],[s*1.202,y+.021,-.236],light,0xc0e3ff],
      [[s*.954,y+.052,-.476],[s*.964,y+.055,-.49],warm,warm],
    ];
    // Both mirrored top strips face up; the tilt animation never inverts.
    if(s<0)bracket.reverse();
    f.surface=Surface.Grain;
    f.ribbon(bracket,false);
    if(f.close)f.loft("y",[[s*1.188,y+.069,-.051,0,0,warm],
      [s*1.188,y+.187,-.051,.051,.056,light],[s*1.188,y+.287,-.051,0,0,0xe3eaff]],3);
    f.ornament(rim,"flex");
    f.surface=Surface.Alloy;
  }
  const arc=f.mark;
  if(f.close)inlay(f,"z",[0,y+.114,.207],.344,.344,.281,0x4471db,0xb7e6ff,8,-.067,.567);
  else inlay(f,"z",[0,y+.114,.176],.327,.329,.26,0x4471db,0xb7e6ff,4,-.067,.567,true);
  f.ornament(arc,"radiance");
  if(f.close)arch(f,"z",[0,y+.114,.157],.344,.349,.045,warm,pearl,8,-.067,.567);
}

function gunship(f:Form,l:Look):void {
  const tilt=l.id==="stealth_gunship", y=flightLevel(l);
  if(l.id==="orbital_gunship")return orbital(f,l,y);
  const paint=tilt?0x474e59:0x716d54;
  const rows:Section[]=[
    [0,y+.16,tilt?-.791:-1.291,.073,.092,dye(l.cloth,3)],
    [0,y,-.379,.263,.236,dye(paint,3)],
    [0,y,.291,.266,.21,paint],
    [0,y-.064,.711,.126,.127,GLASS],
    [0,y-.146,.861,0,0,l.metal],
  ];
  if(!tilt && f.close) {
    rows.splice(1,0,[0,y+.112,-.998,.128,.139,0xe0c586],
      [0,y+.091,-.811,.146,.147,dye(0x444846,5)]);
  }
  f.loft("z",rows,f.close?6:4,BOTH);
  canopy(f,l,y+.118,.319,.164,.362);
  if(!tilt) {
    f.shaft([0,y+.127,-.071],[0,y+.514,-.071],.068,ENGINE,.033,ENGINE,3,OPEN);
    rotor(f,[0,y+.537,-.071],1.169);
    const tail=f.mark;
    f.fabric([[0,y+.152,-.806],[0,y+.49,-1.284],[0,y+.048,-1.338]],dye(l.shell,4));
    f.ornament(tail,"flex");
  } else {
    const crescent=f.mark;
    inlay(f,"y",[0,y+.224,-.383],.322,.435,.25,0x37bba1,0xc0fff0,f.close?7:4,.091,.409);
    f.ornament(crescent,"radiance");
    if(f.close)enamel(f,"y",[[0,y+.255,-.214],[.057,y+.237,.163],[.199,y+.149,-.139]],0xffb655);
  }
  for(const s of SIDES) {
    const x=s*(tilt?.743:.486);
    const support:Section[]=[
      [x*.074,y+.019,-.012,.077,.226,dye(paint,3)],
      [x,y+.071,-.036,.051,.157,dye(l.metal,2)],
    ];
    f.loft("x",s>0?support:support.reverse(),f.close?4:3,tilt?OPEN:s>0?1:2,Surface.Alloy);
    if(tilt) {
      f.loft("z",[[x,y-.047,-.421,.089,.133,GLASS],[x,y+.019,-.016,.161,.212,dye(paint,4)],
        [x,y+.049,.368,0,0,l.glass]],f.close?5:3,2);
      f.shaft([x,y+.139,.081],[x,y+.39,.081],.04,ENGINE,.033,ENGINE,3,OPEN);
      rotor(f,[x,y+.409,.081],.562);
      const light=f.mark;
      inlay(f,"y",[x,y+.144,.07],.141,.249,.324,l.glass,0xffffba,f.close?4:3,.516,.984);
      f.ornament(light,"radiance");
    }else{
      enamel(f,"x",[[s*.254,y+.007,.343],[s*.129,y+.039,.724],
        [s*.198,y+.124,.404],[s*.242,y+.082,.291]],0x77bbf5);
    }
    if(f.close) {
      f.shaft([s*.419,y-.029,-.134],[s*.419,y-.029,.437],.082,l.lining,.073,l.metal,4);
      if(!tilt)f.shaft([s*.157,y-.226,-.321],[s*.157,y-.226,.517],.027,ENGINE);
    }
  }
}

function satellite(f:Form,l:Look,y:number):void {
  const pearl=0xf3e7d5;
  f.loft("z",[[0,y,-.374,.107,.116,0x293d54],[0,y,-.079,.226,.221,dye(l.shell,3)],
    [0,y,.289,.144,.158,GLASS],[0,y,.374,0,0,pearl]],f.close?6:4,2,Surface.Star);
  for(const s of SIDES) {
    const blade=f.mark;
    const rows:Strip=[
      [[s*.134,y,-.176],[s*.134,y,.163],dye(l.trim,1),dye(l.trim,1)],
      [[s*.547,y+.045,-.221],[s*.562,y+.052,.191],dye(0x293d58,4),dye(0x293d58,4)],
      [[s*.869,y+.112,-.232],[s*.871,y+.045,.069],l.metal,l.trim],
    ];
    f.ribbon(s<0?rows.reverse():rows);
    f.ornament(blade,"flex");
    if(f.close)f.shaft([0,y,-.092],[s*.166,y+s*.373,-.099],.062,l.metal,0,l.glass,3,OPEN);
  }
  const halo=f.mark;
  // Three concentric rings give the orbital frame thickness. Both
  // bevels reuse its bright outer edge instead of duplicating a lining.
  f.loft("z",[
    [0,y,-.323,.558,.558,0x8e6ede],
    [0,y,-.294,.628,.628,pearl],
    [0,y,-.263,.548,.548,0x8a6bee],
  ],f.close?13:8,OPEN,Surface.Grain);
  for(const s of SIDES) {
    const x=s*.581;
    enamel(f,"z",[[x-.117,y,-.26],[x,y-.059,-.26],[x+.117,y,-.26],[x,y+.059,-.26]],l.trim);
    if(f.close)enamel(f,"z",[[-.036,y+x,-.261],[0,y+x-.076,-.261],[.036,y+x,-.261],[0,y+x+.076,-.261]],pearl);
  }
  f.ornament(halo,"halo",0,y);
}

function drone(f:Form,l:Look):void {
  const medic=l.id==="nano_medic";
  const y=flightLevel(l);
  if(l.id==="recon_satellite")return satellite(f,l,y);
  const plate=medic?0xe7eadc:l.shell, lamp=medic?0x5cf6c0:l.glass;
  const body:Section[]=[
    [0,y,-.439,0,0,l.metal],
    [0,y,-.054,.253,.199,dye(plate,2)],
    [0,y-.029,.34,.137,.109,GLASS],
  ];
  if(f.close) {
    body[0]=[0,y,-.439,.068,.071,l.metal];
    body.splice(2,0,[0,y-.018,.236,.192,.141,dye(plate,1)]);
  }
  f.loft("z",body,f.close?6:4,BOTH,Surface.Grain,Surface.Alloy);
  for(const s of SIDES) {
    const x=s*.456;
    f.shaft([s*.116,y,.038],[x,y,-.05],.071,ENGINE,.041,plate,3,OPEN);
    const fin=f.mark;
    const lens:Section[]=[
      [x,y-.117,0,0,0,lamp],
      [x,y+.034,-.05,.226,.237,dye(plate,4)],
      [x,y+.059,-.044,.138,.147,medic?lamp:GLASS],
    ];
    if(f.close)lens[0]=[x,y-.099,0,.129,.135,lamp];
    f.loft("y",lens,f.close?6:4,BOTH,Surface.Alloy,medic?Surface.Rosette:Surface.Rib);
    if(!medic&&f.close) {
      enamel(f,"y",[[x+s*.021,y+.051,.184],[x+s*.177,y+.048,.033],
        [x+s*.156,y+.046,-.158],[x+s*.093,y+.071,-.046]],0x55c5f8);
      enamel(f,"y",[[x-s*.108,y+.066,-.118],[x+s*.096,y+.064,-.119],[x,y+.05,-.252]],0xf8eb94);
    }
    f.ornament(fin,"flex");
    if(medic) {
      const arm=f.mark;
      f.shaft([s*.126,y-.062,0],[s*.301,y-.236,.117],.043,plate,.042,plate,3,OPEN);
      f.shaft([s*.301,y-.236,.117],[s*.204,y-.389,.227],.039,ENGINE,.026,lamp,3);
      f.articulate(arm,"floatCast",y-.062,0);
      const eyes=f.mark;
      const xx=s*.064;
      enamel(f,"z",[[xx-.029,y-.087,.349],[xx+.026,y-.087,.349],[xx+.031,y+.014,.349],
        [xx-.031,y+.014,.349]],lamp);
      f.ornament(eyes,"radiance");
    }
  }
  if(medic) {
    const prior=f.pose;
    f.pose=petalPose(0,-.019);
    enamel(f,"y",[[-.118,y+.195,-.143],[-.118,y+.183,.106],[.118,y+.183,.106],
      [.118,y+.195,-.143]],0x55ddb2,Surface.Rosette);
    f.pose=prior;
  }else{
    f.fabric([[0,y+.021,-.177],[0,y+.321,-.491],[0,y+.047,-.432]],dye(l.cloth,4));
    const iris=f.mark;
    inlay(f,"z",[0,y-.024,.361],.21,.213,.233,0x336dbe,lamp,f.close?10:5,0,.938);
    f.ornament(iris,"halo",0,y-.024);
    if(f.close) {
      const dots=f.mark;
      for(let i=0;i<3;i++) {
        const t=i*Math.PI*2/3, x=.113*Math.cos(t),z=.113*Math.sin(t);
        f.loft("y",[[x,y+.217,z,.042,.042,lamp],[x,y+.262,z,0,0,0xfcf1cb]],3,2);
      }
      f.ornament(dots,"orbit");
    }
  }
}

export function aircraft(f:Form,l:Look):void {
  f.pose=FLIGHT;
  f.surface=Surface.Alloy;
  if(l.model==="balloon") balloon(f,l);
  else if(l.model==="prop") airscrew(f,l);
  else if(l.model==="jet") jet(f,l);
  else if(l.model==="rotor") gunship(f,l);
  else drone(f,l);
  f.pose=REST;
}
