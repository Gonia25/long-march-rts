import { AVATAR_ARTICULATION } from "./avatarRhythm";
import { ORNAMENT_MOTION } from "./ornamentMotion";
import { WALKER_STEP } from "./walkerProfiles";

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
  #ifdef MARCH_FOOT
    // Entire opaque batches share a chassis. Fold out wheel, hull and
    // flight branches on the most common rig, including its depth pass.
    float kind = 0.;
  #else
    float kind = floor(state*.5);
  #endif
  float progress = state-2.*kind;
  float hit = falling ? 1.-smoothstep(.0,.32,progress) : progress;
  bool legs = kind<3.;
  bool walker = kind==2.;
  float turnCode = kind<2. ? floor(instanceMarch.x*.0625+.5) : 0.;
  float gaitX = instanceMarch.x-16.*turnCode;
  float variant = legs ? floor(gaitX*.25+.5) : floor(instanceMarch.y/2048.);
  float rest = legs ? floor(instanceMarch.y*.25+.5) : 0.;
  float stride = legs ? gaitX-4.*variant : 0.;
  float clearance = legs ? instanceMarch.y-4.*rest : 0.;
  float breath = rest>0. ? (rest-513.)/512. : 0.;
  float rise = .32*breath + abs(clearance);
  float wheel = legs ? 0. : instanceMarch.y-2048.*variant;
  float phase = floor(wheel*.5);
  float drive = wheel-2.*phase;
  float gesture = instanceMarch.z;
  float prep = max(0.,-gesture);
  // Contact is confirmed at .9, followed by a short extension. Leave
  // room to finish the swing after the instant of impact.
  float action = max(0.,gesture);
  float swing = action*action*action-prep;
  float tag = marchMotion.z;
  vec2 travel = marchMotion.xy * (1.0/64.0);
  bool avatarArm=false;
  #ifdef MARCH_AVATAR_RHYTHM
    avatarArm=tag==101.;
  #endif
  bool arm = (tag>=82. && tag<=90.) || (tag>=96. && tag<=100.) || avatarArm;
  bool hound = tag==81.;
  bool plated = kind==0. && variant==1.;
  bool stable = walker && (variant==5. || variant==6.);
  #ifndef MARCH_FOOT
  if (tag>100. && !avatarArm) {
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
  } else
  #endif
  if (arm && !avatarArm) {
    // All points on a held object and its gripping hand share a shoulder
    // transform. A mounted rider keeps a steadier seat than a runner.
    float pump=(kind==1.?.47:plated?.72:1.)*stride*(1.-.77*abs(gesture));
    float angle=0., extension=0.;
    float reach=4.6;
    #ifndef MARCH_FOOT
    if (tag==82.) {
      // The assault walker's short arms counter-swing; the siege titan
      // carries its paired assemblies level and loads up on the approach.
      angle=(variant==1.?.17:.31)*pump*sign(position.x)-.29*prep-.105*action+.047*breath;
      extension=-.22*action+.075*prep;
      if (variant==1.) {
        angle+=.19*prep*sign(position.x);
        extension+=.066*prep*sign(position.x);
      }
    } else if (tag==83.) {
      angle=.1*breath+.17*pump*sign(position.x)-.26*prep+.52*action;
    } else
    #endif
    if (tag==84.) {
      angle=1.16*swing-.45*pump+.088*breath;
      extension=.235*swing;
    } else if (tag==85.) {
      angle=.95*swing-.286*pump+.058*breath;
      extension=.33*swing;
    } else if (tag==86.) {
      angle=.32*pump-.29*action-.28*prep;
      extension=.135*prep;
    } else if (tag==88. || tag==97. || tag==100.) {
      angle=.216*action-.275*prep-.135*pump+.068*breath;
      extension=-.084*action+.083*prep;
      if (tag==97. || tag==100.) {
        // Only the nock, string centre and drawing arm snap forward.
        extension+=.238*action-.19*prep;
        reach=8.;
      }
    } else if (tag==89. || tag==99.) {
      angle=(plated?-.15:-.244)*action-.117*prep-.154*pump+.051*breath;
      extension=(plated?-.171:-.234)*action+.069*prep;
    } else if (tag==96.) {
      angle=.55*pump+.28*swing-.05*breath;
    } else if (tag==98.) {
      // Colossus has a chest-origin fictional effect, so it braces its
      // gauntlets low instead of lunging like a melee character.
      angle=variant==2. ? .36+.29*action+.09*prep+.18*pump*sign(position.x)+.035*breath : -.87*action-.32*prep+.43*pump*sign(position.x)+.05*breath;
    } else {
      angle=-.78*action+.12*prep-.134*pump+.06*breath;
      extension=.14*action;
    }
    mat2 pitch=marchTurn(angle);
    vec2 rotated=pitch*travel;
    transformed.yz+=rotated-travel;
    posedNormal.yz=pitch*posedNormal.yz;
    if (tag==84. && swing!=0.) {
      // Cross the shield on the cut, opening out again during recovery.
      mat2 sweep=marchTurn(-.81*swing);
      vec2 lateral=vec2(position.x+.234,rotated.y);
      transformed.xz+=sweep*lateral-lateral;
      posedNormal.xz=sweep*posedNormal.xz;
    }
    if (extension!=0.) transformed.z+=extension*min(1.,length(travel)*reach);
    if (tag==100. && action>.76) {
      // Hand off the nocked shaft to the event layer. The string and its
      // centre still follow the drawing arm through the return to guard.
      vec3 nock=kind==1.?vec3(-.073,1.455,.036):vec3(-.092,1.211,.175);
      transformed=mix(transformed,nock,smoothstep(.76,.87,action));
    }
    if (legs) transformed.yz+=vec2(.047*rise,.07*action);
    else if (tag==90. || tag==99.) transformed.z-=.06*action;
  #ifdef MARCH_AVATAR_RHYTHM
  ${AVATAR_ARTICULATION}
  #endif
  #ifndef MARCH_FOOT
  } else if (tag==91. || tag==94.) {
    // Stagger the stroke along a bank of oars. Derive a shared phase
    // per oarlock, never a new speed or an independent rowing clock.
    float a=tag==91. ? .49*drive*sin(instanceMarch.x+.83*(position.z-travel.y)) : .83*action;
    mat2 pivot=marchTurn(a);
    transformed.yz+=pivot*travel-travel;
    posedNormal.yz=pivot*posedNormal.yz;
  } else if (tag==92. || tag==93.) {
    // Keep the last axle angle when a vehicle stops.
    mat2 roll=marchTurn(instanceMarch.x);
    transformed.yz+=roll*travel-travel;
    posedNormal.yz=roll*posedNormal.yz;
  ${ORNAMENT_MOTION}
  } else if (!hound && abs(tag)>80.) {
    // A counterweight launches its long rear arm upward. The relay dish
    // tips the opposite way and has no mechanical draw before a cast.
    float arc=tag>0. ? .73*swing : tag== -114. ? -.89*action :
              tag<= -112. ? 2.45*action-.29*prep : 1.09*action-.38*prep;
    mat2 pivot=marchTurn(arc);
    transformed.yz+=pivot*travel-travel;
    if (tag!= -113.) posedNormal.yz=pivot*posedNormal.yz;
    if (tag>0.) transformed.yz+=vec2(.047*rise,.21*action);
  #endif
  } else if (tag==-75.) {
    // A small head turn into a corner, or a glance between breaths.
    // Approximate sine/cosine over this short arc. A confirmed release
    // immediately faces forward again, without waiting on the glance.
    float a=(.135*breath*breath*breath-.053*stride+.0036*turnCode)*(1.-abs(gesture));
    mat2 glance=mat2(1.-.5*a*a,a,-a,1.-.5*a*a);
    transformed.xz+=glance*travel-travel;
    posedNormal.xz=glance*posedNormal.xz;
    if(legs) transformed.yz+=vec2(.047*rise,.07*action);
    else transformed.z-=.06*action;
  } else if (tag>=-79. && tag<=-76.) {
    // Bind the fixed edge to its bearer, letting a travelling fold gather
    // and release at the hem. All tiers use the same stride and release.
    float w=travel.x, lengthScale=-travel.y;
    float run=min(1.,abs(stride)+abs(clearance));
    float clothTime=uMarchTime*(tag==-77.?5.1:tag==-76.?4.4:3.1);
    float billow=sin(clothTime-2.63*w+position.x*2.7+.61*breath);
    if (tag==-78.) {
      // The hovering pieces of a crown close back into alignment at rest.
      transformed.xy+=vec2(.031*billow+position.x*.14*action,.054*billow+.092*action);
    } else {
      float tip=lengthScale*w;
      float breeze=(.064+.052*run)*billow+.087*stride;
      float trail=turnCode*(tag==-77.?.0019:.0059);
      transformed.x+=tip*(breeze-trail*w);
      transformed.z-=tip*(.06*billow+.153*run+.12*action);
      transformed.y+=tip*(.032*billow+.059*run+.07*action)*(tag==-77.?-.36:1.);
      posedNormal.x-=w*breeze;
    }
    if(legs) transformed.yz+=vec2(.047*rise,.07*action);
    else transformed.z-=.06*action;
  } else {
    if (hound) {
      // Two quicker strides per handler stride. Sine double-angle with
      // a cubic cosine approximation keeps the feet off the ground in swing.
      float weight=min(1.,abs(clearance)+abs(stride));
      clearance*=-2.*stride*(1.5-.5*stride*stride);
      stride=weight-2.*abs(stride);
      rise=.15*breath+abs(clearance);
    }
    if (travel.x!=0.) {
      float stepLength=kind==1. ? 1.7956 : walker ? ${WALKER_STEP} : 1.55;
      if (kind==3.) {
        // Two shorter steps of the draught team per wheel revolution.
        float u=fract(instanceMarch.x*.318309886);
        stride=drive*(1.-abs(4.*u-2.));
        clearance=drive*sin(instanceMarch.x*2.);
        stepLength=1.49;
      }
      transformed.z+=travel.x*stride*stepLength;
      float raised=max(0.,sign(travel.x)*clearance);
      transformed.y+=travel.y*raised*(hound?1.:walker?1.58:kind==1.?1.38:1.26);
      // Flex just the returning leg. Do not bend the toe, pull a planted
      // support forward or rotate a rider's boots independently of the saddle.
      float knee=smoothstep(.14,.41,position.y)*(1.-smoothstep(.54,.89,position.y));
      transformed.z+=(walker?.236:plated?.13:.178)*raised*knee;
      transformed.y-=.028*raised*knee;
    } else if (travel.y>0.) {
      transformed.y+=travel.y*rise;
    }
    if (!hound) {
      float throwWeight=stable?.00165:.00390625;
      float load=kind>=3. && abs(tag)>20. ? .44*prep : 0.;
      transformed.z+=(action-load)*tag*throwWeight;
    }
  }

  if (legs) {
    // Shift the ribcage over the supporting leg, then brace into the
    // action. The feet stay planted. Keep grip, equipment and sleeves
    // weighted together, even where a long shaft reaches the ground.
    float body=arm ? 1. : smoothstep(.14,1.09,position.y);
    float gait=min(1.,abs(stride)+abs(clearance));
    float brace=max(prep,.81*action);
    float rock=walker?(variant==2.?.144:variant>=4.?.066:.118):kind==1.?.038:plated?.062:.081;
    float twist=(walker?(stable?.044:.154):kind==1.?.056:plated?.122:.22)*stride+.04*breath;
    float push=(walker?.099:kind==1.?.057:.124)*gait;
    float dip=(walker?.089:kind==1.?.052:.079)*brace+.042*gait;
    if (walker) {
      // Shift a heavy chassis onto planted supports first. Directed-light
      // emitters carry their action locally with a much quieter chassis.
      float load=stable?.24:variant==2.?.94:1.;
      push+=load*(.128*brace-.12*action);
      dip*=load;
    }
    transformed.xz+=body*vec2(-rock*clearance+.019*breath+twist*transformed.z,
       push-.056*prep-twist*transformed.x-.172*hit);
    transformed.y+=body*((walker?.109:kind==1.?.094:.059)*abs(clearance)+.02*breath-dip-(arm?.04:.075)*hit);
  } else if (kind==3.) {
    // Axles stay at ground level. Suspension follows road travel.
    float high=tag==92. ? 0. : smoothstep(.24,.62,position.y);
    float settle=variant==1.?.16:variant==2.?.85:variant==3.?1.:.44;
    float road=drive*(variant==2.?.018:.034)*sin(instanceMarch.x*2.);
    transformed.y+=high*(road-.038*hit+(.033*prep-.061*action)*settle*transformed.z);
    transformed.z-=high*(.063*hit+.12*action*settle);
  } else {
    bool sea=kind==4.;
    float bank,pitch,level;
    if (sea) {
      // Follow the waterline. Long decks and submerged hulls respond
      // less to a swell than light rowing craft and wooden sailing ships.
      float roll=floor(phase/16.)-16.;
      float buoyancy=variant==3.?.24:variant==2.?.48:variant==1.?.735:1.;
      float swell=sin(uMarchTime*1.52+mod(phase,16.)*.66);
      bank=buoyancy*(.049*swell+.006*roll);
      pitch=buoyancy*(.041*drive+.043*prep-.068*action+.027*sin(uMarchTime*1.81+mod(phase,16.)));
      transformed.y+=buoyancy*.05*swell-.081*hit;
      transformed.z-=.086*hit;
      level=.20;
    } else {
      bool air=kind==5.;
      float swell=sin(uMarchTime*2.1+phase);
      float lean=air?(variant<2.?1.14:variant==2.?.54:variant==3.?.7:.09):variant==2.?.20:.38;
      bank=lean*instanceMarch.x+.016*swell;
      pitch=(air && (variant==2. || variant==3.)?.132:.056)*drive+.036*prep-.046*action+.02*swell;
      level=air?(variant==0.?3.23:variant==1.?2.95:variant==2.?2.65:variant==3.?2.5:3.17):
        (variant==1.?.91:.51);
      transformed.y+=swell*(air?.075:.058)-.081*hit;
    }
    // Bank and pitch about the actual body, keeping rigid wings, blades
    // and deck fittings together. Apply the same rotations to the normals.
    mat2 roll=marchTurn(bank), tilt=marchTurn(pitch);
    transformed.y-=level;
    transformed.xy=roll*transformed.xy;
    transformed.yz=tilt*transformed.yz;
    posedNormal.xy=roll*posedNormal.xy;
    posedNormal.yz=tilt*posedNormal.yz;
    transformed.y+=level;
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
