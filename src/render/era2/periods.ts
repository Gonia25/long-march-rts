import { Masonry, S, brass, ebony, iron, oak, steel, team, type Paint, type Point } from "./masonry";

export type Period = Readonly<{
  wall:Paint; roof:Paint; frame:Paint; accent:Paint; pane:Paint;
}>;

const ivory:Paint=[S.Ashlar,0xffefcf];
const cedar:Paint=[S.Wood,0x8e5842];
const brick:Paint=[S.Ashlar,0xb8573b];
const slate:Paint=[S.Shingles,0x3c465d];
const zinc:Paint=[S.Tin,0x758594];
const copper:Paint=[S.Metal,0xd18c52];
const charcoal:Paint=[S.Plate,0x21222e];
const limestone:Paint=[S.Concrete,0xd5cfb9];
const salt:Paint=[S.Metal,0xf3ebdb];
const window:Paint=[S.Arcade,0xdbc39c];
const smoked:Paint=[S.Glass,0x22334b];
const amber:Paint=[S.Lamp,0xff914a];

function style(wall:Paint,roof:Paint,frame:Paint,accent:Paint,pane:Paint=window):Period {
  return {wall,roof,frame,accent,pane};
}

/** Each entry is cut for a particular roof and workshop design below.
 * Local quarry, roof pitch and the batch's dyes still come from the player. */
export const periods:Readonly<Record<number,Period>>={
  2:style([S.Wood,0xab7747],S.Thatch,oak,[S.Canvas,0xffddb4],S.Vent),
  3:style([S.Concrete,0xe4aa74],[S.Concrete,0xc67341],cedar,copper,S.Vent),
  4:style([S.Ashlar,0xe3aa64],[S.Shingles,0x275782],cedar,brass),
  5:style(ivory,[S.Shingles,0xff6333],limestone,brass),
  6:style([S.Concrete,0xf2dab1],slate,cedar,[S.Metal,0xc3813e]),
  7:style(ivory,[S.Shingles,0x246486],oak,brass),
  8:style([S.Ashlar,0xeacab3],[S.Dome,0x3a6966],limestone,brass),
  9:style(brick,zinc,iron,copper,[S.Arcade,0xb05b3a]),
  10:style([S.Ashlar,0x954532],[S.Tin,0x424e56],iron,amber,S.Furnace),
  11:style([S.Concrete,0x8d917e],steel,[S.Metal,0x42453e],amber,S.Vent),
  12:style(limestone,[S.Tin,0x687385],steel,[S.Metal,0xff9a27],smoked),
  13:style([S.Concrete,0xaab4c4],[S.Plate,0x477687],salt,[S.Current,0x2bcc9b],smoked),
  14:style([S.Plate,0x404550],[S.Plate,0xdbd6c6],copper,[S.Current,0xff8126],S.CapsuleGlass),
  15:style([S.Metal,0xe4ddca],[S.Plate,0x373047],brass,[S.Current,0x9b48ff],smoked),
  16:style([S.Plate,0x364455],salt,copper,[S.Current,0x41cde6],S.CapsuleGlass),
  17:style([S.Plate,0x194350],[S.Metal,0xe6ecda],brass,[S.Current,0x4cede2],S.CapsuleGlass),
  18:style(charcoal,[S.Plate,0x653d7b],[S.Metal,0xffcd86],[S.Current,0xbb53ff],S.Stars),
};

export const sides=[-1,1] as const;

/** Fluted strips mounted to the workshop wall. The two shoulders
 * meet at a ridge, behind which the wall already closes the volume. */
function ribs(m:Masonry,a:number,x:number,y:number,z:number,w:number,h:number,d:number):void {
  const p=periods[a]!,old=a<13;
  const facing=old?d*.447:d*.4385;
  const shoulder=old?facing:d*.2655;
  const reach=old?.13:.151;
  for(const s of sides){
    const root=x+s*w*.371,top=old?root:x+s*w*(a>=16?.312:.356);
    const width=Math.min(w*.057,.091);
    const front=z+facing-.006,back=z+shoulder-.006;
    const l:Point=[root-width,y,front],r:Point=[root+width,y,front],v:Point=[root,y,front+reach];
    const L:Point=[top-width*.852,y+h,back],R:Point=[top+width*.852,y+h,back],V:Point=[top,y+h,back+reach*.797];
    const face=a===4?m.stone:p.frame;
    m.face(l,v,V,L,face);
    m.face(v,r,R,V,face);
    m.face(L,V,R,undefined,p.accent);
  }
}

/** Shared workshop shell. Coordinates are measured out to the eaves,
 * allowing the same structure to serve a wharf, court or small store.
 * The upper profile changes in every age, including between adjacent ages. */
export function hall(m:Masonry,a:number,x:number,y:number,z:number,w:number,h:number,d:number):void {
  const p=periods[a]!;
  const top=y+h,front=z+d*.449;
  const r=Math.min(w,d);
  if(a<13){
    m.block(x,y,z,w*.882,h,d*.894,p.wall,w*.882,d*.894,0,0,false);
    for(const s of sides)m.at(x+s*w*.444,y,z,s*Math.PI/2,()=>{
      m.panel(0,h*.296,.0,d*.743,h*.516,p.pane);
      if(m.fine && a===6){
        m.panel(0,h*.02,.006,d*.814,h*.104,cedar);
        for(const t of [-1,0,1])m.panel(t*d*.393,0,.009,.054,h,cedar);
      }
    });
    if(a===2 || a===5 || a===6 || a===7){
      const rise=r*(a===2?.437:a===5?.241:a===6?.653:.479);
      m.roof(x,top,z,w,rise,d,a===5?m.tile:p.roof,p.frame,a===2?.32:a===5?.032:a===6?.118:.206);
      if(a===6 || a===7){
        const peak=top+rise*m.pitch;
        const height=peak-top;
        m.face([x-w*.492,top,front+.011],[x+w*.492,top,front+.011],
          [x,peak,front+.011],undefined,a===6?p.wall:p.frame);
        m.panel(x,top+.009,front+.019,.058,height,p.frame);
        if(m.fine){
          for(const s of sides)m.seam([x,peak,front+.038],[x+s*w*.49,top,front+.038],.053,p.frame);
        }
        if(a===7){
          m.block(x,peak-.083,front,.065,.253,.061,brass,.036,.036);
          m.panel(x,top+height*.21,front+.023,w*.329,height*.252,p.pane);
        }
      }
    }else if(a===3 || a===4){
      m.block(x,top-.084,z,w,.16,d,team(p.roof,.42),w*.941,d*.931);
      m.block(x,top+.068,z,w*.787,r*.29,d*.791,p.wall,w*.637,d*.643,0,0,p.roof);
      if(a===4){
        m.block(x,top+r*.28,z,w*.749,.113,d*.681,p.roof);
        m.deck(x,top+r*.28+.119,z,w*.452,d*.453,p.accent);
        ribs(m,a,x,y,z,w,h,d);
      }else if(m.fine){
        for(const s of sides)m.panel(x+s*w*.344,y+.022,front+.014,.102,h,p.frame);
      }
    }else if(a===8){
      m.block(x,top-.067,z,w,.1,d,team(p.frame,.41));
      m.block(x,top+.031,z,w*.971,r*.393,d*.976,p.roof,w*.61,d*.622);
      m.block(x,top+.022+r*.393,z,w*.681,.081,d*.672,p.frame);
      m.block(x+w*.234,top+.091+r*.393,z-.171,.143,.243,.135,p.wall,.133,.122,0,0,brass);
    }else if(a===9 || a===10){
      for(const s of sides){
        m.block(x+s*w*.242,top-.054,z,w*.498,r*.287,d,p.roof,0,d*.982,a===9?w*.136:0);
        if(m.fine)m.panel(x+s*w*.242,top-.081,z+d*.503,w*.443,.114,S.Furnace);
      }
      if(a===9)m.block(x-w*.298,top,z-d*.259,.18,r*.739,.19,brick,.126,.133,0,0,iron);
      else m.block(x,top+r*.141,z,w*.339,r*.244,d*.719,[S.Tin,0x836652],w*.261,d*.657,0,0,p.frame);
    }else if(a===11){
      m.block(x,top-.138,z,w,.218,d,p.roof,w*.889,d*.891,0,0,p.wall);
      m.deck(x,top+.087,z,w*.637,d*.519,S.Vent);
      ribs(m,a,x,y,z,w,h,d);
    }else {
      m.block(x,top-.12,z,w,.161,d,team(p.roof,.36));
      m.block(x+w*.117,top+.029,z-d*.119,w*.659,r*.283,d*.545,smoked);
      m.deck(x+w*.117,top+.036+r*.283,z-d*.119,w*.738,d*.59,p.frame);
    }
    return;
  }

  // Prefabricated cantilevers, deep glazing, offset abutments and the
  // open, lifted frame of the final eras. The front stays clear for props.
  const taper=a>=16?.739:.831;
  m.block(x,y,z,w*.886,h,d*.877,p.wall,w*taper,d*.679,0,-d*.074,false);
  m.block(x,y+h*.414,z-d*.054,w*.901,h*.343,d*.827,p.pane,w*.843,d*.776,0,-d*.023,false);
  m.block(x,top-.119,z-d*.06,w,.173,d*.832,team(p.roof,.40),w*.937,d*.793);
  if(a===13){
    m.block(x+w*.118,top+.04,z-d*.058,w*.642,r*.268,d*.641,p.roof,w*.533,d*.629,-w*.106);
    m.deck(x+w*.012,top+r*.268+.045,z-d*.058,w*.478,d*.498,S.CapsuleGlass);
  }else if(a===14){
    for(const s of sides){
      m.block(x+s*w*.295,top-.017,z-d*.07,w*.333,r*.487,d*.738,p.roof,w*.179,d*.58,-s*w*.132,-d*.068,p.accent);
    }
  }else if(a===15){
    m.drum(x,top+.039,z-.081,r*.396,r*.261,p.roof,r*.239,m.fine?9:6,p.accent);
    m.halo(x,top+r*.382,z-.081,r*.337,.067,p.accent,m.fine?12:7);
  }else{
    for(const s of sides){
      const tilt=a===16?.054:a===17?-.071:.171;
      const rise=r*(a===16?.402:a===17?.57:.794);
      m.block(x+s*w*.307,top-.107,z-d*.064,w*.259,rise,d*.749,p.roof,
        w*(a===18?.046:.135),d*.319,-s*w*tilt,-d*.117,p.frame);
      if(m.fine)m.panel(x+s*w*.307,top-.057,front-d*.14,.065,rise*.516,p.accent,.052,-d*.181);
    }
    m.deck(x,top+.062,z-d*.091,w*.263,d*.666,p.accent);
    if(a===18)m.block(x,top+.087,z-.09,.147,r*.631,.139,p.accent,.02,.02);
  }
  ribs(m,a,x,y,z,w,h,d);
}

/** Light or lintel over a recessed opening. Does not indicate order state. */
export function portal(m:Masonry,a:number,x:number,y:number,z:number,w:number,h:number):void {
  const p=periods[a]!;
  const taper=a>=13?.837:1;
  const recess=a>=13?-.096:0;
  m.panel(x,y,z,w,h,ebony,w*taper,recess);
  m.panel(x,y+h,z+recess+.008,w*1.061,.079,team(p.frame,.58));
  if(m.fine){
    m.panel(x,y+.012,z+.012,w*.814,h*.864,a<9?oak:a<13?S.Tin:p.pane,w*taper*.797,recess);
    m.panel(x,y+.013,z+.017,.035,h*.859,a<13?iron:p.accent,.033,recess);
  }
}
