/** Lift the rendered origin clear of the terrain. Shared with picking. */
export const MARCH_LIFT=.068;

export const MARCH_HELPERS = /* glsl */ `
mat2 marchTurn(float a) {
  float s=sin(a), c=cos(a);
  return mat2(c,s,-s,c);
}
`;

/**
 * Shared by all three detail levels. marchMotion remains three signed bytes:
 * a local pivot offset and joint tag, or stride, clearance and throw.
 * instanceMarch.xy comes from observed travel, z is the signed action,
 * and w carries the rig family (see MARCH_KIND) and a short hit reaction.
 */
export const MARCH_VERTEX = /* glsl */ `
{
  bool falling = instanceMarch.w<0.;
  float state = falling ? -1.-instanceMarch.w : instanceMarch.w;
  float kind = floor(state*.5);
  float progress = state-2.*kind;
  float hit = falling ? 1.-smoothstep(.0,.32,progress) : progress;
  bool legs = kind<3.;
  float rest = legs ? floor(instanceMarch.y*.25+.5) : 0.;
  float stride = legs ? instanceMarch.x : 0.;
  float clearance = legs ? instanceMarch.y-4.*rest : 0.;
  float breath = rest>0. ? (rest-513.)/512. : 0.;
  float rise = .32*breath + abs(clearance);
  float phase = floor(instanceMarch.y*.5);
  float drive = legs ? 0. : instanceMarch.y-2.*phase;
  float gesture = instanceMarch.z;
  float prep = max(0.,-gesture);
  // Contact is confirmed at .82, followed by a short extension. Leave
  // room to finish the swing after the instant of impact.
  float action = max(0.,gesture);
  float swing = action*action*action-prep;
  float tag = marchMotion.z;
  vec2 travel = marchMotion.xy * (1.0/64.0);
  bool arm = (tag>=84. && tag<=90.) || (tag>=96. && tag<=99.);
  if (tag>100.) {
    mat2 spin=marchTurn(uMarchTime*23.+phase);
    vec2 swept=spin*travel-travel;
    if (tag>120.) {
      transformed.xy+=swept;
      posedNormal.xy=spin*posedNormal.xy;
    } else {
      transformed.xz+=swept;
      posedNormal.xz=spin*posedNormal.xz;
    }
    transformed.z-=.06*action;
  } else if (arm) {
    // All points on a held object and its gripping hand share a shoulder
    // transform. A mounted rider keeps a steadier seat than a runner.
    float pump=(kind==1.?.32:1.)*stride*(1.-abs(gesture));
    float angle=0., extension=0.;
    float joint=min(1.,length(travel)*4.6);
    if (tag==84.) {
      angle=1.04*swing-.32*pump+.072*breath;
      extension=.235*swing;
    } else if (tag==85.) {
      angle=.82*swing-.18*pump+.042*breath;
      extension=.33*swing;
    } else if (tag==86.) {
      angle=.28*pump-.31*action+.09*prep;
      extension=.07*prep;
    } else if (tag==88. || tag==97.) {
      angle=.14*action-.2*prep-.115*pump+.045*breath;
      extension=-.045*action+.07*prep;
      if (tag==97.) {
        // Only the nock, string centre and drawing arm snap forward.
        extension+=.20*action-.11*prep;
        joint=min(1.,length(travel)*8.);
      }
    } else if (tag==89. || tag==99.) {
      angle=-.21*action-.087*prep-.104*pump+.042*breath;
      extension=-.234*action+.046*prep;
    } else if (tag==96.) {
      angle=.55*pump+.28*swing-.05*breath;
    } else if (tag==98.) {
      angle=-.76*action-.18*prep+.18*pump*sign(position.x);
    } else {
      angle=-.78*action+.12*prep-.134*pump+.06*breath;
      extension=.14*action;
    }
    mat2 pitch=marchTurn(angle);
    vec2 rotated=pitch*travel;
    transformed.yz+=rotated-travel;
    posedNormal.yz=pitch*posedNormal.yz;
    if (tag==84.) {
      // Cross the shield on the cut, opening out again during recovery.
      mat2 sweep=marchTurn(-.81*swing);
      vec2 lateral=vec2(position.x+.234,rotated.y);
      transformed.xz+=sweep*lateral-lateral;
      posedNormal.xz=sweep*posedNormal.xz;
    }
    transformed.z+=extension*joint;
    if (legs) transformed.yz+=vec2(.047*rise,.07*action);
    else if (tag==90. || tag==99.) transformed.z-=.06*action;
  } else if (tag==91. || tag==94.) {
    float a=tag==91. ? .49*drive*sin(instanceMarch.x) : .83*action;
    mat2 pivot=marchTurn(a);
    transformed.yz+=pivot*travel-travel;
    posedNormal.yz=pivot*posedNormal.yz;
  } else if (tag==92. || tag==93.) {
    // Keep the last axle angle when a vehicle stops.
    mat2 roll=marchTurn(instanceMarch.x);
    transformed.yz+=roll*travel-travel;
    posedNormal.yz=roll*posedNormal.yz;
  } else if (abs(tag)>80.) {
    // A counterweight launches its long rear arm upward. The relay dish
    // tips the opposite way and has no mechanical draw before a cast.
    float arc=tag>0. ? .73*swing : tag== -114. ? -.89*action :
              tag== -112. ? 1.25*action*action*action-.16*prep : .83*swing;
    mat2 pivot=marchTurn(arc);
    transformed.yz+=pivot*travel-travel;
    posedNormal.yz=pivot*posedNormal.yz;
    if (tag>0.) transformed.yz+=vec2(.047*rise,.21*action);
  } else {
    if (travel.x!=0.) {
      float stepLength=kind==1. ? 1.77 : kind==2. ? 1.79 : 1.55;
      if (kind==3.) {
        // The draught team advances with the cart's road wheels.
        stride=drive*sin(instanceMarch.x);
        clearance=drive*cos(instanceMarch.x);
      }
      transformed.z+=travel.x*stride*stepLength;
      float raised=max(0.,sign(travel.x)*clearance);
      transformed.y+=travel.y*raised;
      // Bend the knee as the foot passes the planted leg.
      transformed.z+=.116*raised*smoothstep(.15,.38,position.y);
    } else if (travel.y>0.) {
      transformed.y+=travel.y*rise;
    }
    transformed.z+=action*tag*(1.0/256.0);
  }

  if (legs) {
    // Shift the ribcage over the supporting leg, then brace into the
    // action. The feet stay planted. Keep grip, equipment and sleeves
    // weighted together, even where a long shaft reaches the ground.
    float body=arm ? 1. : smoothstep(.14,1.09,position.y);
    float rock=kind==0. ? .054 : .022;
    float twist=kind==0. ? .154*stride+.034*breath : 0.;
    transformed.xz+=body*vec2(-rock*clearance+.019*breath+twist*transformed.z,
       -.036*prep-twist*transformed.x-.172*hit);
    transformed.y-=body*(.043*abs(gesture)+.075*hit);
  } else if (kind==3.) {
    // Axles stay at ground level. Suspension follows road travel.
    float high=smoothstep(.24,.62,position.y);
    transformed.y+=high*(drive*.022*sin(instanceMarch.x*2.)-.038*hit);
    transformed.z-=.063*hit*high;
  } else {
    // One coherent hull transform includes rotors, sails and tackle.
    float swell=sin(uMarchTime*2.1+phase);
    bool sea=kind==4.;
    float bank=sea ? .025*swell : instanceMarch.x+.022*swell;
    float pitch=sea ? .028*drive-.075*action : -.091*drive+.082*action;
    transformed.y+=swell*(sea?.031:.0625) + bank*transformed.x + pitch*transformed.z-.081*hit;
    transformed.z-=.086*hit;
    posedNormal.xz-=posedNormal.y*vec2(bank,pitch);
  }

  if (falling) {
    float drop=smoothstep(.045,.59,progress);
    float sink=smoothstep(.68,1.,progress);
    if (kind==0.) {
      // The legs give way before the shoulders land. Keep the final
      // weapon and grip together through the fall.
      float bend=drop*(1.-drop);
      transformed.z+=.39*bend*(1.-smoothstep(.23,.71,position.y));
      mat2 back=marchTurn(-1.51*drop);
      transformed.yz=back*transformed.yz;
      posedNormal.yz=back*posedNormal.yz;
      transformed.y+=.135*drop;
    } else if (kind==1. || kind==2.) {
      // A mount tips onto its flank. A walker folds at the knee.
      transformed.y-=drop*min(transformed.y,kind==1.?.32:.54);
      mat2 tip=marchTurn((kind==1.?1.41:.95)*drop);
      transformed.xy=tip*transformed.xy;
      posedNormal.xy=tip*posedNormal.xy;
      transformed.y+=.17*drop;
    } else if (kind==5.) {
      // Roll into the descent, pivoting near the fuselage, never
      // revolving around the ground ring below it.
      mat2 roll=marchTurn(1.13*drop);
      transformed.xy=roll*(transformed.xy-vec2(0.,2.9))+vec2(0.,2.9);
      posedNormal.xy=roll*posedNormal.xy;
      transformed.y-=4.6*progress*progress+.36*drop*transformed.z;
    } else {
      mat2 list=marchTurn((kind==4.?.86:.22)*drop);
      transformed.xy=list*transformed.xy;
      posedNormal.xy=list*posedNormal.xy;
      transformed.y-=drop*(kind==4.?.58:kind==6.?.34:.105);
    }
    transformed.y-=3.2*sink;
  }
}
`;
