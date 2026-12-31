/**
 * A stationary, rotated grid for large shadow receivers. One comparison
 * already samples four neighbouring depths on WebGL2. Three comparisons
 * avoid a per-pixel random rotation and moving grain along the sunny bank.
 * Leave the original filter on the intricate silhouettes of the actors.
 */
export const sunFilter = /* glsl */ `
#include <shadowmap_pars_fragment>
#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF) && NUM_DIR_LIGHT_SHADOWS > 0
float groundShadow(highp sampler2DShadow depths, vec2 size, float intensity,
                   float bias, float radius, vec4 coord) {
  vec3 p = coord.xyz / coord.w;
  if (min(p.x,p.y)<0. || max(max(p.x,p.y),p.z)>1.) return 1.;
  #ifdef USE_REVERSED_DEPTH_BUFFER
    p.z -= bias;
  #else
    p.z += bias;
  #endif
  vec2 d = min(1.31, radius*.64)/size;
  float sum = texture(depths, vec3(p.xy + vec2(.866,.5)*d, p.z))
            + texture(depths, vec3(p.xy + vec2(-.866,.5)*d, p.z))
            + texture(depths, vec3(p.xy - vec2(0.,d.y), p.z));
  return mix(1., sum*(1./3.), intensity);
}
#define getShadow groundShadow
#endif
`;
