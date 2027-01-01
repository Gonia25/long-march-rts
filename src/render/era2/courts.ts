/** Courtyards occupy the real lot. All equipment in this file is fixed
 * dressing on the building, never an entity, target or order source. */
import { Masonry, Motion, S, brass, ebony, iron, oak, steel, team, type Paint } from "./masonry";
import { hall, periods, portal, sides } from "./periods";

const parchment:Paint=[S.Canvas,0xffdb94];
const plaster:Paint=[S.Concrete,0xfffbe4];
const jade:Paint=[S.Metal,0x195d59];
const warm:Paint=[S.Lamp,0xff8b27];
const cast:Paint=[S.Plate,0x5e6664];
const base:Paint=[S.Fieldstone,0x95816d];
const sapling:Paint=[S.Meadow,0x559053];

function yard(m:Masonry,a:number):void {
  const p=periods[a]!;
  m.block(0,.01,0,2.868,.149,2.821,a<9?base:p.frame,2.776,2.75,0,0,a<4?S.Wood:a<9?m.stone:p.wall);
}

/** Two curved rings cross the meridian at different speeds. Keeping the
 * axis at lot centre lets every school use the shared animation program. */
export function orrery(m:Masonry,a:number,y:number,r:number):void {
  const p=periods[a]!,n=m.fine?14:8;
  const metal=a>=13?p.accent:brass;
  m.move(Motion.Orbit,()=>{
    m.at(0,y,0,0,()=>{
      m.halo(0,0,0,r,.067,metal,n);
      m.drum(r,-.077,0,.098,.156,p.frame,.078,m.fine?5:4,metal);
    },.451);
  });
  m.move(Motion.Reverse,()=>m.at(0,y,0,0,()=>m.halo(0,0,0,r*.719,.053,metal,n),-.957));
  m.drum(0,y-r*.238,0,r*.322,r*.491,a>=13?S.Orb:warm,r*.246,6,metal);
}

export function school(m:Masonry,a:number):void {
  const p=periods[a]!;
  yard(m,a);
  // Archive galleries and a monumental central stair.
  for(const s of sides){
    const x=s*1.011;
    hall(m,a,x,.155,-.221,.843,1.494,2.236);
    m.panel(x,.267,.792,.611,.981,ebony);
    for(let i=0;i<3;i++)m.panel(x,.316+i*.251,.801,.515,.224,[S.Register,i%2?0xa47637:0xb1493d]);
    m.drape(x,1.67,.88,.346,.445);
  }
  m.block(0,.138,-.308,1.584,1.643,1.912,p.wall,1.414,1.758);
  portal(m,a,0,.342,.698,.884,1.183);
  m.steps(0,.14,.759,1.244,.226,.568,p.frame);
  for(const s of sides)m.block(s*.582,.211,.707,.162,1.481,.174,p.frame,.122,.138);
  m.block(0,1.638,-.218,1.692,.237,2.016,team(p.roof,.38));
  m.panel(0,1.72,.802,1.342,.062,p.accent);
  if(m.fine)m.deck(0,1.892,0,1.228,1.201,[S.Compass,0x947453]);
  m.drum(0,1.873,0,.329,.474,p.frame,.146,m.fine?7:5,p.accent);
  orrery(m,a,2.483,.693);
}

export function shrine(m:Masonry,a:number):void {
  const p=periods[a]!;
  // Leave the offering bowl at the old flame anchor through the Copper Age.
  m.block(0,.006,-.321,2.813,.167,2.337,p.wall);
  // The sanctum is circular, stepping up through a colonnade, a drum and
  // a ribbed lantern. The narrow, high lantern becomes a suspended relic.
  const n=m.fine?14:8;
  const roof=a<4?1.237:a<9?1.638:1.393;
  m.drum(0,.157,-.385,.951,roof-.197,p.wall,.835,n,false);
  m.drum(0,roof-.431,-.385,.865,.376,p.pane,.853,n,false);
  m.drum(0,roof-.043,-.385,1.046,.139,team(p.frame,.31),1.015,n,p.roof);
  const rise=[0,0,.886,.343,.605,.754,1.216,.974,.839,.666,.81,.466,.581,.664,.792,.847,.982,1.048,1.187][a]!;
  if(a===2 || a===6 || a===7){
    m.drum(0,roof+.092,-.385,1.01,rise,p.roof,a===7?.231:.05,n,p.frame);
  }else if(a===3 || a===4 || a===11){
    m.drum(0,roof+.092,-.385,.793,rise*.52,p.wall,.677,n,p.frame);
    m.drum(0,roof+.092+rise*.52,-.385,.587,rise*.48,p.roof,.326,n,p.accent);
  }else{
    m.dome(0,roof+.087,-.385,.902,rise,a===13?S.CapsuleGlass:p.roof,n);
    if(a>=14)m.halo(0,roof+.292+rise,-.385,.529,.081,p.accent,n);
  }
  const top=roof+.063+rise;
  if(a>=13){
    m.move(Motion.Hover,()=>{
      m.drum(0,top+.097,-.385,.026,.267,p.frame,.209,6,false);
      m.drum(0,top+.361,-.385,.209,.312,p.accent,.021,6);
    });
  }else m.drum(0,top,-.385,.133,.367,p.accent,.024,m.fine?6:4);
  if(m.fine)for(let i=1;i<8;i++){
    const theta=i*Math.PI/4;
    m.block(Math.sin(theta)*.929,.164,Math.cos(theta)*.929-.385,.134,roof-.158,.147,p.frame,.099,.108);
  }
  m.block(0,.167,.43,.963,1.098,.394,p.frame,.824,.329);
  portal(m,a,0,.174,.649,.635,.977);
  for(const s of sides){
    const x=s*.834;
    m.block(x,.136,.626,.314,1.697,.367,p.frame,.138,.159,0,-.077,p.accent);
    m.banner(x,1.526,.839,.329,.782);
    m.block(x,1.829,.549,.209,.379,.189,a>=13?p.accent:brass,0,0);
    if(m.fine){
      m.move(Motion.Breeze,()=>m.panel(x,.478,.861,.126,.246,warm,.056));
      m.drum(s*1.148,.091,.942,.199,.388,p.wall,.164,6,sapling);
      m.drum(s*1.148,.462,.942,.156,.582,sapling,.018,6,false);
    }
  }
  m.deck(0,.188,.754,1.133,1.271,[S.Compass,0x674732]);
  m.drum(0,.038,1.193,.297,.194,base,.233,m.fine?7:6,a<4?ebony:p.accent);
  if(a<4){
    m.drum(0,.223,1.193,.216,.118,p.frame,.285,7,ebony);
  }else if(a<13){
    m.block(0,.239,1.17,.54,.474,.423,p.wall,.386,.329,0,0,brass);
    m.at(0,.827,1.186,0,()=>m.drum(0,0,0,.203,.11,brass,.193,m.fine?9:6,S.Compass),Math.PI/2);
    m.block(0,1.047,1.186,.104,.321,.106,warm,0,0);
  }else{
    m.move(Motion.Hover,()=>{
      m.drum(0,.687,1.155,.036,.311,p.accent,.262,6);
      m.drum(0,.992,1.155,.262,.438,p.roof,.022,6,p.accent);
    });
    m.halo(0,.611,1.155,.298,.051,p.accent,m.fine?14:8);
  }
}

export function clinic(m:Masonry,a:number):void {
  const p=periods[a]!;
  yard(m,a);
  hall(m,a,0,.139,-.652,2.719,1.087,1.487);
  portal(m,a,0,.156,.066,.759,.942);
  for(const s of sides){
    m.block(s*.863,.172,.687,.649,.213,1.129,p.frame);
    m.block(s*.863,.371,.697,.616,.14,1.003,plaster);
    m.block(s*.865,.485,.553,.631,.074,.413,jade);
    if(m.fine){
      m.block(s*.867,.504,1.008,.444,.168,.261,S.Canvas,.383,.226);
      m.move(Motion.Breeze,()=>m.panel(s*.857,.594,.213,.651,.497,S.Canvas));
    }
  }
  // An enamel medical sign over the covered bays.
  m.block(0,1.102,.421,2.712,.136,1.146,plaster);
  m.deck(0,1.246,.427,.913,.241,jade);
  m.deck(0,1.249,.427,.267,.877,jade);
  for(const s of sides){
    m.block(s*1.219,.157,.911,.083,1.069,.087,p.frame);
    m.banner(s*1.152,1.219,1.037,.237,.487);
  }
}

export function guildhall(m:Masonry,a:number):void {
  const p=periods[a]!;
  yard(m,a);
  hall(m,a,0,.151,-.657,2.689,1.739,1.439);
  portal(m,a,0,.159,.059,.79,.927);
  m.rail(0,1.178,.224,2.459,.099,.381,p.frame);
  m.panel(0,1.286,.073,1.962,.481,p.pane);
  m.panel(0,1.216,.428,2.392,.239,[S.Register,0xa3643c]);
  m.drape(-.876,1.405,.463,.513,.698);
  if(m.fine){
    m.drape(.006,1.174,.472,.338,.432);
    for(const s of sides)m.block(s*1.202,.147,.219,.138,1.041,.371,p.frame);
  }
  for(const s of sides){
    const x=s*.876;
    m.block(x,.167,.706,.874,.421,.916,p.frame,.79,.888,0,0,p.roof);
    m.panel(x,1.034,1.223,1.069,.365,a<13?S.Canvas:p.roof,.902,-1.13);
    const peg=x+s*.398;
    m.bar([peg,.15,1.069],[peg,1.083,1.069],.075,p.frame,.071);
    if(m.fine)m.panel(x,1.022,1.228,1.061,.087,s<0?team(S.Canvas,.47):p.accent);
  }
  // Recruitment board, curled notices and a hanging cut-metal inn sign.
  m.panel(-.821,.54,1.081,.684,.467,oak);
  for(const x of [-.983,-.689]){
    m.move(Motion.Breeze,()=>m.panel(x,.619,1.095,.189,.283,a<13?parchment:p.accent,.205,-.003));
  }
  m.bar([.889,1.653,.107],[.885,1.647,1.241],.066,p.frame);
  m.move(Motion.Breeze,()=>{
    m.at(.882,1.382,1.239,0,()=>m.drum(0,0,0,.25,.063,p.frame,.23,m.fine?8:6,a<13?S.Compass:S.Stars),Math.PI/2);
  });
}

function cuirass(m:Masonry,a:number,y:number):void {
  const p=periods[a]!,armor=a<9?brass:a<13?steel:p.roof;
  m.block(0,y,0,.328,.473,.228,armor,.494,.28);
  m.block(0,y+.473,0,.241,.281,.256,p.frame,.203,.176,0,0,p.accent);
  m.panel(0,y+.561,.13,.203,.061,a<13?ebony:p.accent);
  for(const s of sides)m.block(s*.282,y+.288,0,.229,.191,.293,p.frame,.153,.245,-s*.039,0,armor);
  if(m.fine)m.panel(0,y+.116,.139,.267,.271,a<13?S.Compass:S.Stars,.349,.017);
}

export function forge(m:Masonry,a:number):void {
  const p=periods[a]!;
  yard(m,a);
  for(const s of sides){
    hall(m,a,s*.998,.157,-.377,.884,1.053,1.996);
    m.panel(s*.99,.249,.536,.591,.632,a>=13?p.accent:S.Forge);
    m.block(s*.993,.161,.977,.682,.247,.537,p.frame,.638,.444,0,0,steel);
    if(m.fine)m.block(s*.991,.407,.976,.398,.148,.327,iron,.276,.261);
  }
  m.block(0,.147,-.687,1.239,1.606,1.132,p.wall,.913,.945);
  m.block(0,1.721,-.687,1.138,.217,1.132,p.frame);
  m.panel(0,.291,-.117,.81,1.217,a<13?S.Forge:p.accent,.647,-.043);
  m.drum(0,.129,0,.48,.448,p.frame,.38,m.fine?7:6,p.roof);
  if(a>=13)m.move(Motion.Spin,()=>cuirass(m,a,.581));
  else cuirass(m,a,.581);
  m.deck(0,.171,.884,.937,.856,[S.Compass,0x995238]);
  m.drape(-.983,1.326,.649,.441,.611);
  m.drape(.983,1.326,.649,.441,.611);
}

export function mustering(m:Masonry,a:number):void {
  const p=periods[a]!;
  yard(m,a);
  // Two barracks joined by a standards gallery, with an open muster court.
  for(const s of sides){
    const x=.94*s;
    hall(m,a,x,.151,-.687,.974,1.362,1.362);
    m.panel(x,.351,-.063,.621,.912,p.pane);
    m.drape(x,1.522,.042,.458,.775);
  }
  m.block(0,.154,-.571,1.143,1.248,1.073,p.wall);
  m.rail(0,1.36,-.581,1.214,.157,1.235,p.frame);
  portal(m,a,0,.166,-.013,.897,1.017);
  m.block(0,1.513,-.569,.077,.937,.079,p.frame);
  m.banner(0,2.383,-.456,.742,.768);
  m.panel(0,1.806,-.327,.497,.428,a<13?S.Guard:S.Stars,.426,-.041);
  m.deck(.218,.176,.766,1.214,1.073,[S.Compass,0xb47936]);
  // One practice dummy, with a straw hand pad rather than a soldier.
  m.block(.421,.154,.72,.093,1.249,.093,p.frame);
  m.block(.421,.916,.72,.793,.094,.079,p.frame);
  m.at(.42,.861,.787,0,()=>m.drum(0,0,0,.281,.099,p.frame,.247,m.fine?10:6,a<9?S.Guard:S.Target),Math.PI/2);
  if(m.fine){
    for(let i=0;i<3;i++){
      const x=-1.227+.164*i;
      m.block(x,.182,.399,.064,.827+i*.127,.073,p.frame);
      m.block(x,.948+i*.127,.399,.137,.292,.112,a<9?brass:p.accent,.029,.037);
    }
  }
  // Bronze muster bell becomes a luminous suspended assembly lantern.
  for(const s of sides){
    const x=-.696+s*.311;
    m.bar([x,.165,1.044],[x,1.69,1.044],.088,p.frame,.103);
  }
  m.block(-.696,1.594,1.044,.921,.127,.198,team(p.roof,.51));
  m.move(Motion.Breeze,()=>{
    m.drum(-.696,1.201,1.041,.234,.398,a<13?brass:p.accent,.097,m.fine?7:5);
    m.drum(-.696,1.139,1.041,.268,.086,a<13?brass:p.frame,.217,m.fine?7:5,false);
  });
}

export function practice(m:Masonry,a:number):void {
  const p=periods[a]!;
  yard(m,a);
  // The scorer's box and a long, striped range awning have a conspicuously
  // asymmetric skyline, even once the awning becomes a shaded display.
  hall(m,a,-.862,.148,-.697,1.117,1.784,1.315);
  m.panel(-.859,.994,-.091,.784,.641,p.pane);
  m.drape(-.859,1.18,.007,.471,.891);
  m.block(.474,.153,-1.147,1.829,1.169,.234,p.wall);
  m.bar([1.184,.149,-.176],[1.184,1.071,-.176],.119,p.frame,.116);
  for(let i=0;i<5;i++){
    const x=-.145+i*.333;
    m.panel(x,1.039,-.068,.334,.374,i%2?team(a<9?S.Canvas:p.roof,.79):a<9?parchment:p.frame,.334,-1.221);
    if(m.fine)m.panel(x,.939,-.068,.334,.103,i%2?team(S.Canvas,.79):p.frame);
  }
  if(m.fine)m.panel(.49,.372,-1.018,1.522,.663,a<13?S.Register:S.Stars);
  for(const s of sides){
    m.bar([s*.675,.133,.648],[s*.675,1.413,.648],.087,p.frame,.093);
    m.block(s*.673,.153,.607,.694,.093,.316,p.frame);
    m.move(Motion.Breeze,()=>m.at(s*.686,.933,.818,0,()=>{
      m.drum(0,0,0,.439,.104,a<13?oak:p.accent,.424,m.fine?14:8,[S.Target,a<13?0xb73718:0x295a9c]);
    },Math.PI/2));
    m.deck(s*.673,.175,1.09,.074,.489,p.accent);
  }
  m.block(0,1.342,.646,1.774,.093,.113,p.frame);
  if(m.fine){
    m.block(1.171,.158,.967,.337,.514,.456,p.wall);
    for(const z of [.827,.964,1.073])m.bar([1.197,.417,z],[1.336,.984,z],.047,p.frame);
  }
}

export function carriage(m:Masonry,a:number):void {
  const p=periods[a]!;
  yard(m,a);
  // A low loading shed and tall, off-centre winding house. The large
  // wheels are built into the facade, leaving the lot clear at the front.
  hall(m,a,.788,.143,-.721,1.277,1.533,1.282);
  m.drape(.819,1.618,.01,.518,.936);
  m.block(-.615,.147,-1.087,1.461,1.031,.453,p.wall);
  for(const x of [-1.226,-.063])m.bar([x,.156,-.126],[x,1.224,-.126],.132,p.frame,.134);
  m.block(-.649,1.172,-.688,1.566,.159,1.377,p.roof,1.511,1.319,0,0,p.frame);
  m.panel(-.594,.255,-.853,1.194,.816,a<9?S.Wood:a<13?S.Vent:S.CapsuleGlass);
  if(m.fine)for(const x of [-.886,-.416]){
    m.at(x,.694,-.574,0,()=>m.drum(0,0,0,.321,.112,p.frame,.318,9,S.Turbine),Math.PI/2);
  }
  // Raised hoist gantry and a decorative half-assembled chassis.
  for(const s of sides){
    m.block(s*1.08,.136,.818,.176,1.677,.174,p.frame,.131,.147);
    m.block(s*.356,.178,.773,.156,.366,1.108,a<9?oak:cast,.126,.975);
    if(m.fine)m.bar([s*1.079,1.236,.817],[s*.616,1.821,.817],.071,p.frame);
  }
  m.block(0,1.693,.818,2.604,.179,.235,team(p.frame,.53));
  m.block(0,.421,.698,.691,.235,.818,a<9?S.Wood:p.roof,.559,.714);
  m.bar([.718,.807,.843],[.718,1.728,.843],.043,iron,.046);
  m.block(.718,.786,.843,.151,.117,.102,brass);
  m.at(0,1.586,.933,0,()=>m.drum(0,0,0,.429,.113,p.frame,.418,m.fine?14:8,a<9?S.Turbine:a<13?S.Clock:S.Stars),Math.PI/2);
  if(m.fine)m.deck(-.737,.17,.731,.23,1.072,a<9?oak:a<13?S.Chevron:p.accent);
}

/** A carved stall board with a horse's neck and muzzle, replaced by a
 * compact service vehicle exhibit once the stables become mobility bays. */
export function paddock(m:Masonry,a:number):void {
  const p=periods[a]!;
  yard(m,a);
  // Open stalls under a long, low ridge, with a projecting hayloft.
  const height=a<9?1.123:1.443;
  m.block(0,.152,-1.126,2.652,height,.461,p.wall);
  for(const x of [-1.223,0,1.223]){
    m.block(x,.157,-.403,.132,height,.958,p.frame,.127,.883,0,0,false);
    m.block(x,.157,-.403,.174,.419,1.111,p.wall);
  }
  if(a<9)m.at(0,height+.156,-.673,Math.PI/2,()=>m.roof(0,0,0,1.426,.531+(a-4)*.068,2.803,p.roof,p.frame,.074));
  else m.block(0,height+.138,-.69,2.837,.323,1.41,p.roof,2.644,1.24,0,-.037,p.frame);
  for(const s of sides){
    m.panel(s*.638,.38,-.886,.914,.683,p.pane);
    if(a>=10)m.deck(s*.674,.182,-.427,.161,.938,p.accent);
  }
  hall(m,a,0,height-.221,-.359,.976,.717,.965);
  m.panel(0,height-.136,.081,.692,.56,ebony);
  m.drape(0,height+.433,.194,.551,.613);
  m.at(0,.176,.611,0,()=>m.halo(0,0,0,.692,.119,a<13?oak:p.accent,m.fine?14:8));
  for(const s of sides){
    const x=s*.741;
    if(a<10){
      m.block(x,.162,.384,.434,.572,.772,oak,.357,.648);
      m.block(x,.621,.601,.246,.505,.289,oak,.184,.236,0,.141);
      m.block(x,.959,.879,.224,.196,.448,oak,.26,.324);
      m.panel(x,.966,1.108,.215,.086,ebony,.189,-.028);
      if(m.fine)for(const e of sides)m.block(x+e*.076,1.141,.759,.081,.132,.082,iron,.012,.02);
    }else{
      const exhibit=()=>{
        m.block(x,.293,.516,.712,.326,.766,p.roof,.491,.658);
        m.block(x,.571,.444,.401,.143,.381,a>=14?S.Glass:p.pane,.266,.319);
        m.panel(x,.348,.918,.464,.067,p.accent);
      };
      if(a>=13)m.move(Motion.Hover,exhibit);
      else exhibit();
    }
    m.block(s*1.167,.137,1.082,.104,.763,.108,p.frame);
    m.block(x,.493,1.08,.943,.086,.091,team(p.frame,.41));
    if(m.fine)m.banner(x,.579,1.158,.236,.318);
  }
}

export function quay(m:Masonry,a:number):void {
  const p=periods[a]!;
  m.block(0,.066,-.408,2.842,.249,1.916,p.frame,2.804,1.87,0,0,a<9?S.Wood:p.wall);
  for(const s of sides){
    m.block(s*1.213,.011,.938,.352,.296,.936,p.frame);
    // The pilings visibly end in square iron shoes at tactical distance.
    for(const z of [-1.216,1.221]){
      if(m.fine)m.drum(s*1.216,-.191,z,.079,.711,p.frame,.093,5,p.accent);
      else m.block(s*1.216,-.191,z,.129,.711,.129,p.frame,.153,.153,0,0,p.accent);
    }
  }
  hall(m,a,-.387,.313,-.661,1.906,.814,1.267);
  portal(m,a,-.531,.321,-.074,.731,.646);
  m.drape(.211,1.161,-.013,.351,.563);
  // Shallow cradle, unfinished hull and floating lines under the beacon.
  m.move(Motion.Hover,()=>{
    m.block(0,.055,.916,1.232,.273,.294,a<9?oak:p.frame,1.898,.592,0,0,p.roof);
    m.block(-.283,.322,.917,.64,.138,.434,team(p.frame,.61));
    if(a<=8){
      m.block(-.217,.392,.914,.049,.821,.056,oak);
      m.face([-.198,.569,.924],[.533,.611,.986],[-.186,1.206,.924],undefined,S.Canvas);
    }else m.block(.421,.322,.934,.457,.176,.401,S.Glass,.344,.328);
  });
  m.drum(.967,.301,-.431,.328,1.374,p.wall,.191,m.fine?9:6,false);
  m.drum(.967,1.617,-.431,.289,.374,a<9?warm:[S.Wisp,a<13?0xff861a:0x5de4be],.246,m.fine?7:6,false);
  m.drum(.967,1.97,-.431,.341,.353,p.roof,.021,m.fine?7:6,p.accent);
  if(m.fine){
    m.block(-.942,.313,.132,.494,.272,.443,p.frame);
    m.block(-.787,.577,.119,.272,.244,.269,p.roof);
    m.deck(.436,.327,.218,.173,.567,a<9?oak:S.Chevron);
  }
}
