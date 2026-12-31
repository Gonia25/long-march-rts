/**
 * One continuing seat of government. These are render keys for existing
 * buildings, never extra definitions, upgrades, footprints or commands.
 * +Z is the public entrance. All the ornament is in the same indexed draw.
 */
import type { MeshKit } from "../meshes";
import type { ArchitectureSetId } from "../types";
import { entry } from "./civicBuilders";
import {
  Masonry, S, TAU, brass, blue, ebony, iron, oak, steel, team, violet,
  type Paint, type Point,
} from "./masonry";

const bone:Paint=[S.Concrete,0xffefd4];
const white:Paint=[S.Metal,0xfff3e0];
const shell:Paint=[S.Plate,0xf0efee];
const lintel:Paint=[S.Ashlar,0xffefcc];
const brick:Paint=[S.Ashlar,0xbf6545];
const basalt:Paint=[S.Fieldstone,0x746962];
const slate:Paint=[S.Shingles,0x3a4959];
const jade:Paint=[S.Dome,0x49968b];
const gunmetal:Paint=[S.Plate,0x353c4b];
const glass:Paint=[S.Metal,0x264e65];
const aqua:Paint=[S.Light,0x31cfc0];
const gold:Paint=[S.Metal,0xffc969];
const warm:Paint=[S.Furnace,0xcf9865];
const bedroom:Paint=[S.Furnace,0x805b4f];
const soil:Paint=[S.Wood,0x77503b];
const grain:Paint=[S.Thatch,0xffcb62];
const leaf:Paint=[S.Thatch,0x88b55a];
const signs=[-1,1] as const;

export function capitalVisualKey(id:string,ownerAge?:number):string|undefined {
  if(ownerAge===undefined || !Number.isInteger(ownerAge) || ownerAge<4 || ownerAge>18)return;
  if(id==="farm_plot" && ownerAge>=9 && ownerAge<=12)return "farm_plot::mechanized";
  if(id==="home_base" || id==="dwelling")return id+"::capital::"+Math.ceil(ownerAge/3);
}

export function buildCapital(id:string,ownerAge:number,architecture:ArchitectureSetId):MeshKit {
  const key=capitalVisualKey(id,ownerAge);
  if(!key)throw new Error("No later civic kit for "+id+" at age "+ownerAge);
  const era=Math.ceil(ownerAge/3);
  const bake=(fine:boolean)=>{
    const m=new Masonry(fine,architecture);
    if(id==="farm_plot")mechanized(m);
    else if(id==="dwelling")townhouse(m,era);
    else if(era===2)greatHall(m);
    else if(era===3)exchange(m);
    else if(era===4)assembly(m);
    else if(era===5)forum(m);
    else orbitalCourt(m);
    const g=m.build();
    g.name=key+(fine?" close":" combat");
    return g;
  };
  const combat=bake(false);
  return {close:bake(true),combat,strategic:combat};
}

/** The same sun on the old gate, later pediments, and the face of the
 * industrial clock. The hands sit on the dial in the facade plane. */
function sun(m:Masonry,x:number,y:number,z:number,r:number,clock=false):void {
  const n=m.fine?12:8;
  m.at(x,y,z,0,()=>{
    m.drum(0,0,0,r,.05,gold,r*.912,n,clock?bone:brass);
    if(!clock){
      if(m.fine)m.drum(0,.049,0,r*.55,.04,team(brass),r*.41,8,gold);
      return;
    }
    m.deck(-r*.035,.061,-r*.348,r*.133,r*.729,ebony);
    m.deck(r*.212,.063,0,r*.532,r*.143,ebony);
    if(m.fine)for(let i=0;i<12;i++)m.at(0,0,0,TAU*i/12,()=>{
      m.deck(0,.055,r*.756,r*.058,r*(i%3===0?.203:.116),iron);
    });
  },Math.PI/2);
}

function standard(m:Masonry,x:number,y:number,z:number,cloth=.57):void {
  m.block(x,y,z,.054,cloth+.34,.054,brass);
  m.banner(x,y+cloth+.256,z+.024,cloth*.78,cloth);
  if(m.fine)m.drum(x,y+cloth+.334,z,.058,.15,gold,.012,5);
}

/** A front gable with a contrasting stone tympanum and raised coping. */
function pediment(m:Masonry,y:number,z:number,w:number,h:number,p:Paint):void {
  const l:Point=[-w/2,y,z],r:Point=[w/2,y,z],peak:Point=[0,y+h,z];
  m.face(l,r,peak,undefined,p);
  m.block(0,y-.095,z-.047,w+.067,.11,.146,lintel);
  if(m.fine){
    m.bar(l,peak,.056,lintel,.071);
    m.bar(peak,r,.056,lintel,.071);
  }
  sun(m,0,y+h*.348,z+.011,h*.235);
}

/** Walled great hall. Raised masonry shoulders, wattle gallery and a
 * roof lantern above a pair of drum towers keep the early peaked outline. */
function greatHall(m:Masonry):void {
  m.block(0,0,-.164,3.717,.338,3.358,basalt,3.57,3.196);
  m.block(0,.311,-.17,3.126,1.282,2.933,m.stone);
  m.block(0,1.523,-.18,3.29,.146,3.065,oak);
  m.roof(0,1.691,-.152,3.51,.989,3.266,m.tile,oak,.128);
  // A full-width lintel and the dark recess behind it frame the entrance.
  m.block(0,.287,1.313,1.424,1.18,.29,m.stone);
  entry(m,0,.311,1.468,.866,1.045,ebony,lintel);
  m.steps(0,.004,1.424,1.208,.353,.526);
  m.roof(0,1.541,1.126,1.649,.555,1.109,m.tile,oak,.028);
  pediment(m,1.579,1.69,1.571,.469*m.pitch,oak);
  const sides=m.fine?11:7;
  for(const s of signs){
    const x=1.363*s,z=1.079;
    m.drum(x,.042,z,.528,1.427,m.stone,.453,sides,false);
    m.drum(x,1.434,z,.451,.178,oak,.526,sides,false);
    m.drum(x,1.612,z,.527,.318,team(m.stone,.45),.526,sides,false);
    m.drum(x,1.926,z,.61,.676*m.pitch,m.tile,.041,sides,brass);
    m.banner(x,1.778,z+.516,.346,.681);
    if(m.fine){
      m.drum(x,1.906,z,.604,.062,oak,.596,sides);
      m.drum(x,1.911+.676*m.pitch,z,.079,.197,gold,.013,5);
      for(let j=0;j<6;j++)m.at(x,0,z,j*TAU/6,()=>{
        m.panel(0,1.631,.536,.096,.235,ebony);
        m.block(0,1.28,.475,.084,.225,.091,oak);
      });
    }
    m.at(0,0,-.133,s*Math.PI/2,()=>{
      for(const a of [-.844,0,.844]){
        m.panel(a,.718,1.57,.282,.616,ebony);
        m.panel(a,.739,1.583,.224,.556,warm);
      }
      if(m.fine)for(const a of [-1.208,-.412,.412,1.208]){
        m.block(a,.271,1.551,.152,1.207,.221,m.stone,.128,.102);
        m.block(a,1.378,1.553,.202,.169,.214,lintel);
      }
    });
  }
  // Lantern rises through every regional roof pitch.
  m.block(0,2.002,-.535,.901,.939,.915,oak);
  for(let i=0;i<4;i++)m.at(0,0,-.535,i*Math.PI/2,()=>{
    m.panel(0,2.695,.463,.665,.211,warm);
    if(m.fine)m.panel(0,2.685,.476,.068,.246,brass);
  });
  m.block(0,2.925,-.535,1.167,.631,1.154,team(m.tile,.51),.076,.082);
  standard(m,0,3.519,-.535,.641);
}

/** A vaned market hall with long slate wings and an open civic loggia. */
function exchange(m:Masonry):void {
  m.block(0,0,-.124,3.85,.312,3.394,m.stone,3.717,3.267);
  m.block(0,.275,-.321,3.394,1.68,2.602,bone);
  m.block(0,1.869,-.303,3.54,.212,2.773,team(m.stone,.58));
  // Stepped mansard slopes keep a large landmark readable above terraced roofs.
  m.block(0,2.071,-.315,3.707,.519,2.962,slate,3.06,2.022);
  m.block(0,2.576,-.315,3.122,.478*m.pitch,2.034,m.tile,2.334,0);
  m.block(0,2.547,-.315,3.138,.073,2.106,m.trim,3.12,2.064,0,0,false);
  for(const s of signs){
    const x=s*1.348;
    m.block(x,.291,1.076,.728,1.454,.815,m.stone);
    m.roof(x,1.784,1.083,.92,.499,1.115,m.tile,lintel,.07);
    m.panel(x,.535,1.498,.422,.93,glass);
    m.banner(x,1.474,1.521,.391,.71);
    m.at(0,0,-.326,s*Math.PI/2,()=>{
      for(const a of [-.812,0,.812]){
        m.panel(a,.628,1.706,.342,.971,glass);
        if(m.fine){
          m.panel(a,.681,1.715,.259,.854,warm);
          m.panel(a,.951,1.727,.303,.043,steel);
          m.block(a,.553,1.707,.47,.092,.13,lintel);
        }
      }
    });
    for(const u of [.591,1.153])if(m.fine){
      m.block(s*u,2.192,.847,.328,.411,.374,lintel);
      m.panel(s*u,2.269,1.042,.214,.295,glass);
      m.roof(s*u,2.624,.821,.424,.19,.577,m.tile,steel,.028);
    }
  }
  m.panel(0,.278,.991,1.88,1.452,ebony);
  m.steps(0,.008,1.359,1.939,.338,.60,lintel);
  for(const x of [-.863,-.339,.339,.863]){
    m.block(x,.296,1.363,.169,1.439,.177,lintel,.123,.134);
    if(m.fine){
      m.block(x,.276,1.36,.239,.257,.241,m.stone);
      m.block(x,1.587,1.36,.225,.153,.224,m.stone);
    }
  }
  m.roof(0,1.816,1.13,2.104,.597,1.021,slate,lintel,.021);
  pediment(m,1.83,1.647,2.035,.568*m.pitch,team(lintel,.75));
  // The weather vane points down the long axis of the ridgeline.
  m.block(0,2.686,-.315,.67,.676,.649,m.stone);
  for(let i=0;i<4;i++)m.at(0,0,-.315,i*Math.PI/2,()=>{
    m.panel(0,3.107,.341,.411,.202,ebony);
  });
  m.block(0,3.34,-.315,.854,.416,.84,jade,.102,.096);
  m.block(0,3.706,-.315,.049,.538,.049,brass);
  m.block(.02,4.033,-.315,.974,.048,.044,gold);
  m.face([-.677,4.049,-.283],[-.36,3.928,-.283],[-.36,4.177,-.283],undefined,gold);
  m.panel(.356,3.902,-.283,.271,.311,team(brass),.33);
  if(m.fine)m.drum(0,4.199,-.315,.083,.117,brass,.048,6);
}

/** Civic assembly. Oxidized sheet roofs, a deep cut portico and a working
 * city's clock. Its hands are part of the artwork, independent of match time. */
function assembly(m:Masonry):void {
  m.block(0,0,-.181,3.877,.311,3.222,basalt,3.751,3.135);
  m.block(0,.287,-.297,3.486,1.551,2.674,brick);
  m.block(0,1.793,-.312,3.689,.161,2.832,lintel);
  m.block(0,1.943,-.306,3.768,.62,2.917,jade,2.872,1.839);
  m.deck(0,2.569,-.311,2.878,1.826,steel);
  m.steps(0,.009,1.199,1.431,.339,.739,bone);
  for(let i=0;i<4;i++)m.at(0,0,-.298,i*Math.PI/2,()=>{
    const side=i%2!==0;
    const face=side?1.754:1.347;
    const positions=side?[-.936,-.463,0,.463,.936]:i===0?[-1.471,-1.068,1.068,1.471]:[-1.32,-.859,-.434,0,.434,.859,1.32];
    for(const x of positions){
      m.panel(x,.62,face,.258,.961,glass);
      if(m.fine){
        m.panel(x,.695,face+.012,.202,.812,bedroom);
        m.panel(x,1.04,face+.019,.227,.063,steel);
        m.panel(x,.582,face+.032,.324,.068,lintel);
        m.panel(x,1.536,face+.032,.322,.062,lintel);
      }
    }
    if(m.fine)m.panel(0,.442,face+.014,side?2.667:3.49,.093,lintel);
  });
  m.block(0,.277,1.138,1.773,1.488,.492,m.stone);
  entry(m,0,.318,1.397,.845,1.211,ebony,lintel);
  for(const x of [-.773,-.522,.522,.773]){
    m.block(x,.303,1.554,.112,1.397,.119,bone);
    if(m.fine)m.block(x,.304,1.554,.163,.172,.162,m.stone);
  }
  m.block(0,1.683,1.328,1.957,.228,.797,team(white,.643),1.954,.797,0,0,jade);
  for(const s of signs)m.banner(s*.672,1.824,1.621,.292,.64);
  m.block(0,2.441,-.175,1.19,.973,1.135,m.stone);
  m.block(0,2.473,-.175,1.318,.139,1.262,lintel);
  m.block(0,3.348,-.175,1.344,.123,1.282,lintel);
  for(let i=0;i<4;i++)m.at(0,0,-.175,i*Math.PI/2,()=>{
    sun(m,0,2.982,i%2?.604:.576,.322,true);
    if(m.fine)for(const x of [-.502,.502]){
      m.block(x,2.588,i%2?.592:.568,.105,.787,.094,lintel);
    }
  });
  m.dome(0,3.465,-.175,.607,.487,jade,m.fine?12:8);
  standard(m,0,3.929,-.175,.541);
}

/** A glazed forum with two sloping wings, stacked deep eaves and a
 * daylit debating chamber. Thin warm reveals echo the earlier sun dials. */
function forum(m:Masonry):void {
  const n=m.fine?16:10;
  m.block(0,.012,-.139,3.846,.264,3.303,steel,3.624,3.111,0,0,shell);
  for(const s of signs){
    const x=s*1.407;
    m.block(x,.241,-.216,.872,1.363,2.711,shell,.728,2.463,-s*.145,-.182);
    m.block(x-s*.057,.728,-.273,.865,.468,2.671,glass,.841,2.604,-s*.044,-.056);
    m.block(x-s*.115,1.349,-.394,.91,.306,2.932,team(shell,.39),.858,2.614,-s*.043,-.083,white);
    m.deck(x-s*.128,1.664,-.532,.553,1.913,S.Vent);
    m.banner(x-s*.07,1.444,1.091,.374,.572,white);
    if(m.fine){
      for(let i=0;i<7;i++){
        const z=-1.414+i*.377;
        m.block(x+s*.362,.709,z,.107,.575,.061,white,.083,.059,-s*.068,-.08);
      }
      m.panel(x-s*.14,1.458,1.033,.61,.048,aqua);
      m.block(x-s*.161,1.668,-1.193,.378,.152,.481,steel);
      m.block(x-s*.161,1.776,-1.193,.227,.206,.212,white,.127,.112);
      m.block(x-s*.161,1.978,-1.193,.045,.703,.045,gold);
    }
  }
  const z=-.164;
  m.drum(0,.231,z,1.312,1.471,glass,1.301,n,false);
  m.drum(0,1.384,z,1.446,.403,white,1.249,n);
  m.drum(0,1.713,z,1.102,.786,glass,1.153,n,false);
  m.drum(0,2.452,z,1.253,.218,team(shell,.55),1.17,n,white);
  m.drum(0,2.674,z,.923,.094,gunmetal,.917,n,steel);
  m.dome(0,2.766,z,.855,.538,[S.Dome,0x5baacb],n);
  m.drum(0,3.281,z,.224,.093,white,.173,n,gold);
  m.halo(0,2.777,z,.871,.087,aqua,n);
  for(let i=0;i<n;i++)m.at(0,0,z,TAU*(i+.5)/n,()=>{
    if(m.fine){
      m.panel(0,1.759,1.097,.049,.717,white,.057,.07);
      m.panel(0,1.897,1.136,.414,.061,aqua);
      m.panel(0,.577,1.316,.052,.835,white);
    }else if(i%2===0)m.panel(0,1.765,1.082,.077,.7,white,.077,.061);
  });
  // Tall cut-out entrance with a bridge assembled from two cast cheeks.
  m.block(0,.261,1.169,1.281,1.225,.411,gunmetal);
  m.panel(0,.276,1.385,.87,1.037,glass);
  m.steps(0,.005,1.358,1.382,.288,.603,shell);
  for(const s of signs){
    m.block(s*.609,.245,1.328,.242,1.098,.46,white,.171,.453,-s*.117,.003);
    if(m.fine)m.panel(s*.526,.366,1.568,.055,.924,aqua);
  }
  m.block(0,1.314,1.172,1.57,.262,.972,white,1.394,.843,0,-.032,steel);
  m.panel(0,1.332,1.662,1.452,.07,aqua);
  sun(m,0,1.492,1.668,.185);
  standard(m,-1.328,1.632,.328,.543);
}

/** The orbital court occupies exactly the same lot. Two swept buttresses
 * carry an inhabited ring over the old raised entrance. An opening in the
 * roof leaves the enclosed blue council dome visible from above. */
function orbitalCourt(m:Masonry):void {
  const n=m.fine?16:10;
  const z=-.156;
  m.drum(0,.008,z,1.832,.341,gunmetal,1.667,n,shell);
  m.drum(0,.338,z,1.428,.928,glass,1.187,n,false);
  m.drum(0,1.245,z,1.326,.193,team(shell,.511),1.298,n,white);
  m.dome(0,1.421,z,1.174,.793,[S.Dome,0x5382bc],n);
  m.halo(0,1.473,z,1.198,.077,blue,n);
  m.drum(0,2.18,z,.36,.131,steel,.296,n,aqua);
  for(const s of signs){
    // The keel tapers into an outward swept silver chine, then folds in
    // again, framing the central skylight at every camera yaw.
    m.block(s*1.515,.041,-.107,.759,.784,1.799,shell,.713,1.537,-s*.061,-.147);
    m.block(s*1.454,.81,-.254,.713,1.473,1.537,gunmetal,.536,.991,-s*.138,-.295);
    m.block(s*1.316,2.273,-.549,.536,.896,.991,shell,.394,.555,-s*.223,.071);
    m.block(s*1.093,3.165,-.478,.394,.978,.555,white,.104,.18,-s*.413,.212);
    m.block(s*1.263,.699,.375,.258,1.683,.3,white,.169,.275,s*.005,-.555);
    m.panel(s*1.429,.827,.529,.072,1.466,violet,.073,-.566);
    m.banner(s*1.463,.981,.772,.387,.631,white);
    if(m.fine){
      m.block(s*1.04,3.091,-.174,.101,.746,.118,blue,.073,.087,-s*.299,-.012);
      for(const t of [0,.25,.5,.75])m.block(s*(1.651-t*.16),1.006+t*1.253,-.287-t*.248,
        .218,.065,1.199-t*.444,team(steel,.71));
      m.block(s*1.447,.136,.639,.594,.189,.718,steel,.474,.51);
      m.deck(s*1.444,.333,.639,.361,.398,S.Vent);
    }
  }
  // A single metal annulus and thin inlaid rails, all opaque and batched.
  m.ring(0,2.749,z,1.286,.232,shell,n);
  m.halo(0,2.871,z,1.286,.076,violet,n);
  if(m.fine){
    m.drum(0,2.697,z,1.411,.082,blue,1.41,n,false);
    m.halo(0,2.301,z,.303,.049,white,n);
    for(let i=0;i<8;i++)m.at(0,0,z,i*TAU/8,()=>{
      m.block(0,2.849,1.284,.125,.073,.313,team(steel,.66));
      m.panel(0,.629,1.408,.05,.545,blue,.074,-.126);
    });
  }
  m.block(0,.189,1.143,1.175,1.119,.673,gunmetal,.824,.716,0,-.051);
  m.panel(0,.26,1.484,.831,.863,ebony,.557);
  for(const s of signs){
    m.block(s*.619,.233,1.369,.228,1.048,.363,white,.167,.314,-s*.229,-.038);
    if(m.fine)m.block(s*.426,.296,1.493,.056,.791,.071,blue,.049,.067,-s*.133);
  }
  m.block(0,1.257,1.179,1.149,.181,.829,team(shell),.825,.636,0,-.056);
  m.panel(0,1.276,1.598,.63,.075,violet);
  m.steps(0,.011,1.49,1.245,.249,.471,white);
  sun(m,0,1.328,1.607,.171);
}

/** One dwelling model per era. Repeated homes keep their characteristic
 * roof, entrance and dye at strategic zoom. Fine trim stays on the close kit. */
function townhouse(m:Masonry,era:number):void {
  if(era<=3){
    const high=era===3;
    const y=high?1.399:1.064;
    m.block(0,0,-.067,1.678,.213,1.624,basalt,1.597,1.551);
    m.block(0,.191,-.089,1.463,y-.177,1.443,high?bone:m.stone,1.463,1.443,0,0,false);
    m.roof(0,y,-.078,1.737,high?.739:.589,1.683,high?slate:m.tile,high?lintel:oak,high?.025:.18);
    m.block(.488,y-.269,-.406,.248,high?.936:.817,.287,brick);
    m.panel(-.124,.19,.644,.424,.712,ebony);
    m.deck(-.127,.216,.766,.541,.338,lintel);
    m.panel(.326,.368,.643,.257,.38,warm);
    // A folded team awning over the doorway.
    m.panel(-.141,.858,.931,.735,.147,team(S.Canvas,.79),.667,-.303);
    for(const s of signs)m.at(0,0,0,s*Math.PI/2,()=>{
      for(const a of [-.214,.312])m.panel(a,.429,.739,.222,.368,bedroom);
      if(m.fine){
        m.panel(.079,.272,.747,1.391,.081,oak);
        m.panel(.069,.867,.748,1.394,.087,oak);
        for(const a of [-.45,.075,.553])m.panel(a,.274,.752,.061,.663,oak);
      }
    });
    if(high)for(const a of [-.414,0,.416])m.panel(a,1.044,.646,.207,.214,glass);
    if(m.fine){
      m.block(.488,y+(high?.652:.537),-.406,.308,.097,.334,m.stone);
      m.panel(-.121,.222,.653,.341,.648,oak);
      m.banner(-.539,.921,.664,.205,.458);
    }
    return;
  }
  if(era===4){
    m.block(0,0,-.071,1.728,.168,1.598,basalt);
    m.block(0,.157,-.071,1.623,1.366,1.48,brick);
    m.block(0,1.444,-.071,1.761,.153,1.595,team(bone,.65));
    m.block(0,1.591,-.071,1.789,.471,1.631,slate,1.255,.87,0,0,jade);
    m.block(.477,1.875,-.229,.208,.493,.219,m.stone);
    for(let i=0;i<4;i++)m.at(0,0,-.071,i*Math.PI/2,()=>{
      const z=i%2?.816:.747;
      for(const x of [-.47,0,.47]){
        if(x!==0 || i!==0)m.panel(x,.406,z,.224,.406,glass);
        m.panel(x,.986,z,.224,.339,bedroom);
        if(m.fine)m.panel(x,.923,z+.014,.305,.053,lintel);
      }
    });
    m.panel(0,.153,.688,.357,.638,ebony);
    m.deck(0,.166,.783,.473,.322,lintel);
    if(m.fine){
      m.block(0,.766,.712,.618,.069,.404,team(m.trim));
      m.block(.477,2.324,-.229,.267,.071,.275,basalt);
      m.deck(-.257,2.072,-.154,.365,.39,S.Vent);
    }
    return;
  }
  if(era===5){
    m.block(0,0,-.058,1.662,.243,1.624,steel);
    m.block(0,.207,-.073,1.507,1.289,1.464,glass);
    m.block(0,.768,-.069,1.757,.212,1.662,white);
    m.block(0,1.353,-.067,1.774,.219,1.646,team(shell,.551),1.642,1.531,0,0,white);
    m.block(-.433,.184,.009,.561,1.841,1.553,shell,.494,1.453);
    m.deck(.267,1.581,-.234,.654,.716,S.Vent);
    m.panel(.193,.23,.672,.379,.532,ebony);
    m.panel(-.435,.448,.797,.071,1.327,blue);
    m.deck(.198,.251,.797,.578,.311,white);
    if(m.fine){
      m.block(-.439,2.019,.026,.447,.115,.831,steel);
      m.deck(-.439,2.14,.011,.348,.579,S.Vent);
      for(const x of [.046,.297,.551])m.panel(x,1.009,.676,.05,.321,white);
      for(const a of [-.452,-.106,.237])m.at(0,0,0,Math.PI/2,()=>m.panel(a,.341,.764,.056,1.024,white));
      m.banner(.525,1.472,.788,.29,.461,white);
    }
    return;
  }
  const n=m.fine?9:6;
  m.drum(0,.021,-.068,.795,.531,gunmetal,.642,n,false);
  m.drum(0,.548,-.068,.718,.868,glass,.82,n,false);
  m.drum(0,1.356,-.068,.927,.384,team(shell,.54),.758,n,white);
  m.drum(0,1.721,-.068,.612,.355,shell,.383,n,gunmetal);
  m.block(0,.179,.544,.563,1.131,.591,white,.414,.407,0,-.067);
  m.panel(0,.194,.851,.343,.537,ebony);
  m.panel(0,.839,.769,.294,.068,violet);
  m.deck(0,.173,.796,.468,.315,white);
  m.halo(0,2.086,-.068,.307,.085,violet,n);
  if(m.fine){
    m.drum(0,.796,-.068,.796,.117,white,.811,n,false);
    m.drum(0,1.313,-.068,.863,.071,blue,.907,n,false);
    for(const a of [0,TAU/3,-TAU/3])m.at(0,0,-.068,a,()=>{
      m.block(0,.181,-.703,.147,1.211,.266,white,.104,.173,0,-.132);
    });
  }
}

/** A 2×2 mechanized field with regular furrows, a riveted hopper, an
 * open thresher and a wheeled irrigation bridge, before the dome at Age 13. */
function mechanized(m:Masonry):void {
  m.block(0,0,0,1.954,.08,1.934,soil,1.899,1.906);
  // Keep the crop rows broad enough to survive the strategic mip level.
  const n=m.fine?7:5;
  for(let i=0;i<n;i++){
    const w=1.134/n,x=-.222+w*(i+.5);
    m.block(x,.064,.017,w*.92,.097+(i%3)*.017,1.747,i%3===0?leaf:grain,w*.633,1.685);
  }
  m.block(-.606,.065,-.442,.527,.671,.792,brick);
  m.roof(-.605,.737,-.446,.689,.266,.976,[S.Tin,0xad4931],white,.031);
  m.panel(-.611,.092,-.036,.365,.461,ebony);
  m.panel(-.604,.566,-.035,.356,.122,warm);
  m.panel(-.608,.524,.138,.518,.159,team(S.Canvas,.936),.479,-.174);
  const sides=m.fine?11:7;
  m.drum(-.631,.072,.531,.26,.687,[S.Tin,0xc3bfaf],.249,sides,false);
  m.drum(-.631,.736,.531,.302,.217,team(steel),.028,sides,brass);
  if(m.fine){
    for(const y of [.155,.599])m.drum(-.631,y,.531,.272,.055,iron,.272,sides,false);
    m.block(-.604,.941,.537,.069,.172,.086,steel);
    m.panel(-.631,.318,.793,.241,.147,team(brass));
  }
  for(const x of [-.225,.898]){
    m.block(x,.079,.244,.091,.382,.112,iron);
    if(m.fine)m.block(x,.052,.249,.139,.153,.353,steel);
  }
  m.block(.339,.402,.245,1.26,.068,.093,brass);
  m.block(-.009,.333,.233,.263,.172,.218,team([S.Metal,0xfda628]));
  if(m.fine){
    for(const x of [.271,.613,.819])m.block(x,.297,.249,.046,.127,.054,steel);
    for(const z of [-.621,-.421,-.207])m.block(-.606,.71+.266*m.pitch,z,.091,.067,.132,iron);
    m.bar([-.231,.418,.246],[.156,.607,.243],.042,brass);
    m.bar([.156,.607,.243],[.898,.418,.245],.042,brass);
  }
}
