import { Masonry, S, TAU, brass, dyed, ebony, ember, iron, oak, steel, team, type Paint, type Point } from "./masonry";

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
      for(const x of [-.526,.526])m.banner(x,1.204,1.276,.287,.716);
    }else if(m.fine){
      for(const x of [-.181,.181]){
        m.panel(x,.419,1.054,.16,.568,ebony);
        m.face([x-.08,.987,1.054],[x+.08,.987,1.054],[x,1.08,1.054],undefined,ebony);
      }
    }
  });
  m.drum(0,1.538,-.107,.837,.343,ivory,.843,m.fine?14:9,false);
  if(m.fine)for(let i=0;i<12;i++)m.at(0,0,-.107,TAU*i/12,()=>{
    m.panel(0,1.614,.851,.167,.148,ebony);
  });
  crown(m,0,1.879,-.107,.819,.674,bronze);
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
  m.banner(-.976,1.176,.854,.423,.724);
  if(m.fine){
    m.block(0,1.954,-.151,.896,.099,.883,team(bronze));
    m.panel(0,1.657,.309,.411,.273,S.Vent,.367,-.022);
    for(const sign of [-1,1]){
      m.block(sign*.576,.243,1.012,.096,.852,.143,marl);
      m.seam([sign*.482,1.597,.292],[sign*.322,2.428,.221],.056,bronze);
    }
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
  m.banner(0,1.833,1.079,.456,.849);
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
  m.banner(.003,1.965,.799,.494,.895);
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
    m.block(sign*1.264,1.023,-.183,.047,.078,2.279,dyed);
    m.seam([0,ridge,.965],[sign*1.283,1.084,.965],.053,dyed);
  }
  m.block(0,ridge-.029,-.178,.069,.061,2.344,team(sheet));
  for(const s of [-1,1]){
    m.block(s*1.037,.079,.611,.113,1.065,.711,sheet);
    m.block(s*1.139,.006,1.307,.071,.916,.07,oak);
    m.block(s*.884,.19,.778,.511,.149,.712,S.Wood);
    m.block(s*.884,.299,.778,.487,.128,.674,sheet);
    m.bar([s*1.223,1.114,-.957],[s*1.456,.013,-1.351],.031,oak);
  }
  m.at(0,.931,1.092,0,()=>m.block(0,0,0,2.482,.042,.688,sheet),.31);
  m.block(0,.823,1.408,2.48,.065,.041,dyed);
  m.banner(-.884,1.413,1.015,.394,.547);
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

function aqueduct(m:Masonry):void {
  const piers=[-2.061,-.687,.687,2.061];
  // Two galleries of open spans. Narrow watercourse and weir along the top.
  for(const x of piers){
    m.block(x,-.04,0,.804,.393,1.689,oldStone,.708,1.402);
    m.block(x,.339,0,.547,1.35,1.143,m.stone,.438,1.104,0,0,false);
    m.block(x,1.603,0,.603,.129,1.267,ivory);
  }
  for(const x of [-1.374,0,1.374]){
    arch(m,x,1.715,.556,.467,.166,1.112,undefined,m.fine?9:5);
  }
  m.block(0,2.211,0,4.758,.221,1.185,m.stone);
  m.block(0,2.384,0,4.838,.116,1.223,team(ivory,.51));
  const count=m.fine?7:5;
  const step=4.522/count;
  for(let i=0;i<=count;i++){
    const x=-2.261+i*step;
    m.block(x,2.487,0,.173,.305,.809,m.stone);
    if(i<count)arch(m,x+step*.5,2.768,.391,(step-.166)*.5,.092,.782,undefined,m.fine?5:3);
  }
  const spring=2.759+(step-.142)*.47;
  m.block(0,spring,0,4.834,.173,.918,m.stone);
  m.deck(0,spring+.185,0,4.73,.66,[S.Metal,0x26676d]);
  for(const s of [-1,1]){
    m.block(0,spring+.125,.406*s,4.837,.152,.157,ivory);
    m.banner(s*2.057,1.679,.637,.435,1.033);
    if(m.fine){
      m.block(s*2.191,1.632,0,.356,.621,1.082,m.stone);
      m.block(s*2.269,spring+.134,0,.236,.241,.921,m.stone);
    }
  }
}

function fortress(m:Masonry,keep:boolean):void {
  // Cut curtain walls and a gatehouse around either a timber bailey or
  // a stone keep. Crenellations and gallery slots follow the battlements.
  const stone=keep ? m.stone : oldStone;
  const towerHeight=keep ? 1.916 : 1.254;
  const line=1.338, y=keep?1.323:1.053;
  for(let i=0;i<4;i++)m.at(0,0,0,i*Math.PI/2,()=>{
    m.block(0,0,line,2.826,y,.468,stone,2.824,.311,0,0,false);
    m.block(0,y-.03,line,2.658,.138,.48,team(keep ? ivory : oak,.39));
    const cells=m.fine?5:3;
    for(let k=0;k<cells;k++){
      const x=1.88*(k/(cells-1)-.5);
      if(i===0 && Math.abs(x)<.501)continue;
      if(m.fine)m.block(x,y+.084,line+.109,.857/cells,.212,.19,stone);
      else {
        m.panel(x,y+.084,line+.204,.301,.212,stone);
        m.deck(x,y+.296,line+.109,.301,.19,stone);
        m.at(x,y+.084,line+.014,Math.PI,()=>m.panel(0,0,0,.301,.212,stone));
      }
    }
    if(i===0){
      m.block(0,0,1.589,1.102,y+.22,.402,stone);
      entry(m,0,.014,1.799,.714,1.093,oak,ivory);
      if(!keep)m.roof(0,y+.25,1.531,1.29,.527,.804,slate,oak,.118);
      for(const s of [-1,1])m.banner(s*.817,y+.1,line+.272,.317,.671);
    }
    m.drum(line,0,line,.532,towerHeight,stone,.427,m.fine?9:6,false);
    m.drum(line,towerHeight-.063,line,.496,.189,team(keep ? ivory:oak,.37),.511,m.fine?9:6,keep?marl:oak);
    if(keep){
      if(m.fine){
        for(let j=0;j<7;j++){
          const a=TAU*j/7;
          m.at(line+.389*Math.sin(a),towerHeight+.11,line+.389*Math.cos(a),a,()=>{
            m.block(0,0,0,.183,.211,.167,stone);
          });
        }
        m.panel(line,1.125,line+.481,.092,.346,ebony,.092,-.022);
      }else {
        m.drum(line,towerHeight+.109,line,.467,.152,m.stone,.463,6,marl);
      }
    }else{
      m.block(line,towerHeight,line,.744,.463,.744,S.Wood);
      m.panel(line,towerHeight+.284,line+.376,.48,.136,ebony);
      m.roof(line,towerHeight+.485,line,1.067,.519,1.067,slate,oak,.49);
    }
  });
  if(keep){
    m.block(0,.015,-.386,1.406,2.746,1.334,m.stone);
    m.block(0,2.65,-.386,1.514,.215,1.467,team(ivory,.39));
    for(let i=0;i<4;i++)m.at(0,0,-.386,i*Math.PI/2,()=>{
      m.block(.591,2.826,.603,.256,.28,.251,m.stone);
      m.block(0,2.826,.603,.25,.28,.243,m.stone);
      if(m.fine){
        m.panel(-.25,1.974,.678,.139,.371,ebony);
        m.panel(.25,1.974,.678,.139,.371,ebony);
      }
    });
    m.banner(0,2.808,.412,.438,.813);
  }else{
    m.block(0,0,-.304,1.469,1.124,1.152,S.Wood);
    m.roof(0,1.126,-.304,1.691,.591,1.432,slate,oak,.209);
  }
}

export const civicBuilders={
  research_hall:academy, war_crucible:crucible, mercenary_guild:guild, guard_tower:guard,
  field_clinic:clinic, wonder_grand_aqueduct:aqueduct,
  citadel_fort:(m:Masonry)=>fortress(m,false),
  castle_keep:(m:Masonry)=>fortress(m,true),
};
