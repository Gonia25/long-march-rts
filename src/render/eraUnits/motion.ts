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
  float gesture = instanceMarch.z;
  float action = max(0., gesture);
  vec2 travel = marchMotion.xy * (1.0/64.0);
  if (marchMotion.z > 100.) {
    transformed.y += .0625 * sin(uMarchTime * 2.1 + phase);
    transformed.z -= .06*action;
    float rotor = uMarchTime * 23.0 + phase;
    float c = cos(rotor), s = sin(rotor);
    vec2 sweep = mat2(c,s,-s,c) * travel - travel;
    if (marchMotion.z > 120.) transformed.xy += sweep;
    else transformed.xz += sweep;
  } else if (marchMotion.z >= 84. && marchMotion.z <= 90.) {
    // All vertices of the arm AND held object use the same local shoulder
    // transform. A brief raised guard can precede a proven repeat strike;
    // no animation changes the native origin or timing.
    float tag = marchMotion.z;
    float angle = tag < 84.5 ? gesture*.97 : tag < 85.5 ? gesture*.46 :
                  tag < 86.5 ? action*-.34 : tag < 87.5 || tag > 89.5 ? action*-.54 :
                  tag < 88.5 ? action*.19 : action*.23;
    float s=sin(angle), c=cos(angle);
    mat2 turn=mat2(c,s,-s,c);
    transformed.yz += turn*travel-travel;
    posedNormal.yz=turn*posedNormal.yz;
    if(tag==84.){
      // A sword/axe arcs across the front, not just down beside the shield.
      // The YZ offset preserves the same shoulder socket; the XZ sweep is
      // referenced to the right shoulder and remains shared by grip/arm.
      float yaw=-.84*gesture;
      float sy=sin(yaw),cy=cos(yaw);
      mat2 sweep=mat2(cy,sy,-sy,cy);
      vec2 lateral=vec2(position.x+.234,(turn*travel).y);
      transformed.xz += sweep*lateral-lateral;
      posedNormal.xz=sweep*posedNormal.xz;
    }
    float joint = min(1., length(travel)*3.1);
    float forward = tag==85. ? .34*action : tag==88. ? -.16*action :
                    tag==89. ? -.18*action : tag==87. || tag==90. ? .12*action : 0.;
    transformed.z += forward*joint;
    // Bind to the same breathing torso rather than sliding out of the grip.
    transformed.y += tag==90. ? .0625*sin(uMarchTime*2.1+phase) : .047*rise;
    transformed.z += tag==90. ? -.06*action : .07*action;
  } else if(marchMotion.z==91. || marchMotion.z==94.){
    // Visible rowing from actual motion; fishing tackle only when recent
    // authoritative cargo gain produces a stationary work pulse.
    float turnAngle=marchMotion.z==91. ? (moving?.36*sin(uMarchTime*7.7+phase):0.) : .67*action;
    mat2 gearTurn=mat2(cos(turnAngle),sin(turnAngle),-sin(turnAngle),cos(turnAngle));
    transformed.yz+=gearTurn*travel-travel;
    posedNormal.yz=gearTurn*posedNormal.yz;
    transformed.y+=.031*sin(uMarchTime*2.1+phase);
  } else if(marchMotion.z==92. || marchMotion.z==93.){
    // Visible road-wheel roll only when the native unit moves. The hub
    // remains fixed to the chassis; paint and rim share the transform.
    float roll=moving ? uMarchTime*8.6+phase : 0.;
    mat2 wheelTurn=mat2(cos(roll),sin(roll),-sin(roll),cos(roll));
    transformed.yz += wheelTurn*travel-travel;
    posedNormal.yz=wheelTurn*posedNormal.yz;
    if(marchMotion.z==93.)transformed.y+=.031*sin(uMarchTime*2.1+phase);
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
  // An independently observed HP loss produces a small upper-body flinch.
  // The foot contact remains exactly on the native origin.
  float hit=instanceMarch.w;
  float weight=clamp(position.y*.78,0.,1.15);
  transformed.y -= .065*hit*weight;
  transformed.z -= .145*hit*weight;
}
`;
