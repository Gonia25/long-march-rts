/** Flint and Smelt workshops. Unfinished sites continue to use the common
 * construction pipeline. None of the dressing here creates an occupant. */
import { Masonry, Motion, S, TAU, dyed, ebony, iron, oak, team, type Paint, type Point } from "./masonry";
import { periods } from "./periods";

const straw:Paint=S.Thatch;
const clay:Paint=[S.Concrete,0xc9572b];
const cord:Paint=[S.Canvas,0xb8955f];
const rubble:Paint=[S.Fieldstone,0xc4b29e];

const water:Paint=[S.Pool,0x9de4e4];
const wick:Paint=[S.Lamp,0xff9632];

function cask(m:Masonry,x:number,y:number,z:number,r:number,h:number):void {
  const n=m.fine ? 7 : 5;
  m.drum(x,y,z,r,h,S.Wood,r*.924,n,oak);
  if(m.fine)m.panel(x,y+h*.68,z+r*.963,r*.946,.046,iron);
}

// Wrap the loose cut reed over a circular eave. Only the exposed upper layer
// gets individually uneven ends. The dark underside sits on the timber frame.
function thatch(m:Masonry,x:number,y:number,z:number,r:number,h:number):void {
  const n=m.fine?12:7,t=h*m.pitch;
  if(m.fine)m.drum(x,y-.051,z,r*.947,.084,oak,r,n,false);
  m.drum(x,y-.016,z,r,t+.028,straw,r*.09,n,oak);
  if(m.fine){
    for(let i=0;i<n;i++){
      const edge=(k:number):Point=>[x+r*Math.sin(k*TAU/n),y+.028,z+r*Math.cos(k*TAU/n)];
      const a=edge(i),b=edge(i+1),t=(i+.5)*TAU/n;
      m.face([x+r*1.016*Math.sin(t),y-.052-.067*Math.abs(Math.sin(i*31)),z+r*1.016*Math.cos(t)],
        b,a,undefined,straw,.154,.178,0,.771);
    }
    m.drum(x,y+t-.029,z,r*.126,.123,team(cord),r*.094,6);
  }
}

function well(m:Masonry):void {
  const n=m.fine?12:8;
  const pivot=1.58;
  // A hollow ring, its dark return and a water line set below the lip.
  m.drum(0,-.06,0,.71,.711,S.Fieldstone,.62,n,false);
  m.lathe(0,0,0,[[.62,.65],[.42,.65],[.42,.38]],n,rubble,water);
  // A cut-stone spout and a separate collecting trough below it.
  m.block(0,.041,.752,.891,.208,.466,rubble,.859,.439,0,0,water);
  m.block(0,.489,.655,.236,.137,.269,oak,.218,.221,0,0,water);
  m.panel(0,.243,.886,.182,.374,S.Cascade,.157,-.119);
  if(m.fine){
    for(let i=0;i<8;i++)m.at(0,0,0,TAU*i/8,()=>{
      m.deck(0,.659,.487,.043,.144,oak);
      m.panel(0,.271,.684,.328,.046,oak,.328,-.007);
    });
  }
  for(const s of [-1,1]){
    for(const z of [-.52,.52])m.bar([.765*s,0,z],[.69*s,pivot+.09,0],.118,S.Wood);
    if(m.fine){
      m.block(.69*s,pivot-.099,0,.231,.153,.245,team(cord));
      m.bar([.596*s,pivot+.106,.129],[.781*s,pivot-.116,.139],.043,cord);
      m.bar([.01,pivot-.063,0],[.141*s,1.117,0],.021,cord);
    }
  }
  m.at(-.91,pivot,0,0,()=>{
    m.drum(0,0,0,.086,1.82,S.Wood,.082,m.fine?7:4,oak);
    m.drum(0,.787,0,.116,.254,cord,.112,m.fine?7:4);
    if(m.fine)m.drum(0,.891,0,.128,.079,team(cord,.53),.131,7,false);
  },0,-Math.PI/2);
  if(!m.fine)m.block(.01,1.12,0,.032,.47,.032,cord);
  m.move(Motion.Breeze,()=>m.drum(.01,.88,0,.117,.26,S.Wood,.156,6,ebony));
  if(m.fine){
    m.move(Motion.Breeze,()=>m.drum(.01,1.064,0,.157,.041,iron,.16,6,false));
    m.lathe(-.64,0,.59,[[.121,0],[.22,.21],[.20,.39],[.11,.49],[.13,.54]],8,clay,ebony);
    m.drum(.65,0,.675,.15,.24,S.Concrete,.188,7,ebony);
  }
  m.banner(.411,pivot-.035,.05,.291,.458);
}

function dock(m:Masonry):void {
  // Wide working pier. Legs extend below water level. The inclined plank
  // remains inside the placement rectangle when this borders a dry tile.
  m.block(0,.157,-.27,2.77,.19,1.991,team(oak,.61),2.77,1.991,0,0,false);
  m.at(0,.36,-.27,Math.PI/2,()=>m.block(0,0,0,2.02,.075,2.78,S.Wood));
  for(const x of [-1.29,0,1.29])for(const z of [-1.24,.679]){
    const h=.756+.036*x;
    m.block(x,-.27,z,.159,h+.27,.159,S.Wood,.143,.144);
    if(m.fine)m.panel(x,h-.14,z+.079,.151,.061,team(cord));
  }
  m.at(.47,.245,1.048,0,()=>{
    m.block(0,-.045,0,.813,.098,.863,S.Wood);
    if(m.fine)for(let n=0;n<4;n++)m.block(0,.051,-.306+.19*n,.806,.036,.029,oak);
  },.441);
  cask(m,.941,.42,-.807,.224,.48);
  if(m.fine)cask(m,.435,.42,-.883,.162,.39);
  m.block(-.62,.406,-.693,.958,.304,.677,S.Wood,.98,.703,0,0,oak);
  for(const x of [-1.056,-.177]){
    m.bar([x,.411,.084],[x,1.43,-.194],.076,S.Wood);
    if(m.fine){
      m.bar([x,.411,-.498],[x,1.43,-.194],.076,oak);
      m.block(x,1.296,-.194,.12,.092,.145,cord);
    }
  }
  m.block(-.633,1.363,-.194,1.122,.066,.081,S.Wood);
  if(m.fine){
    m.bar([-.055,.533,-1.247],[.033,.636,-1.247],.059,cord);
    m.bar([-1.298,.61,-1.245],[.019,.673,-1.245],.068,S.Wood);
    m.bar([.019,.673,-1.245],[1.308,.621,-1.245],.066,S.Wood);
    // Split fish hung on the boom. Alternate the length and skin.
    for(let i=0;i<4;i++){
      const x=-.968+.147*i, h=.312+.099*Math.sin(i*1.66);
      m.lathe(x,1.375,-.185,[[.023,-h],[.069,-h*.62],[.023,-.082],[.062,0]],4,
        i%2 ? S.Dome : [S.Metal,0xac8e64]);
    }
  }
  m.banner(-.269,1.355,-.12,.31,.51);
  m.block(.979,.434,.167,.229,1.294,.211,oak,.117,.143);
  m.drum(.979,1.703,.167,.158,.332,wick,.149,5);
  m.drum(.979,2.025,.167,.261,.195,straw,.025,5);
  // A tiny half-rigged fishing hull, bobbing beside the sloping slip.
  m.move(Motion.Hover,()=>{
    m.block(-.712,.016,1.036,.697,.197,.229,oak,1.188,.473);
    if(m.fine){
      m.deck(-.737,.223,1.042,.816,.311,ebony);
      for(const x of [-.949,-.697,-.441])m.deck(x,.232,1.042,.087,.383,cord);
    }
  });
}

export function stoneWall(m:Masonry,age=2):void {
  // The untinted coping meets the next wall at exactly the same height.
  m.block(0,-.069,0,1,1.061,.53,rubble,1,.408,0,0,false);
  m.block(0,.984,0,1,.19,.462,S.Fieldstone,1,.436);
  if(m.fine){
    m.block(-.238,1.151,0,.50,.083,.414,rubble,.433,.384);
    m.block(.249,1.151,0,.431,.055,.414,S.Fieldstone,.415,.391);
  }
  // The cut-stone milestone is visible from either approach, including
  // at combat zoom. Keep the coping clear, reserving flags for the gate.
  if(age===2)for(const angle of [0,Math.PI])m.at(0,0,0,angle,()=>{
    if(m.fine)m.panel(0,.492,.242,.261,.397,dyed,.256,-.021);
    m.panel(0,.532,.248,.221,.309,S.Guard,.207,-.018);
  });
  m.rail(0,.897,0,1,.063,.441,team(rubble,.68));
  if(age>2){
    // The stone body still meets the next section. New masonry is
    // confined to the pier so adjacent diagonal sections cannot cross it.
    const p=periods[age]!;
    const h=age<6?.167+.043*(age-3):age<9?.354-.072*(age-6):
      age<13?.153+.044*(age-9):.213+.063*(age-13);
    m.block(0,.021,0,.443,1.203,.659,age<5?rubble:m.stone,.341,.521,0,0,false);
    m.block(0,1.193,0,.369,h,.566,p.frame,age===6||age>=15?.096:.279,.338,0,0,p.accent);
    for(const angle of [0,Math.PI])m.at(0,0,0,angle,()=>{
      m.panel(0,.654,.299,.234,.473,S.Guard,.29,-.026);
      if(age>=9)m.panel(0,1.122,.278,.303,.063,p.accent);
    });
  }
}

function gate(m:Masonry):void {
  for(const s of [-1,1]){
    const x=1.11*s;
    m.block(x,0,0,.775,.885,.878,S.Fieldstone,.637,.689);
    m.block(x,.819,0,.607,1.016,.566,S.Wood);
    m.block(x,1.586,0,.65,.112,.619,team(oak),.65,.619,0,0,false);
    if(m.fine){
      for(let i=-1;i<=1;i++)m.block(x+.188*i,1.817,0,.177,.196,.47,S.Wood,.035,.173);
      m.banner(x,1.626,.341,.344,.563);
      m.block(.738*s,.51,0,.195,.079,.576,cord);
      m.block(.738*s,1.716,0,.213,.112,.589,cord);
    }
    m.block(s*.738,.017,0,.174,1.883,.541,S.Wood);
    m.gateLeaf(s,()=>{
      m.gateRail(s*.337,.03,0,.655,1.491,.193,S.Wood);
      m.bar([s*.034,.291,.152],[s*.661,1.316,.152],.078,oak);
      if(m.fine){m.bar([s*.034,.291,-.152],[s*.661,1.316,-.152],.078,oak);for(const y of [.307,1.226])m.panel(s*.561,y,.105,.186,.082,iron);}
      for(const y of [.191,1.342])m.gateRail(s*.358,y,0,.716,.134,.322,oak);
      m.gateSealHalf(s,.819,.181,.278,.251,.091,m.fine?10:6,iron,S.Guard);
      m.panel(s*.00725,.555,.284,.0145,.538,ebony);
    });
  }
  m.block(0,1.531,0,1.778,.179,.319,dyed);
  if(m.fine)m.block(0,1.671,0,1.802,.053,.365,cord);
}

function watch(m:Masonry):void {
  m.block(0,0,0,1.488,.18,1.488,rubble,1.37,1.37);
  for(const x of [-1,1])for(const z of [-1,1]){
    m.bar([x*.612,.04,z*.612],[x*.478,2.201,z*.478],.137,S.Wood);
    if(m.fine){
      m.block(.602*x,0,.602*z,.291,.298,.291,S.Fieldstone,.236,.233);
      m.block(.495*x,1.272,.495*z,.172,.092,.171,cord);
    }
  }
  m.block(0,1.287,0,1.456,.159,1.456,S.Wood);
  for(let s=0;s<4;s++)m.at(0,0,0,s*Math.PI/2,()=>{
    m.bar([-.58,.248,.589],[.535,1.371,.537],.072,oak);
    m.rail(0,1.611,.539,1.17,.108,.076,team(S.Wood));
    if(m.fine)m.panel(0,1.439,.579,1.087,.19,oak);
  });
  thatch(m,0,2.161,0,.99,.694);
  m.drape(.278,1.656,.748,.489,.788);
  const peak=2.161+.694*m.pitch;
  m.block(0,peak-.013,0,.054,.618,.061,oak);
  m.face([0,peak+.211,0],[.718,peak+.322,-.07],[0,peak+.583,0],undefined,S.Banner);
  m.face([0,peak+.583,0],[.718,peak+.322,-.07],[0,peak+.211,0],undefined,S.Banner);
  m.move(Motion.Breeze,()=>m.block(0,1.707,0,.194,.317,.188,wick,.134,.146));
  if(m.fine){
    for(const x of [-.474,-.130])m.bar([x,0,.93],[x,1.462,.714],.055,S.Wood);
    for(let i=1;i<=6;i++)m.rail(-.303,i*.217,.936-.033*i,.388,.048,.054,oak);
    for(let i=0;i<4;i++)m.at(0,0,0,i*TAU/4+.785,()=>{
      m.seam([0,2.157+.694*m.pitch,0],[0,2.179,.993],.042,oak);
    });
  }
}

function stable(m:Masonry):void {
  const roofHeight=1.56;
  m.block(0,0,-.358,2.547,.164,1.877,rubble);
  m.block(0,.11,-1.189,2.463,1.457,.098,S.Wood);
  m.block(-1.158,.12,-.33,.121,1.44,1.754,S.Wood);
  for(const x of [-1.182,0,1.182]){
    m.block(x,.041,.455,.171,1.564,.165,S.Wood);
    if(m.fine){
      m.block(x,.051,-.24,.076,.763,1.858,oak);
      m.block(x,1.25,.457,.19,.113,.194,cord);
      m.bar([x,1.088,.45],[x,1.551,.756],.091,oak);
    }
  }
  m.block(0,1.428,.451,2.602,.151,.223,S.Wood);
  // The gable is open above the stalls. A lintel and the timber at either
  // edge carry the weight instead of a painted triangle closing the opening.
  const peak=roofHeight+.674*m.pitch, eave=roofHeight;
  for(const s of [-1,1]){
    const x=s*1.382;
    const shoulder:Point=[x,eave,.735],top:Point=[0,peak,.735];
    const rear:Point=[x,eave,-1.387],crest:Point=[0,peak,-1.387];
    if(s>0)m.face(shoulder,rear,crest,top,S.Wood);
    else m.face(rear,shoulder,top,crest,S.Wood);
    m.bar(shoulder,top,.116,oak);
    m.block(x,eave-.073,-.323,.096,.122,2.12,team(oak));
    if(m.fine){
      m.bar(rear,crest,.111,oak);
      for(const z of [.237,-.421,-.999]){
        m.seam([0,peak,z],[x,eave,z],.063,oak);
        m.block(x,eave-.081,z,.134,.162,.083,cord);
      }
    }
  }
  m.block(0,peak-.06,-.323,.111,.148,2.231,S.Wood);
  m.block(0,1.552,.479,.091,peak-1.551,.094,oak);
  m.block(0,eave-.132,.711,2.699,.144,.116,team(oak));
  for(const s of [-1,1]){
    const x=1.232*s;
    for(const f of m.fine?[.30,.602]:[.538]){
      m.block(x,f,.872,.058,.079,.955,S.Wood);
      m.rail(.81*s,f,1.282,.827,.083,.058,team(oak,.53));
    }
    m.block(x,0,1.275,.116,.849,.122,S.Wood);
    m.block(.415*s,0,1.275,.116,.811,.122,S.Wood);
  }
  m.drape(.079,1.462,.799,.479,.856);
  // A horse-head carving hangs under the open truss above the trough.
  m.block(.578,.149,.381,.363,.723,.538,oak,.298,.487);
  m.block(.578,.771,.488,.237,.422,.284,S.Wood,.186,.199,0,.181);
  m.block(.578,1.017,.781,.217,.151,.398,oak,.206,.317);
  m.panel(.578,1.022,.986,.172,.108,ebony);
  m.halo(0,.031,.173,1.109,.091,[S.Concrete,0xa87242],m.fine?14:7);
  if(m.fine){
    // Feed trough and two coils of straw beneath the eaves.
    m.block(-.718,.219,.555,.669,.307,.383,S.Wood,.747,.452);
    m.block(-.718,.513,.555,.66,.063,.369,straw,.518,.249);
    for(const x of [.389,.817])m.drum(x,.163,-.12,.20,.551,straw,.222,6,S.Canvas);
    cask(m,1.057,.002,.804,.172,.419);
  }
}

export function timberFort(m:Masonry,age=3):void {
  const p=periods[age]!;
  // Stockade, corner lookouts, entry lintel and a raised inner lodge.
  for(let j=0;j<4;j++)m.at(0,0,0,j*Math.PI/2,()=>{
    const wall=(x:number,w:number)=>{
      m.block(x,0,1.628,w,1.238,.177,S.Wood);
      m.block(x,.961,1.626,w,.091,.23,team(oak,.45));
      if(m.fine){
        m.block(x,.288,1.626,w,.09,.218,oak);
        // Split stake points into two planes, never a stack of tiny boxes.
        const count=Math.round(w*4.55);
        for(let i=0;i<count;i++){
          const l=x-w/2+i*w/count,r=l+w/count;
          const tip:Point=[(l+r)*.5,1.346+.053*Math.sin(47*i),1.628];
          m.face([l,1.228,1.72],[r,1.228,1.72],tip,undefined,S.Wood,.21,.28);
          m.face([r,1.228,1.534],[l,1.228,1.534],tip,undefined,oak,.2,.28);
        }
      }
    };
    if(!j){ wall(-1.004,.968); wall(1.004,.968); }
    else wall(0,2.914);
    m.block(1.398,0,1.398,.677,1.799,.68,S.Wood,.615,.61,0,0,false);
    m.block(1.398,1.705,1.398,.81,.328,.81,team(oak,.56));
    if(m.fine){
      for(const x of [-1,1])for(const z of [-1,1])m.block(1.398+x*.302,2.023,1.398+z*.302,.068,.381,.068,oak);
    }else m.block(1.398,2.023,1.398,.376,.359,.376,oak);
    // Retain the timber and stake points. The elevated watch shelters
    // borrow rooflines, shutters and lamps from the neighbouring town.
    if(age<9){
      const rise=age===3?.498:age===4?.613:age===5?.344:age===6?.736:age===7?.471:.297;
      m.block(1.398,2.341,1.398,1.113,rise*m.pitch,1.117,age===3?straw:p.roof,age===3?0:.109,age===3?0:age===5?.852:.181);
    }else{
      const h=age<13?.316-(age-9)*.053:.172+.082*(age-13);
      m.block(1.398,2.341,1.398,1.113,h,1.117,p.roof,age<=12?.83:.367,.743,0,0,p.frame);
      m.panel(1.398,2.046,1.703,.613,.285,p.pane);
      m.panel(1.398,2.344,1.96,.695,.046,p.accent,.691,-.022);
    }
    if(m.fine)m.block(1.398,2.325,1.398,1.117,.063,1.113,oak,1.107,1.087,0,0,false);
  });
  m.drum(0,0,-.473,.842,1.106,S.Wood,.78,m.fine?10:6,false);
  thatch(m,0,1.073,-.473,.975,.832);
  for(const s of [-1,1]){
    m.block(s*.543,0,1.688,.188,1.711,.274,S.Wood);
    m.banner(s*.798,1.38,1.779,.367,.832);
  }
  m.block(0,1.362,1.645,1.622,.213,.307,oak);
  m.panel(0,.009,1.59,1.006,1.403,oak);
  m.panel(0,1.268,1.879,.342,.526,S.Guard,.563);
  for(const s of [-1,1]){
    const a:Point=[s*.206,1.773,1.885],b:Point=[s*.324,1.747,1.873],c:Point=[s*.469,1.986,1.844];
    m.face(a,b,c,undefined,cord);
    m.face(c,b,a,undefined,cord);
  }
  if(m.fine){
    m.block(0,1.542,1.646,1.56,.064,.354,cord);
    for(const x of [-.44,.44])m.bar([0,.26,1.611],[x,1.284,1.611],.075,S.Wood);
  }
}

export const dawnBuilders = {
  water_well: well, dockyard:dock, stone_wall:stoneWall, wall_gate:gate,
  watchtower:watch, corral_stables:stable, timber_fort:timberFort,
};
