import type {TerminalContactSide} from "./terminalContactSide";
import {corpseVisible,type DeathSignature} from "./deathSignatures";
import {addPerformanceAlternate} from "./signatures/performanceAlternates";
import type { BufferAttribute } from "three";
import { AVATAR_SIGNATURE_MARKER, sampleAvatarRhythm } from "./eraUnits/avatarRhythm";
import { EntityFlag } from "../sim/worldState";
import { SCALE } from "../sim/math/fixed";
import { ORDER_ATTACK, ORDER_ATTACK_MOVE, ORDER_PATROL, ORDER_HOLD } from "../sim/pathing/session";
import { SIM_TICK_HZ } from "../sim/world/clock";
import { NavalOrder } from "../sim/world/navalOrders";
import { ANIM_BIT_ATTACKING, ANIM_BIT_CAST, ANIM_BIT_DELAY, ANIM_BIT_MOVING } from "../sim/world/siteDisplay";
import { MARCH_KIND, FOOT_RIG, marchPhase, type MarchRig } from "./marchRig";
import type { SnapshotEntity } from "./types";
import { isPoseDiscontinuity } from "./poseContinuity";
import { sampleMotionSignature,setSignatureValues,type MotionSignatureProfile } from "./motionSignatures";
import type {LocalSignatureRecipe} from "./signatures/signatureRecipe";
import {observedContinuousTransportMotion,observedSignatureContinuity,observedSignatureSignal} from "./signatures/observedSignals";
import {sampleObservedSignaturePose,sampleReconTravelPose} from "./signatures/observedSignatureRecipes";

export type MarchActionStyle = "legacy" | "melee" | "ranged" | "work" | "support";
const TAU=2*Math.PI;

interface Pose {
  type:number;
  owner:number;
  tick:number;
  span:number;
  priorSpan:number;
  x:number;
  z:number;
  heading:number;
  priorHeading:number;
  turn:number;
  entry:number;
  distance:number;
  step:number;
  weight:number;
  priorWeight:number;
  bank:number;
  priorBank:number;
  phase:number;
  cooldown:number;
  contact:number;
  releaseOrdinal:number;
  period:number;
  prep:number;
  priorPrep:number;
  engage:number;
  hp:number;
  hpMax:number;
  hit:number;
  severity:number;
  carry:number;
  work:number;
  haul:number;
  cast:number;
  drawn:number;
  driveX:number;
  driveY:number;
  gesture:number;
  observed?:{row:SnapshotEntity;tick:number;cue:number;lastGain:number};
  avatar?:{visible:boolean;cue:number;order:number|undefined};
}

interface Fall {
  terminalSide?:TerminalContactSide|undefined;
  signature?:number|undefined;
  visualTurn?:number|undefined;
  type:number;
  owner:number;
  x:number;
  z:number;
  facing:number;
  tick:number;
  duration:number;
  driveX:number;
  driveY:number;
  gesture:number;
}

function ease(t:number):number { return t*t*(3-2*t); }

// Keep a live guard between releases. Anticipation approaches zero from
// below; it cannot play the strike, even if a target is lost at the last tick.
function prepare(p:Pose, order:number|undefined, moving:boolean, remaining:number, tick:number):number {
  if (!p.engage && !p.period && order!==ORDER_ATTACK) return 0;
  const approach = order===ORDER_ATTACK && p.step>0;
  const exchanging = !moving && tick-p.contact<=p.period &&
    (order===ORDER_ATTACK || order===ORDER_ATTACK_MOVE || order===ORDER_PATROL || order===ORDER_HOLD);
  const target = exchanging ? 1 : approach ? .46 : 0;
  p.engage+=Math.max(-.37*p.span,Math.min(.24*p.span,target-p.engage));
  if (!p.engage || (moving && !p.step)) return 0;
  const guard = p.engage*(.57+.112*Math.sin(tick*.211+p.phase*TAU));
  const window = Math.min(14,p.period*.46);
  if (!exchanging || !remaining || remaining>=window) return -guard;
  const top = window*.34;
  if (remaining<top) return -ease(remaining/top);
  return -guard-(1-guard)*ease((window-remaining)/(window-top));
}

function actionAt(p:Pose, frame:number, fraction:number, style:MarchActionStyle, rig:MarchRig):number {
  const age = frame - p.contact;
  if (style === "legacy") {
    const recovery = Math.max(0,1-Math.max(0,age)/6);
    return recovery*recovery;
  }
  if (frame-p.cast < 16) {
    const t = Math.max(0,(frame-p.cast+1)/17);
    return t < .26 ? ease(t/.26) : ease((1-t)/.74);
  }
  if (style==="work" || style==="support") return 0;
  const melee = style === "melee";
  const guard = melee ? .86 : .74;
  const ready = (p.priorPrep+(p.prep-p.priorPrep)*fraction)*guard;
  if (!p.period) return ready;
  // Playback is one worker packet behind. Spend that interpolation interval
  // driving through contact *only* after the native release has arrived.
  if (age < 0) return p.priorPrep*guard*(1-fraction)+.9*fraction;
  const recovery = rig.recovery ?? (melee ? 14 : 9);
  const duration = Math.min(recovery, p.period*.68);
  if (age < duration) {
    const follow = Math.min(duration*.35,recovery>=16 ? 3 : melee ? 2 : 1.35);
    if (age < follow) return .9+.1*ease(age/follow);
    return ready+(1-ready)*ease((duration-age)/(duration-follow));
  }
  return ready;
}

/** Unwrap close to the current course. Limit turn rate, never displacement:
 * the centre, ring and selection all interpolate the same two native points.
 * The incoming tangent preserves speed through successive waypoints. Remove
 * it on reversal so the model never starts a new order by turning away. */
function steer(p:Pose, target:number, rig:MarchRig, immediate:boolean):void {
  let delta = target-p.heading;
  if (delta>Math.PI || delta< -Math.PI) delta-=Math.round(delta/TAU)*TAU;
  const limit=rig.turn*p.span;
  const amount=Math.abs(delta);
  const response=amount<.04 || p.span>1 ? 1 : rig.kind>=MARCH_KIND.vessel ? .58 : .78;
  // Rate is measured per native step rather than per packet; preserve the
  // incoming tangent over a coalesced packet. A legitimate reversal starts
  // immediately toward the new native heading, but does not instantaneously
  // accelerate from the opposite direction. No position or order changes.
  const previousRate=p.turn/Math.max(1,p.priorSpan);
  const continuing=delta*previousRate>0;
  const acceleration=rig.turn*.56*p.span;
  const accelerated=Math.min(limit, continuing ? Math.abs(previousRate)*p.span+acceleration : acceleration);
  const step = immediate ? delta : Math.max(-accelerated,Math.min(accelerated,delta*response));
  const incoming=previousRate*p.span;
  p.entry = immediate || step*incoming<=0 ? 0 : Math.abs(incoming)<2*Math.abs(step) ? incoming : 2*step;
  p.priorHeading=p.heading;
  p.turn = immediate ? 0 : step;
  p.heading = step===delta ? target : target+(step-delta);
  if(rig.kind<=MARCH_KIND.horse) {
    // The hem follows the actual change of heading. The residual is
    // visual only and dies away while the feet can already be at rest.
    p.priorBank=p.bank;
    p.bank=immediate ? 0 : Math.max(-1,Math.min(1,.69*p.bank+.68*step));
    if(Math.abs(p.bank)<.005)p.bank=0;
    return;
  }
  if (rig.kind<MARCH_KIND.vessel) return;
  p.priorBank=p.bank;
  const bank = p.step>0 && !immediate ? Math.min(.151,Math.max(-.151,step*.94)) : 0;
  p.bank=Math.abs(p.bank)<.00025 && !bank ? 0 : p.bank*.63+bank;
}

/** One compact state per visible slot. No per-draw allocation and no writes
 * to simulation, selection or snapshot data. */
export class MarchPoses {
  private readonly live:(Pose|undefined)[]=[];
  private readonly signatureScratch=new Float32Array(4);
  readonly fallen:Fall[]=[];
  /** Visual heading of the most recent write, shared by model and contact. */
  facingRad=0;
  /** Current sampled native presentation heading. Read-only accessor lets
   * confirmed contact art use the same rendered body orientation at the
   * completed tick, without advancing pose or simulation state. */
  displayHeading(slot:number):number|undefined {
    const p=this.live[slot];return p?.tick===this.tick?p.heading:undefined;
  }

  /** The exact last retained visible pose used by a confirmed terminal fall. */
  terminalDisplayHeading(actor:SnapshotEntity):number|undefined {
    const p=this.live[actor.slot];return p?.owner===actor.owner&&p.type===actor.typeIndex&&p.tick===this.tick-1?p.heading:undefined;
  }

  /** Called only by the existing confirmed-death detector. Keep the final
   * painted pose independently of the slot, which may be reused next tick.
   * Distant losses still use normal impact VFX without retaining a model. */
  fall(input:SnapshotEntity,tick:number,limit:number,signature?:DeathSignature,terminalSide?:TerminalContactSide):void {
    const p=this.live[input.slot];
    if (!p || p.owner!==input.owner || p.type!==input.typeIndex || tick-p.tick!==1) return;
    this.live[input.slot]=undefined;
    if (tick-p.drawn>4 || this.fallen.length>=limit) return;
    this.fallen.push({
      type:p.type,owner:p.owner,x:p.x/SCALE,z:p.z/SCALE,facing:p.heading,tick,
      duration:signature?.code?Math.round(signature.duration*SIM_TICK_HZ):22+Math.floor(p.phase*6),driveX:p.driveX,driveY:p.driveY,gesture:p.gesture,signature:signature?.code,visualTurn:signature?.turn,terminalSide:signature?.code&&signature.code>2?terminalSide:undefined,
    });
  }
  cullSignatureFalls(fog:Uint8Array|undefined,width:number):void {
    for(let i=this.fallen.length-1;i>=0;i--){const f=this.fallen[i]!;if(f.signature&&!corpseVisible(fog,width,f.x,f.z))this.fallen.splice(i,1);}
  }
  private tick = -1;
  private priorTick = -1;

  begin(tick:number):void {
    if (tick === this.tick) return;
    if (tick < this.tick) {
      this.live.length=0;
      this.fallen.length=0;
      this.priorTick=-1;
    } else {
      this.priorTick=this.tick;
      for (let i=this.fallen.length-1;i>=0;i--) {
        const f=this.fallen[i]!;
        if (tick-f.tick>=f.duration) {
          const last=this.fallen.pop()!;
          if (i<this.fallen.length) this.fallen[i]=last;
        }
      }
    }
    if (tick % SIM_TICK_HZ === 0) {
      for (let id=0; id<this.live.length; id++) {
        const p=this.live[id];
        if (p && p.tick<tick-SIM_TICK_HZ) this.live[id]=undefined;
      }
    }
    this.tick=tick;
  }

  /** Observe every filtered packet, even when several precede a paint. */
  observe(input:SnapshotEntity,rig:MarchRig=FOOT_RIG,observedRecipe?:LocalSignatureRecipe,rawNative=false):Pose {
    const {slot,typeIndex,owner,posX,posY,facing,hp,hpMax,cooldownTicks=0,animBits=0,carryAmount=0}=input;
    const tick=this.tick;
    const avatarVisible=rig.avatarRhythm&&rawNative&&!!(input.flags&EntityFlag.Alive)&&hp>0&&
      !(input.flags&(EntityFlag.Stealthed|EntityFlag.Garrisoned|EntityFlag.HomeResident));
    let p=this.live[slot];
    if (!p || p.type!==typeIndex || p.owner!==owner || tick-p.tick>4 || p.tick<this.priorTick ||
        (tick>p.tick && isPoseDiscontinuity(posX-p.x,posY-p.z,tick-p.tick))) {
      // Never reconstruct a contact, walk or death from the far side of fog.
      this.live[slot]=p={
        type:typeIndex,owner,tick,span:1,priorSpan:1,x:posX,z:posY,heading:facing/SCALE,priorHeading:facing/SCALE,turn:0,entry:0,distance:0,step:0,
        weight:0,priorWeight:0,bank:0,priorBank:0,
        phase:marchPhase(slot),
        cooldown:cooldownTicks,contact:-100,releaseOrdinal:0,period:0,prep:0,priorPrep:0,engage:0,
        hp,hpMax,hit:-100,severity:0,carry:carryAmount,work:-100,haul:-100,cast:-100,
        drawn:-100,driveX:0,driveY:0,gesture:0,
      };
      if(observedRecipe)p.observed={row:input,tick,cue:-100,lastGain:-100};
      if(rig.avatarRhythm)p.avatar={visible:!!avatarVisible,cue:-100,order:input.orderType};
      return p;
    }
    if (p.tick===tick) return p;
    // Only the explicit raw native observer supplies a recipe. Interpolated
    // fallback rows cannot manufacture or extend a source cue.
    if(observedRecipe){
      const history=p.observed,signal=observedRecipe.signal;
      if(!history||!observedSignatureContinuity(history.row,input,history.tick,tick))p.observed={row:input,tick,cue:-100,lastGain:-100};
      else {
        if(signal==="transportArrival"){
          if(history.lastGain===tick-1&&observedSignatureSignal(history.row,input,history.tick,tick,signal))history.cue=tick;
          history.lastGain=observedContinuousTransportMotion(history.row,input,history.tick,tick)?tick:-100;
        }else if((signal==="cast"||signal==="work"||signal==="travel"||signal==="supportArrival")&&observedSignatureSignal(history.row,input,history.tick,tick,signal)){
          if(signal==="cast"||signal==="supportArrival"||tick-history.lastGain>=14)history.cue=tick;
          history.lastGain=tick;
        }
        if((signal==="supportArrival"||signal==="transportArrival")&&(animBits&ANIM_BIT_MOVING))history.cue=-100;
        history.row=input;history.tick=tick;
      }
    }else if(p.observed)delete p.observed;
    p.priorSpan=p.span;
    p.span=tick-p.tick;
    const moving=!!(animBits & ANIM_BIT_MOVING);
    const dx=posX-p.x, dz=posY-p.z;
    // Do not march in place against an obstruction, run through a teleport
    // or count knockback, idle formation offsets or a camera redraw as steps.
    const delta=moving ? Math.sqrt(dx*dx+dz*dz)/SCALE : 0;
    p.step=delta<=1.5*p.span ? delta : 0;
    p.distance+=p.step;
    p.priorWeight=p.weight;
    // A native moving flag by itself is not a full walking stride: the
    // renderer receives tiny real corrections near stops or congestion.
    // Keep the distance phase exact, but let visible gait amplitude follow
    // measured speed. At normal travel the familiar full stride remains.
    const fullStride=(rig.kind<=MARCH_KIND.walker?.045:.025)*p.span;
    // Common stationary/full-stride cases need neither division nor easing.
    const targetWeight=p.step<=0 ? 0 : p.step>=fullStride ? 1 : ease(p.step/fullStride);
    if(targetWeight!==p.weight){
      const change=(targetWeight>p.weight?.5:.34)*p.span;
      p.weight+=Math.max(-change,Math.min(change,targetWeight-p.weight));
    }
    p.x=posX; p.z=posY;

    p.priorPrep=p.prep;
    const delay=animBits & ANIM_BIT_DELAY;
    if (!delay && cooldownTicks>p.cooldown && (animBits & ANIM_BIT_ATTACKING)) {
      p.contact=tick;
      p.releaseOrdinal++;
      p.period=cooldownTicks;
    }
    if(rig.avatarRhythm){
      const state=p.avatar??{visible:false,cue:-100,order:undefined};
      const order=input.orderType;
      const cancels = (order===0 && state.order!==undefined && state.order!==0) ||
        (order!==undefined && order!==0 && order!==ORDER_ATTACK && order!==ORDER_ATTACK_MOVE &&
         order!==ORDER_HOLD && order!==ORDER_PATROL);
      if(!avatarVisible || !state.visible || moving || delay || cancels)state.cue=-100;
      else if(p.contact===tick)state.cue=tick;
      state.visible=!!avatarVisible;state.order=order;p.avatar=state;
    }
    if (animBits & ANIM_BIT_CAST) p.cast=tick;
    const heading=facing/SCALE;
    if (heading!==p.heading || p.turn || p.bank || p.priorBank) {
      steer(p,heading,rig,p.contact===tick || p.cast===tick || delta>1.5*p.span);
    }
    if (delay) p.engage=0;
    p.prep=delay ? 0 : prepare(p,input.orderType,moving,cooldownTicks,tick);
    if (hpMax===p.hpMax && hp<p.hp && hp>0) {
      p.hit=tick;
      p.severity=Math.min(1,.54+3*(p.hp-hp)/Math.max(1,hpMax));
    }
    // The final catch changes the order to FishDropoff on that same
    // tick. Let the tackle finish lifting as the laden hull heads home.
    const returning=input.orderType===NavalOrder.FishDropoff && carryAmount>0;
    if (!returning && (input.orderType!==NavalOrder.Fishing || moving || carryAmount<p.carry)) p.work=-100;
    else if (!moving && carryAmount>p.carry) {
      if (tick-p.work>=14) p.haul=tick;
      p.work=tick;
    }
    p.carry=carryAmount; p.cooldown=cooldownTicks; p.hp=hp; p.hpMax=hpMax; p.tick=tick;
    return p;
  }

  write(input:SnapshotEntity, frame:number, attr:BufferAttribute, index:number, style:MarchActionStyle="legacy",
    flinch=false, supportPulse=0, rig:MarchRig=FOOT_RIG):number {
    const known=this.live[input.slot];
    const p=known && known.tick===this.tick && known.type===input.typeIndex && known.owner===input.owner ?
      known : this.observe(input,rig);
    const behind=Math.max(0,Math.min(1,(p.tick-frame)/p.span));
    // A native paint at the boundary must reproduce the previously painted
    // heading exactly (including the floating-point representation). This
    // keeps repeated/coalesced packet drawing deterministic through a seam.
    this.facingRad=p.turn ? (behind===1 ? p.priorHeading : p.heading-p.turn*behind+(p.entry-p.turn)*(1-behind)*behind*behind) : p.heading;
    const weight=p.weight+(p.priorWeight-p.weight)*behind;
    let action=actionAt(p,frame,1-behind,style,rig);
    if (style==="work" && frame-p.work<14) {
      // Several consecutive gains belong to the same haul, not 20 restarts/s.
      const wave=Math.sin(Math.max(0,frame-p.haul)*Math.PI/14);
      const start=ease(Math.max(0,Math.min(1,frame-p.haul+1)));
      action=(.36+.63*wave*wave)*start*Math.min(1,(14-frame+p.work)/4);
    }
    if (style==="support" && !((input.animBits??0)&ANIM_BIT_MOVING)) action=Math.max(action,supportPulse);
    const t=frame-p.hit;
    const hit=flinch && t<5 ? p.severity*(t<.65 ? ease(Math.max(0,(t+1)/1.65)) : ease((5-t)/4.35)) : 0;
    const kind=rig.kind;
    const variant=rig.variant ?? 0;
    let x:number, y:number, stride=0;
    const tiles=p.distance-p.step*behind;
    if (kind<=MARCH_KIND.walker) {
      // Triangle motion translates the planted sole back at the same rate
      // the actor advances. The other foot clears the ground on the return.
      if (weight>0) {
        const cycles=tiles/rig.cycle+p.phase;
        const u=cycles-Math.floor(cycles);
        const swing=1-Math.abs(4*u-2);
        // Ease the last four percent of either end of the step to a stop.
        // Leave the load-bearing middle of each foot plant linear.
        const end=Math.max(0,Math.abs(swing)-.92);
        x=(swing-Math.sign(swing)*6.25*end*end)*weight;
        y=Math.sin(TAU*u)*weight;
        stride=.18*x;
      } else {
        x=y=0;
      }
      if (weight<1) {
        // Crossfade breathing and foot clearance through starts and stops.
        // Leave the low bits for signed lift, in [-1,1]. Full-speed travel
        // needs no packing and no idle sine.
        const breath=Math.sin(frame*.13+p.phase*TAU)*(1-weight);
        y+=4*(513+Math.round(512*breath));
      }
      // Separate ranges for the different chassis. The shader removes this
      // integer before applying any stride. Keep the four-float attribute.
      x+=4*variant;
      // Foot and horse variants use only [-1,5]. The next signed band
      // carries turn momentum without changing the CPU stride or heading.
      if(kind<=MARCH_KIND.horse && (p.bank || p.priorBank)){
        x+=16*Math.round(64*(p.bank+(p.priorBank-p.bank)*behind));
      }
    } else {
      const bank=p.bank+(p.priorBank-p.bank)*behind;
      x=kind>=MARCH_KIND.air ? bank : (tiles/rig.cycle%1)*TAU;
      // Preserve a stable bob/rotor offset independently of drive speed.
      // Oars need the drive angle as well as roll: use a 4-bit independent
      // swell phase and signed turn, with the low bit left for speed.
      y=kind===MARCH_KIND.vessel
        ? 2*(Math.floor(p.phase*16)+16*(16+Math.round(bank*36)))+weight
        : 2*Math.floor(p.phase*64)+weight;
      y+=2048*variant;
    }
    p.drawn=p.tick;
    p.driveX=x;
    p.driveY=y;
    p.gesture=action;
    // Same four floats at every detail level, including concealed meshes.
    if (attr.itemSize>=4) attr.setXYZW(index,x,y,action,kind*2+hit);
    else attr.setXYZ(index,x,y,action);
    return stride;
  }
  /** Optional extra pose stream. Called only after the normal pose write on
   * an opted-in kit. Slot continuity/fog reset remains the existing observer. */
  writeSignature(input:SnapshotEntity,frame:number,attr:BufferAttribute,index:number,profile:MotionSignatureProfile,rig:MarchRig):boolean {
    const p=this.live[input.slot];
    if(rig.avatarRhythm&&profile.recipe?.gestureId==="avatar_reformation"){
      const state=p?.avatar;
      const visible=!!(input.flags&EntityFlag.Alive)&&input.hp>0&&!(input.flags&(EntityFlag.Stealthed|EntityFlag.Garrisoned|EntityFlag.HomeResident));
      if(!p||p.tick!==this.tick||p.owner!==input.owner||p.type!==input.typeIndex||!state?.visible||!visible)
        return setSignatureValues(attr,index,0,0,0,0);
      sampleAvatarRhythm(frame-state.cue,Math.max(0,-p.gesture),this.signatureScratch);
      const v=this.signatureScratch;
      // A constant marker admits the visible Avatar's idle choreography
      // without changing per-frame attribute bytes or native cue weights.
      return setSignatureValues(attr,index,v[0]!,v[1]!,AVATAR_SIGNATURE_MARKER,v[3]!);
    }
    if(!p||p.tick!==this.tick||p.owner!==input.owner||p.type!==input.typeIndex||(p.gesture===0&&profile.observed?.signal!=="travel"&&profile.observed?.signal!=="supportArrival"&&profile.observed?.signal!=="transportArrival"))return setSignatureValues(attr,index,0,0,0,0);
    const recovery=Math.min(rig.recovery??10,p.period*.68);
    const behind=Math.max(0,Math.min(1,(p.tick-frame)/p.span));
    const weight=p.weight+(p.priorWeight-p.weight)*behind;
    const ordinal=p.gesture<0?p.releaseOrdinal+1:p.releaseOrdinal;
    if(profile.observed){
      const history=p.observed;
      const age=history&&history.tick===this.tick?frame-history.cue:Infinity;
      if(profile.observed.signal==="travel")sampleReconTravelPose(profile.observed,age,weight,this.signatureScratch);
      else sampleObservedSignaturePose(profile.observed,p.gesture,age,profile.observed.signal==="cast"?16:14,weight,ordinal,this.signatureScratch);
    }else {
      const age=p.releaseOrdinal?frame-p.contact:Infinity;
      sampleMotionSignature(profile,p.gesture,age,recovery,weight,ordinal,this.signatureScratch);
      // An incoming visible hit retains its existing flinch and the exact
      // native contact frame retains its original pose. Only the already
      // authoritative local preparation/recovery may choose an alternate.
      if(frame-p.hit>=5)addPerformanceAlternate(profile.name,p.gesture,age,recovery,weight,ordinal,this.signatureScratch);
    }
    const v=this.signatureScratch;return setSignatureValues(attr,index,v[0]!,v[1]!,v[2]!,v[3]!);
  }

}
