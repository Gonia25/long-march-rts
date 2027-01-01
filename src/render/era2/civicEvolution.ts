/** Later civic landmarks use the same compact masonry atlas and instanced
 * draws, but distinct silhouettes for each historical/technological step. */
import {Masonry,S,TAU,brass,blue,ebony,iron,steel,team,violet,type Paint} from "./masonry";
const bone:Paint=[S.Ashlar,0xf2e5ca], brick:Paint=[S.Ashlar,0xad6951], slate:Paint=[S.Shingles,0x40525c];
const cement:Paint=[S.Concrete,0xa7aeb1], glass:Paint=[S.Glass,0x638d9e], white:Paint=[S.Metal,0xdbe0df];
const chrome:Paint=[S.Plate,0xaebed2],dark:Paint=[S.Plate,0x394550], cyan:Paint=[S.Light,0x72d9df];
const gold:Paint=[S.Metal,0xecc17d], glow:Paint=[S.Light,0xc3b9ff], warm:Paint=[S.Furnace,0xd79555];
const signs=[-1,1] as const;
const CIVIC_AGES=(1<<8)|(1<<9)|(1<<11)|(1<<12)|(1<<14)|(1<<15)|(1<<17)|(1<<18);
export const evolvedCivicAge=(age:number):boolean=>Number.isInteger(age)&&age>=0&&age<=18&&!!(CIVIC_AGES&(1<<age));

function pedestal(m:Masonry,p:Paint):void {m.block(0,.01,-.07,3.98,.20,3.72,dark,3.89,3.64,0,0,p);}
function entrance(m:Masonry,y:number,z:number,p:Paint=bone):void {
  m.block(0,y,z-.13,1.43,1.15,.42,p);
  m.panel(0,y+.016,z+.088,.83,.94,ebony);
  m.steps(0,.011,z+.19,1.45,y,.479,p);
  for(const s of signs)m.banner(s*.54,y+1.12,z+.095,.28,.59);
}
function clock(m:Masonry,y:number,z:number,r=.28):void {
  m.at(0,y,z,0,()=>{m.drum(0,0,0,r,.032,gold,r*.95,m.fine?12:8,bone);m.deck(0,.033,0,.033,.31,ebony);m.deck(.079,.034,0,.16,.031,ebony);},Math.PI/2);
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
  m.block(0,.203,-.42,3.67,1.50,2.77,wall);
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
    clock(m,2.45,.511,.285);
  }else{
    m.block(0,1.84,-.426,3.77,.27,2.86,slate,3.28,2.42);
    m.drum(0,2.108,-.43,.731,.58,bone,.691,m.fine?12:8);
    m.dome(0,2.68,-.43,.731,.65,[S.Dome,0x478e7d],m.fine?12:8);
    m.drum(0,3.316,-.43,.096,.37,gold,.024,6);
    for(const s of signs)m.block(s*1.22,.21,.943,.23,1.46,.27,bone,.18,.18);
  }
  entrance(m,.204,1.25,wall);
  for(const s of signs){
    m.panel(s*1.27,.64,.988,.42,.86,glass);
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
      m.block(s*1.31,.2,-.26,1.19,1.66,2.9,glass);
      m.block(s*1.31,.20,-.26,1.28,.17,3.0,white);
      m.block(s*1.31,1.75,-.26,1.3,.21,3.03,team(white,.42));
      for(const y of [.76,1.30])m.block(s*1.31,y,-.26,1.25,.079,2.93,white);
      m.banner(s*1.31,1.64,1.24,.39,.69);
      if(m.fine)for(const z of [-1.23,-.53,.17,.87])m.block(s*1.91,.37,z,.05,1.31,.067,white);
    }
    m.block(0,.21,-.54,1.16,3.2,1.69,glass);
    for(const y of [1.01,1.81,2.61,3.4])m.block(0,y,-.54,1.29,.116,1.79,white);
    m.block(0,3.49,-.54,.99,.32,1.13,steel,1.05,1.2);
    m.block(0,3.78,-.54,.058,.81,.058,gold);
    entrance(m,.205,1.22,chrome);
  }else{
    m.block(0,.19,-.36,3.72,1.79,2.83,cement);
    m.block(0,1.96,-.36,3.86,.19,2.97,team(white,.53));
    m.block(0,2.14,-.36,2.11,.65,1.99,cement);
    m.block(0,2.78,-.36,2.27,.18,2.12,steel);
    m.block(0,2.95,-.36,.92,.44,.99,cement);
    m.block(0,3.38,-.36,.071,.83,.071,steel);
    m.bar([-.4,3.75,-.36],[.4,3.75,-.36],.045,steel);
    entrance(m,.21,1.21,cement);
    for(const s of signs){
      for(const x of [.91,1.51])m.panel(s*x,.6,1.061,.36,.91,glass);
      m.at(0,0,-.36,s*Math.PI/2,()=>windows(m,.61,1.87,2.58,.91,4));
      if(m.fine)m.panel(s*1.13,1.67,1.071,.91,.08,white);
    }
    m.panel(0,2.39,.646,1.42,.27,glass);
  }
}

/** AI governance towers read as artificial architecture, quantum stages
 * replace their central atrium with a suspended illuminated ring. */
function cyberCivic(m:Masonry,quantum:boolean):void {
  const n=m.fine?14:8;
  pedestal(m,chrome);
  for(const s of signs){
    const x=s*1.35;
    m.block(x,.2,-.39,.92,1.38,2.7,white,.78,2.46,-s*.10,-.1);
    m.block(x-s*.02,.64,-.39,.93,.49,2.73,glass,.88,2.54,-s*.08,-.08);
    m.block(x-s*.1,1.57,-.48,.93,.18,2.86,team(white,.57),.88,2.55,-s*.04,-.11);
    m.banner(x-s*.06,1.57,1.038,.37,.57);
    if(m.fine)for(const z of [-1.35,-.68,0,.68])m.panel(x+s*.36,.67,z,.046,.53,cyan,.046,-.06);
  }
  if(quantum){
    m.drum(0,.215,-.28,1.03,1.32,glass,.88,n,false);
    m.drum(0,1.53,-.28,1.14,.20,chrome,1.03,n);
    m.drum(0,1.72,-.28,.55,1.04,dark,.31,n,false);
    m.ring(0,2.62,-.28,1.07,.19,chrome,n);
    m.halo(0,2.725,-.28,1.085,.087,glow,n);
    m.dome(0,2.72,-.28,.53,.66,[S.Orb,0xb9c0ff],m.fine?10:6);
    for(const s of signs)m.block(s*.91,1.4,-.23,.20,1.22,.24,chrome,.11,.14,-s*.15,0);
  }else{
    m.block(0,.215,-.38,1.41,2.43,1.69,glass,1.11,1.34,0,-.095);
    m.block(0,2.64,-.475,1.20,.69,1.38,chrome,.74,.87);
    m.block(0,3.30,-.475,.77,.24,.89,dark,.62,.7);
    m.block(0,3.52,-.475,.07,.63,.07,cyan);
    for(const s of signs){
      m.block(s*.68,.48,-.41,.138,2.14,1.68,white,.094,1.22,-s*.10,-.07);
      m.panel(s*.61,.94,.46,.085,1.58,cyan,.061,-.12);
    }
    for(const y of [.96,1.66,2.36])m.block(0,y,-.42,1.28,.078,1.61,chrome,1.2,1.51);
  }
  entrance(m,.205,1.24,chrome);
  m.panel(0,1.42,1.339,.65,.085,quantum?violet:cyan);
}

/** Interstellar court rises into a suspended stellar core. Singularity
 * replaces the column with a luminous central crystal and radial petals. */
function stellarCivic(m:Masonry,singularity:boolean):void {
  const n=m.fine?14:8;
  pedestal(m,chrome);
  m.drum(0,.20,-.18,1.47,.72,glass,1.20,n,false);
  m.drum(0,.91,-.18,1.38,.22,team(chrome,.44),1.21,n);
  m.ring(0,1.19,-.18,1.19,.176,white,n);
  m.halo(0,1.28,-.18,1.19,.075,singularity?glow:cyan,n);
  for(const s of signs){
    m.block(s*1.48,.21,-.04,.74,1.13,2.25,dark,.60,1.81,-s*.1,-.12);
    m.block(s*1.38,1.32,-.16,.63,1.27,1.78,white,.40,.96,-s*.25,-.25);
    m.block(s*1.12,2.58,-.41,.43,.83,1.02,chrome,.15,.31,-s*.36,-.08);
    m.panel(s*1.36,1.46,.726,.062,.91,singularity?glow:blue,.038,-.32);
    m.banner(s*1.45,1.46,1.0,.38,.63);
  }
  if(singularity){
    m.drum(0,1.25,-.18,.59,.63,dark,.41,n,false);
    m.block(0,1.88,-.18,.71,.32,.71,glow,.92,.92);
    m.block(0,2.2,-.18,.92,1.43,.92,[S.Orb,0xa7a8ff],.025,.025);
    m.ring(0,2.08,-.18,.85,.134,chrome,n);
    m.halo(0,2.155,-.18,.855,.065,glow,n);
    for(let i=0;i<4;i++)m.at(0,0,-.18,TAU*i/4,()=>m.block(0,1.1,-.99,.23,1.01,.38,white,.13,.21,0,.23));
  }else{
    m.drum(0,1.14,-.18,.59,1.22,dark,.37,n,false);
    m.drum(0,2.335,-.18,.60,.25,chrome,.51,n);
    m.dome(0,2.57,-.18,.64,.77,[S.Orb,0x84b9de],m.fine?10:6);
    m.ring(0,2.57,-.18,1.35,.17,chrome,n);
    m.halo(0,2.665,-.18,1.34,.075,cyan,n);
  }
  entrance(m,.205,1.24,chrome);
  m.panel(0,1.43,1.34,.69,.072,singularity?violet:cyan);
}

export function matureCapital(m:Masonry,age:number):void {
  if(age<=9)powderCivic(m,age===9);
  else if(age<=12)machineCivic(m,age===12);
  else if(age<=15)cyberCivic(m,age===15);
  else stellarCivic(m,age===18);
}

/** Streets change with the capital. Keep the repeated homes especially
 * lean: compact massing, inset windows, and only a few close-tier trims. */
export function matureDwelling(m:Masonry,age:number):void {
  const historical=age<=9,modern=age===11||age===12,quantum=age===15||age===18;
  const wall=historical?(age===9?brick:bone):modern?(age===12?glass:cement):chrome;
  const cap=historical?slate:modern?white:quantum?glow:cyan;
  m.block(0,.012,-.067,1.75,.15,1.68,dark);
  if(historical){
    const height=age===9?1.13:.96;
    m.block(0,.157,-.13,1.56,height,1.42,wall);
    m.roof(0,.16+height,-.13,1.75,age===9?.42:.53,1.63,slate,m.trim,.08);
    m.block(.44,.80,-.39,.21,age===9?1.29:.87,.23,brick);
  }else if(modern){
    const h=age===12?1.80:1.31;
    m.block(0,.16,-.102,1.6,h,1.5,wall);
    m.block(0,.14+h,-.102,1.75,.18,1.64,team(white,.58));
    if(age===12)m.block(0,.99,-.102,1.73,.102,1.63,white);
    else m.block(0,1.64,-.30,.9,.29,.88,cement);
  }else if(age<=15){
    const height=age===15?1.26:1.79;
    m.block(0,.16,-.09,1.58,height,1.47,glass,1.35,1.22);
    m.block(0,.14+height,-.09,1.77,.19,1.63,team(chrome,.61),1.59,1.45);
    if(age===15)m.block(0,1.59,-.09,.86,.54,.88,chrome,.45,.46);
    else m.block(.57,.158,-.12,.33,1.99,1.47,white,.24,1.23);
  }else{
    const n=m.fine?8:5;
    m.drum(0,.161,-.059,.733,.77,glass,.81,n,false);
    m.drum(0,.93,-.059,.87,.24,team(chrome,.58),.75,n);
    if(age===18){m.block(0,1.17,-.059,.85,.97,.85,chrome,.17,.18);m.halo(0,1.30,-.059,.61,.082,glow,n);}
    else m.drum(0,1.17,-.059,.61,.59,white,.25,n,false);
    m.panel(0,.22,.763,.36,.58,ebony);
    m.panel(0,.85,.823,.37,.072,cap);
    if(m.fine)m.banner(.45,.966,.73,.239,.36,white);
    return;
  }
  m.panel(-.30,.164,.665,.37,.67,ebony);
  m.panel(.29,.443,.667,.31,.361,historical?warm:glass);
  m.panel(0,.86,.67,1.42,.083,team(cap,.60));
  if(m.fine){
    m.banner(-.56,1.11,.679,.23,.47,m.trim);
    m.at(0,0,-.10,Math.PI/2,()=>m.panel(0,.49,.802,.47,.42,glass));
    m.deck(-.30,.17,.79,.51,.28,steel);
  }
}
