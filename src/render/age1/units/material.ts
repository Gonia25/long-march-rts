/**
 * Instanced VAT shader: samples baked clip frames, keeps GraphicRimOutline
 * lighting, team-color bands, and per-instance opacity for corpse fade.
 */

import * as THREE from "three";
import { STEALTH_ALPHA } from "../../teamColors";
import { hearthSun } from "../../lighting/lightingRig";
import { clothDyes } from "./costume";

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
attribute float teamMask;
attribute float vertexIndex;
attribute vec3 instanceTeamColor;
attribute vec4 instanceAnim;
uniform sampler2D uVat;
uniform sampler2D uVatNrm;
uniform vec2 uVatSize;
uniform float uRowsPerFrame;
#ifdef HEARTH
  attribute vec4 instancePoseMix;
  attribute vec4 surface;
  uniform vec3 uClothDyes[16];
#elif defined(FAUNA)
  attribute vec2 instancePoseMix;
#endif
#ifdef HEARTH
  varying vec2 vHearthUv;
  varying vec4 vSurface;
  varying vec3 vDye;
  varying float vSeed;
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
  #ifdef HEARTH
    vHearthUv = uv;
    vSurface = surface;
    vSeed = instancePoseMix.z;
    // Subtle ochre, russet, sage and woad washes on natural fibers.
    float region = floor(instancePoseMix.w);
    float badge = fract(instancePoseMix.w) * 32.;
    if (teamMask > 1.5) vHearthUv.x += badge * .0625;
    vDye = region < .5 ? vec3(1.,.98,.91)
         : region < 1.5 ? vec3(1.24,.81,.76)
         : region < 2.5 ? vec3(1.24,1.08,.72)
         : region < 3.5 ? vec3(.71,1.06,1.20)
         : region < 4.5 ? vec3(.72,.74,.92)
         : vec3(.80,1.18,.92);
    vDye *= uClothDyes[int(badge)];
  #endif
  #ifdef FAUNA
    vCoat = position;
    vTone = 1. + .135 * sin(39. * length(instanceMatrix[0].xyz));
  #endif
  vTeamMask = teamMask;
  vTeamColor = instanceTeamColor;
  vOpacity = instanceAnim.z;
  #include <color_vertex>
  #ifdef FILTER_POSE
  // In a one-row clip, neighbouring texels down the page are the
  // same joint sample on consecutive frames. Address the column centre
  // exactly and let the half-float and UNORM samplers do the interpolation.
  vec2 texel = vec2(vertexIndex, instanceAnim.x + min(instanceAnim.y,instanceAnim.w)) + .5;
  vec2 now = texel / uVatSize;
  vec3 transformed = texture2D(uVat, now).xyz;
  vec3 n = texture2D(uVatNrm, now).xyz;
  #else
  // Very large fallback meshes span multiple rows per frame. Their
  // adjacent lines belong to other vertices so keep explicit interpolation.
  float frame = instanceAnim.y;
  float row0 = instanceAnim.x + floor(frame);
  float row1 = instanceAnim.x + min(floor(frame) + 1.0, instanceAnim.w);
  float blend = fract(frame);
  float bandRow = floor(vertexIndex / uVatSize.x);
  float column = vertexIndex - bandRow * uVatSize.x;
  vec2 texel = vec2(column, bandRow) + 0.5;
  vec2 uv0 = (texel + vec2(0.0, row0 * uRowsPerFrame)) / uVatSize;
  vec2 uv1 = (texel + vec2(0.0, row1 * uRowsPerFrame)) / uVatSize;
  vec3 p0 = texture2D(uVat, uv0).xyz;
  vec3 p1 = texture2D(uVat, uv1).xyz;
  vec3 n0 = texture2D(uVatNrm, uv0).xyz;
  vec3 n1 = texture2D(uVatNrm, uv1).xyz;
  vec3 transformed = mix(p0, p1, blend);
  vec3 n = mix(n0, n1, blend);
  #endif
  #if defined(HEARTH) || defined(FAUNA)
    if (abs(instancePoseMix.y) > .001) {
      // Start from the exact fractional pose that was on screen. Rounding
      // it to a keyframe makes a hoof or a bucket jump on the first frame.
      float previous = instancePoseMix.x;
      #ifdef FILTER_POSE
      vec2 oldUv = vec2(texel.x, previous + .5) / uVatSize;
      vec3 oldPos = texture2D(uVat, oldUv).xyz;
      vec3 oldN = texture2D(uVatNrm, oldUv).xyz;
      #else
      vec2 oldUv = (texel + vec2(0., floor(previous) * uRowsPerFrame)) / uVatSize;
      vec3 oldPos = texture2D(uVat, oldUv).xyz;
      vec3 oldN = texture2D(uVatNrm, oldUv).xyz;
      if (fract(previous) > .001) {
        oldUv.y += uRowsPerFrame / uVatSize.y;
        oldPos = mix(oldPos, texture2D(uVat, oldUv).xyz, fract(previous));
        oldN = mix(oldN, texture2D(uVatNrm, oldUv).xyz, fract(previous));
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
  #include <shadowmap_pars_fragment>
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
  varying vec3 vDye;
  varying float vSeed;
  uniform sampler2D uHearthAtlas;
#endif
uniform float uOpacity;
uniform float uShadowLift;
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
    float strap = max(smoothstep(.15,.83, vTeamMask), step(-.5,vTeamMask)*smoothstep(.024,.116, dyed.b - max(dyed.r,dyed.g)));
    float skin = vSurface.g, hair = min(1., vSurface.b*2.), cloth = vSurface.a;
    vec3 base = dyed * mix(vec3(1.), vDye, cloth);
    #ifdef RAM
      // Weather the hide and oak without staining the crew or crest.
      float frame=step(.99,vSurface.r)*step(-1.5,vTeamMask)*(1.-strap);
      vec3 oak=mix(base,vec3(dot(base,vec3(.28,.54,.18))),.26);
      base=mix(base,oak*vec3(.589,.579,.528),frame);
    #endif
    float tone = vSeed - .5;
    base *= 1. + skin * tone * vec3(.64,.77,.94);
    // Independent of skin and allegiance. Retain the painted highlights
    // on silver hair as the shade moves from chestnut to silver.
    float ash = fract(vSeed * 3.);
    vec3 dark = mix(vec3(.39,.45,.58),vec3(3.31,2.68,1.98),ash*ash);
    vec3 silver = mix(vec3(.079,.042,.026),vec3(.98,.95,.93),smoothstep(.45,.91,ash));
    base *= mix(vec3(1.), mix(dark,silver,smoothstep(.57,.91,vSurface.b)), hair);
    base *= 1. + cloth * (fract(vSeed * 5.) - .5) * .44;

    // Lift the value of indigo and madder where a sash catches sunlight.
    // Retain creases and wear in the cloth when it is overdyed.
    float tint = min(.52, .281 + dot(dyed, vec3(.151,.16,.342)));
    vec3 bandDye = vTeamColor * vTeamColor * tint;
    base = mix(base, bandDye + vec3(.002,.002,.006), strap);
    if (vTeamMask > 1.5) {
      base = mix(bandDye * .51, vec3(.82,.46,.16), smoothstep(.035,.80,dyed.r));
    }
    float up = clamp(N.y * .5 + .5, 0., 1.);
    float sun = ndotl * visibility;
    float facing = min(1.,abs(dot(N,V)));
    float edge = 1. - facing;
    edge = edge*edge*edge;
    vec3 sky = mix(vec3(.305,.258,.239), vec3(.92,1.012,1.126), up);
    vec3 lit = max(base, vec3(0.)) * (sky + vec3(1.982,1.65,1.27) * sun);
    // Grazing light describes the shoulder and weapon on the sunward
    // side. Keep a weaker blue reflection on the silhouette in shade.
    float edgeSun = visibility * smoothstep(-.19,.54,incidence);
    lit *= .49 + .51*smoothstep(.01,.37,facing);
    lit += mix(vec3(.044,.062,.102),vec3(.72,.537,.26),edgeSun) * edge * up;
    vec3 H = normalize(V+uSunDir);
    float gloss = max(0.,dot(N,H));
    gloss *= gloss;
    gloss *= gloss;
    gloss *= gloss;
    float sheen = gloss*gloss * visibility;
    float flint = smoothstep(1.3,1.95,-vTeamMask);
    lit += vec3(1.,.83,.63) * sheen * (.06 + .102*skin + .049*hair + .51*flint);
    lit += vec3(.72,.77,.82)*flint*edgeSun*(.093+.61*edge);
    // Warm transmission through thin exposed skin along the lit edge.
    float wrap=max(.0,(.48+incidence)*.68);
    lit+=vec3(.155,.066,.041)*skin*visibility*wrap*(.28+edge+up*.46);
    // Reflected daylight keeps the clan dye distinct inside tree and
    // wall shadows. Preserve the shaded folds and coloured warps.
    lit += bandDye*strap*(.13+.37*(1.-sun))*up;
    lit *= mix(vec3(.842,.897,.995),vec3(1.),visibility);
    lit *= mix(.48,1.,vSurface.r) * mix(.54,1.,smoothstep(.06,.68,vWorldPos.y));
    #ifdef HEARTH_LIGHTS
      lit+=vHeat*vec3(1.,.316,.042)*(.156+base*2.74);
    #endif
    lit /= 1. + .57 * max(lit.r - .59, 0.);
    float alpha = uOpacity * vOpacity;
    if (alpha < .04) discard;
    gl_FragColor = vec4(lit + uShadowLift, alpha);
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
  // RGBA16F and RGBA8 are filterable in core WebGL 2. Leave a multi-row
  // frame on nearest sampling, including on the fallback wildlife rigs.
  const filtered = layers === 1 && vat.type === THREE.HalfFloatType && vatNrm.type === THREE.UnsignedByteType;
  if (filtered) {
    vat.minFilter = vat.magFilter = THREE.LinearFilter;
    vatNrm.minFilter = vatNrm.magFilter = THREE.LinearFilter;
  }
  const material = new THREE.ShaderMaterial({
    defines: {
      ...(filtered ? { FILTER_POSE: 1 } : {}),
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
      ...(source.defines.HEARTH ? { HEARTH: 1 } : { FAUNA: 1 }),
      ...(source.defines.FILTER_POSE ? { FILTER_POSE: 1 } : {}),
    },
    uniforms: { uVat: uVat!, uVatSize: uVatSize!, uRowsPerFrame: uRowsPerFrame! },
    vertexShader: VERT,
    fragmentShader: `
      varying float vOpacity;
      void main(){
        if(vOpacity < .42) discard;
        gl_FragColor = vec4(0.);
      }`,
    colorWrite: false,
    toneMapped: false,
  });
  shadow.name = "Hearth pose shadow";
  return shadow;
}
