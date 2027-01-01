/** Later civic landmarks use the same compact masonry atlas and instanced
 * draws, but distinct silhouettes for each historical/technological step. */
import {Masonry,Motion,S,TAU,brass,ebony,iron,steel,team,type Paint,type Point} from "./masonry";
import { periods } from "./periods";
const bone:Paint=[S.Ashlar,0xf2e5ca], brick:Paint=[S.Ashlar,0xad6951], slate:Paint=[S.Shingles,0x40525c];
const cement:Paint=[S.Concrete,0xa7aeb1], glass:Paint=[S.Glass,0x638d9e], white:Paint=[S.Metal,0xdbe0df];
const chrome:Paint=[S.Plate,0xaebed2],dark:Paint=[S.Plate,0x394550];
const gold:Paint=[S.Metal,0xecc17d],warm:Paint=[S.Furnace,0xd79555];
const signs=[-1,1] as const;
const CIVIC_AGES=(1<<8)|(1<<9)|(1<<11)|(1<<12)|(1<<14)|(1<<15)|(1<<17)|(1<<18);
export const evolvedCivicAge=(age:number):boolean=>Number.isInteger(age)&&age>=0&&age<=18&&!!(CIVIC_AGES&(1<<age));

function pedestal(m:Masonry,p:Paint):void {m.block(0,.01,-.07,3.98,.20,3.72,dark,3.89,3.64,0,0,p);}
function entrance(m:Masonry,y:number,z:number,p:Paint=bone):void {
  m.block(0,y,z-.13,1.43,1.15,.42,p);
  m.panel(0,y+.016,z+.088,.83,.94,ebony);
  m.steps(0,.011,z+.19,1.45,y,.479,p);
  for(const s of signs)m.drape(s*.54,y+1.12,z+.095,.28,.59);
}
function clock(m:Masonry,y:number,z:number,r=.28):void {
  m.at(0,y,z,0,()=>m.drum(0,0,0,r,.052,gold,r*.95,m.fine?15:8,S.Clock),Math.PI/2);
}
function windows(m:Masonry,y:number,z:number,w:number,h:number,n:number,p:Paint=glass):void {
  for(let i=0;i<n;i++){
    const x=(i-(n-1)/2)*w/n;
    m.panel(x,y,z,w/n*.56,h,p);
    if(m.fine)m.panel(x,y+h*.42,z+.007,w/n*.58,.039,white);
  }
}

/** Revolutionary council: pale neoclassical wings and copper cupola. The
 * steam town replaces them with a brick works, chimneys and engine clock. */
function powderCivic(m:Masonry,industrial:boolean):void {
  pedestal(m,industrial?brick:bone);
  const wall=industrial?brick:bone;
  m.block(0,.203,-.42,3.67,1.50,2.77,wall,3.67,2.77,0,0,false);
  m.block(0,1.68,-.42,3.78,.17,2.89,team(m.trim,.55));
  if(industrial){
    m.roof(0,1.86,-.42,3.76,.46,2.88,slate,m.trim,.05);
    for(const s of signs){
      m.drum(s*1.30,1.47,-1.01,.22,1.69,brick,.174,m.fine?9:6,false);
      m.drum(s*1.30,3.139,-1.01,.217,.13,iron,.197,m.fine?9:6,steel);
      if(m.fine)m.drum(s*1.30,2.68,-1.01,.209,.069,iron,.197,9,false);
    }
    m.block(0,1.79,-.08,1.18,1.13,1.15,brick);
    m.block(0,2.91,-.08,1.27,.14,1.25,steel);
    m.roof(0,3.05,-.08,1.36,.41,1.35,slate,brass,.05);
    clock(m,2.487,.511,.382);
    for(const s of signs)m.panel(s*.463,2.197,.501,.171,.469,glass);
    m.at(0,1.571,1.023,0,()=>m.drum(0,0,0,.293,.177,iron,.271,m.fine?12:6,S.Turbine),Math.PI/2);
    if(m.fine)for(const s of signs){
      m.bar([s*.145,1.51,1.161],[s*.686,1.513,1.126],.072,brass);
      m.bar([s*.678,1.51,1.134],[s*.89,.443,1.132],.068,brass);
    }
  }else{
    m.block(0,1.84,-.426,3.77,.27,2.86,slate,3.28,2.42);
    m.drum(0,2.108,-.43,.731,.58,[S.Arcade,0xe6c6a9],.691,m.fine?12:8,false);
    m.dome(0,2.68,-.43,.731,.65,[S.Dome,0x478e7d],m.fine?12:8);
    m.drum(0,3.316,-.43,.096,.37,gold,.024,6);
    for(const s of signs)m.block(s*1.22,.21,1.164,.23,1.46,.27,bone,.18,.18);
    m.rail(0,1.677,1.158,2.874,.177,.417,bone);
    m.face([-1.443,1.847,1.356],[1.443,1.847,1.356],[0,2.479,1.329],undefined,slate);
    m.panel(0,1.853,1.373,.424,.419,S.Compass);
    if(m.fine)for(const s of signs){
      m.seam([0,2.485,1.336],[s*1.481,1.838,1.39],.083,brass);
      m.block(s*.813,.212,1.203,.163,1.47,.182,bone,.121,.133);
      m.panel(s*.597,1.898,1.394,.467,.137,[S.Metal,0xdeb95a],.172,-.018);
    }
  }
  entrance(m,.204,1.25,wall);
  for(const s of signs){
    m.panel(s*1.27,.64,.988,.862,.86,industrial?[S.Arcade,0xdb8b44]:glass);
    m.at(0,0,-.42,s*Math.PI/2,()=>windows(m,.64,1.843,2.4,.85,3,industrial?warm:glass));
    if(m.fine)m.panel(s*1.27,.581,1.002,.53,.071,m.trim);
  }
}

/** Mid-century civic administration becomes a glass-and-concrete city hall
 * in the Modern Age. Both stand within the original canonical 4×4 lot. */
function machineCivic(m:Masonry,modern:boolean):void {
  pedestal(m,cement);
  if(modern){
    for(const s of signs){
      m.block(s*1.31,.2,-.26,1.19,1.66,2.9,S.CapsuleGlass,1.19,2.9,0,0,false);
      m.block(s*1.31,.20,-.26,1.28,.17,3.0,white);
      m.block(s*1.31,1.75,-.26,1.3,.21,3.03,team(white,.42));
      for(const y of [.76,1.30])m.block(s*1.31,y,-.26,1.25,.079,2.93,white);
      m.drape(s*1.31,1.64,1.24,.39,.69);
      m.deck(s*1.31,1.968,-.284,1.072,2.287,[S.Meadow,0x668747]);
      if(m.fine)for(let j=0;j<4;j++){
        const x=s*(1.243+.139*Math.sin(j*3.1)),z=j*.562-1.153;
        m.drum(x,1.941,z,.163,.499,[S.Meadow,0x46724c],.047,5);
      }
      if(m.fine)for(const z of [-1.23,-.53,.17,.87])m.block(s*1.91,.37,z,.05,1.31,.067,white);
      m.at(s*1.921,0,-.26,s*Math.PI/2,()=>{
        for(const z of [-.903,.903])m.panel(z,.824,.004,.352,.433,warm);
      });
    }
    m.block(0,.21,-.54,1.16,3.2,1.69,glass);
    for(const s of signs)m.at(s*.594,0,-.541,s*Math.PI/2,()=>{
      m.panel(0,1.973,0,1.458,1.334,S.CapsuleGlass);
    });
    for(const y of [1.01,1.81,2.61,3.4])m.block(0,y,-.54,1.29,.116,1.79,white);
    m.block(0,3.49,-.54,.99,.32,1.13,steel,1.05,1.2);
    m.block(0,3.78,0,.058,.81,.058,gold);
    // The gilded weather vane turns above an open roof garden.
    m.move(Motion.Orbit,()=>m.at(0,4.234,0,0,()=>{
      m.halo(0,0,0,.617,.13,brass,m.fine?15:8);
      m.deck(0,.01,0,.077,1.206,brass);
      m.deck(0,.011,.635,.157,.304,white);
    },.29));
    clock(m,2.184,.357,.367);
    entrance(m,.205,1.22,chrome);
  }else{
    m.block(0,.19,-.36,3.72,1.79,2.83,cement);
    m.block(0,1.96,-.36,3.86,.19,2.97,team(white,.53));
    m.block(0,2.14,-.36,2.11,.65,1.99,cement);
    m.block(0,2.78,-.36,2.27,.18,2.12,steel);
    m.block(0,2.95,-.36,.92,.44,.99,cement);
    m.block(0,3.38,-.36,.071,.83,.071,steel);
    m.bar([-.4,3.75,-.36],[.4,3.75,-.36],.045,steel);
    m.banner(.286,4.156,-.317,.562,.288);
    entrance(m,.21,1.21,cement);
    for(const s of signs){
      for(const x of [.91,1.51])m.panel(s*x,.6,1.061,.36,.91,glass);
      m.at(0,0,-.36,s*Math.PI/2,()=>windows(m,.61,1.87,2.58,.91,4));
      if(m.fine)m.panel(s*1.13,1.67,1.071,.91,.08,white);
      // Salt limestone fins and hand-set bronze rosettes.
      m.block(s*.727,.211,.869,.243,2.591,.437,white,.16,.229,0,-.343,gold);
      m.panel(s*.734,1.036,1.076,.089,1.423,gold,.061,-.328);
      m.panel(s*1.494,1.592,1.082,.302,.317,S.Compass);
      if(m.fine)m.panel(s*1.313,2.162,.582,.661,.237,S.Vent);
    }
    m.panel(0,2.297,.646,1.42,.423,glass);
    clock(m,1.817,1.076,.482);
  }
}

/** The machine court frames an amber, suspended data stack. In the
 * quantum court it splits into a cold crystal and two inclined bands
 * that pass through one another without touching the visitor galleries. */
function cyberCivic(m:Masonry,quantum:boolean):void {
  const p=periods[quantum?15:14]!,n=m.fine?14:8;
  pedestal(m,p.wall);
  for(const s of signs){
    const x=s*1.35;
    m.block(x,.2,-.39,.92,1.38,2.7,p.wall,.78,2.46,-s*.10,-.1);
    m.block(x-s*.02,.64,-.39,.93,.49,2.73,glass,.88,2.54,-s*.08,-.08);
    m.block(x-s*.1,1.57,-.48,.93,.18,2.86,team(p.roof,.57),.88,2.55,-s*.04,-.11);
    m.drape(x-s*.06,1.57,1.038,.37,.57);
    if(quantum){
      m.block(x,1.742,-1.233,.621,1.441,1.018,p.roof,.252,.663,-s*.227,-.279,p.accent);
    }else{
      // Three jointed, mirrored sections. The pair is open at the brow.
      m.block(x,1.69,-.571,.673,1.107,1.649,p.frame,.521,1.382,s*.167,-.154,p.roof);
      m.block(x+s*.167,2.781,-.725,.534,1.424,1.396,p.roof,.301,.801,-s*.971,-.103,p.frame);
      m.panel(x+s*.148,1.828,.208,.193,.914,p.accent,.148,-.245);
      m.block(s*.557,4.173,-.835,.366,.377,.834,p.wall,.119,.539,-s*.311,-.117,p.accent);
      if(m.fine)m.seam([x+s*.165,2.804,-.019],[s*.552,4.196,-.401],.091,p.accent);
    }
    if(m.fine)m.at(x+s*.448,.634,-.311,s*Math.PI/2,()=>{
      m.panel(0,.026,0,2.51,.497,S.CapsuleGlass,2.31,-.084);
      m.panel(0,.518,-.079,2.387,.046,p.accent);
    });
  }
  m.drum(0,.203,0,1.134,1.241,quantum?S.Tier:S.Cycler,.768,n,p.roof);
  m.halo(0,1.456,0,.607,.071,p.accent,n);
  if(quantum){
    m.move(Motion.Hover,()=>{
      m.drum(0,1.714,0,.091,.636,p.frame,.639,6,false);
      m.drum(0,2.349,0,.639,1.205,S.Orb,.041,6,p.accent);
    });
    for(const s of signs)m.move(s>0?Motion.Orbit:Motion.Reverse,()=>{
      const r=s>0?1.236:1.074;
      m.at(0,2.509,0,0,()=>{
        m.halo(0,0,0,r,.156,p.roof,n);
        m.halo(0,.019,0,r,.061,p.accent,n);
        m.block(0,-.071,r,.268,.194,.182,p.frame,.173,.141,0,0,p.accent);
      },s*.742);
    });
  }else{
    m.move(Motion.Reverse,()=>{
      m.block(0,1.611,0,.293,.838,.29,p.roof,1.137,1.137,0,0,p.accent);
      m.block(0,2.527,0,1.137,1.103,1.137,S.Stars,.223,.223,0,0,p.frame);
      for(const s of signs)m.deck(0,2.482,s*.573,1.34,.039,p.accent);
    });
    m.halo(0,1.824,0,.945,.093,p.accent,n);
  }
  entrance(m,.205,1.24,p.roof);
  m.panel(0,1.229,1.348,.766,.085,p.accent);
}

/** Two immense curving galleries cradle the interstellar chart. The
 * final capital has a black and gold folded vault whose five hovering
 * prisms revolve around a brilliant suspended obelisk.
 * Its asymmetry and upward sweep distinguish it from the Core wonder. */
function stellarCivic(m:Masonry,singularity:boolean):void {
  const p=periods[singularity?18:17]!,n=m.fine?14:8;
  pedestal(m,p.wall);
  m.drum(0,.203,-.137,1.479,.924,glass,1.202,n,false);
  m.drum(0,1.114,-.137,1.405,.392,singularity?S.Tier:p.roof,1.153,n,p.frame);
  m.halo(0,1.534,0,.924,.073,p.accent,n);
  for(const s of signs){
    const height=singularity?2.184+.469*s:1.771;
    m.block(s*1.446,.201,-.171,.893,1.197,2.596,p.wall,.756,2.284,-s*.091,-.083,p.roof);
    m.block(s*1.371,1.369,-.248,.799,1.158,2.214,p.roof,.442,1.599,s*.251,-.493,p.frame);
    m.block(s*1.626,2.497,-.736,.483,height,1.659,p.roof,.122,.436,-s*.961,-.481,p.accent);
    // Narrow flutes follow the changing taper, and therefore stay flush
    // right through the bend at the outer edge of the vault.
    const flute=(t:number,u:number):Point=>[s*(1.884-1.1415*t),2.497+height*t,
      -.736-.481*t+u*(.8295-.6115*t)];
    const inlay=(lo:number,hi:number,finish:Paint)=>{
      const a=s>0?hi:lo,b=s>0?lo:hi;
      m.face(flute(.046,a),flute(.046,b),flute(.958,b),flute(.958,a),finish);
    };
    inlay(.423,.697,p.frame);
    inlay(-.446,-.307,p.accent);
    if(singularity){
      m.block(s*1.661,1.378,.567,.318,1.731,.472,p.frame,.097,.171,s*.175,-.579,p.accent);
      m.block(s*1.836,3.091,-.012,.108,.772,.189,p.accent,.027,.063,-s*.304,-.298);
    }
    m.panel(s*1.37,1.443,.836,.133,.988,p.accent,.091,-.665);
    m.drape(s*1.401,1.334,1.059,.421,.816);
    if(m.fine){
      m.seam([s*1.607,2.516,.114],[s*.674,2.508+height,-.99],.089,p.frame);
      m.at(s*1.884,0,-.203,s*Math.PI/2,()=>{
        m.panel(0,.419,0,2.224,.532,singularity?S.Stars:S.CapsuleGlass,2.013,-.071);
        m.panel(0,1.076,-.089,1.827,.114,p.accent,1.821,-.015);
      });
      // Galleries above the procession path, stepped to a thin canopy.
      m.block(s*.772,.211,1.214,.239,1.244,.501,p.frame,.151,.277);
      m.block(s*.772,1.417,1.213,.237,.472,.301,p.roof,.063,.151,-s*.313,-.101,p.accent);
    }
  }
  if(singularity){
    m.move(Motion.Reverse,()=>{
      m.drum(0,1.773,0,.075,.689,p.frame,.609,5,false);
      m.drum(0,2.453,0,.609,2.338,S.Orb,.033,5,p.accent);
      m.drum(0,2.317,0,.607,.181,p.accent,.633,5,false);
    });
    m.move(Motion.Orbit,()=>{
      for(let i=0;i<5;i++)m.at(0,0,0,TAU*i/5,()=>{
        const h=1.181+.339*Math.cos(i*TAU/5);
        m.block(0,1.832,.922,.184,.782,.193,p.roof,.437,.224,0,.163,p.accent);
        m.block(0,2.694,1.085,.414,h,.197,p.frame,.049,.051,0,-.344,p.accent);
        if(m.fine)m.panel(0,2.704,1.196,.099,h-.125,p.accent,.021,-.389);
      });
    });
  }else{
    m.drum(0,1.493,0,.431,.712,p.frame,.213,n,p.accent);
    m.move(Motion.Hover,()=>{
      m.lathe(0,3.073,0,[[.064,-.791],[.567,-.542],[.791,0],[.567,.542],[.064,.791]],n,S.Orb,p.accent);
    });
    m.move(Motion.Orbit,()=>m.at(0,3.086,0,0,()=>{
      m.halo(0,0,0,1.246,.173,p.frame,m.fine?21:10);
      m.halo(0,.017,0,1.246,.078,p.accent,m.fine?21:10);
      for(const s of signs)m.drum(s*1.247,-.091,0,.119,.183,p.roof,.072,5,p.accent);
    },.439));
    if(m.fine)m.move(Motion.Reverse,()=>m.at(0,3.097,0,0,()=>m.halo(0,0,0,1.117,.056,p.accent,17),-.774));
  }
  entrance(m,.205,1.239,p.roof);
  m.panel(0,1.224,1.336,.749,.092,p.accent);
  if(m.fine)m.deck(0,.223,1.64,.973,.278,S.Stars);
}

export function matureCapital(m:Masonry,age:number):void {
  if(age<=9)powderCivic(m,age===9);
  else if(age<=12)machineCivic(m,age===12);
  else if(age<=15)cyberCivic(m,age===15);
  else stellarCivic(m,age===18);
}

/** A recessed loggia with a bright ledge for herbs and flowering plants.
 * The balcony herbs are silhouettes cut into the same opaque draw. */
export function garden(m:Masonry,x:number,y:number,z:number,w:number):void {
  m.deck(x,y,z,w,.223,[S.Meadow,0x569749]);
  m.panel(x,y-.092,z+.112,w,.094,white);
  if(!m.fine)return;
  for(let i=0;i<4;i++){
    const X=x+w*((i+.5)*.25-.5),r=.144*w;
    m.face([X-r,y,z+.055],[X+r,y,z+.055],[X+r*.43,y+.173+.044*(i%2),z-.041],
      undefined,[S.Meadow,i%2?0x84b738:0x56974e]);
  }
}

/** Streets change with the capital. Keep repeated homes deliberately
 * small with garden ledges and hand-dyed, single-sided wall standards. */
export function matureDwelling(m:Masonry,age:number):void {
  const p=periods[age]!;
  const historical=age<=9,modern=age===11||age===12;
  m.block(0,.012,-.067,1.75,.15,1.68,dark);
  if(historical){
    const height=age===9?1.13:.96;
    m.block(0,.157,-.13,1.56,height,1.42,p.wall,1.56,1.42,0,0,false);
    m.roof(0,.16+height,-.13,1.75,age===9?.42:.53,1.63,slate,m.trim,.08);
    m.block(.44,.80,-.39,.21,age===9?1.29:.87,.23,brick);
  }else if(modern){
    const h=age===12?1.80:1.31;
    m.block(0,.16,-.102,1.6,h,1.5,age===12?S.CapsuleGlass:cement,1.6,1.5,0,0,false);
    m.block(0,.14+h,-.102,1.75,.18,1.64,team(white,.58));
    if(age===12){
      m.block(0,.99,-.102,1.676,.102,1.573,white,1.676,1.573,0,0,false);
      m.deck(0,2.126,-.13,1.391,.942,[S.Meadow,0x67904e]);
      if(m.fine)for(const x of [-.442,0,.442])m.face([x-.217,2.139,.063],[x+.211,2.139,.063],
        [x,2.578,-.165],undefined,[S.Meadow,0x4e8141]);
    }else{
      m.block(0,1.64,-.30,.9,.29,.88,cement);
      m.deck(0,1.941,-.30,.627,.526,S.Vent);
    }
  }else if(age<=15){
    const height=age===15?1.26:1.79;
    m.block(0,.16,-.09,1.58,height,1.47,S.CapsuleGlass,1.35,1.22,0,0,false);
    m.block(0,.14+height,-.09,1.77,.19,1.63,team(p.roof,.61),1.59,1.45);
    if(age===15)m.block(0,1.59,-.09,.86,.54,.88,p.frame,.45,.46,0,0,p.accent);
    else m.block(.57,.158,-.12,.33,1.99,1.47,p.frame,.24,1.23,-.196,0,p.accent);
  }else{
    const n=m.fine?8:5;
    m.drum(0,.161,-.059,.733,.77,S.CapsuleGlass,.81,n,false);
    m.drum(0,.93,-.059,.87,.24,team(p.roof,.58),.75,n);
    if(age===18){
      m.block(0,1.17,-.059,.85,.97,.85,p.roof,.17,.18,0,0,p.accent);
      m.halo(0,1.30,-.059,.61,.082,p.accent,n);
    }else m.drum(0,1.17,-.059,.61,.59,p.roof,.25,n,p.accent);
    m.panel(0,.22,.763,.36,.58,ebony);
    m.panel(0,.85,.823,.37,.072,p.accent);
    if(m.fine)m.drape(.443,.966,.73,.239,.36);
    garden(m,-.426,.516,.643,.397);
    return;
  }
  m.panel(-.30,.164,.665,.37,.67,ebony);
  m.panel(.29,.443,.667,.683,.361,historical?S.Arcade:modern?warm:p.pane);
  m.panel(0,.86,.67,1.42,.083,team(historical?slate:modern?white:p.frame,.60));
  garden(m,.326,.391,.727,.658);
  if(m.fine){
    m.drape(-.56,1.11,.679,.23,.47);
    if(historical || modern)m.at(0,0,-.10,Math.PI/2,()=>{
      m.panel(0,.49,.812,.81,.42,historical?S.Arcade:age===11?glass:warm);
    });
    m.deck(-.30,.17,.79,.51,.28,steel);
  }
}
