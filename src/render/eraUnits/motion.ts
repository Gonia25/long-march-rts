import {ADDITIONAL_DEATH_MOTION,DEATH_TABLE_HELPERS} from "./deathAdditionalMotion";
import { AVATAR_ARTICULATION } from "./avatarRhythm";
import { ORNAMENT_MOTION } from "./ornamentMotion";
import { WALKER_STEP } from "./walkerProfiles";

/** Lift the rendered origin clear of the terrain. Shared with picking. */
export const MARCH_LIFT=.068;

export const MARCH_HELPERS = /* glsl */ `
${DEATH_TABLE_HELPERS}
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
  float terminalSide=falling?floor((-1.-instanceMarch.w)/16384.):0.;
  float packedDeath=falling?mod(-1.-instanceMarch.w,16384.):0.;
  float deathLod=falling?floor(packedDeath/4096.):0.;
  float deathState=falling?packedDeath-4096.*deathLod:0.;
  float deathCode=falling?floor(deathState/16.):0.;
  float state = falling ? deathState-16.*deathCode : instanceMarch.w;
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
  // A native removal is not a new running step. Release the last planted
  // gait into the authored terminal fold instead of freezing a raised leg.
  if(deathCode>0. && legs){float relax=1.-smoothstep(.015,.31,progress);stride*=relax;clearance*=relax;breath*=relax;}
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
    if(deathCode>0.)billow*=1.-smoothstep(.18,.58,progress);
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

  #ifdef MARCH_PRESENCE
  // Four exact packed float32 integers, three signed quantized coefficient
  // bytes each. Vertex highp decoding avoids three separate attribute slots.
  #ifdef MARCH_PRESENCE_UNIFORM
  vec4 presenceIdle=uPresenceIdle,presenceGait=uPresenceGait,presenceAction=uPresenceAction;
  #else
  vec4 presenceIdle=(mod(instancePresence,256.)-128.)*.002;
  vec4 presenceGait=(mod(floor(instancePresence/256.),256.)-128.)*.002;
  vec4 presenceAction=(floor(instancePresence/65536.)-128.)*.002;
  #endif
  // Individually authored human/rider secondary presence. Static per-mesh
  // coefficients, native stride/breath and existing signed preparation only.
  // Never run on retained fallen, machines, contact or received hit frames.
  if(!falling && (kind==0. || kind==1.) && hit==0.) {
    float gait=min(1.,abs(stride)+abs(clearance));
    float quiet=1.-smoothstep(.025,.25,abs(gesture));
    float rested=(1.-gait)*quiet, travel=gait*quiet;
    float prepU=clamp(prep,0.,1.);
    float ready=gesture<0.?4.*prepU*(1.-prepU):0.;
    float recoveryU=clamp(action/.62,0.,1.);
    // Native confirmed direct contact is .9; this secondary return is
    // exactly zero above .62, at contact and at idle/recovery endpoints.
    float returning=action>0. && action<.62?4.*recoveryU*(1.-recoveryU):0.;
    float breathCurve=breath*breath*breath;
    float pitch=rested*presenceIdle.x*(.62+.38*breath)+travel*presenceGait.x+ready*presenceAction.x;
    float yaw=rested*presenceIdle.y*breathCurve+quiet*presenceGait.y*stride+ready*presenceAction.y;
    float roll=rested*presenceIdle.z*breath+quiet*presenceGait.z*clearance+returning*presenceAction.z;
    float dip=rested*presenceIdle.w*(.5+.5*breath)+quiet*presenceGait.w*abs(clearance)+returning*presenceAction.w;
    // Planted feet and the mount's actual gait are untouched. For riders,
    // exclude the distinct horse neck/head and weight the rider's seat;
    // held objects share their existing hand tag through the whole pose.
    float upper=arm?1.:(kind==1.?smoothstep(.84,1.36,position.y)*(1.-smoothstep(.31,.60,abs(position.z))):smoothstep(.27,1.08,position.y));
    float pivot=kind==1.?.98:.64;
    float a=upper*pitch,b=upper*yaw,c=upper*roll;
    // Bounded small angles: inexpensive second-order rotation, same
    // calculation in the directional depth pass, no extra render pass.
    mat2 pmat=mat2(1.-.5*a*a,a,-a,1.-.5*a*a);
    mat2 ymat=mat2(1.-.5*b*b,b,-b,1.-.5*b*b);
    mat2 rmat=mat2(1.-.5*c*c,c,-c,1.-.5*c*c);
    transformed.yz=pmat*(transformed.yz-vec2(pivot,0.))+vec2(pivot,0.);
    transformed.xz=ymat*transformed.xz;
    transformed.xy=rmat*(transformed.xy-vec2(0.,pivot))+vec2(0.,pivot);
    transformed.y-=upper*dip;
    posedNormal.yz=pmat*posedNormal.yz;posedNormal.xz=ymat*posedNormal.xz;posedNormal.xy=rmat*posedNormal.xy;
  }
  // Conventional chassis/sea/air profiles use their own actual authored
  // body pivot. Local suspension or buoyancy only: existing wheel/oar/rotor
  // motion, native heading, travel and visible altitude remain untouched.
  else if(!falling && (kind==3.||kind==4.||kind==5.) && hit==0.){
    float quiet=1.-smoothstep(.025,.25,abs(gesture));
    float atRest=(1.-drive)*quiet,moving=drive*quiet;
    float phaseT=kind==4.?mod(phase,16.)*.66:phase;
    float gentle=sin(uMarchTime*(kind==3.?.86:kind==4.?1.52:2.1)+phaseT);
    float nativeWave=kind==3.?sin(instanceMarch.x*2.):gentle;
    float preU=clamp(prep,0.,1.);float ready=gesture<0.?4.*preU*(1.-preU):0.;
    float returnU=clamp(action/.62,0.,1.);float returning=action>0.&&action<.62?4.*returnU*(1.-returnU):0.;
    float pitch=atRest*gentle*presenceIdle.x+moving*nativeWave*presenceGait.x+ready*presenceAction.x;
    float roll=atRest*gentle*presenceIdle.z+moving*nativeWave*presenceGait.z+ready*presenceAction.y+returning*presenceAction.z;
    float dip=atRest*gentle*presenceIdle.w+moving*abs(nativeWave)*presenceGait.w+returning*presenceAction.w;
    float pivot=kind==3.?.42:kind==4.?.20:(variant==0.?3.23:variant==1.?2.95:variant==2.?2.65:variant==3.?2.5:3.17);
    // Ground-contact axle/tread vertices and sea foam retain their native
    // plane; only the visible upper chassis or hull has secondary weight.
    float body=kind==3.?((tag==92.||tag==93.)?0.:smoothstep(.24,.62,position.y)):kind==4.&&tag==-126.?0.:1.;
    float a=body*pitch,c=body*roll;
    mat2 pmat=mat2(1.-.5*a*a,a,-a,1.-.5*a*a),rmat=mat2(1.-.5*c*c,c,-c,1.-.5*c*c);
    transformed.yz=pmat*(transformed.yz-vec2(pivot,0.))+vec2(pivot,0.);transformed.xy=rmat*(transformed.xy-vec2(0.,pivot))+vec2(0.,pivot);transformed.y-=body*dip;
    posedNormal.yz=pmat*posedNormal.yz;posedNormal.xy=rmat*posedNormal.xy;
  }
  #endif

  if (falling) {
    float drop=smoothstep(.045,.59,progress);
    float sink=deathCode>0.?smoothstep(.84,1.,progress):smoothstep(.68,1.,progress);
    if(deathCode==1. && kind==0.) {
      // Bastion: heavy plate sinks onto the knees, then rolls onto one
      // shoulder; the blade and gauntlets remain one painted rig.
      float knees=smoothstep(.04,.31,progress);
      float side=smoothstep(.25,.68,progress);
      float finish=smoothstep(.62,.84,progress);
      float leg=1.-smoothstep(.20,.76,position.y);
      transformed.z+=.25*knees*leg;
      transformed.y-=.20*knees*smoothstep(.18,.93,position.y);
      if(arm){
        mat2 sag=marchTurn(-.36*knees+.12*finish);
        transformed.yz+=sag*travel-travel;
        posedNormal.yz=sag*posedNormal.yz;
      }
      mat2 lean=marchTurn(-1.43*side);
      transformed.xy=lean*transformed.xy;
      posedNormal.xy=lean*posedNormal.xy;
      transformed.y+=.21*side;
      transformed.x+=.12*side;
    } else if(deathCode==2. && kind==3.) {
      // Copper axle cart: suspension rocks once into a shallow final
      // list; the cart stays inside its prior silhouette footprint.
      float settle=smoothstep(.02,.58,progress);
      float rebound=sin(9.424778*progress)*exp(-6.*progress)*settle;
      mat2 tip=marchTurn(.17*settle+.10*rebound);
      transformed.xy=tip*transformed.xy;
      posedNormal.xy=tip*posedNormal.xy;
      transformed.y-=.045*settle;
    } else ${ADDITIONAL_DEATH_MOTION} else if (kind==0.) {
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
