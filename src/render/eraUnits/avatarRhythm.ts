/** The Avatar's choreography is a presentation-only sequence attached to
 * one already-observed native source release. All six waves fit inside its
 * ordinary cycle; no added action, damage, target, or simulation timing. */
export const AVATAR_ARM_TAG=101;
export const AVATAR_SIGNATURE_MARKER=-2;
export const AVATAR_BEAT_TICKS=[1.25,4,6.75,9.5,12.25,15] as const;
export const AVATAR_FINISH_TICK=17.5;
export const AVATAR_SHOULDER_X=.211*.921, AVATAR_SHOULDER_Y=1.232+.235, AVATAR_SHOULDER_Z=.042;
export const AVATAR_PALM_Y=1.301;
export const AVATAR_PALM_X=.596;
const HALF_WAVE=1.85;
const envelope=(x:number)=>Math.abs(x)<HALF_WAVE?.5+.5*Math.cos(Math.PI*x/HALF_WAVE):0;

/** Reuse the existing four-float cosmetic pose attribute. Left is local +X.
 * The negative marker distinguishes these weights from ordinary pose vectors. */
export function sampleAvatarRhythm(age:number,guard:number,out:Float32Array):void {
  out.fill(0);
  if(!Number.isFinite(age)||age<0||age>=AVATAR_FINISH_TICK) {
    if(!Number.isFinite(guard)||guard<=0)return;
    const ready=.055*Math.min(1,guard);
    out[0]=ready;out[1]=ready;out[2]=AVATAR_SIGNATURE_MARKER;
    return;
  }
  let left=0,right=0;
  // No wave before the real cue. Cosine slopes smooth the successive lifts
  // and releases; a quiet crossfade keeps the inactive hand from snapping.
  const entrance=Math.min(1,age/.75);
  const fadeIn=entrance*entrance*(3-2*entrance);
  for(let i=0;i<AVATAR_BEAT_TICKS.length;i++){
    const wave=envelope(age-AVATAR_BEAT_TICKS[i]!);
    if(i%2===0)left+=wave;else right+=wave;
  }
  left*=fadeIn;right*=fadeIn;
  out[0]=Math.min(1,left);out[1]=Math.min(1,right);out[2]=AVATAR_SIGNATURE_MARKER;
  out[3]=(left-right)*.085;
}

/** Approximate the centre of the fitted close/combat palm for a decorative
 * source effect; actual model vertices use the same local shoulder pose.
 * This is neither a projectile origin nor a target or physical trajectory. */
export function avatarPalmLocal(side:1|-1,weight:number):readonly [number,number,number] {
  const x=side>0?.596:-.616,y=side>0?1.301:1.298,z=side>0?.166:.145;
  const dx=x-side*AVATAR_SHOULDER_X,dy=y-AVATAR_SHOULDER_Y;
  const turn=side*.89*weight,c=Math.cos(turn),s=Math.sin(turn);
  const rx=c*dx-s*dy,ry=s*dx+c*dy;
  const dz=z-AVATAR_SHOULDER_Z,tilt=.32*weight,ct=Math.cos(tilt),st=Math.sin(tilt);
  return [side*AVATAR_SHOULDER_X+rx,AVATAR_SHOULDER_Y+ct*ry-st*dz,AVATAR_SHOULDER_Z+st*ry+ct*dz];
}

/** Compatible with the packed vertex rig: XY offsets from the shoulder,
 * then a small forward/palm tilt across the author's already fitted form. */
export const AVATAR_ARTICULATION=/* glsl */`
  } else if (tag==${AVATAR_ARM_TAG}.) {
    float side=sign(position.x);
    float hand=0.;
    #ifdef MARCH_SIGNATURE
      if(instanceSignature.z==${AVATAR_SIGNATURE_MARKER}. && !falling)
        hand=side>0.?instanceSignature.x:instanceSignature.y;
    #endif
    // A small weighted wrist rotation is blended into the existing fitted
    // glove and forearm vertices before the rigid shoulder lift.
    float wristWeight=smoothstep(.285,.424,abs(travel.x));
    vec2 wristLocal=position.yz-vec2(${AVATAR_PALM_Y},.155);
    mat2 wrist=marchTurn(-.37*hand*wristWeight);
    vec2 wristDelta=wrist*wristLocal-wristLocal;
    transformed.yz+=wristDelta;
    posedNormal.yz=wrist*posedNormal.yz;
    mat2 shoulder=marchTurn(side*.89*hand);
    vec2 shoulderLocal=travel+vec2(0.,wristDelta.x);
    vec2 raised=shoulder*shoulderLocal;
    transformed.xy+=raised-shoulderLocal;
    posedNormal.xy=shoulder*posedNormal.xy;
    vec2 forward=vec2(raised.y,transformed.z-${AVATAR_SHOULDER_Z});
    mat2 tilt=marchTurn(.32*hand);
    transformed.yz+=tilt*forward-forward;
    posedNormal.yz=tilt*posedNormal.yz;
    // Keep an uncharged arm gently afloat without implying a strike.
    transformed.y+=.012*sin(uMarchTime*2.15+side*.4)*(1.-hand)*wristWeight;
`;
