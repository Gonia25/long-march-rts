/**
 * Instanced VAT shader: samples baked clip frames, keeps GraphicRimOutline
 * lighting, team-color bands, and per-instance opacity for corpse fade.
 */

import * as THREE from "three";
import { STEALTH_ALPHA } from "../../teamColors";
import { hearthSun } from "../../lighting/lightingRig";
import { sunFilter } from "../../lighting/sunFilter";
import { clothDyes } from "./costume";

// A separate variant is compiled only for the fitted king. The glTF
// sculpt packs two one-based joint addresses, a blend and a cloth weight.
const COURT = /* glsl */ `
#ifdef SCORPION
attribute vec4 regalia;
uniform sampler2D uCourt;
uniform float uClothTime;
varying vec3 vBind;
mat3x4 royalJoint(float jointIndex, float row) {
  vec2 size=vec2(textureSize(uCourt,0));
  vec2 uv=vec2((jointIndex-1.)*3.+.5,row+.5)/size;
  vec2 stepUV=vec2(1./size.x,0.);
  return mat3x4(texture2D(uCourt,uv),texture2D(uCourt,uv+stepUV),texture2D(uCourt,uv+2.*stepUV));
}
mat3x4 royalPose(float row) {
  mat3x4 a=royalJoint(regalia.x,row);
  if(regalia.z>0.) {
    float blend=regalia.z/255.;
    a=a*(1.-blend)+royalJoint(regalia.y,row)*blend;
  }
  return a;
}
#endif
`;

const VERT = /* glsl */ `
#include <common>
#include <color_pars_vertex>
#ifdef DAYLIGHT
  #include <shadowmap_pars_vertex>
#endif
#ifdef HEARTH_LIGHTS
  uniform vec3 uPits[HEARTH_LIGHTS];
  uniform int uLitPits;
  uniform float uPulse;
  varying float vHeat;
#endif
${COURT}
attribute float teamMask;
#ifdef HEARTH
  attribute vec2 vertexIndex;
#else
  attribute float vertexIndex;
#endif
attribute vec3 instanceTeamColor;
attribute vec4 instanceAnim;
uniform sampler2D uVat;
uniform sampler2D uVatNrm;
void readPose(vec2 address, out vec3 point, out vec3 facing) {
  vec4 samplePoint=texture2D(uVat,address);
  point=samplePoint.xyz;
  #ifdef PACKED_NORMAL
    facing=vec3(texture2D(uVatNrm,address).rg,samplePoint.w);
  #else
    facing=texture2D(uVatNrm,address).xyz;
  #endif
}
uniform vec2 uVatSize;
uniform float uRowsPerFrame;
uniform float uOpacity;
#ifdef HEARTH
  attribute vec4 instancePoseMix;
  attribute vec4 surface;
  uniform vec3 uClothDyes[16];
  #ifdef WORK_CREW
    attribute float workPanel;
    uniform vec3 uWorkPalette[50];
  #endif
#elif defined(FAUNA)
  attribute vec2 instancePoseMix;
#endif
#ifdef HEARTH
  varying vec2 vHearthUv;
  varying vec4 vSurface;
#endif
#ifdef FAUNA
  varying vec3 vCoat;
  varying float vTone;
#endif
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vTeamColor;
varying float vTeamMask;
varying float vOpacity;
void main() {
  // Full-instance fade. Cull before sampling the animation or shading
  // fragments, leaving early depth testing available on opaque skin.
  #ifdef CAST_SHADOW
    if (instanceAnim.z < .42) { gl_Position = vec4(2.,2.,2.,1.); return; }
  #elif defined(HEARTH)
    if (instanceAnim.z * uOpacity < .04) { gl_Position = vec4(2.,2.,2.,1.); return; }
  #endif
  #ifdef HEARTH
    vHearthUv = uv;
    vSurface = surface;
    #ifdef SCORPION
      float seed=.5;
      vBind=position;
    #else
      float seed = instancePoseMix.z;
    #endif
    // Select a persistent cut before sampling, also in the shadow pass.
    float columnId = fract(seed*2.7) < .46 ? vertexIndex.y : vertexIndex.x;
    // Subtle ochre, russet, sage and woad washes on natural fibers.
    float region = floor(instancePoseMix.w);
    #ifdef WORK_CREW
      float loaded = floor(region/512.);
      region -= loaded*512.;
      float trade = floor(region*.015625);
      region -= trade*64.;
      float workEra = floor(region*.125);
      region -= workEra*8.;
      float cut = floor(workPanel*.0625);
    #endif
    float badge = fract(instancePoseMix.w) * 32.;
    if (teamMask > 1.5) vHearthUv.x += badge * .0625;
    vec3 dye = region < .5 ? vec3(1.,.98,.91)
         : region < 1.5 ? vec3(1.24,.81,.76)
         : region < 2.5 ? vec3(1.24,1.08,.72)
         : region < 3.5 ? vec3(.71,1.06,1.20)
         : region < 4.5 ? vec3(.72,.74,.92)
         : vec3(.80,1.18,.92);
    dye *= uClothDyes[int(badge)];
  #else
    float columnId = vertexIndex;
  #endif
  #ifdef FAUNA
    vCoat = position;
    vTone = 1. + .135 * sin(39. * length(instanceMatrix[0].xyz));
  #endif
  vTeamMask = teamMask;
  vTeamColor = instanceTeamColor;
  vOpacity = instanceAnim.z;
  #include <color_vertex>
  #if defined(HEARTH) && defined(USE_COLOR)
    // Paint variation belongs to the figure, so interpolate the result
    // along its edges. Only weave, shadowing and glints need a pixel sample.
    float ash = fract(seed * 3.);
    vec3 dark = mix(vec3(.47,.46,.53), vec3(3.4,2.59,1.86), ash*ash);
    vec3 silver = mix(vec3(.68,.67,.66),vec3(1.13,1.10,1.12),smoothstep(.45,.91,ash));
    vec3 fibers = mix(dark,silver,smoothstep(.57,.91,surface.b));
    vColor.rgb *= mix(vec3(1.),fibers,min(1.,surface.b*2.));
    vColor.rgb *= 1. + surface.g * (seed-.5) * vec3(.64,.77,.94);
    vColor.rgb *= mix(vec3(1.),dye*(1.+(fract(seed*5.)-.5)*.44),surface.a);
    #ifdef WORK_CREW
      if (cut>=11.) {
        float cell=cut==11. ? trade : trade*loaded;
        float row=floor(cell/3.);
        vHearthUv+=vec2(cell-3.*row,row)*(72./1024.);
      } else if (workEra > .5 && cut > .5) {
        // Retain the garment's own shading and regional wash. Don't use
        // the skin or hair response on cotton, wool or a hard shell.
        float fold = .3+.1*(workPanel-16.*cut);
        vec3 pigment = uWorkPalette[int(workEra*10.+cut-11.)];
        vColor.rgb = pigment * fold * (.89+.22*seed);
        vSurface.gb = vec2(0.);
        if (cut < 4.) vColor.rgb *= mix(vec3(1.),dye,.47);
      }
    #endif
    // Sunlit indigo catches a little more sky on the green channel.
    vTeamColor = instanceTeamColor * instanceTeamColor * vec3(1.,1.34,.82);
    vSurface.a = smoothstep(.15,.83,teamMask);
  #endif
  vec3 transformed,n;
  #ifdef SCORPION
  if (regalia.x>.5) {
    mat3x4 pose=royalPose(instanceAnim.x+min(instanceAnim.y,instanceAnim.w));
    if (abs(instancePoseMix.y)>.001) {
      float weight=instancePoseMix.y;
      if(weight<0.)weight=-weight*smoothstep(.30,.68,(vec4(position,1.)*pose).y);
      pose=pose*(1.-weight)+royalPose(instancePoseMix.x)*weight;
    }
    transformed=vec4(position,1.)*pose;
    n=normalize(vec4(normal,0.)*pose)*.5+.5;
  } else {
  #endif
  #ifdef FILTER_POSE
  // In a one-row clip, neighbouring texels down the page are the
  // same joint sample on consecutive frames. Address the column centre
  // exactly and let the half-float and UNORM samplers do the interpolation.
  vec2 texel = vec2(columnId, instanceAnim.x + min(instanceAnim.y,instanceAnim.w)) + .5;
  vec2 now = texel / uVatSize;
  readPose(now,transformed,n);
  #else
  // Very large fallback meshes span multiple rows per frame. Their
  // adjacent lines belong to other vertices so keep explicit interpolation.
  float frame = instanceAnim.y;
  float row0 = instanceAnim.x + floor(frame);
  float row1 = instanceAnim.x + min(floor(frame) + 1.0, instanceAnim.w);
  float blend = fract(frame);
  float bandRow = floor(columnId / uVatSize.x);
  float column = columnId - bandRow * uVatSize.x;
  vec2 texel = vec2(column, bandRow) + 0.5;
  vec2 uv0 = (texel + vec2(0.0, row0 * uRowsPerFrame)) / uVatSize;
  vec2 uv1 = (texel + vec2(0.0, row1 * uRowsPerFrame)) / uVatSize;
  vec3 p0,p1,n0,n1;
  readPose(uv0,p0,n0);
  readPose(uv1,p1,n1);
  transformed = mix(p0, p1, blend);
  n = mix(n0, n1, blend);
  #endif
  #if defined(HEARTH) || defined(FAUNA)
    if (abs(instancePoseMix.y) > .001) {
      // Start from the exact fractional pose that was on screen. Rounding
      // it to a keyframe makes a hoof or a bucket jump on the first frame.
      float previous = instancePoseMix.x;
      #ifdef FILTER_POSE
      vec2 oldUv = vec2(texel.x, previous + .5) / uVatSize;
      vec3 oldPos,oldN;
      readPose(oldUv,oldPos,oldN);
      #else
      vec2 oldUv = (texel + vec2(0., floor(previous) * uRowsPerFrame)) / uVatSize;
      vec3 oldPos,oldN;
      readPose(oldUv,oldPos,oldN);
      if (fract(previous) > .001) {
        oldUv.y += uRowsPerFrame / uVatSize.y;
        vec3 nextPos,nextN;
        readPose(oldUv,nextPos,nextN);
        oldPos = mix(oldPos,nextPos,fract(previous));
        oldN = mix(oldN,nextN,fract(previous));
      }
      #endif
      // Negative weights borrow just the upper-body guard pose. Fade
      // across the waist so the lower body still follows measured travel.
      float w = instancePoseMix.y;
      #ifdef HEARTH
        if (w < 0.) w = -w * smoothstep(.30, .68, transformed.y);
      #endif
      transformed = mix(transformed, oldPos, w);
      n = mix(n, oldN, w);
    }
  #endif
  #ifdef SCORPION
  }
  // Only the loose hem and the pendant receive lag. All poses retain
  // their exact original time, motion and confirmed contact.
  float flex=(regalia.w-128.)/127.;
  if(abs(flex)>.001) {
    float turn=floor(instancePoseMix.z)/64.;
    float hem=(fract(instancePoseMix.z)-.5)*2.5;
    float lift=max(0.,hem);
    float wave=(sin(uClothTime*3.9+position.x*5.)-sin(position.x*5.))*min(1.,1.+hem);
    float loose=max(flex,0.);
    transformed.x+=flex*(turn*.23+wave*(.019+.03*lift));
    transformed.y+=loose*(.106*lift+abs(turn)*.064+.014*wave);
    transformed.z-=loose*(.167*lift+.053*abs(turn)+.019*wave);
  }
  #endif
  #ifdef WORK_CREW
    // Roll the edge out along the moving cap, keeping the crown fitted
    // to both head profiles. Small extra clearance around the sleeves.
    if (cut==12.) {
      transformed += .144 * loaded * (n*2.-1.);
    } else if (workEra > .5) {
      float seam = cut==1. ? .009 : cut==5. ? .016 : cut==6. ? (workEra<1.5 ? .021 : .039) : 0.;
      transformed += seam * (n*2.-1.);
    }
  #endif
  vec4 worldPos = vec4(transformed, 1.0);
  vec3 worldN = n * 2.0 - 1.0;
  #ifdef USE_INSTANCING
    worldPos = instanceMatrix * worldPos;
    worldN = mat3(instanceMatrix) * worldN;
  #endif
  worldPos = modelMatrix * worldPos;
  vec4 mvPosition = viewMatrix * worldPos;
  gl_Position = projectionMatrix * mvPosition;
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * worldN);
  #ifdef HEARTH_LIGHTS
    vHeat=0.;
    for(int i=0;i<HEARTH_LIGHTS;++i) {
      if(i>=uLitPits) break;
      vec3 lamp=uPits[i]-worldPos.xyz;
      float d=dot(lamp,lamp);
      if(d<5.76) {
        float edge=1.-d/5.76;
        float incidence=max(dot(vWorldNormal,lamp)*inversesqrt(.01+d),0.);
        vHeat+=uPulse*edge*edge*(.09+.91*incidence)/(.73+.47*d);
      }
    }
  #endif
  #ifdef DAYLIGHT
    vec3 transformedNormal = mat3(viewMatrix) * vWorldNormal;
    vec4 worldPosition = worldPos;
    #include <shadowmap_vertex>
  #endif
}
`;

const FRAG = /* glsl */ `
#include <common>
#include <color_pars_fragment>
#ifdef DAYLIGHT
  uniform bool receiveShadow;
  #include <packing>
  #ifdef HEARTH
    ${sunFilter}
  #else
    #include <shadowmap_pars_fragment>
  #endif
  #include <shadowmask_pars_fragment>
#endif
#ifdef HEARTH_LIGHTS
  varying float vHeat;
#endif
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
#ifdef HEARTH
  varying vec2 vHearthUv;
  varying vec4 vSurface;
  uniform sampler2D uHearthAtlas;
#endif
uniform float uOpacity;
uniform float uShadowLift;
#ifdef SCORPION
  varying vec3 vBind;
#endif
uniform float uRimPower;
uniform float uOutlineWidth;
#ifdef FAUNA
  varying vec3 vCoat;
  varying float vTone;
#endif
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vTeamColor;
varying float vTeamMask;
varying float vOpacity;
void main() {
  vec3 N = normalize(vWorldNormal);
  // The playing camera is orthographic. All view rays are parallel,
  // including those hitting an axe at the very edge of a wide view.
  vec3 V = vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
  float visibility = 1.;
  #ifdef DAYLIGHT
    visibility = getShadowMask();
  #endif
  float incidence = dot(N, uSunDir);
  float ndotl = max(incidence, 0.);
  vec3 albedo = vec3(1.0);
  #ifdef USE_COLOR
    albedo = vColor.rgb;
  #endif
  #ifdef HEARTH
    vec3 dyed = texture2D(uHearthAtlas, vHearthUv, -.22).rgb * albedo;
    #ifdef SCORPION
      // The untextured skin, hands and gilt ornaments share the white
      // 8px swatch. Its UV derivatives are both zero. Some WebKit drivers
      // return black there with anisotropic filtering on. Keep filtering
      // the fabric, but use the baked colour directly for the swatch.
      if (distance(vHearthUv, vec2(1017.,929.)/1024.) < .003) dyed=albedo;
    #endif
    float strap = vSurface.a;
    float skin = vSurface.g, hair = min(1., vSurface.b*2.);
    vec3 base = dyed;
    #ifdef RAM
      // Weather the hide and oak without staining the crew or crest.
      float frame=step(.99,vSurface.r)*step(-1.5,vTeamMask)*(1.-strap);
      vec3 oak=mix(base,vec3(dot(base,vec3(.28,.54,.18))),.26);
      base=mix(base,oak*vec3(.589,.579,.528),frame);
    #endif
    // Lift the value of indigo and madder where a sash catches sunlight.
    // Retain creases and wear in the cloth when it is overdyed.
    float tint = min(.355, .070 + dot(dyed, vec3(.319,.36,.205)));
    vec3 bandDye = vTeamColor * tint;
    base = mix(base, bandDye + vec3(.002,.002,.006), strap);
    if (vTeamMask > 1.5) {
      base = mix(bandDye * .51, vec3(.82,.46,.16), smoothstep(.035,.80,dyed.r));
    }
    float up = clamp(N.y * .5 + .5, 0., 1.);
    float sun = ndotl * visibility;
    float facing = min(1.,abs(dot(N,V)));
    float edge = 1. - facing;
    edge = edge*edge*edge;
    vec3 sky = mix(vec3(.17,.124,.115), vec3(.71,.786,.919), up);
    vec3 lit = max(base, vec3(0.)) * (sky + vec3(2.04,1.643,1.35) * sun);
    #ifdef SCORPION
    // Broad reflected sky above a thin warm horizon. The turned
    // copperwork reflects that horizon even in indirect light.
    float copper=smoothstep(1.43,1.97,-vTeamMask);
    float glint=max(.0,dot(N,normalize(V+uSunDir)));
    float soft=pow(glint,12.);
    float polish=soft*soft*soft*soft;
    float key=visibility*max(.0,(incidence+.11)/1.11);
    float fresnel=1.-facing;
    float height=reflect(-V,N).y;
    float rim=smoothstep(.02,.07,height)*(1.-smoothstep(.07,.19,height));
    vec3 air=mix(vec3(.125,.087,.074),vec3(.54,.583,.66),up);
    vec3 alloy=mix(vec3(.139,.094,.078),vec3(.84,.737,.576),smoothstep(.13,.8,height));
    alloy+=vec3(.90,.606,.326)*rim;
    // Narrow creases are baked separately from the changeable key.
    // Keep the warm bounce in skin and the matte relief in woven flax.
    base=mix(base,vec3(dot(base,vec3(.30,.58,.12))),.094+.022*skin);
    lit=base*(air+vec3(1.63,1.336,1.092)*key);
    lit*=mix(vec3(1.),vec3(.738,.628,.53),skin);
    lit=mix(lit,base*(alloy+vec3(.62,.44,.32)*key),copper);
    lit+=vec3(1.,.85,.74)*(.014+.108*skin)*soft*visibility;
    lit+=vec3(1.,.704,.426)*(1.14*polish+.198*soft+.121*rim)*copper*visibility;
    lit+=base*vec3(1.,.46,.22)*.093*skin*fresnel;
    lit+=mix(vec3(.046,.064,.103),vec3(.48,.31,.16),key)*edge*(.16+up*.46+.44*copper);
    // A weak, broad sky reflection helps read the face from any angle.
    vec3 right=vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x);
    vec3 bounce=normalize(V+.47*right+vec3(0.,.24,0.));
    float plane=max(0.,dot(bounce,N));
    float face=plane*plane;
    float reflected=pow(plane,19.);
    lit+=base*(.066+.294*face+skin*(.022+.401*face))*vec3(1.,.99,.95);
    lit+=vec3(.81,.87,1.)*(.011+.04*skin)*reflected;
    lit+=vec3(.86,.71,.54)*(.209*reflected+.33*reflected*reflected*reflected)*copper;
    float high=max(0.,dot(N,normalize(V+vec3(.0,.74,.0)-.25*right)));
    lit+=vec3(.98,.80,.57)*pow(high,34.)*(.523*copper+.096*skin)*(.4+.6*visibility);
    // Small locked-in fibres disappear naturally under minification.
    vec3 grain=vBind*vec3(203.,225.,219.);
    float sampled=1.-smoothstep(.85,3.4,length(fwidth(grain)));
    vec3 cell=fract(floor(grain)*vec3(.1031,.11369,.13787));
    cell+=dot(cell,cell.yzx+19.19);
    float fleck=fract((cell.x+cell.y)*cell.z)-.5;
    lit*=1.+fleck*sampled*(.157+.056*hair-.077*copper-.081*skin);
    lit*=mix(.267,1.,vSurface.r)*mix(.84,1.,smoothstep(.03,.52,vWorldPos.y));
    lit*=mix(vec3(.922,.937,.99),vec3(1.),visibility);
    #else
    // Grazing light describes the shoulder and weapon on the sunward
    // side. Keep a weaker blue reflection on the silhouette in shade.
    float edgeSun = visibility * smoothstep(-.19,.54,incidence);
    lit *= .44 + .56*smoothstep(.011,.49,facing);
    lit += mix(vec3(.033,.045,.067),vec3(.69,.467,.241),edgeSun) * edge * up;
    vec3 H = normalize(V+uSunDir);
    float gloss = max(0.,dot(N,H));
    gloss *= gloss;
    gloss *= gloss;
    gloss *= gloss;
    float sheen = gloss*gloss * visibility;
    float flint = smoothstep(1.3,1.95,-vTeamMask);
    lit += vec3(1.,.83,.63) * sheen * (.012 + .049*skin + .032*hair + .467*flint);
    lit += vec3(.72,.77,.82)*flint*edgeSun*(.093+.61*edge);
    // Warm transmission through thin exposed skin along the lit edge.
    float wrap=max(.0,(.48+incidence)*.68);
    lit+=vec3(.12,.046,.025)*skin*visibility*wrap*(.072+edge+up*.108);
    // Reflected daylight keeps the clan dye distinct inside tree and
    // wall shadows. Preserve the shaded folds and coloured warps.
    lit += bandDye*strap*(.19+.48*(1.-sun))*up;
    // Broad reflected light in the eye sockets and on the forearm,
    // faded at grazing angles. Give the turned locks a diffuse sheen.
    lit+=base*((.316*skin+.153*hair)*facing+.14*hair*up);
    lit *= mix(vec3(.842,.897,.995),vec3(1.),visibility);
    lit *= mix(.48,1.,vSurface.r) * mix(.54,1.,smoothstep(.06,.68,vWorldPos.y));
    #endif
    #ifdef HEARTH_LIGHTS
      lit+=vHeat*vec3(1.,.316,.042)*(.156+base*2.74);
    #endif
    lit /= 1. + .57 * max(lit.r - .59, 0.);
    float alpha = uOpacity * vOpacity;
    #ifdef SCORPION
      gl_FragColor = vec4(lit + uShadowLift * (.437+.195*hair), alpha);
    #else
      gl_FragColor = vec4(lit + uShadowLift * .548, alpha);
    #endif
    #include <colorspace_fragment>
  #elif defined(FAUNA)
    // Keep fine coat markings attached to the skin during animation.
    // Fade their contrast as they shrink below one pixel.
    vec3 fiber = vCoat * vec3(28., 53., 32.);
    float detail = 1. - smoothstep(.58, 1.48, length(fwidth(fiber)));
    vec3 p = fract(floor(fiber) * vec3(.1031,.11369,.13787));
    p += dot(p,p.yzx+19.19);
    // Vary the length and fade the ends of small guard hairs, rather than
    // drawing the hard rectangular boundary of a noise cell.
    float fleck = fract((p.x+p.y)*p.z) - .5;
    vec3 vein = fract(fiber) - .5;
    fleck *= 1. - smoothstep(.08,.38,dot(vein,vein));
    float up = clamp(N.y * .5 + .5, 0., 1.);
    float sun = ndotl * visibility;
    float edge = max(0.,1.0 - abs(dot(N,V)));
    edge *= edge*edge;
    vec3 sky = mix(vec3(.23,.19,.14), vec3(.63,.70,.86), up);
    vec3 lit = max(albedo, vec3(0.)) * (sky + vec3(1.34,1.13,.89) * sun) * (vTone + (.56 * fleck) * detail);
    lit += vec3(1.,.79,.52) * (.012+.128*up*sun) * edge;
    lit *= mix(vec3(.72,.79,.93),vec3(1.),visibility);
    lit *= mix(.52,1.,smoothstep(.06,.58,vWorldPos.y));
    #ifdef FLEECE
      // Two scales of wool. Both are anchored to the animal before it moves.
      // Let the darker face, eyes and hooves keep their smooth material.
      float wool=smoothstep(.15,.43,albedo.r)*(1.-smoothstep(.46,.61,vCoat.x));
      vec3 warp=vCoat*vec3(47.,53.,61.);
      float tuft=sin(warp.x+sin(warp.z))*cos(warp.y+sin(warp.x))*sin(warp.z+cos(warp.y));
      float woolAA=1.-smoothstep(1.1,4.0,length(fwidth(warp)));
      float rolloff=mix(.77,1.02,smoothstep(.29,.75,vCoat.y));
      lit*=mix(1.,rolloff*(.92+tuft*.43*woolAA),wool);
      lit+=vec3(.98,.78,.51)*edge*wool*.052;
    #endif
    // Keep black stockings legible in shade and avoid white clipping on fleece.
    lit = mix(lit, vec3(dot(lit, vec3(.21,.72,.07))), .10) + vec3(.006,.004,.003);
    lit /= 1. + max(lit.r - .48, 0.) * .62;
    gl_FragColor = vec4(lit + uShadowLift, uOpacity * vOpacity);
    #include <colorspace_fragment>
  #else
  vec3 lit = pow(albedo,vec3(1.28)) * (.49*uAmbient + uSunColor * (ndotl*.79+.12));
  float rim = pow(1.0 - max(dot(N, V), 0.0), uRimPower);
  float outline = 1.0 - smoothstep(0.0, uOutlineWidth, max(dot(N, V), 0.0));
  vec3 team = mix(lit, vTeamColor, clamp(vTeamMask, 0.0, 1.0));
  vec3 rgb = mix(team, vec3(0.04, 0.03, 0.03), outline * 0.92);
  rgb += vTeamColor * rim * 0.09;
  float alpha = uOpacity * vOpacity;
  if (alpha < 0.04) discard;
  gl_FragColor = vec4(rgb, alpha);
  #endif
}
`;

export function createAge1VatMaterial(vat: THREE.DataTexture, vatNrm: THREE.DataTexture, width: number, height: number, stealth: boolean, atlas?: THREE.Texture, layers = 1, fauna = false, graded = false): THREE.ShaderMaterial {
  const daylight = graded && (!!atlas || fauna);
  // RGBA16F, RG8 and RGBA8 are filterable in core WebGL 2. Leave a multi-row
  // frame on nearest sampling, including on the fallback wildlife rigs.
  const filtered = layers === 1 && vat.type === THREE.HalfFloatType && vatNrm.type === THREE.UnsignedByteType;
  if (filtered) {
    vat.minFilter = vat.magFilter = THREE.LinearFilter;
    vatNrm.minFilter = vatNrm.magFilter = THREE.LinearFilter;
  }
  const material = new THREE.ShaderMaterial({
    defines: {
      ...(filtered ? { FILTER_POSE: 1 } : {}),
      ...(vatNrm.format===THREE.RGFormat ? { PACKED_NORMAL: 1 } : {}),
      ...(atlas ? { HEARTH: 1 } : fauna ? { FAUNA: 1 } : {}),
      ...(daylight ? {DAYLIGHT: 1} : {}),
    },
    uniforms: {
      ...(daylight ? THREE.UniformsUtils.clone(THREE.UniformsLib.lights) : {}),
      uHearthAtlas: { value: atlas ?? null },
      uClothDyes: { value: clothDyes },
      uSunDir: { value: hearthSun() },
      uSunColor: { value: new THREE.Color(1.05, 1.0, 0.9) },
      uAmbient: { value: new THREE.Color(0.66, 0.62, 0.52) },
      // Match the linear ground and architecture in the graded target.
      uShadowLift: { value: graded ? .037 : 0 },
      uOpacity: { value: stealth ? STEALTH_ALPHA : 1 },
      uRimPower: { value: 2.4 },
      uOutlineWidth: { value: 0.22 },
      uVat: { value: vat },
      uVatNrm: { value: vatNrm },
      uVatSize: { value: new THREE.Vector2(width, height) },
      uRowsPerFrame: { value: layers },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    lights: daylight,
    fog: false,
    vertexColors: true,
    transparent: true,
    depthWrite: !stealth,
  });
  material.toneMapped = false;
  return material;
}

export function createAge1ImpostorMaterial(stealth: boolean, fauna = false, graded = false): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    defines: fauna ? { FAUNA: 1 } : {},
    uniforms: {
      uSunDir: { value: hearthSun() },
      uSunColor: { value: new THREE.Color(1.05, 1.0, 0.9) },
      uAmbient: { value: new THREE.Color(0.66, 0.62, 0.52) },
      // Match the linear ground and architecture in the graded target.
      uShadowLift: { value: graded ? .037 : 0 },
      uOpacity: { value: stealth ? STEALTH_ALPHA : 1 },
      uRimPower: { value: 2.4 },
      uOutlineWidth: { value: 0.22 },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <color_pars_vertex>
      attribute float teamMask;
      attribute vec3 instanceTeamColor;
      attribute vec4 instanceAnim;
      #ifdef FAUNA
        varying vec3 vCoat;
        varying float vTone;
      #endif
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vTeamColor;
      varying float vTeamMask;
      varying float vOpacity;
      void main() {
        #ifdef FAUNA
          vCoat = position;
          vTone = 1. + .135 * sin(39. * length(instanceMatrix[0].xyz));
        #endif
        vTeamMask = teamMask;
        vTeamColor = instanceTeamColor;
        vOpacity = instanceAnim.z;
        #include <color_vertex>
        #include <beginnormal_vertex>
        #include <begin_vertex>
        #include <project_vertex>
        vec4 worldPos = vec4(transformed, 1.0);
        vec3 worldN = objectNormal;
        #ifdef USE_INSTANCING
          worldPos = instanceMatrix * worldPos;
          worldN = mat3(instanceMatrix) * worldN;
        #endif
        worldPos = modelMatrix * worldPos;
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * worldN);
      }
    `,
    fragmentShader: FRAG,
    lights: false,
    fog: false,
    vertexColors: true,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: !stealth,
  });
  material.toneMapped = false;
  return material;
}

/** Reuse the same vertex texture, fractional animation frame and pose
 * blend as the visible instance. Unused colours and normals drop out
 * when linking the depth-only program. No new animation data or atlas. */
export function posedShadow(source: THREE.ShaderMaterial): THREE.ShaderMaterial {
  const { uVat, uVatSize, uRowsPerFrame } = source.uniforms;
  const shadow = new THREE.ShaderMaterial({
    defines: {
      CAST_SHADOW: 1,
      ...(source.defines.SCORPION ? { SCORPION: 1 } : {}),
      ...(source.defines.HEARTH ? { HEARTH: 1 } : { FAUNA: 1 }),
      ...(source.defines.PACKED_NORMAL ? { PACKED_NORMAL: 1 } : {}),
      ...(source.defines.FILTER_POSE ? { FILTER_POSE: 1 } : {}),
    },
    uniforms: { ...(source.defines.SCORPION ? {uCourt: source.uniforms.uCourt!,uClothTime:source.uniforms.uClothTime!} : {}), uVat: uVat!, uVatSize: uVatSize!, uRowsPerFrame: uRowsPerFrame! },
    vertexShader: VERT,
    fragmentShader: `
      void main(){
        gl_FragColor = vec4(0.);
      }`,
    colorWrite: false,
    toneMapped: false,
  });
  shadow.name = "Hearth pose shadow";
  return shadow;
}
