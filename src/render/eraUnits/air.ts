import { MARCH_LIFT } from "./motion";
import { Surface } from "./surfaces";
import { BOTH, FLOAT, Form, OPEN, REST, SIDES, dye, tint, type Point } from "./form";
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
  f.surface=Surface.Mantle;
  const sail=0xdbbd8d;
  f.block(0,.614,0,.341,.257,.347,0x926140,1.175,BOTH);
  f.loft("y",[
    [0,.902,0,.103,.103,0x76512d],
    [0,1.403,0,.571,.56,dye(l.cloth,4)],
    [0,1.547,0,.636,.633,dye(0x9b442e,4)],
    [0,1.939,0,.664,.665,sail],
    [0,2.322,0,.391,.388,0xe7d1a8],
    [0,2.429,0,0,0,l.trim],
  ],f.close?10:6,BOTH);
  for(const s of SIDES) {
    for(const i of SIDES) f.shaft([s*.142,.662,i*.14],[s*.443,1.56,i*.429],.013,0x755136,.01,0x382921,3,OPEN);
  }
  f.fit(start,1,0,BALLOON_LIFT);
}

function canopy(f:Form,l:Look,y:number,z:number,w:number,d:number):void {
  f.loft("z",[
    [0,y,z-d,w*.804,w*.61,l.metal],
    [0,y,z,w,w*.871,GLASS],
    [0,y-w*.536,z+d,0,0,l.glass],
  ],4,BOTH);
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

function airscrew(f:Form,l:Look):void {
  const bomber=l.id==="biplane_bomber" || l.id==="dive_bomber";
  const bi=l.period===10;
  const wingspan=bomber?1.427:1.069, length=bomber?1.087:.841, y=flightLevel(l);
  const paint=bi?(bomber?0x897e5f:0xb5a071):l.shell;
  f.loft("z",[
    [0,y+.042,-length,.066,.087,dye(l.shell,3)],
    [0,y,-length*.246,.173,.162,paint],
    [0,y,length*.702,.189,.178,dye(paint,2)],
    [0,y,length*.834,.122,.124,ENGINE],
  ],f.close?6:4,BOTH);
  canopy(f,l,y+.131,.105,.117,.344);
  for(const s of SIDES) {
    const tip=wingspan*s;
    for(let i=0;i<(bi?2:1);i++) {
      const h=y-.074+i*.393;
      f.loft("x",[
        [Math.min(0,tip),h,s<0?.2:.281,s<0?.028:.051,s<0?.16:.302,s<0?dye(paint,4):paint],
        [Math.max(0,tip),h,s<0?.281:.2,s<0?.051:.028,s<0?.302:.16,s<0?paint:dye(paint,4)],
      ],4,BOTH);
      // Keep both outer stripes above the wing surface at battle zoom.
      // They identify the owner even when the ring is hidden by a tree.
      if(f.close || !bi || i===1) {
        f.panel([[tip*.68,h+.043,.054],[tip*.676,h+.043,.409],
          [tip*.89,h+.037,.364],[tip*.886,h+.037,.067]],dye(l.cloth,5),s<0);
      }
    }
    if(bi) f.shaft([tip*.729,y-.083,.206],[tip*.729,y+.312,.163],.019,ENGINE);
    f.fabric([[0,y,-length],[s*.496,y+.033,-length*.963],[0,y,-length*.53]],dye(paint,3));
    if(bomber && bi && f.close) {
      f.shaft([s*.568,y-.187,-.131],[s*.568,y-.199,.497],.087,ENGINE,.062,l.shell,5);
      f.shaft([s*.917,y-.096,.281],[s*1.057,y+.335,.257],.02,ENGINE);
    }
    if(bomber && !bi) {
      f.shaft([s*.482,y,.06],[s*.482,y,.591],.128,paint,.109,ENGINE,5);
      rotor(f,[s*.482,y,.614],.341,true);
    }
  }
  if(!bomber || bi) rotor(f,[0,y,length*.869],.391,true);
  f.fabric([[0,y,-length],[0,y+.396,-length],[0,y+.021,-length*.53]],dye(l.cloth,4));
}

function jet(f:Form,l:Look):void {
  const id=l.id, stealth=id==="stealth_bomber", orbital=id==="orbital_bomber", bomber=orbital || stealth;
  const x=bomber?1.311:id==="supersonic_jet"?.921:1.064;
  const z=bomber?1.176:1.034, y=flightLevel(l);
  const shell=l.period===12 ? 0x9a9d9c : l.shell;
  f.loft("z",[
    [0,y,-z*.885,.181,.106,l.period>=13?l.glass:ENGINE],
    [0,y,-z*.592,.268,.151,dye(shell,2)],
    [0,y,z*.446,.171,.125,shell],
    [0,y-.074,z*1.221,0,0,tint(l.metal,1.24)],
  ],f.close?6:4,BOTH);
  canopy(f,l,y+.11,z*.284,.128,.419);
  for(const s of SIDES) {
    const wing:Point[]=[
      [s*.078,y-.028,z*.721],[s*x,y+.021,-z*.612],
      [s*x*.949,y+.018,-z*.87],[s*.247,y-.013,-z*.489],[s*.074,y-.024,-z*.537],
    ];
    f.fabric(wing,shell);
    f.fabric([[s*.65*x,y+.02,-z*.169],[s*x,y+.026,-z*.604],
      [s*x*.943,y+.027,-z*.869],[s*x*.628,y+.021,-z*.704]],dye(l.cloth,4));
    if(!stealth) {
      f.fabric([[s*.15,y+.017,-z*.312],[s*.359,y+.422,-z*.916],[s*.172,y+.034,-z*.769]],dye(l.metal,3));
    }
    if(f.close || orbital) {
      f.loft("z",[
        [s*.281,y,-z*.928,.093,.079,l.period>=13?l.glass:ENGINE],
        [s*.312,y,-z*.419,.131,.125,shell],
        [s*.206,y,z*.349,0,0,GLASS],
      ],4,BOTH);
    }
    if(f.close && l.period>13) f.shaft([s*.224,y+.026,z*.53],[s*.691,y+.048,-z*.291],.016,l.glass,.021,dye(l.cloth,4),3,OPEN);
  }
}

function gunship(f:Form,l:Look):void {
  const tilt=l.id==="stealth_gunship", orbital=l.id==="orbital_gunship", modern=tilt||orbital;
  const y=flightLevel(l);
  f.loft("z",[
    [0,y+.126,modern?-.621:-1.272,.081,.104,dye(l.cloth,3)],
    [0,y,-.392,.261,.222,dye(l.shell,3)],
    [0,y,.347,.258,.231,l.shell],
    [0,y-.047,.694,.154,.136,GLASS],
    [0,y-.155,.778,.095,.043,l.metal],
  ],f.close?6:4,BOTH);
  f.block(0,y+.276,-.113,.334,.18,.631,tint(l.shell,.789),.679,BOTH);
  if(!modern) {
    f.shaft([0,y+.224,-.071],[0,y+.544,-.071],.051,ENGINE);
    rotor(f,[0,y+.549,-.071],1.179);
    f.fabric([[0,y+.151,-.819],[0,y+.496,-1.304],[0,y+.049,-1.311]],dye(l.shell,4));
  }
  for(const s of SIDES) {
    const offset=modern?.734:.481;
    f.block(s*offset*.5,y+.071,.051,offset,.061,.274,dye(l.shell,3),1,BOTH);
    if(modern) {
      f.block(s*offset,y+.05,.054,.213,.293,.552,l.metal,.891,BOTH);
      if(tilt) {
        f.shaft([s*offset,y+.172,.081],[s*offset,y+.429,.081],.04,ENGINE);
        rotor(f,[s*offset,y+.429,.081],.561);
      } else f.block(s*offset,y-.164,.054,.156,.166,.233,l.glass,.718,BOTH);
    }
    if(f.close) {
      f.shaft([s*.419,y-.009,-.108],[s*.419,y-.009,.409],.079,l.lining,.062,l.metal,5);
      f.shaft([s*.152,y-.226,-.313],[s*.152,y-.226,.512],.028,ENGINE);
    }
  }
}

function drone(f:Form,l:Look):void {
  const medic=l.id==="nano_medic", sat=l.id==="recon_satellite";
  const y=flightLevel(l);
  f.loft("z",[
    [0,y,-.449,.116,.089,l.metal],
    [0,y,-.043,.224,.154,dye(l.shell,3)],
    [0,y-.046,.254,.128,.116,GLASS],
    [0,y-.048,.312,.067,.06,l.glass],
  ],f.close?6:4,BOTH);
  for(const s of SIDES) {
    const x=s*.487;
    if(sat) {
      f.block(x,y,0,.591,.048,.358,dye(0x293d58,4),1,BOTH);
      if(f.close) {
        for(const i of [-1,0,1]) f.block(x+i*.193,y+.029,0,.019,.014,.383,l.trim);
      }
      f.shaft([0,y,-.092],[s*.182,y+s*.317,-.112],.033,l.metal);
      f.shaft([s*.182,y+s*.298,-.112],[s*.194,y+s*.363,-.112],.069,GLASS,.149,l.metal,f.close?6:4);
    } else {
      f.block(s*.28,y,0,.305,.073,.104,dye(ENGINE,1));
      f.loft("y",[
        [x,y-.094,0,.183,.206,l.glass],
        [x,y+.026,0,.199,.217,dye(l.shell,4)],
        [x,y+.049,0,.151,.168,GLASS],
      ],f.close?7:4,BOTH);
      if(medic) {
        const arm=f.mark;f.shaft([s*.126,y-.062,0],[s*.3,y-.236,.117],.046,l.shell);
        f.shaft([s*.3,y-.236,.117],[s*.2,y-.383,.226],.036,ENGINE,.016,l.glass);f.articulate(arm,"floatCast",y-.062,0);
      }
    }
  }
  if(!medic && !sat) f.fabric([[0,y+.029,-.219],[0,y+.346,-.546],[0,y+.063,-.443]],dye(l.cloth,4));
}

export function aircraft(f:Form,l:Look):void {
  f.pose=[FLOAT[0],FLOAT[1],-.06];
  f.surface=Surface.Alloy;
  if(l.model==="balloon") balloon(f,l);
  else if(l.model==="prop") airscrew(f,l);
  else if(l.model==="jet") jet(f,l);
  else if(l.model==="rotor") gunship(f,l);
  else drone(f,l);
  f.pose=REST;
}
