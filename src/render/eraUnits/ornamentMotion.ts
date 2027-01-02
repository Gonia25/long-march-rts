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
    if (tag==-101.) {
      // Clockwork Orchard: the three fitted gold chest shapes open with
      // slightly different native envelopes, then return to their case.
      float leaf=clamp(abs(travel.x)*6.,0.,1.);
      float open=falling?0.:smoothstep(.07+leaf*.18,.41+leaf*.23,action);
      mat2 orchard=marchTurn(sign(travel.x)*(.13+.12*leaf)*open);
      transformed.xy+=orchard*travel-travel+travel*.13*open;
      posedNormal.xy=orchard*posedNormal.xy;transformed.z+=.013*open;
    }
    else if (tag==-102.) {
      // Close the fitted ankle horseshoe inward through the already-rendered
      // brace/recovery, not a stamp on the terrain or a detached extra part.
      float local=falling?0.:action;
      mat2 ankle=marchTurn(-.19*local-.075*prep);
      transformed.xy+=ankle*travel-travel;posedNormal.xy=ankle*posedNormal.xy;
      transformed.y+=.083*rise;transformed.z+=-.115*stride+.011*local;
      transformed.xy+=travel*.029*local;
    }
    else if (tag==-103.) {
      // Basalt Bellows: pleated chest facets compress with staggered
      // center-to-edge travel instead of one shared blinking plate.
      float stripe=clamp(abs(travel.x)*4.3,0.,1.);
      float press=falling?0.:smoothstep(.08+stripe*.15,.49+stripe*.19,action);
      transformed.x-=travel.x*(.35*press+.075*prep);
      transformed.y+=travel.y*.064*press;transformed.z+=.022*press;
    }
    else if (tag==-104.) {
      // Blueglass Vane: a fitted translucent shoulder vane folds once,
      // following its own local pivot and returning flush at rest.
      float fold=falling?0.:smoothstep(.13,.78,action);
      mat2 vane=marchTurn(.12*prep-.39*fold);
      transformed.xy+=vane*travel-travel;posedNormal.xy=vane*posedNormal.xy;
    }
    else if (tag==-105.) {
      // Petal Hive Lock: five nonidentical amber fragments draw inward
      // in a staggered sequence, without spawning any new objects.
      float leaf=clamp(.24+abs(travel.x)*2.5+travel.y*.85,0.,1.);
      float fold=falling?0.:smoothstep(.10+leaf*.14,.45+leaf*.24,action);
      mat2 hive=marchTurn(-.12*sign(travel.x)*fold);
      transformed.xy+=hive*travel-travel-travel*.23*fold+travel*.06*prep;
      posedNormal.xy=hive*posedNormal.xy;transformed.z+=.011*fold;
    }
    else if (tag==-106.) {
      // Tripod Sundial: the existing three-spoke graphic twists across
      // its own casing, with unequal arms following separate envelopes.
      float spoke=clamp(.50+2.2*travel.x-1.6*travel.y,0.,1.);
      float turn=falling?0.:smoothstep(.08+spoke*.15,.51+spoke*.19,action);
      mat2 dial=marchTurn(.31*turn-.08*prep);
      transformed.xy+=dial*travel-travel;posedNormal.xy=dial*posedNormal.xy;
    }
    else if (tag==-107.) {
      // Stellar Cathedral Window: existing arched narrow panes briefly
      // lift and return to the same fitted torso fan in staggered groups.
      float pane=clamp(abs(travel.x)*4.5,0.,1.);
      float open=falling?0.:smoothstep(.10+pane*.16,.51+pane*.21,action);
      transformed.x-=travel.x*.105*open;transformed.y+=travel.y*(.11*prep-.16*open);
      transformed.z+=.016*open;
    }
    else {
      // Existing approved Colossus crown motion, exactly unchanged.
      float p=sin(uMarchTime*(1.9+.08*(-tag-100.))+position.x*5.2+position.y*3.1);
      transformed.xy+=travel*(.21*prep-.30*action+.024*p); transformed.z+=.024*action;
    }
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
    } else if (airframe && variant==4. && (tag==-116. || tag==-117.)) {
      // Observation balloon: the existing basket and lower suspension knots
      // share a single quiet pendulum displacement, while the connected
      // canvas ballast has its own restrained fabric ripple. The canopy and
      // upper cable tips use FLIGHT and remain attached to the fixed canopy.
      // Native bank and travel drive are the only movement inputs. This is
      // independent of the existing one-shot departure pose and never emits
      // a detection or receiver effect.
      float bank=falling?0.:clamp(instanceMarch.x,-.4,.4);
      float moving=falling?0.:clamp(drive,0.,1.);
      float sway=falling?0.:sin(uMarchTime*1.12+cadence*.04);
      transformed.x+=-.13*bank+.021*sway;
      transformed.z-=.037*moving+.012*sway;
      transformed.y+=.014*abs(bank);
      if(tag==-116. && !falling) {
        float cloth=(1.-smoothstep(1.91,2.06,position.y))*sin(uMarchTime*2.1+position.z*6.2);
        transformed.x+=sign(position.x)*cloth*(.008+.017*moving);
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
      if (variant==4. && tag!=-116. && tag!=-117.) transformed.x-=.271*instanceMarch.x;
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
    } else if (marchMotion.z==-101.) {
      float leaf=clamp(abs(marchMotion.x/64.)*6.,0.,1.);
      float a=instanceMarch.w<0.?0.:smoothstep(.07+leaf*.18,.41+leaf*.23,max(0.,instanceMarch.z));
      vSky+=base*(.11+.58*a);
    } else if (marchMotion.z==-103.) {
      float stripe=clamp(abs(marchMotion.x/64.)*4.3,0.,1.);
      float a=instanceMarch.w<0.?0.:smoothstep(.08+stripe*.15,.49+stripe*.19,max(0.,instanceMarch.z));
      vSky+=base*(.09+.56*a*(1.-.24*stripe));
    } else if (marchMotion.z==-104.) {
      float edge=clamp(.56+marchMotion.y/64.*3.,0.,1.);
      float a=instanceMarch.w<0.?0.:smoothstep(.13+edge*.14,.68+edge*.15,max(0.,instanceMarch.z));
      vSky+=base*(.12+.47*a*(.55+.45*edge));
    } else if (marchMotion.z==-105.) {
      float leaf=clamp(.24+abs(marchMotion.x/64.)*2.5+marchMotion.y/64.*.85,0.,1.);
      float a=instanceMarch.w<0.?0.:smoothstep(.10+leaf*.14,.45+leaf*.24,max(0.,instanceMarch.z));
      vSky+=base*(.10+.59*a*(1.-.54*a));
    } else if (marchMotion.z==-106.) {
      float spoke=clamp(.50+2.2*marchMotion.x/64.-1.6*marchMotion.y/64.,0.,1.);
      float a=instanceMarch.w<0.?0.:smoothstep(.08+spoke*.15,.51+spoke*.19,max(0.,instanceMarch.z));
      vSky+=base*(.10+.47*a*(.75+.25*spoke));
    } else if (marchMotion.z==-107.) {
      float pane=clamp(abs(marchMotion.x/64.)*4.5,0.,1.);
      float a=instanceMarch.w<0.?0.:smoothstep(.10+pane*.16,.51+pane*.21,max(0.,instanceMarch.z));
      vSky+=base*(.13+.64*a*(1.-.21*pane));
    } else if (marchMotion.z==-102. || marchMotion.z==-108.) {
      // Preserve approved crown and already-qualified ankle light exactly.
      float cue=max(0.,instanceMarch.z);
      float echo=.5+.5*sin(uMarchTime*2.15+position.x*6.8+position.y*4.2);
      vSky+=base*(.07+.08*echo+.42*cue);
    } else if (marchMotion.z==-118. || marchMotion.z==-119. || marchMotion.z==-115.) {
      float pulse=sin(uMarchTime*2.7+4.*position.z+position.x*2.9);
      float flash=max(0.,instanceMarch.z);
      vSky+=base*(.91+.28*pulse+.78*flash);
      #ifdef MARCH_SIGNATURE
      // Geometry-only carrier stop: the exact source marker's negative phase
      // is disjoint from all other pose channels. Select the existing three
      // bronze bands on the real center deck, never a new floating mesh.
      if(marchMotion.z==-118. && instanceMarch.w>=0. && instanceSignature.z<=-3. && instanceSignature.z>-4.
         && abs(position.x)<.22 && position.y>.70 && position.y<.85 && abs(position.z)<.34){
        float phase=-instanceSignature.z-3.;
        float band=clamp(floor((position.x+.213)/.142),0.,2.);
        float local=clamp((phase-.13*band)/.52,0.,1.);
        float shine=sin(3.14159265*local);
        vSky+=mix(base,vec3(.62,.44,.20),.22)*(.62*shine*shine);
      }
      #endif
    } else if (marchMotion.z==${PETAL}.) {
      vSky+=base*(.23+.82*max(0.,instanceMarch.z));
    } else if (marchMotion.z==${SPRING}. && marchMotion.y<0.) {
      vSky+=base*(.49*max(0.,instanceMarch.z));
    }
  #endif
`;
