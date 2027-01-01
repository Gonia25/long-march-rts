import { Masonry, Motion, S, TAU, ebony, iron, team, type Paint } from "../era2/masonry";
import { periods, sides } from "../era2/periods";
import { airfield, apronDisplay, foundry, plant } from "./industrialBuilders";

/** The boiler house first acquires concrete casings, then opens around
 * the suspended dynamo. The old steam vents stop at the same cutover. */
export function dynamo(m:Masonry,a:number):void {
  if(a<13)return plant(m,a);
  const p=periods[a]!;
  const n=m.fine?13:8;
  m.drum(0,.015,0,1.428,.287,team(p.wall,.29),1.334,n,p.frame);
  m.drum(0,.277,0,1.016,.674,a<16?S.Cycler:S.Tier,.751,n,p.roof);
  m.halo(0,.967,0,.595,.115,p.accent,n);
  const count=a===13?3:a===14?4:a===15?6:a===16?4:a===17?5:6;
  const height=a<16?1.531+(a-13)*.117:1.961+(a-16)*.316;
  for(let i=0;i<count;i++)m.at(0,0,0,(i+.5)*TAU/count,()=>{
    m.block(0,.174,1.116,.467,.689,.389,p.roof,.312,.264,0,.089,p.frame);
    m.block(0,.846,1.201,.321,height,.249,p.wall,.133,.119,0,-.362,p.accent);
    m.panel(0,.846,1.346,.114,height,p.accent,.052,-.429);
    if(m.fine){
      m.block(0,height+.834,.842,.156,.198,.151,p.frame,.073,.089,0,-.092,p.accent);
      m.panel(0,.266,1.334,.296,.408,S.Vent,.213,.021);
    }
  });
  m.drape(0,.844,.999,.431,.466);
  m.block(0,.241,1.117,.753,.369,.403,p.wall,.591,.338,0,-.039,p.roof);
  m.panel(0,.258,1.331,.439,.283,ebony,.358,-.049);
  const center=1.697+.086*(a-13);
  m.move(Motion.Hover,()=>{
    m.lathe(0,center,0,[[.064,-.616],[.483,-.42],[.634,0],[.483,.42],[.064,.616]],n,S.Orb,p.accent);
  });
  m.move(Motion.Orbit,()=>m.at(0,center,0,0,()=>{
    m.halo(0,0,0,.862,.091,p.accent,m.fine?16:9);
    for(const s of sides)m.block(s*.862,-.069,0,.091,.149,.147,p.frame,.064,.089,0,0,p.accent);
  },.368));
  if(a>=16)m.move(Motion.Reverse,()=>m.at(0,center,0,0,()=>m.halo(0,0,0,.923,.066,p.accent,n),-.52));
}

/** The foundry has a wide, ground-level assembly lane, unlike the tall
 * upright effigy in the cyber chamber. Keep the clock over the old bay. */
export function motorWorks(m:Masonry,a:number):void {
  if(a<13)return foundry(m,a);
  const p=periods[a]!;
  const crown=2.142+(a-13)*.153;
  const light=a<15?S.Cycler:S.Tier;
  m.block(0,.004,0,3.913,.214,3.899,p.frame,3.76,3.742,0,0,p.wall);
  m.block(0,.149,-1.211,3.191,1.891,1.111,p.wall,2.698,.911,0,-.082,p.roof);
  m.panel(0,.341,-.618,2.954,1.428,light,2.597,-.143);
  for(const s of sides){
    m.block(s*1.396,.207,-.127,.862,1.472,2.753,p.roof,.57,2.482,-s*.079,-.08,p.frame);
    m.panel(s*1.383,.393,1.241,.573,.879,S.CapsuleGlass,.481,-.129);
    m.block(s*1.292,1.623,-.577,.581,crown-1.383,1.314,p.wall,.282,.711,-s*.271,-.074,p.accent);
    m.drape(s*1.393,1.541,1.251,.389,.842);
    m.deck(s*.841,.237,.765,.092,2.091,p.accent);
    m.block(s*.593,.244,.626,.314,.549,1.936,iron,.256,1.713,0,-.094,p.roof);
    m.panel(s*.593,.31,1.591,.222,.434,S.Vent,.201,-.172);
    if(m.fine){
      m.at(s*1.842,0,-.134,s*Math.PI/2,()=>{
        m.panel(0,.369,.01,2.307,.519,p.pane,2.24,-.092);
        m.panel(0,.921,-.086,2.271,.071,p.accent,2.26,-.013);
      });
      m.bar([s*1.298,1.673,.776],[s*.998,1.927,.465],.128,p.frame);
      m.bar([s*.998,1.927,.465],[s*.701,1.48,.415],.136,p.roof);
      m.block(s*.702,1.339,.414,.216,.168,.226,p.frame,.151,.177,0,0,p.accent);
    }
  }
  m.block(0,.481,.566,1.156,.456,1.697,p.wall,.842,1.314,0,-.064,p.roof);
  m.block(0,.927,.189,.776,.239,.629,p.pane,.538,.416,0,-.062,p.frame);
  m.panel(0,.636,1.376,.937,.124,p.accent,.811,-.068);
  m.rail(0,crown-.231,-.766,2.173,.327,.704,p.frame);
  m.at(0,crown-.028,-.306,0,()=>{
    m.drum(0,0,0,.641,.173,p.roof,.586,m.fine?16:9,a===13?S.Clock:a===14?S.Register:S.Stars);
  },Math.PI/2);
  m.panel(0,crown-.458,-.101,.397,.067,p.accent);
  m.move(Motion.Hover,()=>{
    m.block(0,1.337,.261,.873,.153,.624,p.frame,.596,.448,0,-.042,p.accent);
  });
  m.deck(0,.234,1.674,1.427,.19,a<16?S.Chevron:p.accent);
}

/** A folded swept canopy with a static glider in the forward recess.
 * The illuminated arch and signal vanes replace the fabric windsock. */
export function flightDeck(m:Masonry,a:number):void {
  if(a<13)return airfield(m,a);
  const p=periods[a]!;
  const h=1.372+(a-13)*.117;
  const spread=a===13?1.409:a<16?1.183:.981;
  m.block(0,0,0,3.921,.136,3.917,p.frame,3.827,3.793,0,0,p.wall);
  m.block(0,.129,-1.21,3.148,h,1.096,p.roof,2.729,.748,0,-.087,p.frame);
  m.panel(0,.159,-.642,2.561,h-.181,ebony,2.306,-.236);
  m.panel(0,.361,-.658,2.052,h-.68,S.CapsuleGlass,1.951,-.199);
  for(const s of sides){
    m.block(s*1.439,.106,-.577,.759,h-.124,2.098,p.roof,.411,1.92,-s*.036,-.123,p.frame);
    m.block(s*spread*.5,h-.124,-.694,spread+.127,.397,2.186,p.frame,
      spread+.054,1.316,-s*.14,-.262,p.roof);
    m.block(s*1.327,h-.211,-.887,.377,.814+(a-13)*.121,1.618,p.roof,
      .168,.321,s*(a===17?.264:-.418),-.643,p.accent);
    m.panel(s*1.411,.278,.491,.539,h-.591,p.pane,.389,-.138);
    m.drape(s*1.441,h-.172,.424,.339,.726);
    m.deck(s*.934,.154,.792,.094,2.013,p.accent);
    for(let i=0;i<4;i++)m.deck(s*1.133,.164,.434+i*.412,.113,.191,[S.Lamp,0xffdb77]);
    if(m.fine){
      m.at(s*1.808,0,-.567,s*Math.PI/2,()=>{
        m.panel(0,.289,.0,1.843,.132,p.accent,1.811,-.02);
        m.panel(0,.451,-.023,1.749,.541,S.Vent,1.726,-.082);
      });
      m.deck(s*1.597,.146,1.109,.322,1.083,S.Chevron);
    }
  }
  m.panel(0,h-.158,.405,spread*1.933,.117,p.accent,spread*1.812,-.114);
  m.halo(0,.146,.707,1.066,.054,p.accent,m.fine?18:10);
  apronDisplay(m,0,.171,.457,a);
  m.deck(0,.144,1.526,.228,.521,p.frame);
  const vane:Paint=[S.Current,a>=16?0xffaf42:0x9fe5fa];
  m.move(Motion.Orbit,()=>m.at(0,h+.467,0,0,()=>{
    m.halo(0,0,0,.672,.067,vane,m.fine?15:9);
    m.deck(.672,.008,0,.216,.147,p.frame);
  },.143));
}
