import type { Motion } from "./form";

/** Packed offsets for mechanisms that belong to unscaled vehicles.
 * Only the point positions move. None of these tags can signal a hit. */
export const LINK=-120, VENT=-121, PETAL=-124, SPRING=-125, FOAM=-126, NET_RIM=-127;
export function petalPose(x:number,z:number):Motion {return [x,z,PETAL/256];}

/** Mounted trim shares a phase with its supporting panel. The amplitude
 * sign only selects the reflective finish, so a badge can't slide off. */
export function sprungPanel(phase:number,weight:number,reflective=false):Motion {
  return [phase,reflective?-weight:weight,SPRING/256];
}

/**
 * Decorative joints use the same three bytes as a wheel. Rotation is
 * local to the ornament. Surface lights stay on the normal instanced
 * pass and cannot illuminate nearby units, reveal fog or affect picking.
 */
export const ORNAMENT_MOTION = /* glsl */ `
  } else if (tag==-109. || tag==-110.) {
    // These are tiny existing source-only fitted glints on two recon
    // models. Their visible bank is already sampled by the host air rig.
    // No cues about a detected subject, destination, or hidden state.
    float observedBank=falling?0.:clamp(instanceMarch.x,-.4,.4);
    if (tag==-109.) {
      transformed.x+=.057*observedBank;
      transformed.y-=.036*abs(observedBank);
    } else {
      transformed.y+=.105*abs(observedBank);
      transformed.x+=.024*observedBank;
    }
  } else if (tag==-111.) {
    // Three distinct existing bow facets advance and settle with the
    // observed native display envelope. Their centers stay within the hull.
    float stripe=clamp(floor((.06-travel.y)/.15),0.,2.);
    float local=falling?0.:smoothstep(.07+stripe*.16,.41+stripe*.16,action);
    transformed.x-=travel.x*.095*local;
    transformed.z-=.014*(3.-stripe)*local;
    transformed.y+=.008*local;
  } else if (tag<=-101. && tag>=-108.) {
    // Walker's bespoke fitted panel artwork. The packed XY offset is in model space; only observed pose is consumed.
    float p=sin(uMarchTime*(1.9+.08*(-tag-100.))+position.x*5.2+position.y*3.1);
    if (tag==-101.) { transformed.xy+=travel*(.18*action+.027*p-.075*prep); transformed.z+=.021*action; }
    else if (tag==-102.) {
      // Close the fitted ankle horseshoe inward through the already-rendered
      // brace/recovery, not a stamp on the terrain or a detached extra part.
      float local=falling?0.:action;
      mat2 ankle=marchTurn(-.19*local-.075*prep);
      transformed.xy+=ankle*travel-travel;posedNormal.xy=ankle*posedNormal.xy;
      transformed.y+=.083*rise;transformed.z+=-.115*stride+.011*local;
      transformed.xy+=travel*.029*local;
    }
    else if (tag==-103.) { transformed.x-=travel.x*(.27*action+.14*prep); transformed.z+=.028*action; }
    else if (tag==-104.) { mat2 vane=marchTurn(.17*prep-.32*action+.048*p); transformed.xy+=vane*travel-travel; posedNormal.xy=vane*posedNormal.xy; }
    else if (tag==-105.) { transformed.xy+=travel*(.093*prep-.16*action+.018*p); transformed.z+=.012*action*(.5+.5*p); }
    else if (tag==-106.) { mat2 dial=marchTurn(.28*action+.035*p-.11*prep); transformed.xy+=dial*travel-travel; posedNormal.xy=dial*posedNormal.xy; }
    else if (tag==-107.) { transformed.y+=travel.y*(.14*prep-.10*action)+.012*p; transformed.z+=.018*action; }
    else { transformed.xy+=travel*(.21*prep-.30*action+.024*p); transformed.z+=.024*action; }
    transformed.yz+=vec2(.047*rise,.07*action);
  } else if (tag<=-115. && tag>=${NET_RIM}.) {
    bool airframe=kind==5.;
    // Ships share the phase word with their changing bank angle.
    float cadence=kind==4.?mod(phase,16.):phase;
    if (tag==${NET_RIM}.) {
      // The loose float line follows the net lift while bobbing in the
      // swell. Its suspension rail is the same one as the working net.
      float angle=.83*action+.09*sin(uMarchTime*2.08+cadence+position.x*2.1);
      mat2 swingNet=marchTurn(angle);
      transformed.yz=travel+swingNet*(position.yz-travel);
      posedNormal.yz=swingNet*posedNormal.yz;
    } else if (tag==${FOAM}.) {
      // Close waterline froth is part of the visible hull instance.
      // Let the aft edges fan out in motion and draw in again at rest.
      float aft=.5-position.z*travel.x;
      float wave=sin(uMarchTime*2.76+cadence+position.z*5.+travel.y);
      transformed.y+=.031*wave-.019*(1.-drive);
      transformed.x+=sign(position.x)*drive*(.027+.073*aft)*(.78+.22*wave);
      transformed.z-=.16*drive*aft;
    } else if (tag==${SPRING}.) {
      // A quiet suspension at rest. The first oscillation is tied to
      // axle travel, the second is damped by the actual release envelope.
      float road=.016*drive*sin(2.*instanceMarch.x+travel.x);
      float echo=.032*action*sin(11.*action+travel.x);
      transformed.y+=(road+echo)*abs(travel.y)*(1.+position.x*.71);
    } else if (tag==${PETAL}.) {
      // A confirmed lift, launch or pulse opens the surrounding flower.
      // Keep the root at its local centre and lift the free tips.
      vec2 leaf=position.xz-travel;
      transformed.xz+=leaf*(.194*action);
      transformed.y+=dot(leaf,leaf)*(.39*action);
    } else if (tag<=${VENT}.) {
      // Phase-separated wisps rise behind a funnel and contract to
      // points at both ends of a cycle, so looping cannot pop.
      vec3 vent=vec3(0.,travel.y,travel.x);
      float t=fract(uMarchTime*.81+cadence*.057+(${VENT}.-tag)/3.);
      float w=4.*t*(1.-t);
      transformed=vent+(position-vent)*w;
      transformed+=vec3(.084*w*sin(t*5.7+cadence),.629*t,-(.228+.434*drive)*t);
    } else if (tag==${LINK}.) {
      // The top run carries return cleats along the exposed belt.
      // Its source is axle travel, so a stopped tank keeps its phase.
      float belt=fract(instanceMarch.x*.15915494+travel.x);
      transformed.z+=travel.y*(belt-travel.x);
      // Tuck links under the skirt before they loop to the rear.
      transformed.y-=max(abs(belt-.5)-.412,0.)*.34;
    } else if (tag==-115. || tag==-119.) {
      // A horizontal orbit or upright dial. Their centres travel with
      // the host body and inherit its bank, pitch, fall and recoil.
      mat2 orbit=marchTurn(uMarchTime*.81+cadence);
      vec2 sweep=orbit*travel-travel;
      if (tag==-115.) {
        transformed.xz+=sweep;
        posedNormal.xz=orbit*posedNormal.xz;
      } else {
        transformed.xy+=sweep;
        posedNormal.xy=orbit*posedNormal.xy;
      }
    } else if (tag==-116.) {
      float flutter=sin(uMarchTime*3.1+cadence+position.z*4.3+position.x*2.7);
      transformed.y+=flutter*(.036+.021*drive);
      transformed.x+=.028*flutter;
      if (kind==6.) transformed.y-=.20*instanceMarch.x*travel.x;
    } else if (tag==-117.) {
      float bankLag=airframe||kind==6. ? -.20*instanceMarch.x*travel.x : 0.;
      float floatLag=.023*sin(uMarchTime*2.62+cadence+position.z*3.5);
      transformed.y+=bankLag+floatLag;
    }
    if (walker) transformed.yz+=vec2(.047*rise,.07*action);
    else if (airframe) {
      // The basket and ballast settle back under the envelope. The
      // upper cable tips use FLIGHT and stay pinned to the canopy.
      if (variant==4.) transformed.x-=.271*instanceMarch.x;
      transformed.z-=.06*action;
    } else if (kind==4. && tag!=${NET_RIM}.) transformed.z-=(variant==3.?.126:.079)*action;
    else if (kind==6.) transformed.z-=.05*action;
`;

/** The depth material includes the joint above but omits colour work. */
export const ORNAMENT_LIGHT = /* glsl */ `
  #ifndef MARCH_FOOT
    if (marchMotion.z==-109. || marchMotion.z==-110.) {
      float cue=instanceMarch.w<0.?0.:smoothstep(.015,.23,abs(instanceMarch.x));
      // A silver eyelid sweeps while turning; the ivory bookmark brightens
      // and withdraws in a different, slower-looking transverse direction.
      vSky+=base*(marchMotion.z==-109.?(.13+.64*cue):(.10+.43*cue*cue));
    } else if (marchMotion.z==-111.) {
      float stripe=clamp(floor((.06-marchMotion.y/64.)/.15),0.,2.);
      float local=instanceMarch.w<0.?0.:smoothstep(.07+stripe*.16,.41+stripe*.16,max(0.,instanceMarch.z));
      vSky+=base*(.13+.61*local);
    } else if (marchMotion.z<=-101. && marchMotion.z>=-108.) {
      float cue=max(0.,instanceMarch.z);
      float echo=.5+.5*sin(uMarchTime*2.15+position.x*6.8+position.y*4.2);
      vSky+=base*(.07+.08*echo+.42*cue);
    } else if (marchMotion.z==-118. || marchMotion.z==-119. || marchMotion.z==-115.) {
      float pulse=sin(uMarchTime*2.7+4.*position.z+position.x*2.9);
      float flash=max(0.,instanceMarch.z);
      vSky+=base*(.91+.28*pulse+.78*flash);
    } else if (marchMotion.z==${PETAL}.) {
      vSky+=base*(.23+.82*max(0.,instanceMarch.z));
    } else if (marchMotion.z==${SPRING}. && marchMotion.y<0.) {
      vSky+=base*(.49*max(0.,instanceMarch.z));
    }
  #endif
`;
