import { SCALE } from "../sim/math/fixed";
import { buildingFinish, buildingLight } from "./age1/structuralDamage";
import { buildingSurface } from "./combatArt";
import type { SnapshotBuilding } from "./types";

const FINISH = { wood: 1, stone: 2, concrete: 3, armor: 4, energy: 5, earth: 6 } as const;
type Site = { footprintW: number; footprintH: number };

/** HP loss is already in the fraction of W. Keep its low six whole bits
 * for the owner seal and two Hearth lights. The next six describe the
 * skin and lot. Only the 3x1 gate is not square. Even the largest code
 * leaves eleven fraction bits in float32. No damage history to leak
 * across fog, slot reuse, save/restore or a new skin. */
export function buildingWear(b: SnapshotBuilding, id: string | undefined, emblem: number, lot?: Site): number {
  const finish = buildingFinish(b, emblem) + buildingLight(b, id);
  if (!id || Number.isInteger(finish)) return finish;
  const surface = buildingSurface(id, b.ownerAge);
  const material = FINISH[surface];
  const size = lot && lot.footprintW !== lot.footprintH ? 7 : Math.min(6, Math.max(1, lot?.footprintW ?? 1));
  return finish + (size * 8 + material) * 64;
}

/** Never ignite an intact barrier, masonry course or field. Machines vent
 * smoke at serious damage. Only badly injured timber sustains a flame. */
export function damagePlume(b: SnapshotBuilding, id: string): "smoke" | "fire" | undefined {
  if (b.buildProgress < SCALE || b.hpMax <= 0 || b.hp <= 0 || b.hp >= .45 * b.hpMax) return;
  const surface = buildingSurface(id, b.ownerAge);
  if (surface === "wood" && b.hp * 4 < b.hpMax) return "fire";
  if (surface === "armor") return "smoke";
}

/** Material-local confirmed collapse dressing using existing particles.
 * Smoke is reserved for a visibly burning wooden structure or already
 * smoking equipment, never a generic stone/earth collapse blanket. */
export function collapseDressing(b:SnapshotBuilding,id:string){
  const skin=buildingSurface(id,b.ownerAge), prior=damagePlume(b,id);
  switch(skin){
    case "wood":return {dust:2,smoke:prior==="fire"?1:0,splinters:3,mortar:0,alloy:0,embers:prior==="fire"?1:0,solid:true};
    case "stone":return {dust:3,smoke:0,splinters:0,mortar:3,alloy:0,embers:0,solid:true};
    case "concrete":return {dust:4,smoke:0,splinters:0,mortar:2,alloy:0,embers:0,solid:true};
    case "armor":return {dust:1,smoke:prior==="smoke"?1:0,splinters:0,mortar:0,alloy:3,embers:prior==="smoke"?1:0,solid:true};
    case "earth":return {dust:2,smoke:0,splinters:0,mortar:0,alloy:0,embers:0,solid:false};
    case "energy":return {dust:0,smoke:0,splinters:0,mortar:0,alloy:0,embers:0,solid:false};
  }
}
/** Only later masonry shells use the progressive silhouette pass. Wood
 * Hearth has its own existing authored damaged roof. No gaps in intact wall
 * runs/gates, energized barriers, or earth plots. The visual foundation
 * never moves. No extra attributes or history. */
export function shellSettleAmount(wear:number,skin:StructureSurfaceKind,size:number):number {
  if(size<2||size>=7||skin==="energy"||skin==="earth")return 0;
  const x=Math.max(0,Math.min(1,(wear-.35)/.60));
  const strength=x*x*(3-2*x);
  return strength*(skin==="wood"?.24:skin==="stone"?.19:skin==="concrete"?.145:.13);
}
type StructureSurfaceKind="wood"|"stone"|"concrete"|"armor"|"energy"|"earth";

/** Use the exact same transform in colour and custom depth. Healthy and
 * small/energy structures exit immediately, no extra buffers or meshes. */
export const BUILDING_SETTLE=/* glsl */ `
#ifdef USE_INSTANCING
  float structuralWear=fract(instanceTeamColor.w)*2.;
  if(structuralWear>.35 && local.y>.34 && finish.x<64.){
    float shellCode=floor((instanceTeamColor.w-1.)/64.);
    float shellSkin=mod(shellCode,8.);
    float shellSize=floor(shellCode/8.);
    if(shellSize>=2. && shellSize<7. && shellSkin>=1. && shellSkin<=4.){
      float shellStrength=smoothstep(.35,.95,structuralWear) *
        (shellSkin==1.?.24:shellSkin==2.?.19:shellSkin==3.?.145:.13);
      float seed=fract(dot(instanceMatrix[3].xz,vec2(.352,.754)));
      vec2 side=vec2(seed<.49?-1.:1.,fract(seed*3.71)<.52?-1.:1.);
      vec2 lot=position.xz/shellSize;
      vec2 cornerOffset=(lot-side*.25)*vec2(1.23,1.);
      float bite=max(0.,1.-4.7*dot(cornerOffset,cornerOffset));
      float upper=max(0.,local.y-.34);
      float slump=shellStrength*bite*bite*upper;
      local.y-=slump;
      // A restrained lean of exposed upper courses. Keep the outline
      // within the existing culling margin and the foundation fixed.
      local.xz+=side*min(.095,slump*.15);
      N=normalize(N+vec3(side.x*.14*bite*shellStrength,0.,side.y*.14*bite*shellStrength));
    }
  }
#endif
`;

// Skin treatment is local to the authored mesh and independent of camera,
// time and damage history. A stable offset per placement keeps adjacent wall
// sections from sharing a single repeated scar. All strokes grow in place
// and retreat along the same path on repair. No vertex or alpha removal.
export const BUILDING_WEAR = /* glsl */ `
// Inexpensive, repeatable offsets for chipped patches on large façades.
vec3 wearJitter(vec2 cell) {
  vec3 v = fract(vec3(cell.xyx)*vec3(.1031,.11369,.13787));
  v += dot(v,v.yzx+19.19);
  return fract((v.xxy+v.yzz)*v.zyx);
}
vec3 weatherShell(vec3 rgb, vec3 point, vec4 finishData, float fleck, bool powered, bool team) {
  float code = floor(finishData.w / 64.);
  float skin = mod(code, 8.);
  float size = floor(code / 8.);
  vec2 lot = size==7. ? vec2(3.,1.) : vec2(max(size,1.));
  float wear = finishData.z;
  float stress = smoothstep(.16,.88,wear);
  float exposed = smoothstep(.54,.96,wear);
  float seed = (finishData.y-.84)*4.2;
  vec3 p = point;
  // Broad off-centre bruising remains readable on a strategic camera.
  vec2 local = p.xz / lot;
  vec2 centre = vec2(.37*cos(seed*19.),.32*sin(seed*19.));
  vec2 d = local - centre;
  float falloff = dot(d,d);
  vec2 q = vec2(p.x+.74*p.z, p.y+.58*p.z-.31*p.x)+seed*9.;
  float warp = sin(q.x*4.3+q.y*2.7)*sin(q.y*5.7-q.x*2.1);
  float grain = fleck-.43;
  float edge = wear - .34 - .91*falloff + .12*warp + .20*grain;
  float bruise = smoothstep(-.21,.19,edge)*smoothstep(.04,.31,wear);
  float scar = smoothstep(-.06,.05,edge-.16);
  vec3 coat = rgb;
  if (skin==6.) {
    // Mottled dry soil and flattened straw, no spreading structure fire.
    float straw = smoothstep(.34,.45,abs(fract(q.x*4.+.31*warp)-.5));
    coat = mix(rgb,rgb*vec3(.69,.43,.27)+vec3(.045,.018,.006),bruise);
    coat += vec3(.092,.048,.009)*straw*scar;
  } else if (skin==5. && powered) {
    // Confine the loss of light to irregular cells. A wall stays continuous.
    vec2 cell = fract(q*vec2(2.4,5.1))-.5;
    float rim = smoothstep(.37,.49,max(abs(cell.x),abs(cell.y)));
    float phase = wearJitter(floor(q*vec2(2.4,5.1))).x;
    float fade = smoothstep(-.13,.37,edge+.51*(phase-.5));
    coat *= mix(vec3(1.),vec3(.14,.20,.53),fade);
    coat += vec3(.026,.078,.17)*rim*bruise*(1.-.85*fade);
  } else if (skin>=2.) {
    // Irregular local scars with a dark core and a fine lower lip. Every
    // cell owns its offset and severity, so adjacent holes don't line up.
    vec2 grid = q * vec2(.93,1.15);
    vec3 nick = wearJitter(floor(grid));
    vec2 spot = fract(grid)-.5-.42*(nick.xy-.5);
    float zone = smoothstep(.1,.53,edge+.33*(nick.z-.5));
    float radius = length(spot*vec2(.93,1.17))+.025*grain+.04*warp;
    float border = radius - (.062+.142*nick.z)*zone;
    float core = 1.-smoothstep(-.06,.049,border);
    float lip = (1.-smoothstep(.006,.042,abs(border-.04))) * smoothstep(.03,.14,-spot.y);
    float ring = 1.-smoothstep(.044,.27,border);
    if (skin>=4.) {
      // Rolled metal dents and dark oxides. Unlit faces retain contrast.
      coat *= 1.-bruise*(.20+.17*stress)-.14*scar;
      coat *= 1.-zone*(.23*ring+.63*core);
      coat += vec3(.102,.12,.143)*lip*zone*(.32+fleck);
      coat += vec3(.023,.007,.002)*(ring-core)*zone;
      if (powered) coat *= 1.-.62*exposed*bruise;
    } else {
      // Branching cracks following the stone. Shorter in powdery concrete.
      vec2 axis = vec2(nick.x-.48,nick.y-.53)*2.;
      vec2 fracture = vec2(dot(spot,axis),dot(spot,vec2(axis.y,-axis.x)));
      float broken = abs(fract(fracture.x*5.1)-.5);
      float vein = abs(fracture.y + .15*broken-.036 + grain*.056);
      float branch = abs(fracture.y+.8*fracture.x-.047+.067*broken+.049*warp);
      float line = min(vein,branch+.017);
      float reach = 1.-smoothstep(.22,.44,radius);
      float crack = (1.-smoothstep(.006,.028+.016*stress,line))*reach;
      float powder = smoothstep(-.23,.17,grain+.25*warp)*ring;
      coat *= 1.-bruise*(.17+.17*stress)-.092*scar;
      coat *= 1.-zone*max(.75*core,crack*(skin==3.?.51:.85));
      coat += vec3(.157,.129,.097)*zone*(lip*.76+powder*(skin==3.?.86:.33));
    }
  } else {
    // Long split fibres, ochre exposed stock, a charred core only at low HP.
    float split = abs(fract(q.x*3.2+.22*warp+.29*grain)-.5);
    float cut = 1.-smoothstep(.022,.14,split);
    coat *= 1.-bruise*(.41+.44*cut);
    coat = mix(coat,coat*vec3(.33,.19,.12),scar*exposed);
    coat += vec3(.265,.112,.033)*scar*smoothstep(.35,.47,split)*(1.-.72*exposed);
  }
  // Large scars are visible at ordinary RTS distance rather than only
  // microscopic relief. The edge grows continuously with HP loss and
  // retreats on repair. Skin-specific, never a global black tint.
  float severe=smoothstep(.34,.81,wear);
  float exposedEdge=smoothstep(.53,.91,wear);
  if(skin==2. || skin==3.){
    vec2 shift=vec2(seed*.31,seed*.67);
    vec2 f=q*vec2(.57,.74)+shift;
    float band=fract(f.x+.23*sin(f.y*3.2)+.087*sin(f.y*9.7))-.5;
    float split=abs(band);
    float taper=smoothstep(.0,.13,fract(f.y+.19))*smoothstep(.0,.15,1.-fract(f.y+.19));
    float crackLength=smoothstep(.13,.74,wear+.27*warp-.45*falloff)*smoothstep(.15,.43,wear);
    float core=(1.-smoothstep(.014,.031+.023*severe,split))*taper*crackLength;
    float rim=(1.-smoothstep(.034,.064+.022*severe,split))*taper*crackLength;
    coat*=1.-core*(skin==3.?.68:.75);
    coat+=vec3(.20,.17,.13)*max(0.,rim-core)*severe;
    // Concrete loses powdery flakes; ashlar exposes a dark stepped seam.
    if(skin==3.)coat=mix(coat,coat*vec3(1.13,1.10,1.055),.37*scar*exposedEdge);
  }else if(skin==4.){
    // A metal panel loses its finish in a few exposed, irregular patches.
    // Bright hairline marks on only the lip of a folded/depressed face.
    float fold=abs(fract(q.x*.68+q.y*.37+.14*warp)-.5);
    float seam=(1.-smoothstep(.018,.049,fold))*scar*severe;
    coat*=1.-.29*bruise*severe;
    coat+=vec3(.15,.16,.17)*seam*(.48+.52*fleck);
  }else if(skin==1.){
    // Broken long fibres and discoloured raised roof edges, without
    // pretending every timber scar is still on fire.
    float fibres=1.-smoothstep(.02,.054,abs(fract(q.x*4.9+q.y*.29+.08*warp)-.5));
    coat*=1.-.16*severe*bruise;
    coat+=vec3(.18,.093,.027)*fibres*scar*exposedEdge;
  }else if(skin==5. && powered){
    // Field faces lose broad broken conductor bands before fully failing.
    // The structure stays continuous and the surviving cells remain lit.
    float bands=fract(q.x*.62+q.y*.38+.12*warp);
    float interrupt=smoothstep(.22,.62,edge+.34*warp)*severe;
    float lane=smoothstep(.13,.21,bands)*(1.-smoothstep(.59,.68,bands));
    coat*=1.-.56*interrupt*lane;
    coat+=vec3(.035,.075,.19)*interrupt*(1.-lane)*.65;
  }else if(skin==6.){
    // Flattened stubble and earth erosion, not concrete/wood fractures.
    coat=mix(coat,coat*vec3(.86,.64,.41),.36*bruise*severe);
  }
  return mix(rgb,coat,team ? .4 : 1.);
}
`;
