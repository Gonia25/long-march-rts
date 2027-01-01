/** Modular architecture for the last two eras. The hydroponic farm and
 * clinic change at their documented owner-age thresholds. Shared emitters
 * are part of the material and never imply a weapon or shield action. */
import {
  Masonry, Motion, S, TAU, blue, dyed, ebony, iron, steel, team, violet, type Paint, type Point,
} from "../era2/masonry";
import { periods, sides } from "../era2/periods";

const ceramic:Paint=[S.Plate,0xfff2df];
const ivory:Paint=[S.Metal,0xfff5df];
const alloy:Paint=[S.Metal,0x998c79];
const carbon:Paint=[S.Plate,0x2a2c36];
const glass:Paint=[S.Metal,0x19324d];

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

export function greenhouse(m:Masonry,orbital:boolean):void {
  const light:Paint=orbital?[S.Current,0xab66ff]:[S.Current,0x68e88d];
  const n=m.fine?12:8;
  const bed:Paint=[S.Weave,0x7acc3d];
  m.drum(0,.014,-.112,.882,.246,team(carbon,.28),.797,n,false);
  m.dome(0,.246,-.112,.797,.762,S.Greenhouse,n);
  m.halo(0,orbital?.621:.484,-.112,orbital?.69:.761,.073,light,n);
  // A small crop monitor is integral to the kit. It never leaves this
  // dome, gathers food, or impersonates a civilian.
  m.move(Motion.Hover,()=>{
    m.block(0,1.083,-.112,.161,.132,.179,carbon,.342,.223,0,0,light);
    if(m.fine)for(const s of sides)m.block(s*.19,1.134,-.112,.148,.061,.161,ceramic,.113,.123);
  });
  m.block(0,.007,.652,.698,.439,.521,ceramic,.475,.444,0,0,team(alloy));
  m.panel(0,.022,.923,.396,.346,ebony,.316,-.023);
  m.drape(.254,.494,.89,.16,.29);
  for(const s of sides){
    const x=s*.651;
    m.block(x,.013,.539,.429,.227,.645,carbon,.44,.667,0,0,bed);
    if(m.fine){
      m.deck(x,.246,.537,.052,.615,light);
      for(const z of [.363,.514,.665])m.deck(x,.247,z,.402,.022,ivory);
    }
  }
  if(m.fine){
    // Curved envelope ribs and hydroponic circulation.
    for(let i=0;i<6;i++)m.at(0,0,-.112,i*TAU/6,()=>{
      m.panel(0,.252,.812,.043,.402,ivory,.036,-.129);
      m.panel(0,.649,.683,.036,.272,ivory,.032,-.288);
      m.panel(0,.917,.395,.032,.106,ivory,.023,-.356);
    });
    m.panel(0,.082,.929,.233,.173,light);
  }
  if(orbital){
    for(const s of sides)m.block(.769*s,.086,-.071,.214,.657,.337,ceramic,.12,.246,-s*.197,-.024,light);
  }
}

export function nanoClinic(m:Masonry,orbital:boolean):void {
  const n=m.fine?10:7;
  const light:Paint=orbital?[S.Current,0x6399ff]:[S.Current,0x17edbd];
  m.block(0,.014,0,2.831,.181,2.688,alloy,2.628,2.416,0,0,carbon);
  // Four glazed treatment pods flanking the diagnostic rotunda.
  for(const s of sides){
    m.block(s*1.022,.162,-.115,.708,.769,2.132,ceramic,.486,1.704);
    m.deck(s*1.022,.944,-.11,.389,1.51,S.CapsuleGlass);
    m.panel(s*1.022,.382,.906,.354,.414,light,.303,-.109);
    if(m.fine){
      m.deck(s*1.022,.95,-.11,.499,.124,alloy);
      m.deck(s*1.022,.957,-.11,.047,1.447,light);
      m.block(s*1.167,.188,1.132,.318,.437,.323,carbon,.214,.214,0,0,light);
    }
  }
  m.drum(0,.184,-.146,.899,1.031,S.CapsuleGlass,.762,n,false);
  m.drum(0,1.108,-.146,.862,.22,team(ceramic,.29),.825,n);
  m.dome(0,1.291,-.146,.691,.245,ceramic,n);
  m.deck(0,1.55,-.146,.241,.947,light);
  m.deck(0,1.552,-.146,.947,.241,light);
  m.block(0,.152,.854,1.173,.833,.467,ceramic,.837,.326);
  m.panel(0,.197,1.102,.634,.63,ebony,.532,-.046);
  m.panel(0,.844,1.034,.643,.057,light);
  m.drape(-.483,.94,1.093,.218,.476);
  if(m.fine)m.steps(0,.006,1.069,.831,.193,.362,alloy);
  if(orbital)m.move(Motion.Orbit,()=>{
    m.halo(0,1.467,0,.974,.074,light,n);
    for(const s of sides)m.deck(s*.974,1.481,0,.169,.138,ivory);
  });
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

export function barrier(m:Masonry,age=13):void {
  const p=periods[age]!;
  // Keep the shared height at both ends, including diagonal joins.
  // The travelling seam and prismatic light well live on the frame.
  m.block(0,-.036,0,1,.436,.471,carbon,1,.411,0,0,p.frame);
  for(const angle of [0,Math.PI])m.at(0,0,0,angle,()=>{
    m.panel(0,.393,.036,1,.743,S.Shield);
    m.panel(0,1.073,.093,1,.076,p.accent);
    m.panel(0,.823,.203,.151,.338,[S.Cycler,0xffb862],.062);
  });
  m.block(0,1.119,0,1,.083,.174,p.roof);

  // One central upright per tile keeps diagonal joints clear.
  m.block(0,.005,0,.271,1.318,.427,p.wall,.164,.339,0,0,false);
  m.block(0,1.261,0,.314,.215+.067*(age-13),.427,p.frame,age%2?.091:.198,.201,0,0,p.accent);
  m.block(0,.809,0,.289,.369,.39,dyed,.221,.39,0,0,p.frame);
  if(m.fine)for(const s of [-1,1])m.at(0,0,0,s<0?Math.PI:0,()=>{
    spine(m,[[0,.249,.239,.221],[.364,.198,.217,.194],[.618,.126,.198,.178]],ivory);
  });
}

/** A suspended, unfinished mechanical effigy between two open cradle
 * arches. The back glass is opaque, avoiding a transparency pass. */
export function cyberFoundry(m:Masonry,age=14):void {
  const p=periods[age]!,n=m.fine?14:8;
  const reach=age>=16?1.718:1.591;
  const y=2.497+.136*(age-14);
  m.block(0,.003,0,3.813,.23,3.822,p.wall,3.581,3.56,0,0,carbon);
  m.drum(0,.204,0,1.277,.227,S.Cycler,1.156,n,alloy);
  m.halo(0,.44,0,.857,.124,p.accent,n);
  m.block(0,.193,-1.185,2.261,2.116,1.114,p.roof,1.789,.688);
  m.panel(0,.415,-.616,1.898,1.69,S.CapsuleGlass,1.521,-.184);
  for(const s of sides){
    m.at(0,0,0,s*Math.PI/2,()=>{
      spine(m,[[.217,1.472,.876,.709],[1.046,reach,.698,.514],[y,1.161,.487,.383],
        [y+.564,.391,.316,.213]],p.roof,p.frame,p.wall);
      if(m.fine)m.panel(0,1.043,reach+.276,.151,y-1.026,p.accent,.093,1.081-reach);
    });
    m.block(1.383*s,.211,1.054,.767,.928,1.091,p.wall,.61,.931,0,-.036,p.roof);
    m.drape(1.387*s,1.091,1.612,.352,.685);
    if(m.fine){
      m.bar([1.376*s,1.096,1.059],[1.226*s,1.754,.82],.132,p.frame);
      m.bar([1.226*s,1.754,.82],[.853*s,1.477,.5],.115,p.roof);
      m.block(.846*s,1.368,.476,.154,.207,.131,iron,.12,.163,0,0,p.accent);
    }
  }
  m.move(Motion.Reverse,()=>{
    m.block(0,1.291,0,.552,.652,.471,p.roof,.885,.693);
    m.block(0,1.947,0,.427,.373,.441,p.frame,.286,.337);
    m.panel(0,2.071,.215,.381,.097,p.accent,.332,-.016);
    for(const s of sides){
      m.block(s*.546,1.551,0,.356,.418,.631,p.frame,.279,.489,0,0,p.roof);
      m.block(s*.218,.773,0,.226,.569,.302,p.wall,.243,.339,-s*.054,0);
      if(m.fine){
        m.block(s*.561,1.115,0,.205,.44,.321,alloy,.181,.274);
        m.panel(s*.541,1.692,.319,.241,.117,p.accent,.197,-.022);
      }
    }
  });
  if(m.fine || age>=16)m.move(Motion.Orbit,()=>{
    m.at(0,1.331,0,0,()=>m.halo(0,0,0,1.042,.05,p.accent,n),.288);
  });
  m.deck(0,.243,1.46,1.383,.231,age<16?S.Chevron:p.accent);
}

export function fortress(m:Masonry,age=14):void {
  const p=periods[age]!,n=m.fine?12:7;
  // A compressed angular perimeter rises to an open, unsupported crown.
  m.block(0,.023,0,3.742,1.067,3.676,p.wall,3.188,3.15,0,0,false);
  m.block(0,1.061,0,3.368,.154,3.293,team(ceramic,.43),3.298,3.215);
  m.drum(0,1.159,0,1.268,.867,age>15?S.Tier:S.Cycler,1.113,n,p.roof);
  m.drum(0,2.017,0,.837,.858,S.CapsuleGlass,.392,n,p.accent);
  const height=2.691+.127*(age-14);
  for(let i=0;i<4;i++)m.at(0,0,0,i*TAU/4,()=>{
    m.block(1.401,.061,1.427,.728,1.633,.69,p.frame,.461,.46,0,0,p.accent);
    m.panel(0,.791,1.656,.996,.082,p.accent,.934,-.023);
    if(m.fine){
      m.block(1.401,1.653,1.427,.497,.176,.51,p.roof,.379,.389,0,0,p.accent);
      m.panel(1.401,.327,1.767,.117,.923,carbon,.096,-.071);
    }
    m.at(0,0,0,Math.PI/4,()=>{
      spine(m,[[1.136,1.303,.449,.334],[2.143,.884,.252,.317],[height,.513,.097,.126]],p.roof);
      if(m.fine)m.panel(0,1.335,1.412,.074,.681,p.accent,.069,-.287);
    });
  });
  m.move(Motion.Orbit,()=>{
    m.halo(0,3.192,0,.799,.135,p.accent,n);
    for(let i=0;i<4;i++)m.at(0,3.162,0,i*TAU/4,()=>{
      m.block(0,0,.796,.427,.418,.163,p.frame,.079,.086,0,age>=17?.218:.077,p.accent);
    });
  });
  hatch(m,0,.115,1.743,1.121,.977,p.accent);
  for(const x of [-.747,.747])m.drape(x,1.238,1.792,.325,.774);
}

export function laser(m:Masonry,tall:boolean,age=15):void {
  const p=periods[age]!;
  const n=m.fine?10:6;
  const h=tall ? 1.883 : .805;
  const radius=tall ? .374 : .656;
  m.drum(0,.012,0,.896,.428,team(carbon,.37),.739,n,iron);
  m.drum(0,.428,0,.632,h-.405,tall?[S.Wisp,age===15?0xb242f7:age===16?0x5bcaff:age===17?0x42ff9c:0xed54ff]:p.pane,radius,n,p.frame);
  if(m.fine)m.drum(0,h-.065,0,radius+.039,.094,alloy,radius+.037,n,false);
  for(let i=0;i<4;i++)m.at(0,0,0,i*Math.PI/2,()=>{
    m.block(0,.014,.813,.284,h-.057,.248,age===15?ceramic:p.roof,.112,.104,0,radius-.813,p.frame);
    if(m.fine)m.panel(0,.119,.914,.07,.217,steel,.047,tall?-.071:-.052);
    if(age>15){
      // Swept shell leaves around the fixed geometric ornament.
      const rise=(tall?.58:.227)*(age-15);
      m.block(0,.236,.85,.247,rise,.192,p.frame,.043,.047,.142,.037,p.accent);
      m.face([-.051,.242,.953],[.051,.242,.953],[.149,.24+rise*.873,.921],[.104,.24+rise*.873,.921],p.accent);
    }
  });
  m.drape(0,.534,.859,.27,.449);
  if(!tall)m.move(Motion.Orbit,()=>{
    m.halo(0,1.273,0,.817,.032,p.accent,n);
    for(let i=0;i<8;i++){
      const a=i*TAU/8;
      m.deck(Math.sin(a)*.817,1.285,Math.cos(a)*.817,.126,.118,[S.Lamp,0xffddb4]);
    }
  });
  m.at(0,h+.029,0,-.645,()=>{
    m.block(0,0,0,.491,.267,.517,alloy,.424,.387);
    m.at(0,.202,-.249,0,()=>{
      m.block(0,-.058,0,tall?.426:.685,.497,.425,ceramic,tall?.381:.623,.342);
      if(m.fine)for(const s of sides)m.panel((tall?.172:.283)*s,.032,.214,.068,.302,team(alloy),.061,-.023);
      for(const x of tall ? [0] : [-.169,.169]){
        m.drum(x,.43,0,.122,.731,iron,.094,m.fine?7:5,violet);
        m.panel(x,.531,.114,.073,.597,blue,.054,-.011);
        if(m.fine)m.drum(x,1.055,0,.131,.119,alloy,.12,7,violet);
      }
    },1.215);
  });
}

export function anchor(m:Masonry,age=16):void {
  const p=periods[age]!,n=m.fine?14:8;
  m.drum(0,.006,0,1.423,.51,team(carbon,.27),1.236,n,p.roof);
  m.drum(0,.498,0,.791,.838,p.pane,.437,n,p.accent);
  m.drum(0,1.331,0,.209,1.738+.239*(age-16),[S.Wisp,age===16?0x65e5ff:age===17?0x40ff93:0xff5ed5],.052,n);
  for(const s of sides){
    m.at(0,0,0,s*Math.PI/2,()=>{
      spine(m,[[0,1.278,.433,.352],[.639,1.027,.399,.327],[1.634,1.249,.224,.177],
        [2.484,.945,.171,.137],[3.079,.423,.048,.051]],p.roof,p.frame,glass);
      if(m.fine)m.panel(0,1.486,1.364,.099,.228,p.accent,.097,-.015);
    });
    m.move(s===1?Motion.Orbit:Motion.Reverse,()=>{
      m.at(0,1.903+.34*s,0,0,()=>{
        m.halo(0,0,0,1.014,.078,p.accent,n);
        m.deck(0,.01,1.008,.141,.231,p.frame);
      },(.42+.103*(age-16))*s);
    });
  }
  hatch(m,0,.016,1.286,.651,.69,p.accent);
  m.drape(0,1.125,.83,.356,.573);
  if(m.fine)for(const a of [-.674,.674,-2.08,2.08])m.at(0,0,0,a,()=>{
    m.block(0,.009,1.279,.259,.602,.29,ceramic,.173,.173,0,-.107,p.accent);
  });
}

const gilt:Paint=[S.Metal,0xffbe64];
const oxblood:Paint=[S.Metal,0x704638];
const lunar:Paint=[S.Current,0x80eaff];
const plasma:Paint=[S.Current,0x7221f6];
const onyx:Paint=[S.Plate,0x262337];
const alabaster:Paint=[S.Metal,0xfff3db];

/** The terminal and core share a stepped, ribbed concourse. Broad lit
 * galleries and suspended accents are cut from the same material sheet. */
function concourse(m:Masonry,r:number,y:number,h:number,n:number,stellar:boolean):void {
  m.drum(0,y,0,r,h,stellar?S.Tier:S.Cycler,r-.113,n,carbon);
  if(m.fine){
    m.halo(0,y+h+.009,0,r-.206,.038,gilt,n);
  }
}

function terminalDoor(m:Masonry,z:number,w:number,light:Paint):void {
  m.block(0,.15,z-.012,w,.88,.374,onyx,w*.83,.314,0,-.034,alloy);
  m.panel(0,.16,z+.192,w*.671,.657,light,w*.47,-.049);
  m.panel(0,.17,z+.204,w*.494,.546,glass,w*.344,-.048);
  m.panel(0,.18,z+.215,.041,.533,light,.039,-.049);
  for(const s of [-1,1]){
    m.bar([s*w*.458,.116,z+.16],[s*w*.351,1.047,z+.098],.098,gilt);
    if(m.fine)m.bar([s*w*.374,.067,z+.302],[s*w*.374,.167,z+.189],.047,gilt);
  }
  m.block(0,1.014,z-.021,w*.824,.311,.295,alabaster,.081,.181,0,-.116);
  m.steps(0,.009,z+.182,w*.67,.175,.144,alloy);
}

function tether(m:Masonry):void {
  const n=m.fine?18:12;
  concourse(m,2.369,0,.679,n,false);
  m.halo(0,.694,0,1.853,.11,lunar,n);
  m.lathe(0,.677,0,[[1.472,0],[1.226,.398],[.643,.81],[.392,1.34]],n,glass,iron);
  if(m.fine){
    m.drum(0,.864,0,1.424,.167,alloy,1.347,n,false);
    m.drum(0,1.028,0,1.334,.066,lunar,1.29,n,false);
    m.halo(0,.701,0,1.591,.037,gilt,n);
  }
  m.drum(0,1.896,0,.532,.194,gilt,.464,n,lunar);
  // Four great recurved bridge pylons. Leave clear vertical windows
  // between them for the moving capsule line.
  for(let i=0;i<4;i++)m.at(0,0,0,TAU*i/4,()=>{
    const ribs:Cuts=m.fine?
      [[0,2.102,.749,.609],[.75,1.926,.583,.532],[1.1,1.334,.418,.398],
       [1.961,.767,.344,.291],[3.144,.495,.229,.226],[5.081,.405,.206,.161],
       [5.934,.461,.223,.171],[6.68,.176,.039,.036]]:
      [[0,2.102,.749,.609],[.79,1.876,.541,.515],[1.961,.767,.344,.291],
       [3.272,.461,.219,.225],[5.85,.428,.21,.162],[6.68,.176,.039,.036]];
    spine(m,ribs,alabaster,gilt,steel);
    if(m.fine){
      for(let j=1;j<ribs.length;j++){
        const [y,z,w,d]=ribs[j-1]!,[Y,Z,W,D]=ribs[j]!;
        m.panel(0,y,z+d*.5+.011,w*.364,Y-y,j<3?oxblood:j===7?gilt:lunar,W*.364,Z-z+(D-d)*.5);
      }
    }
  });
  // Moving insignia on the guide loop make its rotation readable even
  // when it is projected as a narrow ellipse from the player's camera.
  m.move(Motion.Orbit,()=>{
    m.halo(0,3.55,0,1.302,.069,lunar,n);
    if(m.fine)m.halo(0,3.56,0,1.406,.031,gilt,n);
    for(let i=0;i<4;i++)m.at(0,3.555,0,i*Math.PI/2,()=>{
      m.block(0,-.073,1.312,.188,.18,.38,gilt,.066,.094,0,.047,lunar);
    });
  });
  m.drum(0,2.056,0,.173,4.597,lunar,.095,6,false);
  m.drum(0,6.651,0,.087,1.618,lunar,.009,5);
  for(const phase of [0,2]){
    m.move(Motion.Capsule,()=>{
      // The two local origins encode a half-cycle offset.
      m.lathe(.179,phase,.179,[[.067,-.18],[.126,-.094],[.123,.096],[.061,.177]],m.fine?7:4,gilt,lunar);
      if(m.fine)m.drum(.179,phase-.043,.179,.13,.116,lunar,.13,7,false);
    });
  }
  terminalDoor(m,2.164,1.058,lunar);
  for(const s of [-1,1]){
    m.banner(s*.972,1.017,2.181,.371,.782);
    m.block(s*.968,.068,2.107,.436,.964,.179,steel,.368,.172);
  }
}

/** Curled, tapered vanes, each sampled as a solid sweep. The bright
 * outer face and bronze cut edge stay on the same orbit as the shell. */
function crescent(m:Masonry,upper:boolean,start:number):void {
  const n=m.fine?10:6;
  function cut(i:number){
    const t=i/n,s=Math.sin(t*Math.PI);
    const theta=start+t*2.557;
    const r=upper?.587+1.068*s+.347*t:1.168+.57*s-.064*t;
    const y=upper?4.897-1.337*t:2.315+1.068*t;
    const half=.018+.242*s,h=.013+.128*s;
    const vertex=(dr:number,dy:number):Point=>[(r+dr)*Math.sin(theta),y+dy,(r+dr)*Math.cos(theta)];
    return [vertex(half,-h),vertex(half,h),vertex(-half,h*.56),vertex(-half,-h),
      vertex(half*.78,h+.007),vertex(half*.58,h+.007)] as const;
  }
  let a=cut(0);
  for(let i=1;i<=n;i++){
    const b=cut(i);
    m.face(a[0],b[0],b[1],a[1],plasma,1/n,1,(i-1)/n);
    m.face(a[1],b[1],b[2],a[2],upper?alabaster:ceramic,.25,.71);
    m.face(a[2],b[2],b[3],a[3],gilt,.25,.68);
    m.face(a[3],b[3],b[0],a[0],onyx,.25,.66);
    if(m.fine)m.face(a[4],b[4],b[5],a[5],oxblood);
    a=b;
  }
}

function core(m:Masonry):void {
  const n=m.fine?20:12;
  concourse(m,2.807,0,.776,n,true);
  concourse(m,2.278,.774,.612,n,true);
  m.drum(0,1.368,0,1.864,.288,onyx,1.709,n,steel);
  m.halo(0,1.67,0,1.519,.096,gilt,n);
  m.halo(0,1.676,0,1.315,.096,plasma,n);
  const ribs=m.fine?10:6;
  for(let i=0;i<ribs;i++)m.at(0,0,0,(i+.5)*TAU/ribs,()=>{
    spine(m,[[.015,2.687,.367,.473],[.813,2.492,.309,.438],[1.43,2.127,.245,.37],
      [1.992,1.866,.067,.088]],ivory,gilt,carbon);
    if(m.fine){
      m.panel(0,.081,2.921,.175,.732,oxblood,.102,-.201);
      m.panel(0,.794,2.716,.099,.654,plasma,.067,-.386);
      m.at(0,1.681,.898,0,()=>m.deck(0,0,0,.064,.632,gilt));
    }
  });
  m.drum(0,1.665,0,.697,.234,oxblood,.536,n,plasma);
  m.drum(0,1.891,0,.112,.944,plasma,.058,7);
  m.move(Motion.Orbit,()=>{for(const a of [0,Math.PI])crescent(m,true,a);});
  m.move(Motion.Reverse,()=>{for(const a of [1.344,1.344+Math.PI])crescent(m,false,a);});
  m.lathe(0,3.48,0,[[.047,-.793],[.49,-.651],[.727,-.332],[.806,0],[.727,.332],[.49,.651],[.047,.793]],
    m.fine?16:10,S.Nucleus,S.Nucleus);
  m.move(Motion.Reverse,()=>m.at(0,3.48,0,.427,()=>{
    m.halo(0,0,0,1.198,.036,[S.Current,0xe39cfe],m.fine?28:14);
    if(m.fine)m.halo(0,.037,0,1.259,.018,plasma,28);
  },.48));
  terminalDoor(m,2.649,1.103,plasma);
  for(const s of [-1,1]){
    m.banner(s*.858,1.372,2.672,.435,1.031);
    m.block(s*.855,.15,2.561,.468,1.263,.148,onyx,.441,.136,0,-.018,gilt);
  }
}

export const arcologyBuilders={
  energy_wall:barrier, cyber_foundry:cyberFoundry, future_fortress:fortress,
  laser_tower:(m:Masonry)=>laser(m,true),
  laser_point_defense:(m:Masonry)=>laser(m,false), shield_anchor:anchor,
  wonder_orbital_elevator:tether, wonder_singularity_core:core,
};
