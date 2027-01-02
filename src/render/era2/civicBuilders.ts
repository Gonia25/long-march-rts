import { Masonry, Motion, S, TAU, brass, dyed, ebony, ember, iron, oak, steel, team, type Paint, type Point } from "./masonry";
import { periods } from "./periods";

const marl:Paint=[S.Ashlar,0x998679];
const oldStone:Paint=[S.Fieldstone,0xb6b3ad];
const ivory:Paint=[S.Concrete,0xfff8df];
const slate:Paint=[S.Shingles,0x56627b];
const bronze:Paint=[S.Dome,0x99744b];

/** Local portal. The clear span remains open from either direction on an
 * aqueduct. A doorway has a separately inset leaf and an optional architrave. */
export function arch(
  m:Masonry, x:number, y:number, z:number, r:number, border:number, depth:number,
  fill?:Paint, count=m.fine?8:5, cutStone:Paint=m.stone,
):void {
  const edge=(i:number,radius:number,Z:number):Point=>{
    const a=Math.PI*i/count;
    return [x+Math.cos(a)*radius,y+Math.sin(a)*radius,Z];
  };
  for(let i=0;i<count;i++){
    const a=edge(i,r,z), b=edge(i+1,r,z), A=edge(i,r+border,z), B=edge(i+1,r+border,z);
    const inner=edge(i,r,z-depth), next=edge(i+1,r,z-depth);
    const voussoir=m.fine && i%3===1 ? ivory : cutStone;
    m.face(a,A,B,b,voussoir,.274,.221);
    if(fill===undefined||m.fine)m.face(a,b,next,inner,marl,.41,.202);
    const outer=edge(i,r+border,z-depth), end=edge(i+1,r+border,z-depth);
    if(m.fine||fill===undefined)m.face(B,A,outer,end,cutStone,.33,.17);
    if(fill===undefined)m.face(next,end,outer,inner,cutStone,.271,.249);
    else m.face([x,y,z-depth],inner,next,undefined,fill,.33,.5);
  }
}

export function entry(
  m:Masonry,x:number,y:number,z:number,w:number,h:number,fill:Paint=ebony,trim:Paint=m.stone,
):void {
  const r=w*.5, shoulder=h-r, jamb=w*.16;
  // The leaf lies in front of the facade, the arch stands proud of it.
  m.panel(x,y,z+.009,w,shoulder,fill);
  for(const sign of [-1,1]){
    const u=x+sign*(r+jamb*.5);
    if(m.fine)m.block(u,y,z+.038,jamb,shoulder,.102,trim);
    else m.panel(u,y,z+.016,jamb,shoulder,trim);
    if(m.fine)m.block(u,y+shoulder-.067,z+.05,jamb*1.29,.069,.127,ivory);
  }
  arch(m,x,y+shoulder,z+(m.fine?.087:.017),r,jamb,m.fine?.077:.007,fill,m.fine ? 7 : 4,trim);
}

export function crown(m:Masonry,x:number,y:number,z:number,r:number,h:number,surface:Paint):void {
  if(m.fine)m.drum(x,y-.126,z,r*1.046,.139,team(m.stone,.47),r*1.054,16,false);
  m.dome(x,y,z,r,h,surface);
  if(m.fine){
    m.drum(x,y-.015,z,r*1.068,.055,m.trim,r*1.068,16,false);
    m.drum(x,y+h-.031,z,r*.15,.106,brass,r*.146,8);
    m.drum(x,y+h+.049,z,r*.074,.212,brass,.013,6);
  }else m.drum(x,y+h-.018,z,r*.117,.202,m.trim,.022,5);
}

function academy(m:Masonry):void {
  m.block(0,0,-.086,2.76,.262,2.18,marl,2.658,2.053);
  m.steps(0,0,.899,1.04,.297,.529);
  // Four porticoes frame a round reading hall and its copper dome.
  m.drum(0,.237,-.107,1.016,1.393,m.stone,.932,m.fine?12:8);
  for(let i=0;i<4;i++)m.at(0,0,-.107,i*Math.PI/2,()=>{
    m.block(0,.229,.713,1.165,.964,.662,m.stone,1.165,.662,0,0,false);
    if(m.fine||!i)m.block(0,1.133,.776,1.341,.143,.994,ivory,1.341,.994,0,0,false);
    m.roof(0,m.fine||!i?1.283:1.203,.761,1.428,.392,1.098,m.tile,ivory,0);
    if(m.fine){
      // A stone pediment proud of the tiles catches the light at oblique angles.
      m.face([-.704,1.278,1.316],[.704,1.278,1.316],[0,1.278+.392*m.pitch,1.316],undefined,m.stone);
      for(const sign of [-1,1])m.seam([0,1.278+.392*m.pitch,1.317],[.719*sign,1.283,1.317],.061,ivory);
      m.panel(0,1.318,1.326,.123,.105,m.trim);
    }
    if(m.fine||!i){
      for(const x of [-.492,.492]){
        m.drum(x,.252,1.162,.085,.904,ivory,.071,m.fine?6:4,false);
        if(m.fine)m.block(x,1.058,1.162,.202,.099,.199,team(ivory,.46),.202,.199,0,0,false);
      }
    }
    if(i===0){
      entry(m,0,.257,1.045,.508,.779,oak,ivory);
      for(const x of [-.526,.526])m.drape(x,1.204,1.276,.287,.716);
    }else{
      m.panel(0,.468,1.054,.713,.496,[S.Register,0xbc7335]);
      if(m.fine){
        m.panel(0,.379,1.069,.779,.086,oak);
        m.panel(0,.973,1.061,.722,.108,[S.Arcade,0xe3b970]);
      }
    }
  });
  m.drum(0,1.538,-.107,.837,.343,ivory,.843,m.fine?14:9,false);
  if(m.fine)for(let i=0;i<12;i++)m.at(0,0,-.107,TAU*i/12,()=>{
    m.panel(0,1.614,.851,.167,.148,ebony);
  });
  m.dome(0,1.879,-.107,.819,.674,bronze,m.fine?12:7);
  m.drum(0,2.476,0,.179,.256,brass,.066,6);
  m.move(Motion.Orbit,()=>{
    m.at(0,2.817,0,0,()=>m.halo(0,0,0,.461,.066,brass,m.fine?16:9),.447);
    m.drum(.448,2.732,0,.079,.161,brass,.063,5,ivory);
  });
  m.move(Motion.Reverse,()=>m.at(0,2.841,0,0,()=>m.halo(0,0,0,.307,.045,m.trim,m.fine?12:7),-.923));
  m.drum(0,2.709,0,.164,.227,[S.Lamp,0xffa151],.104,6);
}

function crucible(m:Masonry):void {
  m.block(0,0,0,2.729,.145,2.373,oldStone);
  for(const s of [-1,1]){
    m.block(s*.913,.119,-.222,.853,.943,1.667,[S.Ashlar,0x947464]);
    m.roof(s*.913,1.049,-.238,1.078,.431,1.98,m.tile,oak,0);
    m.block(s*1.13,.145,.668,.161,1.024,.158,S.Wood);
    if(m.fine)m.block(s*.915,.398,.619,.489,.42,.023,S.Vent);
  }
  // Funnel over the hot vault. The fire and workpiece share the ordinary draw.
  m.block(0,.095,-.06,1.42,1.549,1.951,marl,1.166,1.656);
  m.block(0,1.562,-.156,.979,.934,.926,[S.Ashlar,0x855234],.717,.758);
  m.block(0,2.352,-.156,.81,.15,.806,bronze,.81,.806,0,0,ebony);
  m.block(0,.126,.887,1.349,1.109,.328,m.stone,1.283,.31);
  entry(m,0,.147,1.055,.878,1.002,ebony);
  m.panel(0,.163,1.078,.86,.54,S.Forge);
  m.block(0,.128,1.194,.691,.117,.367,iron,.691,.367,0,0,ember);
  m.drape(-.976,1.176,.854,.423,.724);
  // Bronze ceremonial breastplate, crested mask and angled pauldrons
  // hang above the furnace. This is a relief on the vault's facade.
  m.block(0,1.226,.832,.479,.568,.237,bronze,.768,.294,0,-.061,brass);
  m.panel(0,1.254,.974,.369,.463,[S.Compass,0xb4632d],.595,-.027);
  m.block(0,1.773,.804,.326,.349,.318,brass,.222,.234);
  m.panel(0,1.797,.979,.289,.258,S.Guard,.244,-.022);
  for(const s of [-1,1]){
    m.panel(s*.378,1.429,.991,.216,.341,brass,.238,-.04);
    if(m.fine)m.block(s*.414,1.555,.856,.346,.239,.293,bronze,.232,.254,-s*.058,0,brass);
  }
  if(m.fine){
    m.block(0,1.954,-.151,.896,.099,.883,team(bronze));
    m.panel(0,1.657,.309,.411,.273,S.Vent,.367,-.022);
    for(const sign of [-1,1]){
      m.block(sign*.576,.243,1.012,.096,.852,.143,marl);
      m.seam([sign*.482,1.597,.292],[sign*.322,2.428,.221],.056,bronze);
    }
    m.block(0,2.073,.817,.091,.249,.338,[S.Canvas,0xe54622],.066,.226,0,-.076);
    m.block(0,1.442,.596,1.162,.132,.409,oak);
    m.drum(.914,.042,1.052,.28,.357,iron,.178,7);
    m.block(.914,.389,1.052,.519,.113,.285,steel,.707,.36);
    m.block(-.961,.151,1.039,.467,.227,.52,S.Wood);
    for(const x of [-1.166,-.793])m.block(x,.321,1.039,.055,.082,.546,iron);
  }
}

function guild(m:Masonry):void {
  m.block(0,0,-.158,2.68,.19,2.263,oldStone);
  for(const s of [-1,1]){
    m.block(s*.883,.159,-.216,.79,1.022,1.838,m.stone);
    m.roof(s*.939,1.201,-.228,.948,.315,2.026,m.tile,oak,.202);
    // Canvas market aprons, open at the front.
    m.at(s*1.046,.969,1.022,0,()=>{
      m.block(0,0,0,.773,.038,.751,S.Canvas);
    },.236);
    m.block(s*1.375,.031,1.321,.062,.908,.061,oak);
    if(m.fine){
      m.block(s*1.052,.045,1.046,.533,.443,.384,S.Wood);
      m.block(s*1.043,.48,1.047,.601,.048,.405,team(oak));
      m.block(s*1.035,.526,1.044,.211,.184,.191,S.Canvas,.174,.164);
      m.panel(s*1.053,.837,1.399,.762,.087,team(S.Canvas,.47));
      m.block(s*.591,.076,1.283,.036,.812,.044,oak);
      m.block(s*.969,1.384,-.693,.23,.62,.236,m.stone);
      m.block(s*.969,1.94,-.693,.298,.091,.291,marl);
    }
  }
  m.block(0,.181,-.064,1.536,1.637,1.891,[S.Ashlar,0xb5a385]);
  m.roof(0,1.794,-.068,1.829,.562,2.257,m.tile,oak,0);
  m.block(0,1.112,.92,1.55,.127,.21,team(S.Wood));
  for(const s of [-1,1]){
    entry(m,s*.322,.18,.883,.447,.781,oak);
    if(m.fine){
      m.block(s*.644,1.223,.91,.091,.591,.082,oak);
      m.panel(s*.419,1.315,.899,.197,.343,ebony);
    }
  }
  m.drape(0,1.833,1.079,.456,.849);
  m.panel(-1.041,.168,1.342,.655,.597,oak);
  for(const x of [-1.193,-.942]){
    m.move(Motion.Breeze,()=>m.panel(x,.241,1.357,.211,.342,[S.Canvas,0xffdc92],.224,-.004));
    if(m.fine)m.panel(x,.392,1.369,.142,.096,[S.Register,0x964325]);
  }
  m.bar([.488,1.781,.831],[.61,1.779,1.326],.069,oak);
  m.move(Motion.Breeze,()=>m.at(.606,1.483,1.324,0,()=>{
    m.drum(0,0,0,.303,.098,brass,.278,m.fine?12:6,[S.Compass,0xbd6f28]);
  },Math.PI/2));
  if(m.fine){
    m.drape(-.622,1.783,.983,.307,.449);
    for(let i=0;i<3;i++)m.panel(.794+i*.247,.863,1.414,.158,.22,
      i===0?[S.Canvas,0xc37826]:i===1?[S.Canvas,0xbe3532]:[S.Canvas,0x228577],.212,-.042);
  }
}

function guard(m:Masonry):void {
  m.block(0,-.024,0,1.466,1.752,1.466,m.stone,1.108,1.108);
  for(let j=0;j<4;j++)m.at(0,0,0,j*Math.PI/2,()=>{
    m.panel(0,.967,.652,.124,.465,ebony,.12,-.051);
    if(m.fine){
      m.block(.548,.01,.552,.354,.717,.36,marl,.26,.26);
      m.panel(0,1.735,.775,1.29,.054,dyed);
      for(const x of [-.461,0,.461])m.block(x,1.386,.62,.098,.305,.082,oak,.117,.209,0,.06);
    }
  });
  m.block(0,1.692,0,1.532,.343,1.532,team(S.Wood,.38));
  for(const x of [-.614,.614])for(const z of [-.614,.614])m.block(x,2.005,z,.115,.669,.115,oak);
  m.drape(.003,1.683,.759,.518,1.011);
  m.block(0,1.594,.787,.483,.504,.206,bronze,.723,.263);
  m.panel(0,1.623,.899,.47,.441,S.Guard,.651,.033);
  if(m.fine){
    for(const s of [-1,1]){
      m.block(s*.348,2.036,.794,.126,.293,.177,brass,.023,.042,s*.101,-.104);
      m.move(Motion.Breeze,()=>m.block(s*.472,1.341,.807,.041,.272,.052,brass,.112,.112));
    }
  }
  m.roof(0,2.629,0,1.742,.755,1.742,m.tile,oak,.425);
  if(m.fine){
    m.block(0,2.627+.746*m.pitch,0,.124,.205,.14,m.trim);
    for(const x of [-.69,.69]){
      m.block(x,.009,.681,.327,.577,.377,m.stone,.253,.235);
      m.drum(x,.584,.681,.134,.119,iron,.193,6,ember);
      m.drum(x,.686,.681,.122,.223,ember,.011,5);
    }
  }
}

function clinic(m:Masonry):void {
  const sheet:Paint=[S.Canvas,0xfff7de];
  // Stretched marquee and side awnings. No new gameplay marker.
  m.block(0,-.014,-.167,2.329,.11,1.961,[S.Wood,0x614833]);
  m.block(0,.05,-.416,2.086,1.063,1.432,sheet,2.021,1.462);
  m.panel(0,.093,.337,1.464,.99,ebony);
  const ridge=1.084+.668*m.pitch;
  // Tensioned canvas drapes away from the ridge. The surgical bays carry a
  // paired sea-green stitch on both slopes, echoed on the later clinic domes.
  for(const sign of [-1,1]){
    const slope=(x:number,z:number,offset=0):Point=>[
      sign*x,ridge-(ridge-1.084)*x/1.282-.123*Math.sin(Math.PI*x/1.282)+offset,z,
    ];
    const patch=(x:number,X:number,z:number,Z:number,p:Paint,k=0)=>{
      if(sign>0)m.face(slope(X,Z,k),slope(X,z,k),slope(x,z,k),slope(x,Z,k),p);
      else m.face(slope(X,z,k),slope(X,Z,k),slope(x,Z,k),slope(x,z,k),p);
    };
    for(let i=0;i<3;i++)patch(i*.427,(i+1)*.427,-1.319,.962,sheet);
    const stitch:Paint=[S.Canvas,0x136269];
    patch(.403,.875,-.399,-.223,stitch,.028);
    patch(.563,.714,-.616,-.397,stitch,.018);
    patch(.563,.714,-.221,-.044,stitch,.018);
    m.panel(sign*1.238,1.026,.96,.052,.079,dyed);
    m.seam([0,ridge,.965],[sign*1.283,1.084,.965],.053,dyed);
  }
  m.seam([0,ridge+.016,-1.346],[0,ridge+.016,.994],.078,team(sheet));
  for(const s of [-1,1]){
    m.block(s*1.037,.079,.611,.113,1.065,.711,sheet);
    m.block(s*1.139,.006,1.307,.071,.916,.07,oak);
    m.block(s*.884,.19,.778,.511,.149,.712,S.Wood);
    m.block(s*.884,.299,.778,.487,.128,.674,sheet);
    m.deck(s*.883,.436,.644,.447,.39,[S.Canvas,0x17616a]);
    m.move(Motion.Breeze,()=>m.panel(s*.584,.169,.397,.318,.853,sheet,.296,-.021));
    if(m.fine)m.block(s*.885,.424,.941,.334,.123,.212,sheet,.316,.172);
    m.bar([s*1.223,1.114,-.957],[s*1.456,.013,-1.351],.031,oak);
  }
  m.at(0,.931,1.092,0,()=>m.block(0,0,0,2.482,.042,.688,sheet),.31);
  m.block(0,.823,1.408,2.48,.065,.041,dyed);
  m.drape(-.884,1.413,1.015,.394,.547);
  if(m.fine){
    // Owner-dyed seam tapes running under tension across both slopes.
    for(const z of [-.854,.32])for(const s of [-1,1]){
      const middle:Point=[s*.641,ridge-.334*m.pitch-.096,z];
      m.seam([0,ridge+.008,z],middle,.059,dyed);
      m.seam(middle,[s*1.292,1.092,z],.059,dyed);
    }
    m.block(0,ridge-.05,.832,.062,.225,.069,m.trim);
    m.block(-1.201,.016,.835,.346,.343,.591,S.Wood);
    for(const x of [-.491,.491])m.block(x,.129,.363,.058,.916,.067,oak);
    m.block(.442,.748,.419,.08,.151,.078,ember);
  }
}

const pool:Paint=[S.Pool,0x92e4e6];
const limestone:Paint=[S.Ashlar,0xffefd7];
const vault:Paint=[S.Arcade,0xe8cda1];

/** The top course turns through the right-hand spillway. Each fall folds
 * over a lower lip, then spills into an open forecourt reservoir. */
function aqueduct(m:Masonry):void {
  const z=-.813;
  m.block(0,.01,0,4.939,.154,4.703,oldStone,4.888,4.659,0,0,limestone);
  m.deck(-.787,.167,1.087,1.896,1.884,[S.Compass,0xbc7751]);
  m.steps(-.787,.009,2.218,1.223,.166,.273,ivory);
  for(const x of [-1.97,-.74,.49,1.72]){
    m.block(x,.159,z,.671,1.338,1.164,m.stone,.418,1.029);
    m.block(x,1.451,z,.565,.142,1.17,ivory,.642,1.234);
    if(m.fine){
      m.block(x,.155,z,.759,.269,1.396,marl,.667,1.236);
      m.panel(x,.409,z+.609,.147,1.068,limestone,.126,-.068);
      m.panel(x,1.451,z+.633,.562,.054,brass);
    }
  }
  for(const x of [-1.355,-.125,1.105]){
    arch(m,x,1.59,z+.549,.392,.179,1.098,undefined,m.fine?7:4);
    if(m.fine)m.block(x,1.986,z+.498,.11,.231,.204,m.trim,.165,.22);
  }
  m.block(-.125,2.081,z,4.463,.16,1.212,limestone);
  m.block(-.125,2.214,z,4.537,.084,1.331,team(ivory,.37));
  m.block(-.125,2.29,z,4.373,.58,1.107,m.stone);
  for(const side of [-1,1])m.at(-.125,0,z,side>0?0:Math.PI,()=>{
    for(const x of [-1.304,0,1.304])m.panel(x,2.303,.558,1.308,.526,vault);
    m.block(0,2.834,.583,4.514,.173,.165,ivory);
    if(m.fine){
      m.panel(0,2.819,.668,4.51,.062,brass);
      for(const x of [-1.976,-.652,.652,1.976]){
        m.block(x,2.258,.549,.175,.835,.318,limestone,.196,.358);
        m.block(x,3.073,.543,.279,.174,.329,ivory,.086,.146,0,0,brass);
      }
    }
  });
  m.deck(-.126,2.889,z,4.334,1.036,pool);
  m.block(-2.307,2.451,z,.201,.574,1.265,m.stone);
  for(const x of [-1.97,.49]){
    m.banner(x,2.286,-.136,.433,1.075);
    if(m.fine)m.panel(x,2.191,-.14,.522,.063,brass);
  }

  const x=1.537;
  const levels=[[2.897,-.33,1.051],[2.074,.34,1.127],[1.185,1.038,1.246],[.333,1.77,1.447]] as const;
  for(let i=1;i<levels.length;i++){
    const [top,lip,narrow]=levels[i-1]!,[bottom,heel,w]=levels[i]!;
    const start=heel-.368, end=i===3 ? 2.163:heel;
    m.block(x,.16,(lip+end)/2,w+.332,bottom-.174,end-lip+.072,limestone);
    m.deck(x,bottom,(start+end)/2,w,end-start+.026,[S.AqueductBasin,0x92e4e6]);
    m.panel(x,bottom-.004,start+.025,w*.865,top-bottom+.005,S.AqueductFall,narrow*.856,lip-start-.046);
    for(const side of [-1,1]){
      const x0=x+side*(w*.5+.053);
      m.block(x0,bottom-.054,(lip+end)/2,.144,.186,end-lip+.12,ivory);
      if(m.fine){
        m.block(x0,bottom-.03,lip+.04,.188,top-bottom+.292,.211,m.stone,.153,.201,0,0,brass);
        m.panel(x0,bottom+.127,lip+.151,.087,top-bottom-.023,brass);
      }
    }
  }
  m.block(x,.16,2.226,1.78,.329,.177,limestone,1.752,.139,0,0,brass);
  if(m.fine)m.panel(x,.18,2.326,1.327,.228,team(ivory,.36));
  // Slender cypress standards and braziers frame the inset sun mosaic.
  for(const side of [-1,1]){
    const x=-.787+side*1.173;
    m.block(x,.154,1.537,.473,.229,1.197,ivory,.423,1.14,0,0,oldStone);
    m.drum(x,.338,1.627,.175,.913,[S.Meadow,0x4b8228],.018,m.fine?7:4,false);
    if(m.fine){
      m.drum(x,.354,1.142,.129,.711,[S.Meadow,0x649233],.014,6,false);
      m.drum(x,.372,1.994,.119,.182,bronze,.179,6,ember);
    }
  }
}

/** A recessed bridge, two chain stays and a short gatehouse give the
 * fortress a readable entrance within its existing four-tile boundary. */
function gatehouse(m:Masonry,keep:boolean):void {
  const y=keep?1.696:1.248;
  const x=keep?.58:.643;
  m.block(0,.019,1.232,1.219,y,.458,m.stone);
  entry(m,0,.104,1.466,.711,1.033,oak,ivory);
  if(keep){
    m.deck(0,.033,1.761,2.478,.434,[S.Pool,0x48524f]);
    m.block(0,.058,1.689,.739,.084,.609,oak);
    m.block(0,1.623,1.234,1.346,.159,.593,marl);
    m.panel(0,1.361,1.478,.998,.216,vault);
    for(const s of [-1,1]){
      m.bar([s*.352,.167,1.926],[s*.383,1.064,1.523],.037,iron);
      if(m.fine){
        m.block(s*.337,.131,1.686,.067,.078,.613,S.Wood);
        m.panel(s*.162,.181,1.485,.046,.64,iron);
        m.block(s*x,.059,1.447,.269,1.831,.341,limestone,.243,.277,0,0,slate);
      }
    }
  }else m.roof(0,y+.016,1.271,1.398,.479,.875,slate,oak,.118);
  for(const s of [-1,1]){
    m.drape(s*x,y+.104,1.641,.302,.801);
    if(m.fine)m.move(Motion.Breeze,()=>m.block(s*.47,y-.58,1.739,.093,.239,.108,[S.Lamp,0xff9637],.115,.109));
  }
}

export function fortress(m:Masonry,keep:boolean,age=6):void {
  const p=periods[age]!;
  const roof=age===6?slate:p.roof;
  const pitch=age===6?1:age===7?.829:age===8?.715:age<13?.581-(age-9)*.062:.582+(age-13)*.119;
  const stone=keep ? m.stone : oldStone;
  const towerHeight=keep ? 2.006 : 1.254;
  const line=1.338, y=keep?1.373:1.053;
  for(let i=0;i<4;i++)m.at(0,0,0,i*Math.PI/2,()=>{
    const z=i===0?1.135:line;
    m.block(0,0,z,2.723,y,.45,stone,2.684,.311,0,0,false);
    m.rail(0,y-.03,z,2.658,.138,.48,team(keep?ivory:oak,.38));
    if(i===0)gatehouse(m,keep);
    else {
      m.panel(0,.427,z+.213,1.481,.65,vault,1.481,-.032);
      const n=m.fine?5:3;
      for(let k=0;k<n;k++){
        const x=1.74*(k/(n-1)-.5);
        // Flat cuts are embedded in the parapet. The inner leaf is kept
        // visible above the yard even when viewed from behind.
        m.panel(x,y+.105,z+.204,.97/n,.217,stone);
        m.deck(x,y+.322,z+.109,.97/n,.19,stone);
        m.at(x,y+.105,z+.014,Math.PI,()=>m.panel(0,0,0,.97/n,.217,stone));
      }
    }
    const n=m.fine?9:6;
    m.drum(line,0,line,.529,towerHeight,stone,.392,n,false);
    m.drum(line,towerHeight-.081,line,.423,.216,team(keep?ivory:oak,.39),.503,n,keep?marl:oak);
    if(keep){
      if(m.fine){
        for(let j=0;j<6;j++){
          const a=TAU*j/6;
          m.at(line+.395*Math.sin(a),towerHeight+.12,line+.395*Math.cos(a),a,()=>{
            m.block(0,0,0,.206,.214,.17,stone);
          });
        }
        m.panel(line,.945,line+.476,.091,.396,ebony,.088,-.03);
        m.at(line,0,line,Math.PI/2,()=>m.panel(0,.945,.476,.091,.396,ebony,.088,-.03));
      }else {
        for(let j=0;j<4;j++)m.at(line,0,line,j*TAU/4,()=>{
          m.panel(0,towerHeight+.126,.398,.302,.187,stone);
          m.deck(0,towerHeight+.313,.311,.302,.178,stone);
        });
      }
    }else{
      m.block(line,towerHeight,line,.744,.463,.744,S.Wood);
      m.panel(line,towerHeight+.284,line+.376,.48,.136,age===6?ebony:p.pane);
      m.roof(line,towerHeight+.485,line,1.067,.519*pitch,1.067,roof,age===6?oak:p.frame,.49);
      if(age>=9)m.panel(line,towerHeight+.436,line+.538,.753,.043,p.accent);
    }
  });
  if(keep){
    m.block(0,.015,-.386,1.539,2.846,1.434,m.stone);
    m.block(0,2.738,-.386,1.656,.215,1.537,team(ivory,.39));
    m.block(0,2.939,-.386,1.241,.417,1.208,limestone);
    m.roof(0,3.351,-.386,1.445,.876*pitch,1.384,roof,brass,age>=13?.367:.096);
    for(let i=0;i<4;i++)m.at(0,0,-.386,i*Math.PI/2,()=>{
      m.panel(0,1.942,i%2?.776:.724,1.019,.747,age>=9?p.pane:vault);
      m.block(.642,2.558,.628,.306,.749,.332,m.stone);
      m.block(.642,3.241,.628,.366,.149,.372,limestone);
      if(m.fine){
        m.block(.642,3.387,.628,.357,.402*pitch,.36,roof,.041,.043,0,0,p.accent);
        m.panel(0,2.953,i%2?.627:.611,.742,.353,vault);
      }
      if(age>=9)m.panel(0,2.839,i%2?.836:.777,1.26,.057,p.accent);
    });
    m.drape(0,2.888,.434,.489,.965);
    const peak=3.351+.876*pitch*m.pitch;
    m.block(0,peak-.033,-.386,.078,.238,.078,brass,.046,.046);
    m.face([0,peak+.181,-.386],[.538,peak+.139,-.394],[0,peak+.469,-.386],undefined,S.Banner);
    m.face([0,peak+.469,-.386],[.538,peak+.139,-.394],[0,peak+.181,-.386],undefined,S.Banner);
  }else{
    m.block(0,0,-.749,1.469,1.124,.858,S.Wood);
    m.roof(0,1.126,-.743,1.691,.591*pitch,1.114,roof,age===6?oak:p.frame,.209);
    m.deck(0,.041,.141,1.839,1.316,[S.Compass,0xb59673]);
    m.block(0,.012,.06,.073,2.746,.073,brass);
    m.banner(0,2.691,.129,.664,.991);
    if(age>=7){
      m.block(0,2.746,.06,.125,.246,.125,p.frame,.043,.043,0,0,p.accent);
      m.panel(0,.329,-.305,1.089,.639,p.pane);
    }
  }
}

export const civicBuilders={
  research_hall:academy, war_crucible:crucible, mercenary_guild:guild, guard_tower:guard,
  field_clinic:clinic, wonder_grand_aqueduct:aqueduct,
  citadel_fort:(m:Masonry)=>fortress(m,false),
  castle_keep:(m:Masonry)=>fortress(m,true),
};
