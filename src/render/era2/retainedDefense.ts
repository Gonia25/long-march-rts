/** These old towers remain lookouts and guards, with no change of equipment
 * or range. Shelter, masts, lanterns and heraldry follow the neighbouring
 * workshops. A gate stays on its original 3 by 1 lot at every age. */
import { Masonry, Motion, S, TAU, brass, ebony, iron, oak, team, type Paint } from "./masonry";
import { periods, sides } from "./periods";

const lantern:Paint=[S.Lamp,0xff9a28];

function hood(m:Masonry,a:number,x:number,y:number,w:number):number {
  const p=periods[a]!;
  const h=w*(a===3?.279:a===4?.354:a===5?.312:a===6?.607:a===7?.471:.376);
  if(a<5){
    m.block(x,y,0,w,.087,w,p.frame);
    m.block(x,y+.086,0,w*.854,h,w*.853,p.roof,w*(a===3?.681:.324),w*.412,0,0,p.accent);
    return y+.086+h;
  }
  if(a<8){
    m.roof(x,y,0,w,h,w,p.roof,p.frame,a===5?.021:a===6?.447:.231);
    return y+h*m.pitch;
  }
  if(a===8){
    m.drum(x,y,0,w*.501,.112,p.frame,w*.492,7,false);
    m.dome(x,y+.107,0,w*.491,h,p.roof,m.fine?9:6);
    return y+.107+h;
  }
  if(a<13){
    const height=w*(a===9?.223:a===10?.169:a===11?.134:.232);
    m.block(x,y-.064,0,w,height,w,p.roof,w*(a===9?.331:.84),w*.88,0,0,p.frame);
    if(a===11 || a===12)m.deck(x,y+height-.055,0,w*.573,w*.562,a===11?S.Vent:p.pane);
    return y+height-.064;
  }
  const height=w*(.222+(a-13)*.053);
  m.block(x,y-.073,0,w,.153,w,p.roof,w*.821,w*.836,0,0,p.frame);
  if(a===13 || a===15){
    m.drum(x,y+.079,0,w*.372,height,p.pane,w*(a===13?.272:.188),m.fine?9:6,p.accent);
    if(a===15)m.halo(x,y+height*.983,0,w*.371,w*.079,p.accent,m.fine?12:7);
  }else{
    const bend=a===14?.171:a===16?.066:a===17?-.074:.204;
    for(const s of sides)m.block(x+s*w*.301,y+.026,0,w*.204,height,w*.729,p.roof,
      w*.083,w*.294,-s*w*bend,-w*.086,p.accent);
  }
  return y+.071+height;
}

export function gateway(m:Masonry,a:number):void {
  const p=periods[a]!;
  const h=a<9?1.683+a*.048:a<13?2.234-(a-9)*.081:1.961+(a-13)*.103;
  const leaf=a<9?oak:a<13?iron:p.wall;
  // The snapshot exposes no independent panel-open state. Keep the two
  // leaves and split lock registered to their piers, including the seam.
  for(const s of sides){
    const x=1.084*s;
    m.block(x,.017,0,.802,h-.374,.859,p.wall,.644,.641,0,0,p.frame);
    m.block(x,h-.41,0,.657,.42,.657,p.pane);
    hood(m,a,x,h,.781);
    m.drape(x,h-.333,.374,.363,.736);
    m.rail(.358*s,0,0,.691,1.596,.198,leaf);
    m.block(.714*s,.013,0,.129,1.788,.416,p.frame);
    m.panel(.354*s,.271,.123,.578,1.073,a<9?S.Wood:a<13?S.Tin:p.pane);
    if(a>=13 || m.fine){
      m.seam([s*.041,.309,.165],[s*.658,1.348,.165],.067,a<9?p.frame:p.accent);
      m.move(Motion.Breeze,()=>m.block(s*.724,1.226,.289,.096,.264,.127,a<13?lantern:p.accent));
    }
    if(m.fine)m.at(x,0,0,s*Math.PI/2,()=>m.panel(0,.682,.38,.237,.549,p.pane,.213,-.021));
  }
  m.rail(0,1.537,0,1.671,.193,.496,team(p.frame,.58));
  m.rail(0,.138,0,1.427,.126,.286,p.frame);
  if(a>=9)m.panel(0,1.564,.259,1.273,.117,a<13?S.Chevron:p.accent);
  m.at(0,.839,.197,0,()=>m.drum(0,0,0,.389,.132,p.frame,.354,m.fine?12:6,a<14?S.Guard:S.Stars),Math.PI/2);
  m.panel(0,.471,.341,.036,.731,ebony);
}

function lookout(m:Masonry,a:number,guarded:boolean):void {
  const p=periods[a]!;
  const deck=guarded?1.792:1.436;
  const width=guarded?1.738:1.511;
  const shaft=guarded?.68:.477;
  const light=a<13?lantern:p.accent;
  m.block(0,.005,0,width,.263,width,p.wall,width*.899,width*.899,0,0,p.frame);
  if(guarded || a>=9){
    const cladding=a>=13?p.pane:p.wall;
    m.block(0,.237,0,shaft*1.973,deck-.223,shaft*1.971,cladding,shaft*1.536,shaft*1.534);
    m.panel(0,.405,shaft*.968,shaft*.598,.844,ebony,shaft*.391,-shaft*.102);
  }
  for(let i=0;i<4;i++)m.at(0,0,0,i*TAU/4,()=>{
    m.bar([shaft,.136,shaft],[shaft*.774,deck+.022,shaft*.774],guarded?.139:.114,p.frame);
    if(!guarded && a<9)m.bar([-shaft,.244,shaft],[shaft*.774,deck,shaft*.774],.088,p.frame);
    // The guard's continuous glazed drum already encloses these posts.
    if(!guarded){
      const post=width*.327;
      m.bar([post,deck+.128,post],[post,deck+.909,post],.091,p.frame);
    }
    if(m.fine && guarded)m.rail(0,deck+.26,width*.372,width*.773,.184,.128,p.frame);
    if(m.fine && a>=13)m.panel(0,.461,shaft*.964,.073,.867,p.accent,.063,-shaft*.117);
  });
  m.block(0,deck,0,width,.243,width,team(p.frame,.56));
  if(guarded)m.block(0,deck+.221,0,1.242,.683,1.241,p.pane);
  if(a<13)m.move(Motion.Breeze,()=>m.block(0,deck+.371,guarded?.688:0,.219,.364,.194,lantern,.148,.136));
  else m.move(Motion.Orbit,()=>{
    m.halo(0,deck+.536,0,.733,.081,light,m.fine?13:8);
    m.block(0,deck+.453,.724,.218,.193,.167,p.frame,.159,.131,0,0,light);
  });
  const top=hood(m,a,0,deck+.892,width);
  m.drape(guarded?0:.214,deck+.19,width*.513,.454,guarded?1.126:.827);
  if(guarded){
    m.block(0,deck+.035,.769,.473,.571,.213,p.frame,.721,.259);
    m.panel(0,deck+.068,.889,.44,.505,S.Guard,.631,.016);
    if(m.fine)for(const s of sides){
      m.move(Motion.Breeze,()=>m.block(s*.499,deck-.172,.84,.066,.401,.067,a<13?brass:p.accent,.129,.124));
    }
  }else{
    m.block(0,top-.161,0,.061,.874,.064,p.frame);
    m.face([0,top+.209,0],[.767,top+.344,-.039],[0,top+.694,0],undefined,S.Banner);
    m.face([0,top+.694,0],[.767,top+.344,-.039],[0,top+.209,0],undefined,S.Banner);
  }
}

export const beacon=(m:Masonry,a:number):void=>lookout(m,a,false);
export const guardPost=(m:Masonry,a:number):void=>lookout(m,a,true);
