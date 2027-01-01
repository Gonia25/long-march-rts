/**
 * One continuing seat of government. These are render keys for existing
 * buildings, never extra definitions, upgrades, footprints or commands.
 * +Z is the public entrance. All the ornament is in the same indexed draw.
 */
import type { MeshKit } from "../meshes";
import type { ArchitectureSetId } from "../types";
import { entry } from "./civicBuilders";
import { cropRow } from "./storeyards";
import {evolvedCivicAge,garden,matureCapital,matureDwelling} from "./civicEvolution";
import {
  Masonry, Motion, S, TAU, brass, blue, ebony, iron, oak, steel, team, violet,
  type Paint, type Point,
} from "./masonry";

const bone:Paint=[S.Concrete,0xffefd4];
const white:Paint=[S.Metal,0xfff3e0];
const shell:Paint=[S.Plate,0xf0efee];
const lintel:Paint=[S.Ashlar,0xffefcc];
const brick:Paint=[S.Ashlar,0xbf6545];
const basalt:Paint=[S.Fieldstone,0x746962];
const slate:Paint=[S.Shingles,0x3a4959];
const jade:Paint=[S.Dome,0x49968b];
const gunmetal:Paint=[S.Plate,0x353c4b];
const glass:Paint=[S.Metal,0x264e65];
const aqua:Paint=[S.Light,0x31cfc0];
const gold:Paint=[S.Metal,0xffc969];
const warm:Paint=[S.Furnace,0xcf9865];
const bedroom:Paint=[S.Furnace,0x805b4f];
const soil:Paint=[S.Wood,0x77503b];
const grain:Paint=[S.Weave,0xffcb62];
const leaf:Paint=[S.Weave,0x88b55a];
const signs=[-1,1] as const;

// These thirty permanent strings are also queried by each visible building
// and each health-bar pass. Reuse rather than reconstruct a material key
// (and an age array) thousands of times in a full city.
const civicKeys=(id:string)=>Array.from({length:19},(_,age)=>age>=4?id+"::capital::"+Math.ceil(age/3)+(age===5||age===6||evolvedCivicAge(age)?"::age"+age:""):undefined);
const HOME_KEYS=civicKeys("home_base"),DWELLING_KEYS=civicKeys("dwelling");
const FARM_KEYS=["farm_plot::mechanized","farm_plot::mechanized::age10","farm_plot::mechanized::age11","farm_plot::mechanized::age12"];
export function capitalVisualKey(id:string,ownerAge?:number):string|undefined {
  if(ownerAge===undefined || !Number.isInteger(ownerAge) || ownerAge<4 || ownerAge>18)return;
  if(id==="farm_plot" && ownerAge>=9 && ownerAge<=12)return FARM_KEYS[ownerAge-9];
  if(id==="home_base")return HOME_KEYS[ownerAge];
  if(id==="dwelling")return DWELLING_KEYS[ownerAge];
}

export function buildCapital(id:string,ownerAge:number,architecture:ArchitectureSetId):MeshKit {
  const key=capitalVisualKey(id,ownerAge);
  if(!key)throw new Error("No later civic kit for "+id+" at age "+ownerAge);
  const era=Math.ceil(ownerAge/3);
  const bake=(fine:boolean)=>{
    const m=new Masonry(fine,architecture);
    if(id==="farm_plot")mechanized(m,ownerAge);
    else if(id==="dwelling" && ownerAge===5)romanHome(m);
    else if(id==="dwelling" && ownerAge===6)medievalHome(m);
    else if(id==="dwelling" && evolvedCivicAge(ownerAge))matureDwelling(m,ownerAge);
    else if(id==="dwelling")townhouse(m,era);
    else if(ownerAge===5)romanForum(m);
    else if(ownerAge===6)medievalKeep(m);
    else if(evolvedCivicAge(ownerAge))matureCapital(m,ownerAge);
    else if(era===2)greatHall(m);
    else if(era===3)exchange(m);
    else if(era===4)assembly(m);
    else if(era===5)forum(m);
    else orbitalCourt(m);
    const g=m.build();
    g.name=key+(fine?" close":" combat");
    return g;
  };
  const combat=bake(false);
  return {close:bake(true),combat,strategic:combat};
}

/** The same sun on the old gate, later pediments, and the face of the
 * industrial clock. The hands sit on the dial in the facade plane. */
function sun(m:Masonry,x:number,y:number,z:number,r:number,clock=false):void {
  const n=m.fine?12:8;
  m.at(x,y,z,0,()=>{
    m.drum(0,0,0,r,.05,gold,r*.912,n,clock?S.Clock:S.Compass);
    if(!clock && m.fine)m.drum(0,.049,0,r*.264,.04,team(brass),r*.178,8,gold);
  },Math.PI/2);
}

function standard(m:Masonry,x:number,y:number,z:number,cloth=.57):void {
  m.block(x,y,z,.054,cloth+.34,.054,brass);
  m.banner(x,y+cloth+.256,z+.024,cloth*.78,cloth);
  if(m.fine)m.drum(x,y+cloth+.334,z,.058,.15,gold,.012,5);
}

/** A front gable with a contrasting stone tympanum and raised coping. */
function pediment(m:Masonry,y:number,z:number,w:number,h:number,p:Paint):void {
  const l:Point=[-w/2,y,z],r:Point=[w/2,y,z],peak:Point=[0,y+h,z];
  m.face(l,r,peak,undefined,p);
  m.block(0,y-.095,z-.047,w+.067,.11,.146,lintel);
  if(m.fine){
    m.bar(l,peak,.056,lintel,.071);
    m.bar(peak,r,.056,lintel,.071);
  }
  sun(m,0,y+h*.348,z+.011,h*.235);
}

/** Walled great hall. Raised masonry shoulders, wattle gallery and a
 * roof lantern above a pair of drum towers keep the early peaked outline. */
function greatHall(m:Masonry):void {
  m.block(0,0,-.164,3.717,.338,3.358,basalt,3.57,3.196);
  m.block(0,.311,-.17,3.126,1.282,2.933,m.stone);
  m.block(0,1.523,-.18,3.29,.146,3.065,oak);
  m.roof(0,1.691,-.152,3.51,.989,3.266,m.tile,oak,.128);
  // A full-width lintel and the dark recess behind it frame the entrance.
  m.block(0,.287,1.313,1.424,1.18,.29,m.stone);
  entry(m,0,.311,1.468,.866,1.045,ebony,lintel);
  m.steps(0,.004,1.424,1.208,.353,.526);
  m.roof(0,1.541,1.126,1.649,.555,1.109,m.tile,oak,.028);
  pediment(m,1.579,1.69,1.571,.469*m.pitch,oak);
  const sides=m.fine?11:7;
  for(const s of signs){
    const x=1.363*s,z=1.079;
    m.drum(x,.042,z,.528,1.427,m.stone,.453,sides,false);
    m.drum(x,1.434,z,.451,.178,oak,.526,sides,false);
    m.drum(x,1.612,z,.527,.318,team(m.stone,.45),.526,sides,false);
    m.drum(x,1.926,z,.61,.676*m.pitch,m.tile,.041,sides,brass);
    m.drape(x,1.778,z+.516,.346,.681);
    m.panel(x,.46,z+.513,.441,.438,S.Guard,.479,-.031);
    if(m.fine){
      m.drum(x,1.906,z,.604,.062,oak,.596,sides);
      m.drum(x,1.911+.676*m.pitch,z,.079,.197,gold,.013,5);
      for(let j=0;j<6;j++)m.at(x,0,z,j*TAU/6,()=>{
        m.panel(0,1.631,.536,.096,.235,ebony);
        m.block(0,1.28,.475,.084,.225,.091,oak);
      });
    }
    m.at(0,0,-.133,s*Math.PI/2,()=>{
      m.panel(0,.581,1.577,2.376,.824,[S.Arcade,0xcca368]);
      if(m.fine)for(const a of [-1.208,-.412,.412,1.208]){
        m.block(a,.271,1.551,.152,1.207,.221,m.stone,.128,.102);
        m.block(a,1.378,1.553,.202,.169,.214,lintel);
      }
    });
  }
  // Lantern rises through every regional roof pitch.
  m.block(0,2.002,-.535,.901,.939,.915,oak);
  for(let i=0;i<4;i++)m.at(0,0,-.535,i*Math.PI/2,()=>{
    m.panel(0,2.695,.463,.665,.211,warm);
    if(m.fine)m.panel(0,2.685,.476,.068,.246,brass);
  });
  m.block(0,2.925,-.535,1.167,.631,1.154,team(m.tile,.51),.076,.082);
  // Twin crescent prows repeat the two-horned lodge at monumental scale.
  for(const s of signs){
    m.block(s*.364,2.967,-.373,.259,.303,.234,brass,.163,.144,s*.344,.015);
    m.block(s*.708,3.257,-.358,.166,.541,.145,gold,.021,.024,s*.083,-.063);
    if(m.fine)m.block(s*.709,3.208,-.356,.211,.125,.178,team(brass));
  }
  standard(m,0,3.519,-.535,.641);
}

/** Roman civic basilica: broad terracotta vault, pale stone portico,
 * pedimental seal and red regional standards. Its silhouette reads as a
 * different age even when the shared team and region palette is unchanged. */
function romanForum(m:Masonry):void {
  const travertine:Paint=[S.Ashlar,0xffe6c1],terracotta:Paint=[S.Shingles,0xb85a35];
  m.block(0,.01,-.11,3.98,.16,3.74,basalt,3.91,3.69);
  m.block(0,.155,-.39,3.48,.26,2.77,travertine,3.41,2.71);
  m.block(0,.417,-.505,3.08,1.58,2.33,travertine);
  m.block(0,1.94,-.506,3.21,.17,2.48,lintel);
  m.roof(0,2.111,-.507,3.45,.65,2.64,terracotta,brass,.05);
  // Stairs approach a six-column portico with shaded open bays.
  m.panel(0,.43,.668,1.84,1.41,ebony);
  for(const x of [-1.23,-.74,-.25,.25,.74,1.23]){
    m.block(x,.392,1.27,.262,.111,.267,lintel);
    m.drum(x,.503,1.27,.087,1.35,travertine,.069,m.fine?9:5,false);
    m.block(x,1.852,1.27,.228,.122,.228,lintel);
  }
  m.block(0,1.975,1.10,3.23,.206,.85,team(travertine,.53));
  m.roof(0,2.196,1.103,3.41,.63,1.12,terracotta,lintel,.01);
  pediment(m,2.205,1.66,3.20,.60*m.pitch,travertine);
  m.steps(0,.013,1.43,2.21,.353,.557,travertine);
  for(const s of signs){
    m.drape(s*1.12,1.908,1.404,.32,.71);
    m.panel(s*.437,.559,.678,.681,1.062,S.Arcade);
    // Gold wings align with the pediment and rise toward its edges.
    m.panel(s*.583,2.232,1.691,.653,.181*m.pitch,brass,.433,-.004);
    m.at(0,0,-.505,s*Math.PI/2,()=>{
      m.panel(0,.703,1.557,2.039,.987,[S.Arcade,0xf3d8b2]);
      if(m.fine)m.rail(0,.624,1.586,2.246,.092,.127,lintel);
    });
    if(m.fine){
      m.block(s*1.68,.17,1.24,.44,.47,.44,travertine);
      m.drum(s*1.68,.638,1.24,.15,.25,brass,.105,7);
      m.drum(s*1.68,.888,1.24,.17,.13,team(brass),.022,7);
    }
  }
  standard(m,0,2.73,-.51,.49);
}

/** A stone municipal keep with a square gatehouse, crenellated parapets,
 * tall slate tower and timber balcony. The silhouette is grounded in the
 * same canonical civic lot; no visual walls occupy pathable extra tiles. */
function medievalKeep(m:Masonry):void {
  const stone:Paint=[S.Fieldstone,0xb6aea1],dark:Paint=[S.Ashlar,0x92867c];
  m.block(0,.01,-.06,3.98,.18,3.7,basalt,3.91,3.64);
  m.block(0,.17,-.35,3.23,1.47,2.81,stone,3.09,2.71);
  m.block(0,1.60,-.34,3.38,.22,2.91,dark);
  m.block(0,1.81,-.34,3.19,.25,2.74,stone);
  for(const s of signs){
    m.block(s*1.418,.18,.99,.74,2.09,.77,stone,.68,.71);
    m.block(s*1.418,2.25,.99,.82,.16,.85,dark);
    m.block(s*1.418,2.41,.99,.75,.22,.78,stone);
    m.panel(s*1.418,.93,1.353,.14,.67,ebony);
    m.drape(s*1.418,2.26,1.40,.31,.57);
    m.move(Motion.Breeze,()=>m.block(s*1.013,1.132,1.326,.111,.331,.143,[S.Lamp,0xff9a22],.134,.124));
    for(const z of [-1.54,1.01])m.block(s*1.35,2.01,z,.29,.26,.29,stone);
    if(m.fine)for(const z of [-.84,-.23,.38])m.block(s*1.58,1.99,z,.26,.23,.25,stone);
  }
  // Projecting gate frame and shadowed doorway below a timber gallery.
  m.block(0,.178,1.08,1.49,1.36,.71,dark);
  m.panel(0,.181,1.441,.76,1.08,ebony);
  m.block(0,1.51,1.14,1.69,.2,.9,oak);
  m.block(0,1.72,1.07,1.46,.63,.74,team([S.Ashlar,0xf6d9af],.35));
  m.roof(0,2.34,1.07,1.73,.42,.90,slate,oak,.04);
  m.panel(0,1.745,1.444,1.277,.545,[S.Arcade,0xffdfa8]);
  for(const x of [-.61,0,.61])m.panel(x,1.74,1.448,.095,.57,oak);
  m.panel(0,1.377,1.613,.336,.407,S.Guard,.46);
  m.steps(0,.014,1.49,1.04,.18,.447,stone);
  // Tall council tower and roof lantern are visible over the parapets.
  m.block(0,1.74,-.54,1.61,1.36,1.55,stone,1.47,1.41);
  m.block(0,3.06,-.54,1.72,.17,1.66,dark);
  m.roof(0,3.25,-.54,1.85,.94,1.8,m.tile,oak,.11);
  for(let i=0;i<4;i++)m.at(0,0,-.54,i*Math.PI/2,()=>{
    m.panel(0,2.253,.781,1.253,.681,[S.Arcade,0xb99875]);
  });
  m.drape(0,2.99,.264,.51,.88);
  standard(m,0,3.26+.94*m.pitch,-.54,.56);
  if(m.fine){
    for(const x of [-1.02,-.52,.52,1.02])m.panel(x,.73,-1.761,.18,.49,ebony);
    for(const s of signs){m.bar([s*.64,1.77,1.453],[s*.14,2.27,1.453],.068,oak);m.block(s*.705,.184,1.46,.11,1.26,.105,oak);}
  }
}

/** Tiled Roman row house, with a small columned doorway. */
function romanHome(m:Masonry):void {
  const tile:Paint=[S.Shingles,0xb45939],wall:Paint=[S.Ashlar,0xf6dfb4];
  m.block(0,.012,-.071,1.81,.131,1.74,basalt);
  m.block(0,.132,-.143,1.58,.961,1.4,wall,1.58,1.4,0,0,false);
  m.roof(0,1.086,-.145,1.8,.438,1.63,tile,lintel,.05);
  m.panel(0,.135,.559,.43,.679,ebony);
  m.panel(.51,.389,.561,.461,.366,S.Arcade);
  garden(m,.554,.342,.617,.355);
  m.deck(0,.143,.77,.71,.37,lintel);
  m.block(0,.857,.715,.76,.11,.44,team(wall,.65));
  for(const x of [-.285,.285])m.block(x,.142,.842,.091,.717,.091,wall);
  if(m.fine){
    for(const s of signs)m.at(0,0,-.143,s*Math.PI/2,()=>m.panel(0,.378,.791,.271,.392,glass));
    m.drape(-.57,.988,.567,.252,.38);m.panel(0,.826,.947,.727,.08,brass);
  }
}

/** Medieval stone-and-timber townhouse with a taller jettied storey. */
function medievalHome(m:Masonry):void {
  const plaster:Paint=[S.Ashlar,0xead6b6];
  m.block(0,.01,-.09,1.71,.12,1.68,basalt);
  m.block(0,.118,-.09,1.47,.72,1.43,m.stone);
  m.block(0,.812,-.06,1.75,.65,1.6,plaster,1.75,1.6,0,0,false);
  m.roof(0,1.458,-.06,1.88,.75,1.82,m.tile,oak,.06);
  m.panel(-.12,.122,.629,.386,.68,ebony);
  m.panel(.42,.36,.63,.22,.299,warm);
  m.panel(0,.804,.747,1.72,.106,oak);
  for(const x of [-.78,0,.78])m.panel(x,.914,.751,.092,.524,oak);
  m.panel(-.39,1.019,.752,.353,.29,warm);m.panel(.39,1.019,.752,.338,.29,warm);
  garden(m,-.382,1.03,.824,.526);
  if(m.fine){
    for(const s of signs){m.bar([0,.90,.759],[s*.78,1.436,.759],.052,oak);m.at(0,0,-.06,s*Math.PI/2,()=>m.panel(0,1.02,.879,.245,.31,warm));}
    m.drape(.68,1.344,.755,.201,.40);m.block(.57,1.37,-.31,.2,.98,.219,brick);
  }
}

/** A vaned market hall with long slate wings and an open civic loggia. */
function exchange(m:Masonry):void {
  m.block(0,0,-.124,3.85,.312,3.394,m.stone,3.717,3.267);
  m.block(0,.275,-.321,3.394,1.68,2.602,bone);
  m.block(0,1.869,-.303,3.54,.212,2.773,team(m.stone,.58));
  // Stepped mansard slopes keep a large landmark readable above terraced roofs.
  m.block(0,2.071,-.315,3.707,.519,2.962,slate,3.06,2.022);
  m.block(0,2.576,-.315,3.122,.478*m.pitch,2.034,m.tile,2.334,0);
  m.block(0,2.547,-.315,3.138,.073,2.106,m.trim,3.12,2.064,0,0,false);
  for(const s of signs){
    const x=s*1.348;
    m.block(x,.291,1.076,.728,1.454,.815,m.stone);
    m.roof(x,1.784,1.083,.92,.499,1.115,m.tile,lintel,.07);
    m.panel(x,.535,1.498,.422,.93,glass);
    m.drape(x,1.474,1.521,.391,.71);
    m.at(0,0,-.326,s*Math.PI/2,()=>{
      for(const a of [-.812,0,.812]){
        m.panel(a,.628,1.706,.342,.971,glass);
        if(m.fine){
          m.panel(a,.681,1.715,.259,.854,warm);
          m.panel(a,.951,1.727,.303,.043,steel);
          m.block(a,.553,1.707,.47,.092,.13,lintel);
        }
      }
    });
    for(const u of [.591,1.153])if(m.fine){
      m.block(s*u,2.192,.847,.328,.411,.374,lintel);
      m.panel(s*u,2.269,1.042,.214,.295,glass);
      m.roof(s*u,2.624,.821,.424,.19,.577,m.tile,steel,.028);
    }
  }
  m.panel(0,.278,.991,1.88,1.452,ebony);
  m.panel(0,.426,1.013,1.749,1.076,S.Arcade);
  m.deck(0,.352,1.34,.546,.433,S.Compass);
  m.steps(0,.008,1.359,1.939,.338,.60,lintel);
  for(const x of [-.863,-.339,.339,.863]){
    m.block(x,.296,1.363,.169,1.439,.177,lintel,.123,.134);
    if(m.fine){
      m.block(x,.276,1.36,.239,.257,.241,m.stone);
      m.block(x,1.587,1.36,.225,.153,.224,m.stone);
    }
  }
  m.roof(0,1.816,1.13,2.104,.597,1.021,slate,lintel,.021);
  pediment(m,1.83,1.647,2.035,.568*m.pitch,team(lintel,.75));
  // The compass and vane share a vertical axis through the civic lot.
  m.block(0,2.686,0,.67,.676,.649,m.stone);
  for(let i=0;i<4;i++)m.at(0,0,0,i*Math.PI/2,()=>{
    m.panel(0,3.107,.341,.411,.202,warm);
  });
  m.block(0,3.34,0,.854,.416,.84,jade,.102,.096);
  m.block(0,3.706,0,.049,.538,.049,brass);
  m.move(Motion.Orbit,()=>{
    m.block(.02,4.033,0,.974,.048,.044,gold);
    for(const a of [0,Math.PI])m.at(0,0,0,a,()=>{
      const s=a===0?1:-1;
      m.face([-.677*s,4.049,.032],[-.36*s,4.053-.125*s,.032],[-.36*s,4.053+.124*s,.032],undefined,gold);
      m.panel(.356*s,3.902,.032,.271,.311,team(brass),.33);
    });
  });
  if(m.fine)m.drum(0,4.199,0,.083,.117,brass,.048,6);
}

/** Civic assembly. Oxidized sheet roofs, a deep cut portico and a working
 * city's clock. Its hands are part of the artwork, independent of match time. */
function assembly(m:Masonry):void {
  m.block(0,0,-.181,3.877,.311,3.222,basalt,3.751,3.135);
  m.block(0,.287,-.297,3.486,1.551,2.674,brick);
  m.block(0,1.793,-.312,3.689,.161,2.832,lintel);
  m.block(0,1.943,-.306,3.768,.62,2.917,jade,2.872,1.839);
  m.deck(0,2.569,-.311,2.878,1.826,steel);
  m.steps(0,.009,1.199,1.431,.339,.739,bone);
  for(let i=0;i<4;i++)m.at(0,0,-.298,i*Math.PI/2,()=>{
    const side=i%2!==0;
    const face=side?1.754:1.347;
    const positions=side?[-.936,-.463,0,.463,.936]:i===0?[-1.471,-1.068,1.068,1.471]:[-1.32,-.859,-.434,0,.434,.859,1.32];
    for(const x of positions){
      m.panel(x,.62,face,.258,.961,glass);
      if(m.fine){
        m.panel(x,.695,face+.012,.202,.812,bedroom);
        m.panel(x,1.04,face+.019,.227,.063,steel);
        m.panel(x,.582,face+.032,.324,.068,lintel);
        m.panel(x,1.536,face+.032,.322,.062,lintel);
      }
    }
    if(m.fine)m.panel(0,.442,face+.014,side?2.667:3.49,.093,lintel);
  });
  m.block(0,.277,1.138,1.773,1.488,.492,m.stone);
  entry(m,0,.318,1.397,.845,1.211,ebony,lintel);
  for(const x of [-.773,-.522,.522,.773]){
    m.block(x,.303,1.554,.112,1.397,.119,bone);
    if(m.fine)m.block(x,.304,1.554,.163,.172,.162,m.stone);
  }
  m.block(0,1.683,1.328,1.957,.228,.797,team(white,.643),1.954,.797,0,0,jade);
  for(const s of signs){
    m.drape(s*.672,1.824,1.621,.292,.64);
    m.panel(s*1.307,1.657,1.078,.733,.072,gold);
  }
  m.panel(0,1.422,1.768,.399,.469,S.Compass);
  m.block(0,2.441,-.175,1.19,.973,1.135,m.stone);
  m.block(0,2.473,-.175,1.318,.139,1.262,lintel);
  m.block(0,3.348,-.175,1.344,.123,1.282,lintel);
  for(let i=0;i<4;i++)m.at(0,0,-.175,i*Math.PI/2,()=>{
    sun(m,0,2.982,i%2?.604:.576,.322,true);
    if(m.fine)for(const x of [-.502,.502]){
      m.block(x,2.588,i%2?.592:.568,.105,.787,.094,lintel);
    }
  });
  m.dome(0,3.465,-.175,.607,.487,jade,m.fine?12:8);
  standard(m,0,3.929,-.175,.541);
}

/** A glazed forum with two sloping wings, stacked deep eaves and a
 * daylit debating chamber. Thin warm reveals echo the earlier sun dials. */
function forum(m:Masonry):void {
  const n=m.fine?16:10;
  m.block(0,.012,-.139,3.846,.264,3.303,steel,3.624,3.111,0,0,shell);
  for(const s of signs){
    const x=s*1.407;
    m.block(x,.241,-.216,.872,1.363,2.711,shell,.728,2.463,-s*.145,-.182);
    m.block(x-s*.057,.728,-.273,.865,.468,2.671,glass,.841,2.604,-s*.044,-.056);
    m.block(x-s*.115,1.349,-.394,.91,.306,2.932,team(shell,.39),.858,2.614,-s*.043,-.083,white);
    m.deck(x-s*.128,1.664,-.532,.553,1.913,S.Vent);
    m.drape(x-s*.07,1.444,1.091,.374,.572);
    if(m.fine){
      for(let i=0;i<7;i++){
        const z=-1.414+i*.377;
        m.block(x+s*.362,.709,z,.107,.575,.061,white,.083,.059,-s*.068,-.08);
      }
      m.panel(x-s*.14,1.458,1.033,.61,.048,aqua);
      m.block(x-s*.161,1.668,-1.193,.378,.152,.481,steel);
      m.block(x-s*.161,1.776,-1.193,.227,.206,.212,white,.127,.112);
      m.block(x-s*.161,1.978,-1.193,.045,.703,.045,gold);
    }
  }
  const z=-.164;
  m.drum(0,.231,z,1.312,1.471,glass,1.301,n,false);
  m.drum(0,1.384,z,1.446,.403,white,1.249,n);
  m.drum(0,1.713,z,1.102,.786,S.CapsuleGlass,1.153,n,false);
  m.drum(0,2.452,z,1.253,.218,team(shell,.55),1.17,n,white);
  m.drum(0,2.674,z,.923,.094,gunmetal,.917,n,steel);
  m.dome(0,2.766,z,.855,.538,[S.Dome,0x5baacb],n);
  m.drum(0,3.281,z,.224,.093,white,.173,n,gold);
  m.halo(0,2.777,z,.871,.087,aqua,n);
  // A turning, human-scale model over the glass debating chamber.
  m.move(Motion.Orbit,()=>m.at(0,3.594,0,0,()=>{
    m.halo(0,0,0,.492,.109,[S.Current,0x37edab],m.fine?15:9);
    m.deck(0,.013,.484,.154,.227,white);
  },.345));
  m.drum(0,3.351,-.033,.156,.483,glass,.037,6,aqua);
  for(let i=0;i<n;i++)m.at(0,0,z,TAU*(i+.5)/n,()=>{
    if(m.fine){
      m.panel(0,1.759,1.097,.049,.717,white,.057,.07);
      m.panel(0,1.897,1.136,.414,.061,aqua);
      m.panel(0,.577,1.316,.052,.835,white);
    }else if(i%2===0)m.panel(0,1.765,1.082,.077,.7,white,.077,.061);
  });
  // Tall cut-out entrance with a bridge assembled from two cast cheeks.
  m.block(0,.261,1.169,1.281,1.225,.411,gunmetal);
  m.panel(0,.276,1.385,.87,1.037,glass);
  m.steps(0,.005,1.358,1.382,.288,.603,shell);
  for(const s of signs){
    m.block(s*.609,.245,1.328,.242,1.098,.46,white,.171,.453,-s*.117,.003);
    if(m.fine)m.panel(s*.526,.366,1.568,.055,.924,aqua);
  }
  m.block(0,1.314,1.172,1.57,.262,.972,white,1.394,.843,0,-.032,steel);
  m.panel(0,1.332,1.662,1.452,.07,aqua);
  sun(m,0,1.492,1.668,.185);
  standard(m,-1.328,1.632,.328,.543);
}

/** The orbital court occupies exactly the same lot. Two swept buttresses
 * carry an inhabited ring over the old raised entrance. An opening in the
 * roof leaves the enclosed blue council dome visible from above. */
function orbitalCourt(m:Masonry):void {
  const n=m.fine?16:10;
  const z=-.156;
  m.drum(0,.008,z,1.832,.341,gunmetal,1.667,n,shell);
  m.drum(0,.338,z,1.428,.928,glass,1.187,n,false);
  m.drum(0,1.245,z,1.326,.193,team(shell,.511),1.298,n,white);
  m.dome(0,1.421,z,1.174,.793,[S.Dome,0x5382bc],n);
  m.halo(0,1.473,z,1.198,.077,blue,n);
  m.drum(0,2.18,z,.36,.131,steel,.296,n,aqua);
  for(const s of signs){
    // The keel tapers into an outward swept silver chine, then folds in
    // again, framing the central skylight at every camera yaw.
    m.block(s*1.515,.041,-.107,.759,.784,1.799,shell,.713,1.537,-s*.061,-.147);
    m.block(s*1.454,.81,-.254,.713,1.473,1.537,gunmetal,.536,.991,-s*.138,-.295);
    m.block(s*1.316,2.273,-.549,.536,.896,.991,shell,.394,.555,-s*.223,.071);
    m.block(s*1.093,3.165,-.478,.394,.978,.555,white,.104,.18,-s*.413,.212);
    m.block(s*1.263,.699,.375,.258,1.683,.3,white,.169,.275,s*.005,-.555);
    m.panel(s*1.429,.827,.529,.072,1.466,violet,.073,-.566);
    m.drape(s*1.463,.981,.772,.387,.631);
    if(m.fine){
      m.block(s*1.04,3.091,-.174,.101,.746,.118,blue,.073,.087,-s*.299,-.012);
      for(const t of [0,.25,.5,.75])m.block(s*(1.651-t*.16),1.006+t*1.253,-.287-t*.248,
        .218,.065,1.199-t*.444,team(steel,.71));
      m.block(s*1.447,.136,.639,.594,.189,.718,steel,.474,.51);
      m.deck(s*1.444,.333,.639,.361,.398,S.Vent);
    }
  }
  // A single metal annulus and thin inlaid rails, all opaque and batched.
  m.ring(0,2.749,z,1.286,.232,shell,n);
  m.halo(0,2.871,z,1.286,.076,[S.Current,0x46dce6],n);
  m.move(Motion.Orbit,()=>{
    m.halo(0,3.651,0,.804,.062,brass,m.fine?16:9);
    for(const s of signs)m.block(.801*s,3.559,0,.154,.17,.287,shell,.102,.137,0,0,[S.Current,0xffb762]);
  });
  if(m.fine){
    m.drum(0,2.697,z,1.411,.082,blue,1.41,n,false);
    m.halo(0,2.301,z,.303,.049,white,n);
    for(let i=0;i<8;i++)m.at(0,0,z,i*TAU/8,()=>{
      m.block(0,2.849,1.284,.125,.073,.313,team(steel,.66));
      m.panel(0,.629,1.408,.05,.545,blue,.074,-.126);
    });
  }
  m.block(0,.189,1.143,1.175,1.119,.673,gunmetal,.824,.716,0,-.051);
  m.panel(0,.26,1.484,.831,.863,ebony,.557);
  for(const s of signs){
    m.block(s*.619,.233,1.369,.228,1.048,.363,white,.167,.314,-s*.229,-.038);
    if(m.fine)m.block(s*.426,.296,1.493,.056,.791,.071,blue,.049,.067,-s*.133);
  }
  m.block(0,1.257,1.179,1.149,.181,.829,team(shell),.825,.636,0,-.056);
  m.panel(0,1.276,1.598,.63,.075,violet);
  m.steps(0,.011,1.49,1.245,.249,.471,white);
  sun(m,0,1.328,1.607,.171);
}

/** One dwelling model per era. Repeated homes keep their characteristic
 * roof, entrance and dye at strategic zoom. Fine trim stays on the close kit. */
function townhouse(m:Masonry,era:number):void {
  if(era<=3){
    const high=era===3;
    const y=high?1.399:1.064;
    m.block(0,0,-.067,1.678,.213,1.624,basalt,1.597,1.551);
    m.block(0,.191,-.089,1.463,y-.177,1.443,high?bone:m.stone,1.463,1.443,0,0,false);
    m.roof(0,y,-.078,1.737,high?.739:.589,1.683,high?slate:m.tile,high?lintel:oak,high?.025:.18);
    m.block(.488,y-.269,-.406,.248,high?.936:.817,.287,brick);
    m.panel(-.124,.19,.644,.424,.712,ebony);
    m.deck(-.127,.216,.766,.541,.338,lintel);
    m.panel(.412,.368,.643,.404,.38,warm);
    garden(m,.453,.337,.737,.441);
    // A folded team awning over the doorway.
    m.panel(-.141,.858,.931,.735,.147,team(S.Canvas,.79),.667,-.303);
    for(const s of signs)m.at(0,0,0,s*Math.PI/2,()=>{
      for(const a of [-.214,.312])m.panel(a,.429,.739,.222,.368,bedroom);
      if(m.fine){
        m.panel(.079,.272,.747,1.391,.081,oak);
        m.panel(.069,.867,.748,1.394,.087,oak);
        for(const a of [-.45,.075,.553])m.panel(a,.274,.752,.061,.663,oak);
      }
    });
    if(high)m.panel(0,1.044,.646,1.27,.259,S.Arcade);
    if(m.fine){
      m.block(.488,y+(high?.652:.537),-.406,.308,.097,.334,m.stone);
      m.panel(-.121,.222,.653,.341,.648,oak);
      m.drape(-.539,.921,.664,.205,.458);
    }
    return;
  }
  if(era===4){
    m.block(0,0,-.071,1.728,.168,1.598,basalt);
    m.block(0,.157,-.071,1.623,1.366,1.48,brick,1.623,1.48,0,0,false);
    m.block(0,1.444,-.071,1.761,.153,1.595,team(bone,.65));
    m.block(0,1.591,-.071,1.789,.471,1.631,slate,1.255,.87,0,0,jade);
    m.block(.477,1.875,-.229,.208,.493,.219,m.stone);
    for(let i=0;i<4;i++)m.at(0,0,-.071,i*Math.PI/2,()=>{
      const z=i%2?.816:.747;
      if(i===0)for(const x of [-.47,.47])m.panel(x,.406,z,.224,.406,glass);
      else m.panel(0,.406,z,1.397,.417,S.Arcade);
      m.panel(0,.981,z,1.397,.417,[S.Arcade,0xb47449]);
      if(m.fine)for(const x of [-.47,0,.47])m.panel(x,.923,z+.014,.305,.053,lintel);
    });
    m.panel(0,.153,.688,.357,.638,ebony);
    m.deck(0,.166,.783,.473,.322,lintel);
    garden(m,.454,.943,.772,.497);
    if(m.fine){
      m.block(0,.766,.712,.618,.069,.404,team(m.trim));
      m.block(.477,2.324,-.229,.267,.071,.275,basalt);
      m.deck(-.257,2.072,-.154,.365,.39,S.Vent);
    }
    return;
  }
  if(era===5){
    m.block(0,0,-.058,1.662,.243,1.624,steel);
    m.block(0,.207,-.073,1.507,1.289,1.464,glass);
    m.block(0,.768,-.069,1.757,.212,1.662,white);
    m.block(0,1.353,-.067,1.774,.219,1.646,team(shell,.551),1.642,1.531,0,0,white);
    m.block(-.433,.184,.009,.561,1.841,1.553,shell,.494,1.453);
    m.deck(.267,1.581,-.234,.654,.716,[S.Meadow,0x83a943]);
    garden(m,.374,.989,.728,.691);
    m.panel(.193,.23,.672,.379,.532,ebony);
    m.panel(-.435,.448,.797,.071,1.327,blue);
    m.deck(.198,.251,.797,.578,.311,white);
    if(m.fine){
      m.block(-.439,2.019,.026,.447,.115,.831,steel);
      m.deck(-.439,2.14,.011,.348,.579,S.Vent);
      for(const x of [.046,.297,.551])m.panel(x,1.009,.676,.05,.321,white);
      for(const a of [-.452,-.106,.237])m.at(0,0,0,Math.PI/2,()=>m.panel(a,.341,.764,.056,1.024,white));
      m.drape(.525,1.472,.788,.29,.461);
    }
    return;
  }
  const n=m.fine?9:6;
  m.drum(0,.021,-.068,.795,.531,gunmetal,.642,n,false);
  m.drum(0,.548,-.068,.718,.868,S.CapsuleGlass,.82,n,false);
  m.drum(0,1.356,-.068,.927,.384,team(shell,.54),.758,n,white);
  m.drum(0,1.721,-.068,.612,.355,shell,.383,n,gunmetal);
  m.block(0,.179,.544,.563,1.131,.591,white,.414,.407,0,-.067);
  m.panel(0,.194,.851,.343,.537,ebony);
  m.panel(0,.839,.769,.294,.068,violet);
  m.deck(0,.173,.796,.468,.315,white);
  m.halo(0,2.086,-.068,.307,.085,[S.Current,0x20cfde],n);
  garden(m,-.481,.71,.612,.423);
  if(m.fine){
    m.drum(0,.796,-.068,.796,.117,white,.811,n,false);
    m.drum(0,1.313,-.068,.863,.071,blue,.907,n,false);
    for(const a of [0,TAU/3,-TAU/3])m.at(0,0,-.068,a,()=>{
      m.block(0,.181,-.703,.147,1.211,.266,white,.104,.173,0,-.132);
    });
  }
}

/** A 2×2 mechanized field with regular furrows, a riveted hopper, an
 * open thresher and a wheeled irrigation bridge, before the dome at Age 13. */
function mechanized(m:Masonry,age:number):void {
  m.block(0,0,0,1.954,.08,1.934,soil,1.899,1.906);
  // Keep the crop rows broad enough to survive the strategic mip level.
  const n=m.fine?7:5;
  for(let i=0;i<n;i++){
    const w=1.134/n,x=-.222+w*(i+.5);
    cropRow(m,x,.076,.017,w*.939,.177+(i%3)*.031,1.747,i%3===0?leaf:grain,i+age);
  }
  m.deck(.346,.091,-.892,1.106,.084,[S.Pool,0x7ab5d9]);
  m.block(-.606,.065,-.442,.527,.671,.792,age<11?brick:bone,.527,.792,0,0,false);
  if(age===9 || age===10){
    m.roof(-.605,.737,-.446,.689,age===9?.266:.371,.976,age===9?[S.Tin,0xad4931]:slate,white,age===9?.031:.318);
  }else if(age===11){
    m.block(-.605,.729,-.446,.657,.212,.957,steel,.631,.112,0,-.372,white);
  }else{
    m.block(-.605,.735,-.447,.633,.31,.959,S.Glass,.569,.844,0,0,white);
    m.deck(-.605,1.056,-.447,.481,.691,S.Vent);
  }
  m.panel(-.611,.092,-.036,.365,.461,age<11?S.Turbine:ebony);
  m.panel(-.604,.566,-.035,.356,.122,warm);
  m.panel(-.608,.524,.138,.518,.159,team(S.Canvas,.936),.479,-.174);
  const sides=m.fine?10:7;
  const hopper=.641+(age-9)*.103;
  m.drum(-.631,.072,.531,.26,hopper,[S.Tin,0xc3bfaf],.249,sides,false);
  m.drum(-.631,.067+hopper,.531,.302,.217,team(steel),age<11?.028:.198,sides,brass);
  if(m.fine){
    for(const y of [.155,.599])m.drum(-.631,y,.531,.272,.055,iron,.272,sides,false);
    m.block(-.604,hopper+.264,.537,.069,.172,.086,steel);
    m.panel(-.631,.318,.793,.241,.147,team(brass));
  }
  for(const x of [-.225,.898]){
    m.block(x,.079,.244,.091,.382,.112,iron);
    if(m.fine)m.block(x,.052,.249,.139,.153,.353,steel);
  }
  m.rail(.339,.402,.245,1.26,.068,.093,age<11?brass:steel);
  m.block(-.009,.333,.233,.263,.172,.218,team([S.Metal,0xfda628]),.233,.173,0,0,S.Turbine);
  if(age>=11)m.panel(.467,.399,.296,.882,.067,S.Chevron);
  if(m.fine){
    for(const x of [.271,.613,.819])m.block(x,.297,.249,.046,.127,.054,steel);
    if(age===9)for(const z of [-.621,-.421,-.207])m.block(-.606,.71+.266*m.pitch,z,.091,.067,.132,iron);
    if(age>=10)for(const x of [.267,.574,.83])m.panel(x,.158,.249,.061,.163,S.Cascade,.044,-.029);
    m.bar([-.231,.418,.246],[.156,.607,.243],.042,brass);
    m.bar([.156,.607,.243],[.898,.418,.245],.042,brass);
  }
}
