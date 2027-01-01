/** Earthworks, manufactories and mechanized defenses. The same narrow atlas
 * strips are indexed across lights, beams, inclined housings and ramparts. */
import { Masonry, Motion, S, TAU, brass, dyed, ebony, ember, iron, oak, steel, team, type Paint, type Point } from "../era2/masonry";
import { entry } from "../era2/civicBuilders";
import { periods, sides } from "../era2/periods";

const earth:Paint=[S.Fieldstone,0x6d6341];
const masonry:Paint=[S.Ashlar,0xa3a19f];
const brick:Paint=[S.Ashlar,0x994631];
const band:Paint=[S.Metal,0x938779];
const cement:Paint=[S.Concrete,0xa59e94];
const sand:Paint=[S.Canvas,0x896a46];
const slate:Paint=[S.Shingles,0x394159];
const olive:Paint=[S.Metal,0x484838];
const rust:Paint=[S.Metal,0xa64022];

function flag(m:Masonry,x:number,y:number,z:number,h:number):void {
  m.block(x,y,z,.046,h,.046,iron);
  const a:Point=[x,y+h*.59,z],b:Point=[x+h*.51,y+h*.541,z-.054];
  const A:Point=[x,y+h,z],B:Point=[x+h*.51,y+h*.937,z-.054];
  m.face(a,b,B,A,S.Banner);
  m.face(b,a,A,B,S.Banner);
}

export function cannon(m:Masonry,age=7):void {
  const p=periods[age]!;
  const n=m.fine?12:7;
  m.drum(0,0,0,.962,1.378,m.stone,.727,n,false);
  if(m.fine)m.drum(0,1.316,0,.839,.111,team(masonry),.844,n,false);
  m.drum(0,1.373,0,.797,.192,m.stone,.799,n,oak);
  // Low, wide parapet pierced by three fixed cannon mouths.
  for(let i=0;i<6;i++)m.at(0,1.527,0,TAU*i/6,()=>{
    m.block(0,0,.66,.402,.268,.248,m.stone);
    if(m.fine)m.block(.297,.013,.49,.172,.113,.191,oak);
    if(i%2===0||m.fine)m.at(.29,.156,.513,.435,()=>{
      m.drum(0,0,0,.119,.389,iron,.089,m.fine ? 7:5,ebony);
      if(m.fine)m.drum(0,.334,0,.107,.046,steel,.106,7,false);
    },1.415);
  });
  m.drape(-.176,1.433,.873,.358,.818);
  // Carved shield with a gold bird relief and a projecting boss.
  m.panel(.274,.368,.933,.421,.923,S.Guard,.671,-.118);
  if(m.fine){
    m.block(.275,.899,.833,.118,.226,.221,brass,.037,.122);
    for(const s of sides)m.seam([.274+s*.336,1.289,.821],[.274+s*.206,.371,.943],.052,brass);
  }
  if(age>7){
    // A lantern above the parapet keeps the historic bronze mouths
    // legible. The pennant remains visible above the shelter in every age.
    const height=age<13?.647-(age-8)*.064:.513+(age-13)*.113;
    m.drum(0,1.557,0,.371,height,p.pane,.32,m.fine?7:6,p.frame);
    if(age===8)m.dome(0,1.548+height,0,.397,.296,p.roof,m.fine?9:6);
    else m.drum(0,1.548+height,0,.386,.239,p.roof,age>=15?.113:.336,m.fine?7:6,p.accent);
    flag(m,-.022,1.758+height,0,.734);
  }else flag(m,-.077,1.542,-.252,.901);
  if(m.fine){
    m.block(-.608,0,.477,.673,.634,.683,masonry);
    m.roof(-.61,.633,.477,.758,.297,.754,age===7?m.tile:p.roof,oak,0);
    m.panel(-.634,.017,.824,.293,.506,ebony);
  }
}

/** A six-point star is concave. Build a continuous stepped perimeter around
 * its centre, without overlapping square towers or a polygon triangulator. */
export function starFort(m:Masonry,age=8):void {
  const p=periods[age]!;
  const n=12;
  function at(i:number,y:number,shrink:number):Point {
    const a=TAU*(i+1)/n;
    const r=(i%2===0?1.984:1.258)*shrink;
    return [r*Math.sin(a),y,r*Math.cos(a)];
  }
  for(let i=0;i<n;i++){
    const edge=(s0:number,y0:number,s1:number,y1:number,p:Paint)=>{
      m.face(at(i,y0,s0),at(i+1,y0,s0),at(i+1,y1,s1),at(i,y1,s1),p);
    };
    edge(1,-.04,.905,.674,masonry);
    edge(.905,.674,.914,.748,team(m.stone,.46));
    edge(.914,.748,.824,.748,age===8?m.stone:p.frame);
    edge(.824,.748,.807,.58,earth);
    m.face(at(i,.58,.807),at(i+1,.58,.807),[0,.58,0],undefined,earth);
    if(m.fine&&i%2===0){
      const [x,y,z]=at(i,.586,.642);
      m.at(x,y,z,TAU*(i+1)/n,()=>{
        m.block(0,0,0,.253,.152,.374,oak);
        m.at(0,.188,.039,0,()=>m.drum(0,0,0,.09,.589,iron,.062,6,ebony),1.349);
      });
    }
    if(m.fine && i%4===0){
      const [x,y,z]=at(i,.748,.869);
      flag(m,x-.132,y,z,.529);
    }
  }
  // Keep the square clear. The central barracks faces a paved wind rose.
  m.block(0,.509,-.729,1.431,.589,.673,m.stone);
  if(age===8)m.roof(0,1.097,-.729,1.492,.451,.766,slate,steel,.197);
  else if(age<13){
    const h=.492-.081*(age-9);
    for(const s of sides)m.block(s*.364,1.097,-.729,.723,h,.766,p.roof,
      age<11?.173:.517,.73,.081,0,p.frame);
  }else{
    const h=.446+.127*(age-13);
    m.block(0,1.097,-.729,1.618,h,.778,p.pane,1.273,.473,0,0,p.roof);
    m.block(0,1.094+h,-.729,1.427,.118,.612,p.frame,1.018,.427,0,0,p.accent);
  }
  m.panel(0,.664,-.371,1.184,.321,age===8?S.Arcade:p.pane);
  m.deck(0,.592,.227,1.187,1.153,[S.Compass,0xdcaf78]);
  m.block(0,0,1.087,.884,.839,.462,masonry);
  entry(m,0,.027,1.324,.427,.666,oak);
  m.drape(.003,1.316,-.292,.303,.517);
  if(!m.fine)for(const s of sides)flag(m,1.591*s-.096,.749,.018,.538);
}

function sovereign(m:Masonry):void {
  // The colonnade is the base of a gilded crown and openwork finial.
  m.block(0,0,-.101,4.475,.671,3.948,earth,4.22,3.713);
  m.block(0,.438,-.103,4.177,.768,3.644,masonry,3.882,3.286);
  m.block(0,1.173,-.103,3.965,.162,3.416,team(m.stone,.38));
  for(const s of [-1,1]){
    for(const z of [-1.522,1.277]){
      m.at(s*1.799,.237,z,s*(z<0?-.237:.237),()=>{
        m.block(0,0,0,1.054,1.12,1.116,masonry,.784,.84);
        m.block(0,1.107,0,.881,.163,.934,m.stone,.89,.927,0,0,earth);
        if(m.fine)flag(m,-.113,1.228,0,.729);
      });
    }
    m.block(s*1.121,1.301,-.126,1.142,.919,1.934,m.stone);
    m.roof(s*1.121,2.231,-.126,1.276,.438,2.107,slate,ivoryTrim,.18);
    m.panel(1.121*s,1.522,.853,.951,.54,[S.Arcade,0xecc78f]);
    if(m.fine)for(let j=-1;j<=1;j++){
      m.at(s*1.695,1.694,j*.56-.141,s*Math.PI/2,()=>m.panel(0,-.216,0,.239,.51,ebony));
    }
    m.drape(s*.993,1.297,1.759,.443,.982);
    m.banner(s*.753,2.733,1.128,.451,1.336);
    if(m.fine)flag(m,s*.937-.133,1.306,1.352,.686);
  }
  m.block(0,1.309,-.028,1.444,1.388,2.099,m.stone);
  m.block(0,2.651,-.028,1.612,.139,2.158,ivoryTrim);
  const n=m.fine?14:8;
  m.drum(0,2.767,-.154,.691,.616,S.Arcade,.603,n,false);
  m.lathe(0,3.361,-.154,[[.731,0],[.595,.357],[.281,.749]],n,slate);
  m.drum(0,4.087,-.154,.374,.207,brass,.491,n,[S.Metal,0xb33629]);
  for(let i=0;i<8;i++)m.at(0,4.269,-.154,i*TAU/8,()=>{
    m.face([-.196,0,.453],[.196,0,.453],[0,i%2?.326:.536,.526],undefined,brass);
    m.face([.196,0,.453],[-.196,0,.453],[0,i%2?.326:.536,.526],undefined,brass);
    if(m.fine && i%2===0)m.drum(0,.417,.506,.063,.151,brass,.019,5);
  });
  m.drum(0,4.279,-.154,.172,.847,brass,.016,6);
  if(m.fine){
    m.halo(0,3.368,-.154,.702,.174,brass,18);
    for(let i=0;i<8;i++)m.at(0,3.369,-.154,i*TAU/8,()=>{
      m.seam([0,0,.741],[0,.362,.609],.047,brass);
      m.seam([0,.362,.609],[0,.764,.282],.047,brass);
    });
    m.deck(0,1.355,1.592,1.239,.718,S.Compass);
    m.panel(0,2.239,1.038,1.332,.349,S.Arcade);
  }
  entry(m,0,1.31,1.026,.637,1,oak);
  m.block(0,.187,1.674,1.331,1.161,.679,m.stone);
  entry(m,0,.213,2.018,.74,.884,oak);
  m.steps(0,0,2.019,1.174,.239,.404);
  m.drape(0,2.71,1.108,.396,.686);
}
const ivoryTrim:Paint=[S.Concrete,0xfff9dd];

export function concreteWall(m:Masonry,age=9):void {
  const p=periods[age]!;
  m.block(0,-.057,0,1,1.262,.433,cement,1,.291,0,0,false);
  m.block(0,1.184,0,1,.098,.355,S.Concrete);
  m.block(0,-.047,0,.295,1.381,.683,cement,.211,.423);
  m.block(0,.884,0,.231,.182,.508,dyed);
  for(const a of [0,Math.PI])m.at(0,0,0,a,()=>{
    // Follow the batter of each slab. The post interrupts the painted
    // stripe, with the cast-in number on the projecting face below it.
    m.panel(0,.962,.167,1,.142,S.Chevron,1,-.008);
    m.panel(0,.394,.309,.24,.347,S.Stencil,.217,-.033);
  });
  if(age>9){
    const height=age<13?.263-(age-10)*.064:.178+.047*(age-13);
    m.block(0,1.271,0,.352,height,.541,p.frame,age>14?.149:.289,.416,0,0,p.roof);
    for(const a of [0,Math.PI])m.at(0,0,0,a,()=>m.panel(0,1.285,.273,.242,height*.6,p.accent,.193,-.037));
  }
  if(m.fine){
    if(age===9)m.block(0,1.285,0,.254,.092,.474,S.Concrete);
    for(const x of [-.326,.326])m.panel(x,.372,.196,.067,.154,iron,.066,-.011);
  }
}

function chimney(m:Masonry,x:number,z:number,r:number,h:number):void {
  const n=m.fine?9:6;
  m.drum(x,.143,z,r*1.16,h-.143,brick,r*.798,n,false);
  m.drum(x,h-.103,z,r*.952,.177,team(iron,.68),r*.934,n,ebony);
  if(m.fine){
    for(const step of [.65,.825])m.drum(x,h*step,z,r*(1.225-step*.349),.074,steel,r*(1.225-step*.349),n,false);
  }
}

export function plant(m:Masonry,age=10):void {
  const p=periods[age]!;
  const wall:Paint=age===10?[S.Ashlar,0x8f4632]:p.wall;
  m.block(0,.003,0,2.771,.173,2.722,cement);
  m.block(-.404,.161,0,1.701,1.337,2.31,wall,1.701,2.31,0,0,false);
  const ridge=age===10?1.492+.624*m.pitch:age===11?2.093:1.946;
  if(age===10){
    m.roof(-.404,1.492,0,1.875,.624,2.505,S.Tin,iron,0);
    m.block(-.404,ridge-.25,-.066,.57,.384,1.808,team(steel,.41));
    if(m.fine)m.roof(-.404,ridge+.133,-.066,.692,.159,1.947,S.Tin,iron,0);
  }else if(age===11){
    for(const z of [-.751,0,.751])m.block(-.404,1.487,z,1.878,.631,.752,p.roof,1.868,.024,0,-.343,S.Furnace);
  }else{
    m.block(-.404,1.492,0,1.918,.397,2.488,p.pane,1.728,2.311,0,0,p.roof);
    m.block(-.404,1.876,0,.859,.314,2.012,S.Vent,.732,1.894,0,0,p.frame);
  }
  entry(m,-.413,.168,1.159,.672,1.124,ebony,wall);
  m.panel(-.413,.182,1.181,.658,.788,S.Furnace);
  m.at(-.413,.911,1.246,0,()=>m.drum(0,0,0,.522,.128,p.frame,.469,m.fine?14:8,S.Turbine),Math.PI/2);
  m.drape(-1.038,1.467,1.196,.368,.699);
  // Two unbroken strips follow the pipe rack to the flywheel.
  m.panel(.173,.433,1.174,.307,.083,[S.Current,0xff8826]);
  m.deck(.379,.191,1.273,.951,.077,[S.Current,0xffab22]);
  chimney(m,.826,-.846,.282,3.417);
  chimney(m,.896,-.091,.267,2.955);
  m.drum(.877,.142,.837,.443,1.065,band,.413,m.fine?10:7,S.Turbine);
  m.drum(.877,.681,.837,.437,.192,dyed,.437,m.fine?10:7,false);
  if(m.fine){
    m.lathe(.877,1.201,.837,[[.413,0],[.338,.087],[.151,.117]],10,steel,steel);
    for(let i=-1;i<=1;i++)for(const s of [-1,1]){
      m.at(-.404+s*.859,.557,.707*i,s*Math.PI/2,()=>m.panel(0,0,0,.462,.676,S.Furnace));
      m.at(-.404+s*.291,ridge-.016,.613*i-.058,s*Math.PI/2,()=>m.panel(0,0,0,.434,.128,S.Furnace));
    }
    m.bar([.88,1.193,.84],[.88,1.507,.84],.086,iron);
    m.bar([.953,1.465,.869],[.234,1.465,.869],.099,iron);
    m.block(-.409,.162,1.27,.874,.067,.338,iron);
  }
}

const facade:Paint=[S.Arcade,0xb87c51];
const brassWork:Paint=[S.Metal,0xffb35c];

/** Sawtooth skylights and a central vaulted clock front. The finished
 * bay has a real recess, rails and a fixed, incomplete display chassis. */
export function foundry(m:Masonry,age=10):void {
  const x=.207;
  const p=periods[age]!;
  const wall=age===10?brick:p.wall;
  const side=age===10?facade:age===11?S.Vent:S.Glass;
  m.block(0,.01,0,3.913,.154,3.864,cement);
  m.block(x,.159,-.44,2.944,1.661,2.645,wall,2.944,2.645,0,0,false);
  for(const s of [-1,1]){
    const a=x+s*1.173;
    m.block(a,.163,.998,.621,1.638,.906,wall);
    m.panel(a,.293,1.463,.518,1.298,side);
    m.at(x+s*1.478,0,-.196,s*Math.PI/2,()=>{
      m.panel(0,.427,.006,2.564,1.054,side);
      if(m.fine){
        m.panel(0,.338,.013,2.886,.086,band);
        for(const t of [-1.262,-.418,.418,1.262])m.block(t,.166,.019,.092,1.54,.133,wall);
      }
    });
    if(age===10)m.roof(a,1.776,-.159,.771,.312,3.362,S.Tin,iron,.064);
    else if(age===11)m.block(a,1.781,-.161,.731,.224,3.389,p.roof,.622,3.193,0,0,p.frame);
    else for(const z of [-1.256,-.183,.892])m.block(a,1.782,z,.787,.443,1.065,p.roof,.714,.179,0,-.342,S.Glass);
    m.block(x+s*.817,.147,1.397,.182,1.856,.19,team(iron,.41));
    m.drape(x+s*.838,1.741,1.527,.318,.826);
  }
  m.panel(x,.163,.896,1.748,1.571,ebony);
  m.panel(x,.761,.918,1.234,.732,S.Forge);
  m.block(x,1.641,1.363,1.951,.178,.234,iron);
  // A segmented inset tympanum beneath the clock.
  const gable:Paint=age===10?[S.Tin,0x714931]:p.roof;
  m.block(x,1.801,-.115,1.821,.77,3.219,gable,.852,3.183);
  m.block(x,2.542,-.115,.906,.109,3.247,steel);
  m.panel(x,1.862,1.507,1.675,.519,age===12?S.Chevron:iron,.931);
  m.at(x,2.263,1.511,0,()=>{
    m.drum(0,0,0,.369,.084,brassWork,.352,m.fine?16:9,S.Clock);
  },Math.PI/2);
  if(m.fine){
    for(const s of [-1,1]){
      m.seam([x+s*.933,1.81,1.516],[x+s*.424,2.634,1.516],.082,band);
      m.at(x,1.952,-.091,s*Math.PI/2,()=>{
        m.panel(0,0,.833,2.91,.427,S.Furnace,2.91,-.269);
        for(const a of [-1.423,-.49,.49,1.423])m.panel(a,-.017,.847,.062,.479,iron,.062,-.292);
      });
      m.panel(x+s*.814,1.406,1.527,.102,.164,[S.Lamp,0xff8311]);
      m.block(x+s*.838,.143,1.382,.291,.214,.274,band);
    }
    m.panel(x,1.682,1.487,1.74,.083,S.Chevron);
    m.move(Motion.Breeze,()=>{
      m.block(x,.779,1.362,.037,.909,.038,iron);
      m.block(x,.767,1.357,.142,.112,.128,brassWork);
    });
  }
  // An unfinished hull between the rails. No selectable or moving vehicle.
  m.block(x,.266,1.369,.727,.316,.695,olive,.541,.582,0,-.061,band);
  for(const s of [-1,1]){
    m.deck(x+s*.394,.173,1.392,.103,1.011,steel);
    m.block(x+s*.382,.189,1.341,.209,.361,.839,iron,.18,.578,0,-.034,band);
    if(m.fine){
      m.panel(x+s*.385,.201,1.767,.165,.328,S.Vent,.142,-.152);
      m.panel(x+s*.243,.307,1.725,.065,.064,[S.Lamp,0xffcb61]);
    }
  }
  // The smoke layer uses those two exact mouth positions.
  chimney(m,-1.534,-.715,.227,3.604);
  chimney(m,-1.536,-1.382,.192,3.098);
  if(m.fine){
    m.drum(-1.574,.161,.097,.238,1.159,band,.216,7);
    m.bar([-1.571,1.322,.097],[-1.54,1.409,-.714],.115,brassWork);
    m.drum(-1.576,.628,.096,.246,.174,team(iron),.244,7,false);
    m.block(-1.604,.156,.976,.467,.873,.914,wall);
    m.panel(-1.604,.217,1.44,.282,.59,ebony);
    m.deck(-1.604,1.039,.976,.422,.853,S.Vent);
  }
}

/** Curved hangar roof, laminated across its span. The edge profiles follow
 * the exact vault, so the cladding and copper ribs meet at both shoulders. */
export function hangarRoof(
  m:Masonry,x:number,y:number,z:number,w:number,h:number,d:number,roof:Paint,end:Paint,brace:Paint,
  bands:number,
):void {
  const n=m.fine?9:5;
  const edge=(i:number,Z:number,scale=1):Point=>{
    const a=i*Math.PI/n;
    return [x+w*.5*Math.cos(a)*scale,y+h*Math.sin(a)*scale,Z];
  };
  const back=z-d/2,front=z+d/2;
  for(let i=0;i<n;i++){
    const a=edge(i,front),b=edge(i+1,front),c=edge(i+1,back),e=edge(i,back);
    m.face(a,e,c,b,roof,1,1/n,0,i/n);
    m.face([x,y,front],a,b,undefined,end,.3,.4);
    m.face([x,y,back],c,e,undefined,end,.3,.4);
  }
  for(let j=0;j<bands;j++){
    const z0=front-.048-(d-.097)*j/(bands-1);
    for(let i=0;i<n;i++){
      const a=edge(i,z0+.038,1.023),b=edge(i+1,z0+.038,1.023);
      m.face(a,edge(i,z0-.038,1.023),edge(i+1,z0-.038,1.023),b,j%2 ? brace : team(brace,.56),.127,.241);
    }
  }
}

/** Fixed display on the apron. The raised upper wing and tail give way
 * to a swept planform, then to a broad folded glider with split fins. */
export function apronDisplay(m:Masonry,x:number,y:number,z:number,age:number):void {
  const p=periods[age]!;
  const swept=age>=12;
  const shade=age===10?rust:age<12?olive:p.roof;
  m.at(x,y,z,0,()=>{
    m.block(0,.097,0,.273,.221,.983,shade,.137,.824,0,.072,p.frame);
    m.block(0,.265,.107,.194,.154,.362,age<12?ebony:S.Glass,.117,.212,0,-.038);
    m.block(0,.138,-.447,.643,.056,.222,shade,.587,.159);
    if(!swept)m.block(0,.174,-.424,.063,.366,.261,shade,.057,.118,0,-.082);
    for(const s of sides){
      const span=swept?.882:.814;
      const root:Point=[s*.056,.266,.39];
      const tip:Point=[s*span,.298,swept?-.303:.302];
      const end:Point=[s*span,.289,swept?-.47:.016];
      const shoulder:Point=[s*.046,.217,swept?-.31:.007];
      if(s>0)m.face(root,tip,end,shoulder,shade);
      else m.face(root,shoulder,end,tip,shade);
      if(swept)m.block(s*.167,.163,-.319,.072,.287,.337,p.roof,.054,.107,s*.123,-.129,p.accent);
      if(m.fine){
        m.block(s*.168,0,.213,.071,.172,.143,iron);
        m.deck(s*.509,.301,swept?-.191:.188,.106,.145,team(swept?p.accent:ivoryTrim,.52));
      }
    }
    if(age===10){
      m.block(0,.502,.123,1.668,.057,.357,sand,1.543,.293,0,0,rust);
      for(const s of sides)m.block(.582*s,.263,.147,.045,.243,.047,iron);
      m.at(0,.237,.524,0,()=>m.block(0,-.223,0,.061,.446,.049,oak),0,.794);
    }
  });
}

export function airfield(m:Masonry,age=10):void {
  const p=periods[age]!;
  m.block(0,0,0,3.941,.086,3.981,cement);
  m.block(-.227,.066,-.568,2.927,1.383,2.514,p.wall,2.927,2.514,0,0,false);
  if(age<12)hangarRoof(m,-.227,1.445,-.568,3.102,age===10?.678:.486,2.597,p.roof,steel,iron,m.fine?5:2);
  else m.block(-.227,1.445,-.568,3.106,.394,2.647,p.roof,2.671,2.463,0,0,p.frame);
  m.panel(-.227,.102,.712,2.729,1.331,ebony);
  m.rail(-.227,1.334,.749,3.144,.171,.198,iron);
  for(const s of [-1,1]){
    m.block(-.227+s*1.269,.079,.763,.423,1.249,.183,steel);
    m.deck(-.227+s*.973,.104,1.264,.061,1.164,ivoryTrim);
    for(const z of [.974,1.387,1.789])m.deck(-.227+s*1.081,.113,z,.094,.104,[S.Lamp,0xff9832]);
    if(m.fine)for(const j of [-1,1]){
      m.bar([-.227+s*1.269+j*.18,.13,.879],[-.227+s*1.269-j*.18,1.293,.879],.059,band);
    }
  }
  m.drape(1.034,1.399,.898,.409,.941);
  apronDisplay(m,-.227,.106,1.328,age);
  m.block(1.461,.061,-.336,.825,.795,2.139,brick);
  m.roof(1.461,.866,-.336,.958,.241,2.251,S.Tin,iron,.051);
  // The striped windsock and centreline are visible above a parked aircraft.
  m.block(1.488,.847,-.099,.039,1.352,.039,iron);
  m.move(Motion.Breeze,()=>m.at(1.482,2.145,-.098,-.323,()=>{
    m.drum(0,0,0,.127,.818,rust,.063,6);
    if(m.fine)for(const n of [.182,.508])m.drum(0,n,0,.146-.079*n,.15,ivoryTrim,.132-.079*n,6,false);
  },1.654));
  if(age>=11){
    m.block(1.478,.927,-.919,.58,.814,.692,p.wall,.519,.553);
    m.block(1.478,1.734,-.919,.779,age===11?.386:.569,.858,S.Glass,.818,.899,0,0,p.roof);
  }
  if(m.fine){
    for(let j=0;j<3;j++)m.deck(-.227,.105,1+j*.388,.084,.169,ivoryTrim);
    // Light through the hangar transom, an inset apron and rolled doors.
    m.panel(-.227,.945,.731,2.117,.373,team(S.Tin,.43));
    for(let j=0;j<4;j++)m.panel(-.987+j*.51,1.061,.749,.401,.181,S.Furnace);
    for(const sign of [-1,1])m.panel(-.227+sign*.879,.121,.735,.269,.786,steel);
    m.panel(1.462,.192,.742,.654,.497,S.Furnace);
    m.at(1.878,.264,-.289,Math.PI/2,()=>m.panel(0,0,0,1.629,.387,S.Vent));

  }
}

export function flak(m:Masonry,age=10):void {
  const p=periods[age]!;
  m.drum(0,0,0,.972,.273,cement,.851,m.fine?10:7,[S.Compass,0xfbc989]);
  m.drum(0,.264,0,.532,.332,team(olive,.52),.451,m.fine?9:6);
  m.block(0,.541,-.041,.735,.368,.571,steel);
  m.at(0,.711,-.114,.171,()=>{
    for(const s of [-1,1]){
      m.block(s*.242,0,0,.286,.516,.343,olive);
      for(const z of [-.092,.092]){
        m.drum(s*.229,.386,z,.061,.919,iron,.044,m.fine?6:4);
        if(m.fine)m.drum(s*.229,1.171,z,.064,.127,steel,.067,6,ebony);
      }
    }
  },.699);
  m.panel(0,.574,.264,.483,.279,dyed);
  m.panel(0,.619,.268,.369,.069,[S.Lamp,0xff9434]);
  m.drape(-.37,.479,.525,.291,.263);
  if(age===10){
    if(m.fine)for(const s of sides)m.block(s*.59,.114,-.455,.319,.321,.451,S.Wood);
  }else{
    const h=age<13?.376+(age-11)*.179:.451+(age-13)*.132;
    for(const s of sides){
      m.block(s*.573,.163,-.413,.371,h,.508,p.wall,.221,.313,.053*s,-.067,p.roof);
      m.panel(s*.604,.232,-.168,.181,h*.73,p.pane,.143,-.124);
      m.deck(s*.624,.169+h,-.478,.142,.182,p.accent);
    }
  }
}

export function bunker(m:Masonry,tall:boolean,age=10):void {
  const p=periods[age]!;
  const size=tall ? 1.75:2.792;
  const h=tall ? 1.324:.739;
  m.block(0,0,0,size,h,size*.824,cement,.71*size,.617*size,0,0,false);
  m.block(0,h-.01,0,size*.734,.324,size*.624,ebony);
  m.block(0,h+.289,0,size*.813,.263,size*.691,age===10?S.Concrete:p.frame,size*.737,.617*size);
  m.block(0,h+.223,0,size*.797,.109,size*.678,team(cement),size*.797,size*.678,0,0,false);
  for(const sign of [-1,1]){
    m.block(.317*size*sign,h,.274*size,.118,.278,.176,S.Concrete);
    m.block(.317*size*sign,h,-.274*size,.118,.278,.176,S.Concrete);
    if(m.fine){
      for(let i=0;i<3;i++){
        const width=tall?.261:.289;
        m.block((size*.5-width*.378)*sign,.013,(i-1)*size*.263,width,.223,.246*size,sand,width*.905,.222*size);
      }
    }
  }
  m.drape(.184*size,h-.019,size*.366,.329,tall?.799:.51);
  if(tall){
    for(let i=0;i<4;i++)m.at(0,0,0,i*Math.PI/2,()=>{
      const w=i%2?1.147:1.324,z=i%2?.639:.568;
      for(const y of [.044,.174])m.panel(0,h+y,z,w,.071,team(age===10?steel:p.roof,.382));
    });
    m.at(-.191,h+.106,.317,0,()=>m.drum(0,0,0,.064,.622,iron,.039,6),1.435);
    if(age>10){
      const rise=age<13?.289-(age-11)*.092:.183+(age-13)*.091;
      m.block(0,h+.546,0,.936,rise,.684,p.wall,.746,.517,0,0,p.roof);
      m.panel(0,h+.567,.343,.584,rise*.633,p.accent,.459,-.051);
      m.deck(0,h+rise+.561,0,.538,.391,S.Vent);
    }else if(m.fine){
      m.block(-.593,h+.458,-.311,.036,.577,.04,steel);
      m.deck(.111,h+.567,0,.691,.513,S.Vent);
    }
  }else{
    m.block(0,h+.533,0,2.149,.148,1.886,earth,1.826,1.679,0,0,[S.Meadow,0x82944c]);
    // Wind-shifted sod is attached to the roof, with no terrain changes.
    m.move(Motion.Breeze,()=>{
      for(let i=0;i<(m.fine?23:9);i++){
        const x=.798*Math.sin(i*1.329),z=.687*Math.sin(i*3.764);
        m.face([x-.136,h+.654,z],[x+.146,h+.652,z],[x+.025,h+.808+.061*Math.cos(i),z-.126],
          undefined,[S.Meadow,i%2?0xa9a955:0x70863b]);
      }
    });
    m.block(-.272,0,.982,.914,.553,.53,[S.Concrete,0x776c61],.771,.476);
    m.panel(-.272,.021,1.253,.423,.443,ebony);
    if(age>10){
      // The sod remains visible around a raised skylight. Keep the
      // silhouette low, even as the armoured rim changes material.
      const rise=age<13?.394-(age-11)*.109:.267+(age-13)*.082;
      m.block(-.369,h+.617,.403,.864,rise,.521,p.pane,.729,.398,0,0,p.roof);
      m.deck(-.369,h+.624+rise,.403,.571,.245,S.Vent);
      m.panel(-.272,.417,1.264,.448,.052,p.accent);
    }
    if(m.fine){
      flag(m,-.714,h+.537,-.34,.727);
      m.drum(.377,h+.587,-.167,.355,.21,olive,.282,7);
      m.at(.166,h+.124,.729,.111,()=>m.drum(0,0,0,.068,.592,iron,.056,6),1.477);
      if(age===10)m.deck(-.379,h+.697,.41,.689,.368,S.Vent);
    }
  }
}

export function radar(m:Masonry,age=11):void {
  const p=periods[age]!;
  const rise=.078*(age-11);
  m.block(0,.018,0,1.87,.458,1.656,age===11?cement:p.wall,1.681,1.478);
  m.drum(0,.451,0,.386,.845+rise,team(age===11?olive:p.frame,.6),.264,7);
  m.panel(0,.061,.823,.436,.341,dyed,.436,-.057);
  m.deck(0,.491,.525,.791,.362,iron);
  m.panel(0,.535,.744,.683,.373,S.Sweep,.683,-.179);
  // A dished reflector with a cantilever feed and crossed braces.
  m.move(Motion.Spin,()=>m.at(0,1.328+rise,0,-.314,()=>{
    const n=m.fine ? 14 : 8;
    m.lathe(0,0,0,m.fine?
      [[.091,0],[.502,.092],[.777,.259],[.824,.313],[.764,.351],[.466,.203],[.09,.141]]:
      [[.091,0],[.824,.313],[.764,.351],[.09,.141]],n,age<13?steel:p.roof,p.frame);
    m.drum(0,.128,0,.052,.577,iron,.037,m.fine?6:4,false);
    m.drum(0,.657,0,.118,.147,band,.119,m.fine?6:5,[S.Lamp,0xff9c28]);
    m.halo(0,.357,0,.781,.049,age<13?[S.Current,0x63c09a]:p.accent,n);
    if(age>14)m.halo(0,.502,0,.692,.035,p.frame,n);
    if(m.fine)for(let i=0;i<4;i++)m.at(0,0,0,i*TAU/4,()=>{
      m.bar([0,.718,0],[0,.32,.772],.028,iron);
    });
  },.836));
  if(age>11){
    // Paired glazed cabins opening into the abstract display.
    for(const s of sides){
      m.block(s*.587,.441,-.255,.456,.343+rise*.57,.668,p.wall,.342,.533,.024*s,0,p.roof);
      m.panel(s*.594,.505,.084,.307,.221+rise*.41,p.pane,.263,-.047);
    }
    return;
  }
  if(m.fine){
    m.block(-.602,.445,-.279,.383,.366,.659,S.Plate);
    m.panel(-.609,.506,.059,.267,.22,S.Vent);
    m.block(.59,.441,-.348,.032,.639,.036,steel);
  }
}

function observatory(m:Masonry):void {
  const n=m.fine?16:9;
  m.drum(0,0,-.244,2.158,.406,masonry,2.015,n);
  m.drum(0,.371,-.244,1.791,1.347,m.stone,1.737,n,false);
  m.drum(0,1.681,-.244,1.871,.187,team(ivoryTrim,.42),1.901,n);
  for(let i=1;i<n;i++)m.at(0,0,-.244,TAU*i/n,()=>{
    m.panel(0,.669,1.785,.591,.797,S.Stars,.591,-.036);
    if(m.fine)m.block(-.298,.419,1.791,.117,1.309,.157,ivoryTrim);
  });
  entry(m,0,.414,1.553,.864,1.092,oak);
  m.steps(0,.016,1.584,1.143,.442,.833);
  for(const s of [-1,1]){
    m.drape(.841*s,1.708,1.421,.483,.979);
    m.block(s*.623,.018,1.931,.135,.418,.943,m.stone);
  }
  // The dome and its brass telescope rotate beneath a celestial globe.
  m.move(Motion.Reverse,()=>m.at(0,1.874,0,-.411,()=>{
    m.dome(0,-.008,0,1.639,1.545,S.Dome,n);
    const cuts=m.fine?9:5;
    for(let i=0;i<cuts;i++){
      const arc=(k:number,s:number):Point=>[s*.179,1.575*Math.sin(k*Math.PI/cuts),1.681*Math.cos(k*Math.PI/cuts)];
      m.face(arc(i,-1),arc(i,1),arc(i+1,1),arc(i+1,-1),iron,.31,.115);
    }
    m.at(0,1.109,.711,0,()=>{
      m.drum(0,0,0,.19,1.207,steel,.153,8);
      m.drum(0,1.129,0,.185,.198,brass,.18,8,ebony);
    },.854);
  }));
  const h=4.919, r=1.177;
  const rings=m.fine?9:5;
  const globe: [number,number][]=[];
  for(let i=0;i<=rings;i++){
    const theta=.034+(Math.PI-.068)*i/rings;
    globe.push([Math.sin(theta)*r,-Math.cos(theta)*r]);
  }
  m.at(0,h,0,0,()=>m.lathe(0,0,0,globe,m.fine?20:9,S.Globe,brass),0,-.377);
  m.move(Motion.Orbit,()=>m.at(0,h,0,0,()=>{
    m.halo(0,0,0,1.491,.093,brass,m.fine?21:11);
    for(let i=0;i<5;i++)m.at(0,0,0,i*TAU/5,()=>{
      m.deck(0,.013,1.491,.162,.178,[S.Lamp,0xffeda8]);
    });
  },.514));
  if(m.fine)m.move(Motion.Reverse,()=>m.at(0,h,0,0,()=>m.halo(0,0,0,1.651,.061,ivoryTrim,23),-.494));
}

export function missiles(m:Masonry,tower:boolean,age=tower?12:11):void {
  const p=periods[age]!,fitted=age>(tower?12:11);
  const h=tower ? 1.204:.433;
  m.block(0,0,0,1.723,h,1.628,fitted?p.wall:cement,tower?1.025:1.49,tower?.92:1.363);
  m.drum(0,h-.013,0,.564,.217,team(olive,.55),.522,m.fine?10:7);
  m.drape(.148,h+.065,tower?.643:.756,.332,tower?.663:.368);
  if(tower){
    m.panel(-.226,.443,.703,.284,.426,S.Vent,.219,-.1);
    m.panel(-.202,.827,.615,.178,.063,age===12?[S.Lamp,0xffb335]:p.accent);
  }else{
    m.deck(0,h+.008,.594,1.263,.187,S.Checker);
    for(const s of sides)m.panel(.446*s,.153,.789,.292,.091,age<13?[S.Lamp,0xffb335]:p.accent,.268,-.041);
  }
  if(fitted)for(const s of sides){
    const rise=(tower?1.063:.341)+(age-12)*.088;
    m.block(.757*s,.024,-.371,.341,rise,.724,p.roof,.208,.412,-.057*s,-.092,p.frame);
    m.deck(.689*s,rise+.039,-.447,.127,.352,p.accent);
    if(m.fine)m.panel(.734*s,rise*.518,-.125,.201,.349*rise,S.Vent,.162,-.081);
  }
  if(m.fine)for(const s of [-1,1]){
    m.block(.419*s,h+.128,-.282,.116,tower?.56:.369,.451,olive,.096,.281,0,.131);
    if(tower){
      m.panel(.083*s,.35,.731,.085,.626,steel,.085,-.188);
      m.deck(.617*s,h-.636,.314,.15,.347,S.Vent);
    }else m.block(.61*s,.391,-.452,.177,.176,.411,steel);
  }
  m.at(0,h+.218,-.396,.139,()=>{
    if(tower){
      m.block(0,-.114,0,.914,1.273,.599,steel);
      for(const sign of [-1,1]){
        m.block(.304*sign,-.083,0,.437,1.264,.644,olive);
        for(const z of [-.142,.142])m.drum(.304*sign,1.17,z,.128,.132,iron,.119,m.fine?8:5,ebony);
      }
      m.block(0,.411,0,1.085,.118,.679,dyed);
    }else{
      m.block(0,.025,0,1.155,.97,.234,olive);
      for(const x of [-.418,0,.418]){
        m.drum(x,-.163,.178,.103,1.199,ivoryTrim,.103,m.fine?8:5);
        m.drum(x,1.029,.178,.105,.342,rust,.016,m.fine?7:4);
        if(m.fine)m.drum(x,.323,.178,.111,.103,olive,.111,7,false);
      }
    }
  },tower?.571:.858);
}

export function silo(m:Masonry,age=12):void {
  const p=periods[age]!;
  m.block(0,0,0,3.865,.338,3.844,cement,3.611,3.681);
  m.block(0,.326,-.197,3.464,.443,2.922,S.Concrete,3.031,2.467);
  m.drum(0,.749,-.212,1.156,.158,team(iron),1.119,m.fine?14:8);
  m.drum(0,.89,-.212,1.001,.06,band,.969,m.fine?14:8,S.Stencil);
  m.halo(0,.965,-.212,.913,.162,S.Chevron,m.fine?16:9);
  m.block(0,.942,-.212,.078,.044,1.947,iron);
  m.block(0,.277,1.393,1.687,.603,.882,cement,1.276,.816);
  m.panel(0,.344,1.841,.893,.399,ebony,.893,-.021);
  m.panel(0,.665,1.839,.782,.047,[S.Lamp,0xffa525]);
  for(const s of [-1,1]){
    m.block(s*1.44,.312,-.212,.386,.569,2.536,age===12?steel:p.roof);
    m.deck(s*1.444,.897,-.212,.313,1.996,S.Vent);
    if(age>12){
      // Paired louvred service towers frame the original circular hatch.
      const rise=.445+.144*(age-13);
      m.block(1.379*s,.812,-1.147,.521,rise,.648,p.wall,.366,.411,.043*s,0,p.frame);
      m.panel(1.394*s,.895,-.827,.304,rise*.612,p.pane,.248,-.071);
      m.deck(1.411*s,.826+rise,-1.148,.281,.266,p.accent);
    }
    m.drape(s*.532,.842,1.879,.279,.448);
    m.deck(s*1.417,.356,1.482,.781,.284,S.Chevron);
    m.deck(s*.719,.961,-.197,.062,1.104,iron);
    if(m.fine){
      for(let i=-1;i<=1;i++)m.block(.517*s,.945,-.213+i*.236,.163,.024,.147,
        i ? iron : [S.Metal,0xfcbc19]);
      if(age===12)m.block(1.403*s,.858,-1.286,.084,.142,.087,ember);
    }
  }
  if(m.fine && age===12){
    m.block(-1.374,.91,-.969,.037,.846,.048,steel);
    m.block(-1.374,1.702,-.969,.413,.06,.057,steel);
  }
}

export const industrialBuilders={
  cannon_tower:cannon, star_fort:starFort, wonder_iron_spire:sovereign,
  concrete_wall:concreteWall, power_plant:plant, armor_foundry:foundry, airfield,
  flak_battery:flak, mg_tower:(m:Masonry)=>bunker(m,true), bunker_fort:(m:Masonry)=>bunker(m,false),
  radar_array:radar, wonder_world_observatory:observatory, sam_site:(m:Masonry)=>missiles(m,false),
  strategic_silo:silo, missile_tower:(m:Masonry)=>missiles(m,true),
};
