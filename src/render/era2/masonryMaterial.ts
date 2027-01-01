import * as THREE from "three";
import { createAge1BuildingMaterial } from "../age1/material";
import { sunFilter } from "../lighting/sunFilter";

/** Shares the structural vertex path, baked shelter, team seals, repair data and
 * shadow kernel with the Hearth. One colour tap supplies weathering and relief.
 * No extra draws for hot windows, emitter housings, glass or insignia. */
const masonryFragment = /* glsl */ `
#include <common>
#include <packing>
uniform bool receiveShadow;
${sunFilter}
#include <shadowmask_pars_fragment>
uniform sampler2D uAtlas;
uniform sampler2D uFlags;
uniform float uHasFlags;
uniform float uShadowLift;
uniform float uTime;
uniform float uPulse;
uniform vec3 uSunDir;
flat varying vec3 vColor;
flat varying vec4 vFinish;
flat varying vec4 vInk;
varying vec4 vLocal;
varying vec4 vSheet;
#ifdef HEARTH_LIGHT
  varying vec3 vLight;
#else
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
#endif

void main() {
  int id = int(vFinish.x);
  vec2 t = vSheet.zw;
  vec3 paint = texture2D(uAtlas,vSheet.xy,-.18).rgb;
  float visibility = getShadowMask();
  float reflection = 0.;
  bool metallic = id==5 || id==8 || id==10 || id==11 || id==13;
  #ifdef HEARTH_LIGHT
    float up = vLight.x;
    float direct = vLight.y*visibility;
    float ao = vLight.z;
    if (metallic) reflection = .052*smoothstep(.67,.97,direct);
  #else
    vec3 N = normalize(vWorldNormal);
    vec3 V = vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
    // Extract shallow courses from the sampled surface. Back off at a distance.
    float height = paint.g * (id==19?0.:id==3 || id==4 ? .051 : metallic ? .008 : .018);
    vec3 dx = dFdx(vWorldPos), dy = dFdy(vWorldPos);
    vec3 tangent = cross(dy,N), bitangent = cross(N,dx);
    float det = dot(dx,tangent);
    vec3 gradient = (tangent*dFdx(height)+bitangent*dFdy(height))*sign(det)/max(abs(det),.000001);
    float nearDetail = 1.-smoothstep(.001,.008,min(dot(dx,dx),dot(dy,dy)));
    N = normalize(N-nearDetail*gradient*inversesqrt(1.+3.4*dot(gradient,gradient)));
    float up = N.y;
    float direct = max(0.,dot(N,uSunDir))*visibility;
    float ao = mix(.43,1.,smoothstep(-.03,.47,vLocal.y));
    if (metallic) {
      float h = max(0.,dot(N,normalize(V+uSunDir)));
      float lobe = h*h*h*h;
      lobe *= lobe;
      float edge = 1.-abs(dot(N,V));
      reflection = (.16*lobe*lobe+.057*edge*edge)*direct;
    }
  #endif
  ao *= vLocal.w;
  // A dirt line where damp soil meets concrete, stone, timber and iron.
  float grime = (1.-smoothstep(.0,.285,vLocal.y+.11*paint.g))*.32;
  paint *= 1.-grime*vec3(.58,.77,.95);
  vec3 sky = mix(vec3(.194,.152,.118),vec3(.443,.512,.63),up*.5+.5);
  vec3 light = sky*mix(.76,1.,visibility)+vec3(1.53,1.322,1.036)*direct;
  vec3 base = paint*vColor;
  if (id==14) {
    // The banner cell, its movement and the hem stay in step with home standards.
    float cell = mod(vFinish.w,16.);
    vec2 st = (t-vec2(.5,.43))*vec2(1.31,1.6)+.5;
    vec2 uv = (vec2(mod(cell,4.),floor(cell*.25))+clamp(st,.012,.988))*.25;
    float crest = uHasFlags>.5 ? texture2D(uFlags,uv,-.3).a : 0.;
    float piping = 1.-smoothstep(.016,.047,abs(min(t.x,1.-t.x)-.062));
    base = mix(vInk.rgb*1.25,vec3(.86,.68,.362),max(crest,.65*piping))*(.53+paint.g);
  } else if (vInk.w>.5) {
    base = mix(base,vInk.rgb*(.62+1.07*paint.g),2.*vInk.w-1.);
  }
  vec3 rgb = (base*light + vec3(1.,.901,.718)*reflection)*ao*vFinish.y;
  // The shield has a hard edge, the cores and furnace windows only light
  // their own surface. Preserve contrast even against a bright stone wall.
  if (id==16) {
    vec2 uv = (t-.5)*vec2(6.283185,3.141593);
    float day = sin(uv.x*2.+uTime*.59);
    float field = sin(uv.y*5.+day*1.35+uTime*.36)*cos(uv.x*3.-uv.y*3.-uTime*.441);
    float arc = 1.-smoothstep(.021,.119,abs(field));
    #ifdef HEARTH_LIGHT
      float rim = smoothstep(.18,.50,abs(t.y-.5));
    #else
      float rim = 1.-abs(dot(N,V));
      rim *= rim;
    #endif
    float cloud = .5+.5*cos(uv.x+uv.y*2.7-uTime*.46);
    rgb = mix(vec3(.032,.014,.135),vec3(.137,.196,.873),cloud);
    rgb += vec3(.535,.675,1.)*arc + vec3(.621,.66,1.11)*rim;
  } else if (id==19) {
    // Civic glazing: tint the same metal atlas cell with a broad cool-sky
    // reflection and a fine dark mullion. Opaque, no cubemap, texture fetch,
    // translucent ordering or extra draw; the real sun/contact shadow stays.
    #ifdef HEARTH_LIGHT
      float rim = .42+.44*max(0.,up);
    #else
      float edge = clamp(1.-abs(dot(N,V)),0.,1.);
      float rim = .20+.80*edge*edge;
    #endif
    float horizon = smoothstep(.10,.92,1.-t.y);
    float mullion = smoothstep(.010,.037,min(fract(t.x*3.),1.-fract(t.x*3.)));
    vec3 pane = mix(vec3(.039,.075,.106),vec3(.245,.351,.410),.19+.57*horizon+.21*rim);
    pane *= mix(.66,1.,mullion)*(1.+.14*(paint.g-.5));
    rgb = mix(base*light,pane,.79)*ao*vFinish.y;
    rgb += vec3(.142,.179,.192)*rim*direct*.34;
  } else if (id==18) {
    // Fire through the vaulted door. Only this narrow opening pays for
    // the moving heat, with no translucent smoke plane or particle emitter.
    float fuel = t.y-.25*abs(t.x*2.-1.);
    float plume = fuel+.087*sin(t.x*19.+uTime*4.)+.068*cos(t.x*29.-t.y*4.-uTime*5.2);
    rgb = vec3(.079,.021,.004)+vec3(1.,.215,.014)*smoothstep(.02,.56,plume)*uPulse;
    rgb += vec3(.883,.657,.097)*smoothstep(.378,.737,plume);
  } else if (id==6) {
    rgb = paint*(1.08+.13*sin(uTime*1.45+t.y*7.4)) + vec3(.011,.031,.057);
  } else if (id==7) {
    // Bright rolled highlights sit inside the emitter rather than bleeding
    // over the housing or drawing a separate additive sprite.
    float core = smoothstep(.51,1.,paint.b);
    rgb = base*(1.23+.131*sin(uTime*2.25+vLocal.y*2.55))+vec3(.184,.225,.274)*core*vColor.b;
  } else if (id==12) {
    rgb = base*(.841+.242*uPulse);
  } else if (id==11) {
    rgb += base*.145;
  }
  // Keep marks fixed on the shell as it is damaged and repaired.
  if (vFinish.z>.12 && vLocal.y>.055) {
    vec3 p=vLocal.xyz;
    float edge = .14*sin(dot(p,vec3(-2.,4.3,3.2)))+.084*sin(dot(p,vec3(7.,2.3,6.2)));
    float front = vFinish.z-.53+edge+.135*paint.g-.055*p.x;
    rgb *= mix(vec3(1.),vec3(.175,.144,.11),smoothstep(-.18,.18,front));
    rgb += vec3(.36,.081,.013)*uPulse*(1.-smoothstep(.01,.08,abs(front)))*smoothstep(.5,.86,vFinish.z);
  }
  #ifdef HEARTH_UNGRADED
    rgb = mix(rgb,vec3(dot(rgb,vec3(.29,.59,.12))),.12)*vec3(.91,.947,.99);
  #endif
  gl_FragColor = vec4(rgb+uShadowLift,1.);
  #include <colorspace_fragment>
}
`;

/** The first opening can race the image decoder. Keep the readable courses,
 * panes and glow even there, or permanently if the offline image is missing.
 * This 16 KiB palette is disposed as soon as the painted one is available. */
function palette(): THREE.DataTexture {
  const colours = [
    0xb77b5c, 0xdac7a4, 0x8f684a, 0xbbae98,
    0x857968, 0xb1afb1, 0x286f99, 0xe9f3ff,
    0xc0bebb, 0xa59f93, 0xb0a492, 0x669365,
    0xffac53, 0x71757b, 0xb89558, 0x45474c,
  ];
  const texels = new Uint8Array(64*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++) {
    const id=(x>>4)+(y>>4)*4;
    const rgb=colours[id]!,u=x%16,v=y%16;
    let k=.98+.044*Math.sin(x*7+y*11);
    if(id===12)k=(u%4===1||v%4===1 ? .27 : 1)*(.27+.062*v);
    else if(id===3||id===4||id===9)k*=v%4===0||(u+2*(v>>2))%7===0?.77:1;
    else if(id===2||id===13||id===0||id===14)k*=u%3===1?.72:1;
    else if(id===7)k*=1-.024*Math.abs(7-v);
    else if(id===6)k*=v%4===1||u%4===1?1.3:.73;
    const i=4*(x+64*y);
    texels[i]=Math.min(255,(rgb>>16)*k);
    texels[i+1]=Math.min(255,((rgb>>8)&255)*k);
    texels[i+2]=Math.min(255,(rgb&255)*k);
    texels[i+3]=255;
  }
  const texture = new THREE.DataTexture(texels,64,64);
  texture.flipY = true;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createEraBuildingMaterial(
  source: THREE.ShaderMaterial,
  baseUrl: string,
  onLoaded?: (texture: THREE.Texture) => void,
): THREE.ShaderMaterial {
  const material = createAge1BuildingMaterial(!source.defines.HEARTH_UNGRADED, !!source.defines.HEARTH_LIGHT);
  material.name = "Era masonry";
  // Open-bottom roofs cast their silhouette from the sun-facing side.
  material.shadowSide = THREE.FrontSide;
  material.fragmentShader = masonryFragment;
  const uniforms = material.uniforms;
  for (const key of ["uTime","uPulse","uSunDir","uFlags","uHasFlags"]) uniforms[key] = source.uniforms[key]!;
  let sheet: THREE.Texture = palette();
  uniforms.uAtlas!.value=sheet;
  let disposed=false;
  material.addEventListener("dispose",()=>{ disposed=true; sheet.dispose(); });
  if (typeof document !== "undefined") {
    new THREE.TextureLoader().load(baseUrl+"assets/eras/masonry.webp",texture=>{
      if (disposed) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = source.defines.HEARTH_LIGHT ? 1 : 2;
      texture.needsUpdate = true;
      sheet.dispose();
      sheet=texture;
      uniforms.uAtlas!.value=sheet;
      onLoaded?.(sheet);
    }, undefined, () => { /* retain the swatches */ });
  }
  return material;
}
