import * as THREE from "three";
import type { TerrainThemeId } from "../../terrainThemes";
import { hash2 } from "./noise";
import type { ScatterInstance } from "./types";

/** Presentation-only ground art. All colors are linear light, just like
 * the original terrain shader. No terrain tile, water, elevation, occupancy,
 * collision, resource, path or simulation values are read or modified here. */
type RGB=readonly [number,number,number];
type Four=readonly [number,number,number,number];
type StyledId=Exclude<TerrainThemeId,"original">;
interface GroundStyle {
  // dry/moist grass, dry/moist earth, dust, clay, gravel, dry/moist bank,
  // dry/moist shoots, stubble, chips, accent mineral/soil.
  readonly colors:readonly RGB[];
  // growth bias, exposed mineral/grit, painted shoot density, normal relief.
  readonly shape:Four;
  // ordered fields, weathered basins, mineral seam, macro contrast.
  readonly pattern:Four;
  // Original texture channel contrast (shoot, flake, stalk); not alpha.
  readonly micro:readonly [number,number,number];
  readonly fallback:number;
}
const C=(r:number,g:number,b:number):RGB=>[r,g,b];
export const GROUND_STYLES:Readonly<Record<StyledId,GroundStyle>>={
  primal:{
    colors:[C(.104,.267,.047),C(.036,.179,.033),C(.163,.138,.071),C(.067,.093,.041),C(.30,.229,.124),C(.221,.164,.093),C(.155,.158,.121),C(.143,.126,.069),C(.059,.068,.039),C(.48,.64,.19),C(.24,.48,.12),C(.48,.373,.151),C(.52,.56,.45),C(.20,.36,.065)],
    shape:[.29,-.075,.82,.96],pattern:[0,.10,.10,.58],micro:[.76,.80,.36],fallback:0x608c3b,
  },
  classical:{
    colors:[C(.222,.237,.088),C(.082,.154,.052),C(.272,.174,.083),C(.113,.102,.049),C(.374,.266,.143),C(.302,.192,.101),C(.214,.202,.16),C(.201,.158,.087),C(.083,.074,.052),C(.56,.58,.23),C(.32,.43,.14),C(.566,.407,.18),C(.65,.62,.51),C(.30,.197,.082)],
    shape:[.07,.04,.55,.92],pattern:[.65,.18,.09,.48],micro:[.62,.92,.48],fallback:0x98884c,
  },
  medieval:{
    colors:[C(.139,.199,.071),C(.043,.123,.051),C(.190,.13,.076),C(.068,.081,.052),C(.26,.199,.124),C(.204,.143,.086),C(.166,.174,.145),C(.148,.118,.074),C(.048,.054,.041),C(.42,.52,.18),C(.23,.36,.13),C(.42,.318,.156),C(.54,.56,.49),C(.085,.123,.051)],
    shape:[.10,.075,.66,1.10],pattern:[.19,.39,.12,.61],micro:[.72,1.06,.54],fallback:0x647b46,
  },
  wartime:{
    // Weathered poured pale-gray concrete with darker joints, aging patches
    // and exposed soil banks, inspired by the supplied real ground photo.
    // Negative mineral-pattern flag selects this art only; no new samplers.
    colors:[C(.315,.349,.379),C(.171,.176,.183),C(.216,.207,.194),C(.101,.099,.094),C(.465,.499,.526),C(.275,.268,.252),C(.217,.221,.224),C(.165,.158,.146),C(.069,.073,.077),C(.33,.32,.30),C(.19,.19,.18),C(.31,.30,.28),C(.46,.46,.45),C(.105,.114,.117)],
    shape:[-.71,.10,.008,.52],pattern:[.015,.32,-.80,.36],micro:[.015,.35,.19],fallback:0xa0a09c,
  },
  modern:{
    colors:[C(.114,.302,.073),C(.068,.237,.061),C(.110,.169,.065),C(.064,.134,.052),C(.246,.219,.162),C(.197,.183,.134),C(.190,.203,.196),C(.142,.153,.115),C(.054,.084,.071),C(.38,.57,.20),C(.21,.43,.14),C(.39,.39,.23),C(.59,.62,.60),C(.08,.18,.07)],
    shape:[.59,.015,.38,.66],pattern:[1.48,.05,.05,.24],micro:[.43,.58,.24],fallback:0x5b8b45,
  },
  lunar:{
    colors:[C(.226,.235,.252),C(.117,.134,.161),C(.249,.254,.273),C(.108,.118,.147),C(.365,.369,.392),C(.265,.272,.293),C(.203,.215,.241),C(.210,.220,.242),C(.079,.095,.134),C(.41,.44,.49),C(.24,.28,.35),C(.45,.46,.50),C(.72,.76,.83),C(.105,.116,.16)],
    shape:[-.68,.51,.015,1.30],pattern:[0,.94,.18,.80],micro:[.01,1.43,.30],fallback:0x9398a6,
  },
  mars:{
    colors:[C(.297,.124,.062),C(.177,.065,.037),C(.340,.127,.060),C(.111,.045,.032),C(.515,.222,.098),C(.347,.133,.066),C(.225,.102,.068),C(.226,.105,.059),C(.088,.035,.029),C(.53,.235,.105),C(.31,.122,.061),C(.56,.26,.13),C(.67,.35,.20),C(.187,.056,.03)],
    shape:[-.63,.44,.035,1.25],pattern:[.15,.82,.16,.94],micro:[.025,1.25,.78],fallback:0xa96742,
  },
  singularity:{
    colors:[C(.230,.275,.324),C(.108,.158,.205),C(.220,.254,.294),C(.095,.123,.173),C(.365,.402,.446),C(.275,.323,.373),C(.214,.246,.287),C(.181,.220,.257),C(.068,.102,.146),C(.37,.54,.60),C(.18,.34,.43),C(.49,.54,.62),C(.77,.83,.88),C(.095,.31,.36)],
    shape:[-.43,.035,.015,.51],pattern:[.31,.055,.96,.20],micro:[.015,.24,.14],fallback:0x647b8a,
  },
};

/** Decorative ferns/grass can be sparser to give the selected surface a
 * clean, cared-for appearance. Reeds, trees, rocks, structures, actual
 * resource actors and sim/world data never pass through this helper. */
const PLANT_DENSITY:Readonly<Record<StyledId,readonly [number,number]>>={
  primal:[.34,.35],classical:[.24,.25],medieval:[.39,.33],wartime:[0,0],
  modern:[.075,.135],lunar:[0,0],mars:[0,0],singularity:[.015,.025],
};
const plantCache=new WeakMap<readonly ScatterInstance[],Map<string,readonly ScatterInstance[]>>();
export function themeDecorativePlants(items:readonly ScatterInstance[],id:TerrainThemeId,kind:"ferns"|"grassClumps"):readonly ScatterInstance[] {
  if(id==="original"||!items.length)return items;
  const density=PLANT_DENSITY[id][kind==="ferns"?0:1];
  let cache=plantCache.get(items);if(!cache){cache=new Map();plantCache.set(items,cache);}
  const key=id+kind,prior=cache.get(key);if(prior)return prior;
  const selected=density===0?[]:items.filter(p=>hash2(Math.round(p.x*1024),Math.round(p.z*1024),kind==="ferns"?285:489)<density);
  cache.set(key,selected);return selected;
}

export function groundThemeFallback(id:TerrainThemeId):number {
  return id==="original"?0x5d7a40:GROUND_STYLES[id].fallback;
}

/** A themed edition of the existing four-channel scanned detail map. Same
 * dimensions, mip chain and texture fetch count; one active texture replaces
 * the existing map. The immutable alpha/hollow channel is copied verbatim
 * so shore erosion remains at the original visual bounds. Marks are drawn
 * across wrapping edges; their signed light/dark surfaces mip naturally. */
export function groundThemeDetail(base:THREE.DataTexture,id:StyledId):THREE.DataTexture {
  const {width,height,data}=base.image;
  if(width!==512||height!==512||!data)throw new Error("Ground theme detail expects the original 512px signed atlas");
  const profile=GROUND_STYLES[id],source=data as Uint8Array;
  const out=new Uint8ClampedArray(source.length);
  for(let i=0;i<source.length;i+=4){
    out[i]=128+(source[i]!-128)*profile.micro[0];
    out[i+1]=128+(source[i+1]!-128)*profile.micro[1];
    out[i+2]=128+(source[i+2]!-128)*profile.micro[2];
    out[i+3]=source[i+3]!;
  }
  const size=width,mask=size-1;
  let tick=0;
  const salt=({primal:103,classical:217,medieval:314,wartime:462,modern:518,lunar:631,mars:745,singularity:842} as const)[id];
  const random=()=>hash2(++tick,salt,119);
  const mark=(x:number,z:number,c:0|1|2,amount:number)=>{
    const k=((((Math.round(z)&mask)*size+(Math.round(x)&mask))<<2)+c);
    out[k]=out[k]!+amount;
  };
  if(id==="primal"||id==="medieval"||id==="modern"){
    // Dense broad leaf crowns, shade pockets or close-cropped grass.
    // These are tiny signed marks on the same flat map, not vegetation
    // instances or extra world geometry. Each natural style has a different
    // leaf size, density and contrast.
    const count=id==="primal"?470:id==="medieval"?410:860;
    for(let i=0;i<count;i++){
      const x=random()*size,z=random()*size,a=random()*6.283;
      const len=id==="modern"?1+random()*2:id==="primal"?1.8+random()*3.0:1.4+random()*2.9;
      for(let j=0;j<(id==="primal"?4:3);j++){
        const angle=a+j*2.15+(random()-.5)*.8,dx=Math.cos(angle),dz=Math.sin(angle);
        for(let k=0;k<len;k++){
          mark(x+k*dx+1,z+k*dz-.7,0,-13-k*1.3);
          mark(x+k*dx,z+k*dz,0,(7+random()*14)*(k/len+.3));
        }
      }
    }
  }
  if(id==="classical"||id==="wartime"||id==="mars"||id==="singularity"){
    // Material-specific micro-fissures: warm dusty furrows, chipped slate,
    // oxidized basalt and fine faceted mineral seams respectively. The
    // original rocky flake map is retained underneath these new details.
    const count=id==="classical"?530:id==="wartime"?320:id==="mars"?680:360;
    for(let i=0;i<count;i++){
      const x=random()*size,z=random()*size;
      let angle=id==="classical"?(.77+(random()-.5)*.50):random()*6.283;
      if(id==="singularity")angle=Math.round(angle/(Math.PI/3))*Math.PI/3;
      const len=id==="classical"?4+random()*12:3+random()**2*13;
      const strength=id==="wartime"?9: id==="singularity"?8:18;
      for(let k=0;k<len;k++){
        const bend=(random()-.5)*.16;
        angle+=bend;
        const dx=Math.cos(angle),dz=Math.sin(angle);
        // Angular two-sided pebbles or fissures; very fine at strategic LOD.
        mark(x+k*dx,z+k*dz,1,-strength);
        mark(x+k*dx-.75,z+k*dz+.4,1,strength*.60);
        if(id==="mars"||id==="wartime")mark(x+k*dx+.7,z+k*dz+.8,2,-strength*.44);
      }
    }
  }
  if(id==="lunar"||id==="mars"){
    // Shallow, weathered circular depressions and chipped rims in regolith.
    // Broad rings are irregular, subtle and depth-free; no simulated crater
    // or change to a real tile. Mip maps prevent distant aliasing.
    const count=id==="lunar"?84:48;
    for(let i=0;i<count;i++){
      const x=random()*size,z=random()*size,r=2.2+random()**2.3*12.7;
      const aspect=.79+random()*.46,rot=random()*6.283,c=Math.cos(rot),s=Math.sin(rot),reach=Math.ceil(r*1.43);
      for(let dz=-reach;dz<=reach;dz++)for(let dx=-reach;dx<=reach;dx++){
        const u=(c*dx-s*dz)/r,v=(s*dx+c*dz)*aspect/r,dist=Math.hypot(u,v);
        const edge=Math.max(0,1-Math.abs(dist-.91)*5.5),inside=Math.max(0,1-dist*1.17);
        if(!edge&&!inside)continue;
        const sun=(-dx+.57*dz)/r;
        mark(x+dx,z+dz,1,edge*(8+13*sun)-inside*(id==="lunar"?16:9));
        if(id==="mars")mark(x+dx,z+dz,2,edge*4-inside*6);
      }
    }
  }
  const texture=new THREE.DataTexture(new Uint8Array(out.buffer),width,height);
  texture.wrapS=texture.wrapT=base.wrapS;
  texture.generateMipmaps=true;texture.magFilter=base.magFilter;texture.minFilter=base.minFilter;
  texture.anisotropy=base.anisotropy;texture.colorSpace=base.colorSpace;
  texture.needsUpdate=true;texture.name=`Ground detail · ${id}`;
  return texture;
}

export interface GroundThemeState {
  id:TerrainThemeId;
  readonly original:THREE.DataTexture;
  owned:THREE.DataTexture|undefined;
  readonly detail:THREE.IUniform<THREE.DataTexture>;
  readonly colors:THREE.IUniform<THREE.Vector3[]>;
  readonly shape:THREE.IUniform<THREE.Vector4>;
  readonly pattern:THREE.IUniform<THREE.Vector4>;
}
const registry=new WeakMap<THREE.Material,GroundThemeState>();
function fill(state:GroundThemeState,id:TerrainThemeId):void {
  if(id!=="original"){
    const p=GROUND_STYLES[id];
    for(let i=0;i<p.colors.length;i++)state.colors.value[i]!.set(...p.colors[i]!);
    state.shape.value.set(...p.shape);state.pattern.value.set(...p.pattern);
  }
  const previous=state.owned;
  state.owned=id==="original"?undefined:groundThemeDetail(state.original,id);
  state.detail.value=state.owned??state.original;
  state.id=id;previous?.dispose();
}
export function registerGroundTerrainTheme(material:THREE.Material,original:THREE.DataTexture,id:TerrainThemeId):GroundThemeState {
  const state:GroundThemeState={id:"original",original,owned:undefined,detail:{value:original},
    colors:{value:Array.from({length:14},()=>new THREE.Vector3())},shape:{value:new THREE.Vector4()},pattern:{value:new THREE.Vector4()}};
  if(id!=="original")fill(state,id);
  registry.set(material,state);
  material.addEventListener("dispose",()=>{state.owned?.dispose();state.owned=undefined;registry.delete(material);});
  return state;
}
/** Changes only renderer uniforms and its one signed detail texture. The
 * original shader is completely unmodified. Switching between themed looks
 * shares a single shader program; recompilation occurs only when crossing
 * the original/themed program boundary, once per explicit visual choice. */
export function setGroundTerrainTheme(material:THREE.Material,id:TerrainThemeId):boolean {
  const state=registry.get(material);
  if(!state||state.id===id)return false;
  const crossing=(state.id==="original")!==(id==="original");
  fill(state,id);if(crossing)material.needsUpdate=true;return true;
}
export function groundTerrainTheme(material:THREE.Material):TerrainThemeId|undefined{return registry.get(material)?.id;}

type Shader=Parameters<THREE.Material["onBeforeCompile"]>[0];
const DECLARATIONS=`
  uniform vec3 uTerrainColors[14];
  uniform vec4 uTerrainShape;
  uniform vec4 uTerrainPattern;
`;
/** Themed only. Palette and texture are art, not a second map mask. Both
 * quality paths retain exactly the same texture samples as their original. */
function bind(shader:Shader,state:GroundThemeState):void {
  shader.uniforms.uTerrainColors=state.colors;
  shader.uniforms.uTerrainShape=state.shape;
  shader.uniforms.uTerrainPattern=state.pattern;
  shader.fragmentShader=shader.fragmentShader.replace("#include <common>",`#include <common>\n${DECLARATIONS}`);
}
const STYLE_FLAGS=`float themeEngineered=smoothstep(.55,.90,uTerrainPattern.z);
      float themeManicured=smoothstep(.70,1.35,uTerrainPattern.x);
      `;
const PANEL_PATTERN=`
      // Large understated engineered plates meet in fine mineral seams.
      // This only applies to the Singularity ground identity; it is not
      // civic paving, an order grid, a raised edge or a gameplay surface.
      vec2 panelUV=q*.39+field.xy*.012;
      vec2 panelF=fract(panelUV);
      vec2 panelDist=min(panelF,1.-panelF);
      float panelNearest=min(panelDist.x,panelDist.y);
      float panelAA=clamp(fwidth(panelNearest),.004,.034);
      float panelSeam=1.-smoothstep(.007,.023+panelAA,panelNearest);
      float panelLight=.5+.5*cos((panelF.x+.36*panelF.y)*3.14159);
      land*=1.+themeEngineered*themeOpen*((panelLight-.5)*.11-panelSeam*.24);
      land+=uTerrainColors[13]*panelSeam*themeEngineered*themeOpen*.16;
`;
// A single themed shader uses the same already-read field/noise channels.
// This branch is uniform for a draw and only active on Wartime ground.
// Joints describe age-worn large concrete pours, never collision or paving.
const concretePattern=(surfaceMask:string,grain:string)=>`
      if(uTerrainPattern.z<-.5){
        vec2 pour=q*vec2(.24,.19)+field.xy*.045;
        // Adjacent broad pours differ in width, with slight stagger and
        // meandering joints; irregular patching rather than an order grid.
        float row=floor(pour.y);
        pour.x+=.22*mod(row,2.)+.07*sin(row*2.37);
        vec2 panel=fract(pour);
        vec2 jointDist=min(panel,1.-panel);
        float seamD=min(jointDist.x,jointDist.y);
        float jointAA=clamp(fwidth(seamD),.002,.014);
        float jointW=.003+.005*smoothstep(-.18,.25,noise.r+field.a*.25);
        float seam=1.-smoothstep(jointW,jointW+.004+jointAA,seamD);
        float slabTone=.50+.5*sin(floor(pour.x)*2.71+row*1.95);
        float weather=smoothstep(.03,.32,field.r*.54+noise.g*.33-hollow*.35);
        vec3 poured=mix(uTerrainColors[0],uTerrainColors[4],.37+.28*slabTone);
        poured*=1.+field.g*.075+noise.b*.085+${grain}.r*.19+${grain}.g*.24+${grain}.b*.10;
        poured=mix(poured,uTerrainColors[2],weather*.26);
        poured=mix(poured,uTerrainColors[13],seam*(.34+.23*weather));
        // Remain a surface tint: exposed dirt, wear and existing water
        // retain their actual masks and geometry; no additional texture read.
        float crack=(1.-smoothstep(.006,.021,abs(hollow+.13+${grain}.g*.12)))*weather;
        poured*=1.-crack*.23;
        float hardstand=clamp(${surfaceMask},0.,1.);
        land=mix(land,poured,hardstand);
      }
`;
const HIGH_PATTERN=`
      // Broad terrain identity: gently managed striping, weathered hollows,
      // or fine mineral seams. Never paint over real tracks, wet banks or
      // their masks. Axis rotation/terrain noise break the tile lattice.
      float themeOpen=(1.-path)*(1.-beach)*(1.-grit*.65);
      float themeRows=.5+.5*cos(q.x*.87+(field.r*.82+noise.b*.20)*(1.-.78*themeManicured));
      float themeField=smoothstep(-.16,.19,field.b + slope*.2);
      float themeOrder=uTerrainPattern.x*themeOpen*(.35+.65*themeField);
      land*=1.+themeOrder*(themeRows-.5)*.33;
      float themeBasin=smoothstep(-.015,.26,-hollow+fissures*.55);
      float themeWeather=uTerrainPattern.y*themeOpen*themeBasin;
      land=mix(land,uTerrainColors[13]*(.72+.35*earthGrain),themeWeather*.33);
      // Mineral accents use existing noise, never actual geometry or a
      // tactical overlay. Thin discontinuous glints read only up close.
      float themeVein=(1.-smoothstep(.013,.083,abs(hollow+.13+fine.g*.29)))*smoothstep(-.14,.28,field.a+noise.b*.24);
      land+=uTerrainColors[13]*themeVein*uTerrainPattern.z*themeOpen*.17;
      land*=1.+uTerrainPattern.w*(field.g*.20+noise.a*.08);
      ${PANEL_PATTERN}
      ${concretePattern("(1.-beach)*(1.-woodland*.60)*(.84-.16*smoothstep(.16,.42,hollow))","fine")}
`;
export function styleHighGroundShader(shader:Shader,state:GroundThemeState):void {
  if(state.id==="original")return;
  bind(shader,state);
  shader.fragmentShader=shader.fragmentShader
    .replace("vec3 gravel =",`${STYLE_FLAGS}vec3 gravel =`)
    .replace("vec3(.174,.16,.139)","uTerrainColors[6]")
    .replace("1.+3.21*fine.g", "1.+3.21*fine.g*mix(1.,.34,themeEngineered)")
    .replace("vec3(.284,.202,.126)","uTerrainColors[4]")
    .replace("moisture + meadowGrain*.58 - fissures*.56)","moisture + meadowGrain*.58 - fissures*.56 + uTerrainShape.x)")
    .replace("mix(vec3(.177,.134,.061),vec3(.061,.092,.028),shelter)","mix(uTerrainColors[0],uTerrainColors[1],shelter)")
    .replace("(1. + meadowGrain) * (1.031 + field.b*.47 + noise.z*.27 - woodland*.18)","(1. + meadowGrain*mix(1.,.48,max(themeManicured,themeEngineered))) * (1.031 + (field.b*.47 + noise.z*.27)*mix(1.,.47,max(themeManicured,themeEngineered)) - woodland*.18)")
    .replace("roots *= (1. + earthGrain);","roots *= (1. + earthGrain*mix(1.,.36,themeEngineered));")
    .replace("mix(vec3(.181,.128,.076), vec3(.075,.062,.035), shelter)","mix(uTerrainColors[2],uTerrainColors[3],shelter)")
    .replace("vec3(.208,.138,.084)","uTerrainColors[5]")
    .replace("1.+earthGrain*.66","1.+earthGrain*.66*mix(1.,.38,themeEngineered)")
    .replace("clay *= 1 + .70*earthGrain + .47*slope + .34*noise.g - .102*traffic - .32*rut + hill.g*.38;","clay *= 1 + (.70*earthGrain + .47*slope + .34*noise.g + hill.g*.38)*mix(1.,.39,themeEngineered) - .102*traffic - .32*rut;")
    .replace("mix(vec3(.165,.117,.067), vec3(.063,.051,.034),wet)","mix(uTerrainColors[7],uTerrainColors[8],wet)")
    .replace("path*(.116-.086*pressed),0.,1.)","path*(.116-.086*pressed)+uTerrainShape.y*(.32+.68*smoothstep(-.2,.25,field.r+fine.g*.24))*(1.-beach)*(1.-path),0.,1.)")
    .replace("(1.-beach)*(1.-grit);","(1.-beach)*(1.-grit)*uTerrainShape.z;")
    .replace("mix(vec3(.691,.504,.161),vec3(.371,.36,.117),shelter)","mix(uTerrainColors[9],uTerrainColors[10],shelter)")
    .replace("vec3(.526,.349,.125)","uTerrainColors[11]")
    .replace("vec3(.591,.567,.518)","uTerrainColors[12]")
    .replace("relief.g*(1.06+1.10*beach+.43*path-.67*cover-.54*pressed)","relief.g*(1.06+1.10*beach+.43*path-.67*cover-.54*pressed)*mix(1.,.25,themeEngineered)")
    .replace("float occlusion =",`${HIGH_PATTERN}\n      float occlusion =`)
    .replace("leaf*(.54+1.36*cover+.92*grit)","leaf*(.54+1.36*cover+.92*grit)*uTerrainShape.w");
}
const LOW_PATTERN=`
      float themeGrit=clamp(uTerrainShape.y*(.32+.68*smoothstep(-.2,.25,field.r+scan.g*.24))*(1.-wear),0.,1.);
      land=mix(land,gravel,themeGrit);
      float themeOpen=(1.-wear)*(1.-themeGrit*.65);
      float themeRows=.5+.5*cos(q.x*.87+(field.r*.82+noise.b*.20)*(1.-.78*themeManicured));
      float themeField=smoothstep(-.16,.19,field.b);
      land*=1.+uTerrainPattern.x*themeOpen*(.35+.65*themeField)*(themeRows-.5)*.33;
      float themeBasin=smoothstep(-.015,.26,-hollow+scan.b*.19);
      land=mix(land,uTerrainColors[13]*(.72+.23*scan.b),uTerrainPattern.y*themeOpen*themeBasin*.33);
      float themeVein=(1.-smoothstep(.013,.083,abs(hollow+.13+scan.g*.29)))*smoothstep(-.14,.28,field.a+noise.b*.24);
      land+=uTerrainColors[13]*themeVein*uTerrainPattern.z*themeOpen*.17;
      land*=1.+uTerrainPattern.w*(field.g*.20+noise.a*.08);
      ${PANEL_PATTERN}
      ${concretePattern("(1.-smoothstep(.04,.28,ground.b))*(.84-.16*smoothstep(.16,.42,hollow))","scan")}
`;
export function styleLightGroundShader(shader:Shader,state:GroundThemeState):void {
  if(state.id==="original")return;
  bind(shader,state);
  shader.fragmentShader=shader.fragmentShader
    .replace("vec3 gravel =",`${STYLE_FLAGS}vec3 gravel =`)
    .replace("vec3(.171,.154,.133)","uTerrainColors[6]")
    .replace("1.+3.16*scan.g","1.+3.16*scan.g*mix(1.,.34,themeEngineered)")
    .replace("hollow + detail*.36 + .066 - ground.g*.54)","hollow + detail*.36 + .066 - ground.g*.54 + uTerrainShape.x)")
    .replace("mix(vec3(.174,.132,.057),vec3(.071,.099,.028),green)","mix(uTerrainColors[0],uTerrainColors[1],green)")
    .replace("(1.+detail)*(.36 + .77*ground.r + field.b*.32)","(1.+detail*mix(1.,.48,max(themeManicured,themeEngineered)))*(.36 + .77*ground.r + field.b*.32*mix(1.,.47,max(themeManicured,themeEngineered)))")
    .replace("soil *= 1. + scan.b*1.31 + noise.g*.23 + scan.g*.46 + field.b*.25;","soil *= 1. + (scan.b*1.31 + noise.g*.23 + scan.g*.46 + field.b*.25)*mix(1.,.38,themeEngineered);")
    .replace("relief.g*(.46+.76*wear)","relief.g*(.46+.76*wear)*mix(1.,.25,themeEngineered)")
    .replace("mix(vec3(.164,.113,.067),vec3(.283,.201,.117),smoothstep(.14,.96,ground.g))","mix(uTerrainColors[2],uTerrainColors[4],smoothstep(.14,.96,ground.g))")
    .replace("relief.r*(1.-wear)*(.55+1.58*tufts)","relief.r*(1.-wear)*(.55+1.58*tufts)*uTerrainShape.z")
    .replace("mix(vec3(.69,.51,.165),vec3(.357,.352,.114),green)","mix(uTerrainColors[9],uTerrainColors[10],green)")
    .replace("vec3(.54,.51,.47)","uTerrainColors[12]")
    .replace("vec3(.416,.316,.155)","uTerrainColors[11]")
    .replace("if (ground.b>.052)",`${LOW_PATTERN}\n      if (ground.b>.052)`);
}
