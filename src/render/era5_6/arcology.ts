/** Modular architecture for the last two eras. The hydroponic farm and
 * clinic change at their documented owner-age thresholds. Shared emitters
 * are part of the material and never imply a weapon or shield action. */
import {
  Masonry, S, TAU, brass, blue, dyed, ebony, iron, steel, team, violet, type Paint, type Point,
} from "../era2/masonry";
import { hangarRoof } from "../era3_4/industrialBuilders";

const ceramic:Paint=[S.Plate,0xfff2df];
const ivory:Paint=[S.Metal,0xfff5df];
const alloy:Paint=[S.Metal,0x998c79];
const carbon:Paint=[S.Plate,0x2a2c36];
const glass:Paint=[S.Metal,0x19324d];
const silver:Paint=[S.Metal,0xbbcad1];
const aqua:Paint=[S.Light,0x0ca9c0];

function hatch(m:Masonry,x:number,y:number,z:number,w:number,h:number,trim:Paint):void {
  m.block(x,y,z,w,h*.871,.24,ceramic,w*.743,.213,0,0,iron);
  m.block(x,y+h*.811,z,w*.751,h*.202,.216,team(alloy),w*.593,.188);
  m.panel(x,y,z+.127,w*.612,h*.822,ebony,w*.513,-.013);
  m.panel(x,y+h*.863,z+.117,w*.398,.034,trim);
  if(m.fine){
    m.panel(x,y,z+.136,w*.427,h*.68,glass,w*.347);
    m.panel(x,y,z+.138,.024,h*.68,trim);
  }
}

function tank(m:Masonry,x:number,z:number,r:number,h:number):void {
  const n=m.fine?7:5;
  m.lathe(x,0,z,[[r,.004],[r,h],[r*.714,h+.071]],n,alloy,ivory);
  if(m.fine){
    m.drum(x,h*.756,z,r*1.072,.052,team(iron),r*1.072,n,false);
    m.halo(x,h+.081,z,r*.427,r*.423,blue,n);
  }
}

export function greenhouse(m:Masonry,orbital:boolean):void {
  const light=orbital ? violet : blue;
  const n=m.fine?12:8;
  m.drum(0,.014,-.112,.853,.239,carbon,.787,n,false);
  m.drum(0,.237,-.112,.797,.073,team(alloy),.795,n,false);
  m.dome(0,.296,-.112,.772,.688,S.Greenhouse,n);
  m.drum(0,.941,-.112,.261,.071,iron,.182,n,light);
  m.block(0,.007,.652,.802,.394,.517,carbon);
  if(m.fine)hangarRoof(m,0,.391,.666,.857,.204,.558,steel,alloy,ivory,2);
  else m.block(0,.37,.663,.858,.179,.559,steel,.592,.554);
  m.panel(0,.022,.923,.429,.354,ebony);
  m.banner(.227,.465,.917,.203,.299);
  for(const s of [-1,1]){
    tank(m,.761*s,.442,.142,.526);
    if(m.fine)tank(m,.835*s,.128,.124,.443);
  }
  if(orbital)m.drum(0,.453,-.112,.766,.032,light,.763,n,false);
  if(m.fine){
    // Exposed meridian supports and two continuous glazing rails.
    for(let i=0;i<6;i++)m.at(0,0,-.112,i*TAU/6,()=>{
      m.panel(0,.313,.782,.027,.399,ivory,.022,-.151);
      m.panel(0,.708,.631,.022,.217,ivory,.022,-.322);
    });
    m.halo(0,.736,-.112,.612,.052,ivory,n);
    m.panel(0,.082,.929,.244,.192,S.Furnace);
  }
}

export function nanoClinic(m:Masonry,orbital:boolean):void {
  const n=m.fine?12:8;
  const light=orbital ? blue : aqua;
  m.block(0,0,0,2.679,.199,2.439,alloy,2.479,2.252);
  for(const s of [-1,1]){
    m.block(.978*s,.166,-.079,.754,.845,1.974,ceramic,.473,1.676);
    m.block(.994*s,.794,-.079,.603,.098,1.84,light);
    m.deck(.985*s,1.018,-.079,.343,1.454,S.Vent);
    if(m.fine)tank(m,1.19*s,.985,.149,.583);
  }
  m.drum(0,.137,-.04,.964,1.044,glass,.877,n,false);
  m.drum(0,.961,-.04,.954,.205,team(ceramic,.36),.993,n);
  m.drum(0,1.132,-.04,.885,.088,light,.907,n);
  m.dome(0,1.213,-.04,.843,.395,ceramic,n);
  m.drum(0,1.574,-.04,.436,.083,iron,.361,n);
  // A luminous paired bar on the top deck identifies the medical bays.
  m.deck(0,1.671,-.04,.166,.602,light);
  m.deck(0,1.673,-.04,.602,.166,light);
  hatch(m,0,.157,.967,.896,.917,light);
  m.steps(0,.004,1.053,.71,.189,.384,alloy);
  for(const s of [-1,1])m.banner(s*.677,1.083,.894,.248,.555);
  if(orbital){
    m.drum(0,1.217,-.04,.773,.061,silver,.825,n,false);
    m.halo(0,1.412,-.04,.77,.046,light,n);
  }
}


/** Successive horizontal cuts of a curved, plated spine. Immutable in the
 * owning structure's coordinate frame, so the fluting and its lights stay
 * attached even at the narrow tip. */
type Cuts = readonly (readonly [height:number, z:number, width:number, thickness:number])[];
function spine(m:Masonry,cuts:Cuts,face:Paint,side:Paint=alloy,inner:Paint=iron):void {
  const edge=(j:number,s:number,t:number):Point=>{
    const [y,z,w,d]=cuts[j]!;
    return [s*w*.5,y,z+t*d*.5];
  };
  for(let i=1;i<cuts.length;i++){
    const j=i-1;
    m.face(edge(j,-1,1),edge(j,1,1),edge(i,1,1),edge(i,-1,1),face,.51,.78);
    m.face(edge(j,1,1),edge(j,1,-1),edge(i,1,-1),edge(i,1,1),side,.486,.741);
    m.face(edge(j,1,-1),edge(j,-1,-1),edge(i,-1,-1),edge(i,1,-1),inner,.57,.889);
    m.face(edge(j,-1,-1),edge(j,-1,1),edge(i,-1,1),edge(i,-1,-1),side,.486,.741);
  }
  const k=cuts.length-1;
  m.face(edge(k,-1,1),edge(k,1,1),edge(k,1,-1),edge(k,-1,-1),face,.372,.318);
}

function barrier(m:Masonry):void {
  m.block(0,-.036,0,1,.411,.471,carbon,1,.336,0,0,false);
  m.block(0,.323,0,1,.077,.411,alloy);
  for(const angle of [0,Math.PI])m.at(0,0,0,angle,()=>{
    m.panel(0,.393,.036,1,.743,S.Shield);
    m.panel(0,1.097,.093,1,.043,blue);
  });
  m.block(0,1.119,0,1,.083,.174,steel);

  // One central upright per tile keeps diagonal joints clear.
  m.block(0,.005,0,.252,1.318,.427,ceramic,.221,.339,0,0,false);
  m.block(0,1.261,0,.232,.121,.347,alloy,.199,.286,0,0,blue);
  m.block(0,.809,0,.231,.369,.39,dyed,.231,.39,0,0,false);
  if(m.fine)for(const s of [-1,1])m.at(0,0,0,s<0?Math.PI:0,()=>{
    spine(m,[[0,.249,.239,.221],[.364,.198,.217,.194],[.618,.126,.198,.178]],ivory);
  });
}

function cyberFoundry(m:Masonry):void {
  m.block(0,.003,0,3.779,.196,3.724,steel,3.68,3.583);
  // Ceramic frames on an armored vault, with a translucent light well.
  m.block(-.248,.113,-.149,2.612,1.491,3.098,carbon,2.612,3.098,0,0,false);
  hangarRoof(m,-.248,1.589,-.149,2.785,.754,3.224,carbon,alloy,ceramic,m.fine?5:2);
  m.block(-.248,2.278,-.149,.891,.071,2.748,steel);
  m.deck(-.248,2.371,-.149,.644,2.644,blue);
  if(m.fine)for(const z of [-.921,-.172,.606]){
    m.block(-.248,2.356,z,.892,.061,.134,team(alloy,.7));
  }
  m.panel(-.248,.184,1.423,2.237,1.349,ebony);
  m.panel(-.248,.193,1.457,1.277,.617,S.Furnace);
  if(m.fine){
    m.panel(-.248,.844,1.438,1.669,.397,S.Vent);
    m.panel(-.248,1.363,1.439,1.781,.039,blue);
    m.block(.832,.155,1.644,.371,.367,.339,S.Wood,.32,.329);
  }
  m.block(-.248,1.422,1.488,2.263,.174,.192,iron);
  m.steps(-.248,0,1.436,1.67,.203,.516,alloy);
  m.banner(-.248,2.084,1.597,.538,.8);
  for(const s of [-1,1]){
    const x=-.248+1.141*s;
    m.block(x+.065*s,.141,1.434,.389,1.546,.491,ceramic,.235,.427,-.187*s,-.076);
    m.block(x,1.563,1.463,.354,.049,.458,blue);
    if(m.fine){
      for(const z of [-1.181,-.326,.463]){
        m.block(x+.29*s,.156,z,.348,1.416,.234,ceramic,.132,.21,-.155*s,0);
        m.at(x+.178*s,.89,z+.369,s*Math.PI/2,()=>m.panel(0,0,0,.473,.068,blue));
      }
    }
  }
  for(const z of [-1.31,-.69]){
    m.block(1.379,.145,z,.543,2.215,.522,team(steel,.53),.312,.373,0,0,false);
    m.block(1.379,2.215,z,.381,.157,.423,alloy,.372,.41,0,0,blue);
  }
  m.block(1.471,.137,.327,.797,.867,1.353,ceramic,.651,1.235);
  m.panel(1.47,.323,1.006,.465,.384,S.Vent);
  if(m.fine)tank(m,1.586,1.419,.203,.611);
}

function fortress(m:Masonry):void {
  const n=m.fine?12:8;
  // Angular turreted perimeter with a nested command tower.
  m.block(0,.023,0,3.742,1.067,3.676,carbon,3.188,3.15,0,0,false);
  m.block(0,1.061,0,3.368,.154,3.293,team(ceramic,.43),3.298,3.215);
  m.drum(0,1.159,-.066,1.268,.849,steel,1.069,n,false);
  m.drum(0,1.944,-.066,1.138,.113,ceramic,1.074,n);
  m.drum(0,2.027,-.066,.769,.813,glass,.41,n,false);
  m.drum(0,2.783,-.066,.503,.192,ceramic,.316,n,iron);
  if(m.fine){
    m.drum(0,2.423,-.066,.628,.049,blue,.62,n,false);
    m.drum(0,2.963,-.066,.216,.33,carbon,.142,7,blue);
    m.drum(0,1.694,-.066,1.18,.043,team(alloy),1.179,n,false);
  }
  for(let i=0;i<4;i++)m.at(0,0,0,i*TAU/4,()=>{
    m.block(1.401,.063,1.426,.679,1.563,.671,alloy,.408,.408,0,0,false);
    m.block(1.401,1.468,1.426,.571,.183,.554,team(steel),.558,.541,0,0,false);
    m.block(1.401,1.583,1.426,.513,.187,.518,ivory,.404,.423,0,0,blue);
    m.panel(0,.791,1.645,.966,.073,blue,.966,-.02);
    if(m.fine){
      m.block(1.401,1.762,1.426,.254,.107,.268,iron,.181,.184,0,0,blue);
      m.panel(1.401,.329,1.749,.117,.73,carbon,.096,-.065);
      for(const s of [-1,1])m.block(s*.987,0,1.781,.239,1.154,.289,ceramic,.173,.196,0,-.247);
    }
    m.at(0,0,-.066,Math.PI/4,()=>{
      spine(m,[[1.1,1.281,.376,.301],[2.164,.73,.246,.368],[3.333,.43,.115,.156]],ceramic);
      if(m.fine)m.panel(0,1.319,1.344,.081,.624,blue,.067,-.297);
    });
  });
  hatch(m,0,.115,1.743,1.121,.977,blue);
  for(const x of [-.747,.747])m.banner(x,1.238,1.792,.325,.774);
}

function laser(m:Masonry,tall:boolean):void {
  const n=m.fine?10:7;
  const h=tall ? 1.883 : .805;
  const radius=tall ? .374 : .656;
  m.drum(0,.012,0,.896,.428,carbon,.739,n,false);
  m.drum(0,.357,0,.766,.11,team(ivory,.41),.724,n);
  m.drum(0,.438,0,.632,h-.407,glass,radius*.89,n,false);
  m.drum(0,h-.04,0,radius,.051,blue,radius,n,false);
  m.drum(0,h+.008,0,radius,.109,steel,radius*.816,n);
  for(let i=0;i<4;i++)m.at(0,0,0,i*Math.PI/2,()=>{
    const cuts:Cuts=tall ? [[0,.821,.231,.269],[.48,.644,.211,.262],[1.118,.386,.156,.19],[h,.331,.138,.14]] :
      [[0,.831,.312,.247],[.561,.591,.236,.22]];
    spine(m,cuts,ceramic,team(alloy,.67),iron);
    if(tall && m.fine)m.panel(0,.673,.693,.071,.551,blue,.051,-.226);
    if(m.fine)m.panel(0,.119,.909,.07,.24,steel,.047,-.081);
  });
  m.banner(0,.534,.862,.27,.449);
  m.at(0,h+.102,0,-.645,()=>{
    // Single high-energy aperture or paired point-defense apertures.
    m.block(0,0,0,.491,.267,.517,alloy,.424,.387);
    m.at(0,.202,-.249,0,()=>{
      m.block(0,-.058,0,tall?.426:.685,.497,.425,ceramic,tall?.381:.623,.342);
      if(m.fine)for(const s of [-1,1])m.block((tall?.215:.334)*s,.01,0,.074,.334,.316,team(alloy));
      for(const x of tall ? [0] : [-.169,.169]){
        m.drum(x,.43,0,.122,.731,iron,.094,m.fine?8:5,violet);
        m.panel(x,.531,.113,.073,.597,blue,.054,-.011);
        if(m.fine)m.drum(x,1.055,0,.131,.119,alloy,.12,7,violet);
      }
    },1.215);
  });
  if(!tall && m.fine){
    m.block(-.507,.466,-.376,.031,.742,.036,iron);
    m.block(-.414,.461,-.482,.047,.516,.037,steel);
  }
}

function anchor(m:Masonry):void {
  const n=m.fine?14:8;
  m.drum(0,.006,0,1.423,.507,carbon,1.236,n,false);
  m.drum(0,.44,0,1.278,.128,team(ceramic,.42),1.23,n);
  m.drum(0,.514,0,.791,.821,glass,.437,n);
  m.drum(0,1.253,0,.463,.103,alloy,.454,n,violet);
  m.drum(0,1.321,0,.128,1.59,blue,.049,7);
  if(m.fine){
    for(const sign of [-1,1])m.block(.193*sign,1.294,0,.228,1.779,.186,ceramic,.066,.064,-.086*sign,0);
    m.drum(0,1.643,0,.26,.08,iron,.219,7);
  }
  for(const s of [-1,1]){
    m.at(0,0,0,s*Math.PI/2,()=>{
      spine(m,[[0,1.278,.433,.352],[.639,1.027,.399,.327],[1.01,.971,.285,.173],
        [1.634,1.249,.224,.177],[2.186,1.181,.171,.137],[2.579,.824,.112,.116],
        [2.896,.469,.048,.051]],ivory,alloy,glass);
      if(m.fine)m.panel(0,1.496,1.371,.099,.212,violet,.097,-.015);
    });
    m.at(0,0,0,s*2.493,()=>{
      spine(m,[[.124,.984,.351,.334],[1.309,.289,.201,.198],[2.621,.21,.083,.064]],alloy);
    });
  }
  m.halo(0,2.041,0,1.036,.054,blue,m.fine?22:12);
  hatch(m,0,.016,1.286,.651,.69,violet);
  m.banner(0,1.125,.83,.356,.573);
  if(m.fine)for(const a of [-.674,.674,-2.08,2.08])m.at(0,0,0,a,()=>{
    m.block(0,.009,1.279,.259,.602,.29,ceramic,.207,.211,0,-.107);
  });
}

function tether(m:Masonry):void {
  const n=m.fine?14:9;
  m.drum(0,0,0,2.445,.583,carbon,2.162,n,false);
  m.drum(0,.524,0,2.204,.184,team(ivory,.44),2.185,n);
  m.drum(0,.663,0,1.921,.133,glass,1.922,n,steel);
  m.halo(0,.807,0,1.644,.097,blue,n);
  // A very narrow bright axis, bracketed by a tapering counterweight cage.
  m.drum(0,.744,0,1.178,1.409,steel,.512,n);
  m.drum(0,1.976,0,.509,.201,alloy,.437,n);
  m.drum(0,2.137,0,.214,3.804,violet,.084,8);
  const ribs=m.fine?6:4;
  for(let i=0;i<ribs;i++)m.at(0,0,0,(i+.5)*TAU/ribs,()=>{
    spine(m,[[0,2.113,.471,.576],[.816,1.724,.455,.508],[1.022,1.214,.381,.474],
      [2.216,.559,.312,.361],[3.544,.431,.249,.224],[4.922,.278,.149,.183],
      [5.684,.246,.066,.059]],ivory,alloy,steel);
    if(m.fine){
      m.panel(0,1.201,1.357,.135,.551,glass,.115,-.341);
      m.panel(0,2.828,.724,.064,.522,blue,.053,-.081);
    }
  });
  m.drum(0,3.823,0,.728,.071,team(alloy),.735,n,false);
  m.halo(0,3.896,0,.741,.091,blue,n);
  hatch(m,0,.186,2.168,1.173,1.022,violet);
  m.steps(0,.003,2.153,.636,.212,.286,ivory);
  for(const s of [-1,1])m.banner(1.107*s,.908,1.981,.374,.703);
}

function core(m:Masonry):void {
  const n=m.fine?16:10;
  // Three concentrically stepped ramparts and two pairs of rising horns
  // leave the suspended armillary sphere clear at strategy distance.
  for(let i=0;i<3;i++){
    const r=2.792-i*.476,h=.612+i*.078,y=i===0?0:i===1?.593:1.261;
    m.drum(0,y,0,r,h,carbon,r-.25,n,false);
    m.drum(0,y+h-.146,0,r-.129,.166,team(ceramic,.21),r-.158,n,alloy);
    if(m.fine)m.drum(0,y+h-.209,0,r-.099,.048,i===2?violet:blue,r-.104,n,false);
  }
  const ribs=m.fine?8:4;
  for(let i=0;i<ribs;i++)m.at(0,0,0,(i+.5)*TAU/ribs,()=>{
    spine(m,[[.013,2.686,.453,.531],[.619,2.517,.378,.533],[1.446,2.082,.323,.356],[2.031,1.659,.291,.271]],
      ivory,team(alloy,.72),steel);
    if(m.fine)m.block(0,.112,2.653,.131,.652,.087,alloy,.1,.067,0,-.181);
  });
  m.drum(0,1.976,0,.826,.311,alloy,.624,n,violet);
  m.drum(0,2.211,0,.191,.581,violet,.094,8);
  for(const s of [-1,1]){
    m.at(0,0,0,s*Math.PI/2,()=>{
      spine(m,[[2.012,1.158,.584,.404],[2.812,1.658,.452,.321],[3.527,1.61,.374,.293],
        [4.114,1.302,.251,.219],[4.583,.872,.057,.075]],ceramic,brass,carbon);
      if(m.fine)spine(m,[[2.003,.947,.296,.291],[2.73,1.317,.198,.209],[3.241,1.249,.065,.107]],alloy,glass,violet);
    });
    m.banner(s*.999,1.767,2.509,.429,1.018);
  }
  // Outer shells and their tilted track share one draw. The pulse on the
  // inner shell uses the local sphere coordinates, without a VFX pass.
  m.at(0,3.478,0,-.221,()=>{
    const r=.91;
    m.lathe(0,0,0,[[.043,-r],[.485,-.779],[.817,-.408],[.91,0],[.817,.408],[.485,.779],[.043,r]],
      n,S.Orb,ivory);
    m.ring(0,0,0,1.14,.065,brass,n);
    if(m.fine)m.halo(0,.046,0,1.134,.041,blue,n);
    m.at(0,0,0,0,()=>m.ring(0,0,0,.942,.105,ivory,n),1.449);
  },.396,-.44);
  if(m.fine){
    m.halo(0,2.068,0,1.431,.061,violet,n);
    m.halo(0,1.332,0,2.047,.073,blue,n);
  }
  hatch(m,0,.357,2.527,.934,1.091,violet);
  m.steps(0,.022,2.531,.933,.356,.418,ivory);
  if(m.fine)for(const a of [-2.316,-.83,.83,2.316])m.at(0,0,0,a,()=>{
    m.drum(0,1.265,1.986,.144,1.549,ivory,.067,6,blue);
    m.drum(0,2.804,1.986,.088,.229,blue,.012,6);
  });
}

export const arcologyBuilders={
  energy_wall:barrier, cyber_foundry:cyberFoundry, future_fortress:fortress,
  laser_tower:(m:Masonry)=>laser(m,true),
  laser_point_defense:(m:Masonry)=>laser(m,false), shield_anchor:anchor,
  wonder_orbital_elevator:tether, wonder_singularity_core:core,
};
