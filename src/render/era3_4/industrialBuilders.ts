/** Earthworks, manufactories and mechanized defenses. The same narrow atlas
 * strips are indexed across lights, beams, inclined housings and ramparts. */
import { Masonry, S, TAU, brass, dyed, ebony, ember, iron, oak, steel, team, type Paint, type Point } from "../era2/masonry";
import { crown, entry } from "../era2/civicBuilders";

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

function cannon(m:Masonry):void {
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
  m.banner(-.138,1.433,.843,.415,.818);
  flag(m,-.077,1.542,-.252,.901);
  if(m.fine){
    m.block(-.608,0,.477,.673,.634,.683,masonry);
    m.roof(-.61,.633,.477,.758,.297,.754,m.tile,oak,0);
    m.panel(-.634,.017,.824,.293,.506,ebony);
  }
}

/** A six-point star is concave. Build a continuous stepped perimeter around
 * its centre, without overlapping square towers or a polygon triangulator. */
function starFort(m:Masonry):void {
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
    edge(.914,.748,.824,.748,m.stone);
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
  m.block(0,.509,-.184,1.281,.56,1.064,m.stone);
  m.roof(0,1.071,-.184,1.407,.411,1.219,slate,steel,.249);
  m.block(0,0,1.087,.898,.832,.644,masonry);
  entry(m,0,.027,1.413,.427,.666,oak);
  m.banner(.143,1.021,.489,.361,.394);
}

function sovereign(m:Masonry):void {
  // A tiered stronghold with a domed belvedere, steep glacis and a central stair.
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
    for(const x of [.827,1.337])m.panel(x*s,1.587,.859,.205,.396,ebony);
    if(m.fine)for(let j=-1;j<=1;j++){
      m.at(s*1.695,1.694,j*.56-.141,s*Math.PI/2,()=>m.panel(0,-.216,0,.239,.51,ebony));
    }
    m.banner(s*.993,1.252,1.697,.423,.805);
  }
  m.block(0,1.309,-.028,1.444,1.388,2.099,m.stone);
  m.block(0,2.651,-.028,1.612,.139,2.158,ivoryTrim);
  m.drum(0,2.767,-.154,.689,.331,m.stone,.653,10);
  crown(m,0,3.127,-.154,.666,.676,slate);
  entry(m,0,1.31,1.026,.637,1,oak);
  m.block(0,.187,1.674,1.331,1.161,.679,m.stone);
  entry(m,0,.213,2.018,.74,.884,oak);
  m.steps(0,0,2.019,1.174,.239,.404);
  if(m.fine)m.banner(0,2.71,1.108,.396,.686);
}
const ivoryTrim:Paint=[S.Concrete,0xfff9dd];

function concreteWall(m:Masonry):void {
  m.block(0,-.057,0,1,1.262,.433,cement,1,.291,0,0,false);
  m.block(0,1.184,0,1,.098,.355,S.Concrete);
  m.block(0,-.047,0,.295,1.381,.683,cement,.211,.423);
  m.block(0,.884,0,.231,.182,.508,dyed);
  if(m.fine){
    m.block(0,1.285,0,.254,.092,.474,S.Concrete);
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

function plant(m:Masonry):void {
  const wall:Paint=[S.Ashlar,0x8f4632];
  m.block(0,.003,0,2.771,.173,2.722,cement);
  m.block(-.404,.161,0,1.701,1.337,2.31,wall,1.701,2.31,0,0,false);
  m.roof(-.404,1.492,0,1.875,.624,2.505,S.Tin,iron,0);
  const ridge=1.492+.624*m.pitch;
  m.block(-.404,ridge-.25,-.066,.57,.384,1.808,team(steel,.41));
  if(m.fine)m.roof(-.404,ridge+.133,-.066,.692,.159,1.947,S.Tin,iron,0);
  entry(m,-.413,.168,1.159,.672,1.124,ebony,wall);
  m.panel(-.413,.182,1.181,.658,.788,S.Furnace);
  m.banner(-1.038,1.467,1.274,.368,.699);
  chimney(m,.826,-.846,.282,3.417);
  chimney(m,.896,-.091,.267,2.955);
  m.drum(.877,.142,.837,.443,1.065,band,.413,m.fine?10:7);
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

function foundry(m:Masonry):void {
  m.block(0,0,0,3.89,.163,3.79,cement);
  // Three connected iron sheds. The raised roof and hot assembly aisle
  // separate the foundry from the two-stack grid plant at combat distance.
  for(const i of [-1,0,1]){
    const x=1.026*i,h=i===0?1.919:1.268,z=i===0?0:-.193;
    m.block(x,.157,z,1.074,h-.157,2.956,brick,1.074,2.956,0,0,false);
    m.roof(x,h,z,1.151,.401,3.165,S.Tin,iron,0);
    if(m.fine)m.block(x,h-.17,z+1.49,1.046,.141,.069,team(iron));
    m.panel(x,.166,z+1.49,.856,h-.353,i===0 ? ebony : S.Furnace);
    if(!i){
      m.panel(0,.315,1.502,.677,.744,S.Forge);
      m.panel(0,1.051,1.504,.734,.515,steel);
      if(m.fine)for(let j=-1;j<=1;j++)m.panel(j*.188,1.1,1.512,.129,.121,S.Furnace);
    }
    if(m.fine)for(const s of [-1,1])m.block(x+s*.482,.12,z+1.479,.089,h-.119,.095,steel);
  }
  m.banner(.647,1.995,1.566,.366,.918);
  chimney(m,-1.596,-1.349,.191,2.989);
  chimney(m,-1.572,-.628,.167,2.641);
  m.block(-.063,.168,1.552,.676,.282,.332,steel);
  m.block(-.063,.461,1.552,.498,.139,.273,S.Metal);
  if(m.fine){
    // Riveted ridge caps, outward-facing windows and an overhead hoist.
    for(const s of [-1,1])m.at(1.573*s,.157,-.117,s*Math.PI/2,()=>{
      for(const k of [-1,0,1])m.panel(.84*k,.222,0,.587,.719,S.Furnace);
    });
    m.block(1.717,.14,1.279,.132,1.783,.151,team(steel));
    for(const side of [-1,1]){
      for(const z of [-1.025,-.18,.665])m.at(side*.542,1.59,z,side*Math.PI/2,()=>m.panel(0,0,0,.533,.21,S.Furnace));
    }
    m.bar([1.715,1.869,1.29],[1.012,2.317,.479],.107,iron);
    m.bar([1.715,1.869,1.29],[.872,1.869,1.619],.092,steel);
    m.block(.879,1.362,1.599,.037,.529,.044,iron);
    m.block(.878,1.263,1.599,.132,.11,.127,steel);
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

function airfield(m:Masonry):void {
  m.block(0,0,0,3.941,.086,3.981,cement);
  m.block(-.227,.066,-.568,2.927,1.383,2.514,S.Tin);
  hangarRoof(m,-.227,1.445,-.568,3.102,.678,2.597,S.Tin,steel,iron,m.fine?5:2);
  m.panel(-.227,.102,.712,2.729,1.331,ebony);
  m.block(-.227,1.334,.749,3.144,.171,.198,iron);
  for(const s of [-1,1]){
    m.block(-.227+s*1.269,.079,.763,.423,1.249,.183,steel);
    m.deck(-.227+s*.762,.104,1.264,.061,1.164,ivoryTrim);
    if(m.fine)for(const j of [-1,1]){
      m.bar([-.227+s*1.269+j*.18,.13,.879],[-.227+s*1.269-j*.18,1.293,.879],.059,band);
    }
  }
  m.banner(1.034,1.399,.898,.409,.941);
  m.block(1.461,.061,-.336,.825,.795,2.139,brick);
  m.roof(1.461,.866,-.336,.958,.241,2.251,S.Tin,iron,.051);
  // The striped windsock and centreline are visible above a parked aircraft.
  m.block(1.488,.847,-.099,.039,1.352,.039,iron);
  m.at(1.482,2.145,-.098,-.323,()=>{
    m.drum(0,0,0,.127,.818,rust,.063,6);
    if(m.fine)for(const n of [.182,.508])m.drum(0,n,0,.146-.079*n,.15,ivoryTrim,.132-.079*n,6,false);
  },1.654);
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

function flak(m:Masonry):void {
  m.drum(0,0,0,.972,.273,cement,.851,m.fine?10:7);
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
  if(m.fine)for(const s of [-1,1])m.block(s*.59,.114,-.455,.319,.321,.451,S.Wood);
}

function bunker(m:Masonry,tall:boolean):void {
  const size=tall ? 1.75:2.792;
  const h=tall ? 1.324:.739;
  m.block(0,0,0,size,h,size*.824,cement,.71*size,.617*size,0,0,false);
  m.block(0,h-.01,0,size*.734,.324,size*.624,ebony);
  m.block(0,h+.289,0,size*.813,.263,size*.691,S.Concrete,size*.737,.617*size);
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
  m.banner(.184*size,h-.019,size*.366,.329,tall?.799:.51);
  if(tall){
    m.at(-.191,h+.106,.317,0,()=>m.drum(0,0,0,.064,.622,iron,.039,6),1.435);
    if(m.fine){
      m.block(-.593,h+.458,-.311,.036,.577,.04,steel);
      m.deck(.111,h+.567,0,.691,.513,S.Vent);
    }
  }else{
    m.block(-.272,0,.982,.914,.553,.53,[S.Concrete,0x776c61],.771,.476);
    m.panel(-.272,.021,1.253,.423,.443,ebony);
    if(m.fine){
      flag(m,-.714,h+.537,-.34,.727);
      m.drum(.377,h+.539,-.167,.355,.11,olive,.282,7);
      m.at(.166,h+.124,.729,.111,()=>m.drum(0,0,0,.068,.592,iron,.056,6),1.477);
      m.deck(-.379,h+.564,.41,.689,.368,S.Vent);
    }
  }
}

function radar(m:Masonry):void {
  m.block(0,.018,0,1.87,.458,1.656,cement,1.681,1.478);
  m.drum(0,.451,0,.386,.845,team(olive,.6),.264,7);
  m.panel(0,.061,.823,.436,.341,dyed,.436,-.057);
  // A dished reflector with a cantilever feed and crossed braces.
  m.at(0,1.328,0,-.314,()=>{
    const n=m.fine ? 14 : 8;
    m.lathe(0,0,0,m.fine?
      [[.091,0],[.502,.092],[.777,.259],[.824,.313],[.764,.351],[.466,.203],[.09,.141]]:
      [[.091,0],[.824,.313],[.764,.351],[.09,.141]],n,steel,steel);
    m.drum(0,.128,0,.052,.577,iron,.037,6);
    m.drum(0,.657,0,.118,.147,band,.119,6);
    if(m.fine)for(let i=0;i<4;i++)m.at(0,0,0,i*TAU/4,()=>{
      m.bar([0,.718,0],[0,.32,.772],.028,iron);
    });
  },.836);
  if(m.fine){
    m.block(-.602,.445,-.279,.383,.366,.659,S.Plate);
    m.panel(-.609,.506,.059,.267,.22,S.Vent);
    m.block(.59,.441,-.348,.032,.639,.036,steel);
  }
}

function observatory(m:Masonry):void {
  const n=m.fine?18:10;
  m.drum(0,0,-.244,2.158,.406,masonry,2.015,n);
  m.drum(0,.371,-.244,1.791,1.347,m.stone,1.737,n,false);
  m.drum(0,1.681,-.244,1.871,.187,team(ivoryTrim,.42),1.901,n);
  for(let i=1;i<n;i++)m.at(0,0,-.244,TAU*i/n,()=>{
    m.panel(0,.669,1.785,.193,.797,iron,.193,-.036);
    if(m.fine)m.block(-.298,.419,1.791,.117,1.309,.157,ivoryTrim);
  });
  entry(m,0,.414,1.553,.864,1.092,oak);
  m.steps(0,.016,1.584,1.143,.442,.833);
  for(const s of [-1,1]){
    m.banner(.841*s,1.708,1.421,.483,.979);
    m.block(s*.623,.018,1.931,.135,.418,.943,m.stone);
  }
  // A split dome and raised optical tube point into the sky.
  m.dome(0,1.866,-.244,1.639,1.545,S.Dome,n);
  m.at(0,1.874,-.244,-.411,()=>{
    const cuts=m.fine?9:5;
    for(let i=0;i<cuts;i++){
      const arc=(k:number,s:number):Point=>[s*.179,1.575*Math.sin(k*Math.PI/cuts),1.681*Math.cos(k*Math.PI/cuts)];
      m.face(arc(i,-1),arc(i,1),arc(i+1,1),arc(i+1,-1),iron,.31,.115);
    }
    m.at(0,1.109,.711,0,()=>{
      m.drum(0,0,0,.19,1.207,steel,.153,8);
      m.drum(0,1.129,0,.185,.198,brass,.18,8,ebony);
    },.854);
  });
}

function missiles(m:Masonry,tower:boolean):void {
  const h=tower ? 1.204:.433;
  m.block(0,0,0,1.723,h,1.628,cement,tower?1.025:1.49,tower?.92:1.363);
  m.drum(0,h-.013,0,.564,.217,team(olive,.55),.522,m.fine?10:7);
  m.banner(.148,h+.065,tower?.643:.756,.332,tower?.663:.368);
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

function silo(m:Masonry):void {
  m.block(0,0,0,3.865,.338,3.844,cement,3.611,3.681);
  m.block(0,.326,-.197,3.464,.443,2.922,S.Concrete,3.031,2.467);
  m.drum(0,.749,-.212,1.156,.158,team(iron),1.119,m.fine?14:8);
  m.drum(0,.89,-.212,1.001,.06,band,.969,m.fine?14:8);
  m.block(0,.942,-.212,.078,.044,1.947,iron);
  m.block(0,.277,1.393,1.687,.603,.882,cement,1.276,.816);
  m.panel(0,.344,1.841,.893,.399,ebony,.893,-.021);
  for(const s of [-1,1]){
    m.block(s*1.44,.312,-.212,.386,.569,2.536,steel);
    m.deck(s*1.444,.897,-.212,.313,1.996,S.Vent);
    m.banner(s*.532,.842,1.879,.279,.448);
    if(m.fine){
      for(let i=-1;i<=1;i++)m.block(.517*s,.945,-.213+i*.236,.163,.024,.147,
        i ? iron : [S.Metal,0xfcbc19]);
      m.block(1.403*s,.858,-1.286,.084,.142,.087,ember);
    }
  }
  if(m.fine){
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
