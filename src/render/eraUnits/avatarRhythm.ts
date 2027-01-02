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

/** Single figure-eight conductor phrase, authored only for the Avatar.
 * Two phase-offset palms trace different continuous loops. The existing
 * confirmed six-wave gesture owns the full silhouette at each peak.
 * These are animation angles only; no simulation, event or world position.
 */
const clamp01=(n:number)=>Math.max(0,Math.min(1,n));
function smoothstep(a:number,b:number,x:number):number {
  const t=clamp01((x-a)/(b-a));return t*t*(3-2*t);
}
export function avatarConductorAngles(side:1|-1,seconds:number,packedPhase:number,weight=0,pairedWeight=0,drive=0):readonly [number,number,number] {
  if(![seconds,packedPhase,weight,pairedWeight,drive].every(Number.isFinite))return [0,0,0];
  const t=1.65*seconds+.19*packedPhase+(side>0?.27:2.11);
  const idle=(1-smoothstep(.10,.78,Math.max(weight,pairedWeight)))*(1-.70*clamp01(drive));
  if(idle===0)return [0,0,0];
  return [side*(.18+.23*Math.sin(t))*idle,.36*Math.sin(2*t+.35)*idle,.35*Math.cos(t+.52)*idle];
}
/** Local decorative palm centre matching the conductor's shoulder and palm
 * envelope. Like avatarPalmLocal, the close/combat anchor is approximate;
 * native body tilt/bob is applied separately by scene presentation. */
export function avatarConductorPalmLocal(side:1|-1,seconds:number,packedPhase:number,weight=0,pairedWeight=0,drive=0):readonly [number,number,number] {
  const [roll,pitch,wrist]=avatarConductorAngles(side,seconds,packedPhase,weight,pairedWeight,drive);
  const x=side>0?.596:-.616,y=side>0?1.301:1.298,z=side>0?.166:.145;
  const w=smoothstep(.285,.424,Math.abs(x-side*AVATAR_SHOULDER_X));
  const yawW=(-.37*weight+wrist)*w, wc=Math.cos(yawW),ws=Math.sin(yawW);
  const wy=y-AVATAR_PALM_Y,wz=z-.155;
  const dy=y+wc*wy-ws*wz-wy-AVATAR_SHOULDER_Y;
  const dz=z+ws*wy+wc*wz-wz-AVATAR_SHOULDER_Z;
  const dx=x-side*AVATAR_SHOULDER_X,turn=side*.89*weight+roll,c=Math.cos(turn),s=Math.sin(turn);
  const rx=c*dx-s*dy,ry=s*dx+c*dy,tilt=.32*weight+pitch,ct=Math.cos(tilt),st=Math.sin(tilt);
  return [side*AVATAR_SHOULDER_X+rx,AVATAR_SHOULDER_Y+ct*ry-st*dz,AVATAR_SHOULDER_Z+st*ry+ct*dz];
}

/** Compatible with the packed vertex rig: XY offsets from the shoulder,
 * then a small forward/palm tilt across the author's already fitted form. */
export const AVATAR_ARTICULATION=/* glsl */`
  } else if (tag==${AVATAR_ARM_TAG}.) {
    float side=sign(position.x);
    float hand=0., conductor=0.;
    #ifdef MARCH_SIGNATURE
      if(instanceSignature.z==${AVATAR_SIGNATURE_MARKER}. && !falling){
        hand=side>0.?instanceSignature.x:instanceSignature.y;
        conductor=(1.-smoothstep(.10,.78,max(instanceSignature.x,instanceSignature.y)))*(1.-.70*clamp(drive,0.,1.));
      }
    #endif
    // The asymmetric figure-eight lives on the existing display clock and
    // deterministic animation phase. Exactly zero at either release crest.
    float phrase=1.65*uMarchTime+.19*phase+(side>0.?.27:2.11);
    float conductorRoll=side*(.18+.23*sin(phrase))*conductor;
    float conductorTilt=.36*sin(2.*phrase+.35)*conductor;
    float conductorWrist=.35*cos(phrase+.52)*conductor;
    // A small weighted wrist rotation is blended into the existing fitted
    // glove and forearm vertices before the rigid shoulder lift.
    float wristWeight=smoothstep(.285,.424,abs(travel.x));
    vec2 wristLocal=position.yz-vec2(${AVATAR_PALM_Y},.155);
    mat2 wrist=marchTurn((-.37*hand+conductorWrist)*wristWeight);
    vec2 wristDelta=wrist*wristLocal-wristLocal;
    transformed.yz+=wristDelta;
    posedNormal.yz=wrist*posedNormal.yz;
    mat2 shoulder=marchTurn(side*.89*hand+conductorRoll);
    vec2 shoulderLocal=travel+vec2(0.,wristDelta.x);
    vec2 raised=shoulder*shoulderLocal;
    transformed.xy+=raised-shoulderLocal;
    posedNormal.xy=shoulder*posedNormal.xy;
    vec2 forward=vec2(raised.y,transformed.z-${AVATAR_SHOULDER_Z});
    mat2 tilt=marchTurn(.32*hand+conductorTilt);
    transformed.yz+=tilt*forward-forward;
    posedNormal.yz=tilt*posedNormal.yz;
    // Keep an uncharged arm gently afloat without implying a strike.
    transformed.y+=.012*sin(uMarchTime*2.15+side*.4)*(1.-hand)*wristWeight;
`;
