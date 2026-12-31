/** Lift the rendered origin clear of the terrain. Shared with picking. */
export const MARCH_LIFT=.068;

/**
 * Geometry carries three signed bytes per vertex. Walking parts encode
 * fore/aft travel, clearance and strike throw. Negative clearance is a slow
 * swell. Rigid parts store an offset from their own hub, e.g. a tandem rotor.
 * The clock and instance state come from the displayed snapshot, never the sim.
 */
export const MARCH_VERTEX = /* glsl */ `
{
  bool moving = instanceMarch.y >= 0.;
  float phase = moving ? instanceMarch.y : -1.-instanceMarch.y;
  float stride = instanceMarch.x;
  float rise = moving ? stride * stride : .25 * stride;
  float action = instanceMarch.z;
  vec2 travel = marchMotion.xy * (1.0/64.0);
  if (marchMotion.z > 100.) {
    transformed.y += .0625 * sin(uMarchTime * 2.1 + phase);
    float rotor = uMarchTime * 23.0 + phase;
    float c = cos(rotor), s = sin(rotor);
    vec2 sweep = mat2(c,s,-s,c) * travel - travel;
    if (marchMotion.z > 120.) transformed.xy += sweep;
    else transformed.xz += sweep;
  } else if (abs(marchMotion.z) > 80.) {
    // Turn about the wrist (positive) or pivot (negative). Approximate
    // the short arc with the first terms of sin/cos at bounded |a| < 1.
    bool wrist = marchMotion.z > 0.;
    float a = action * (wrist ? .73 : marchMotion.z < -100. ? -.89 : .83);
    float s = a*(1.-a*a/6.);
    float d = a*a*(a*a/24.-.5);
    transformed.yz += mat2(d,s,-s,d) * travel;
    if (wrist) transformed.yz += vec2(.047*rise,.21*action);
  } else {
    if (travel.y < 0.) {
      transformed.y -= travel.y * sin(uMarchTime * 2.1 + phase);
    } else if (travel.x != 0.) {
      if (moving) {
        transformed.z += travel.x * stride;
        transformed.y += travel.y * max(0., sign(travel.x)*cos(uMarchTime*9.4+phase));
      }
    } else {
      transformed.y += travel.y * rise;
    }
    // Only arm, equipment and torso lean in. A negative throw drives the
    // recoil of a carriage or receiver instead.
    transformed.z += action * marchMotion.z * (1.0/256.0);
  }
}
`;
