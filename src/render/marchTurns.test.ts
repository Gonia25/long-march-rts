import { BufferAttribute } from "three";
import { describe, expect, it } from "vitest";
import { SCALE } from "../sim/math/fixed";
import { ORDER_ATTACK, ORDER_MOVE } from "../sim/pathing/session";
import { ANIM_BIT_ATTACKING, ANIM_BIT_DELAY, ANIM_BIT_MOVING } from "../sim/world/siteDisplay";
import { MarchPoses, type MarchActionStyle } from "./marchPoses";
import { marchRig } from "./marchRig";
import type { SnapshotEntity } from "./types";

const delta=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));

function probe(id:string,style:MarchActionStyle="ranged") {
  const poses=new MarchPoses(),rig=marchRig(id);
  const data=new BufferAttribute(new Float32Array(4),4);
  let actor:SnapshotEntity={slot:9,owner:0,typeIndex:24,posX:SCALE,posY:SCALE,
    hp:100,hpMax:100,facing:0,flags:0};
  function step(tick:number,facing:number,move=true,fields?:Partial<SnapshotEntity>) {
    actor={...actor,facing:Math.round(facing*SCALE),orderType:ORDER_MOVE,
      posX:actor.posX+(move?Math.round(.13*SCALE*Math.cos(facing)):0),
      posY:actor.posY+(move?Math.round(.13*SCALE*Math.sin(facing)):0),
      cooldownTicks:0,animBits:move?ANIM_BIT_MOVING:0,...fields};
    poses.begin(tick);
    poses.observe(Object.freeze(actor),rig);
  }
  function draw(frame:number) {
    poses.write(actor,frame,data,0,style,true,0,rig);
    return {facing:poses.facingRad,x:data.getX(0),y:data.getY(0),gesture:data.getZ(0)};
  }
  return {poses,rig,step,draw};
}

describe("responsive headings across native packet boundaries",()=>{
  it.each(["supersonic_jet","biplane_bomber","attack_heli","sensor_drone","obs_balloon",
    "war_trireme","fleet_carrier","drone_sub","grav_skimmer","main_battle_tank",
    "bastion_knight","combat_walker","singularity_colossus","legionary"])(
    "takes the short arc and responds during a turn, independent of paint frequency (%s)",id=>{
      const {step,draw,rig}=probe(id),sparse=probe(id);
      let prior=0;
      for(let t=0;t<20;t++){
        const target=t===0?3.11:t===1?-3.08:t<4?-.24:-2.89;
        step(t,target);sparse.step(t,target);
        if(t===0){prior=draw(t).facing;continue;}
        expect(Math.abs(delta(prior,draw(t-1).facing))).toBeLessThan(1e-8);
        const before=prior;
        for(let i=1;i<=6;i++){
          const current=draw(t-1+i/6);
          const movement=delta(prior,current.facing);
          const goal=delta(prior,target);
          expect(movement*goal).toBeGreaterThanOrEqual(-1e-8);
          expect(Math.abs(movement)).toBeLessThan(rig.turn*.25);
          if(Math.abs(goal)>.05)expect(Math.abs(movement)).toBeGreaterThan(.00001);
          prior=current.facing;
        }
        expect(Math.abs(delta(before,prior))).toBeLessThanOrEqual(rig.turn+1e-8);
        if(t===1)expect(delta(before,prior)).toBeGreaterThan(0);
        if(t===4 || t===19)expect(draw(t)).toEqual(sparse.draw(t));
      }
      expect(prior).toBeCloseTo(-2.89,4);
    });

  it("aims a real release immediately, while delays, loss of sight and replay reset never manufacture one",()=>{
    const {step,draw,poses}=probe("war_galleon");
    const hit={orderType:ORDER_ATTACK,animBits:ANIM_BIT_ATTACKING,cooldownTicks:23};
    step(1,0); step(2,2.9);
    step(3,-1,false,{...hit,animBits:ANIM_BIT_ATTACKING|ANIM_BIT_DELAY});
    expect(draw(3).gesture).toBe(0);
    expect(draw(3).facing).not.toBeCloseTo(-1);
    step(4,.3,false,{...hit,cooldownTicks:27});
    expect(draw(3.05).facing).toBeCloseTo(.3,4);
    expect(draw(4).gesture).toBeGreaterThan(.8);
    poses.begin(5);
    step(6,-2,false,hit);
    expect(draw(6).facing).toBeCloseTo(-2);
    expect(draw(6).gesture).toBe(0);
    step(1,2.2,false,hit);
    expect(draw(1).facing).toBeCloseTo(2.2);
    expect(draw(1).gesture).toBe(0);
  });

  it("levels out after a stop; a repeated paint or target change cannot induce a bank",()=>{
    const {step,draw}=probe("prop_interceptor");
    step(0,0);
    for(let i=1;i<=6;i++)step(i,.21*i);
    const atSix=draw(6);
    expect(atSix.x).toBeGreaterThan(.25);
    step(7,-1.7,false);
    expect(draw(6)).toEqual(atSix);
    let bank=atSix.x;
    for(let i=7;i<=24;i++) {
      if(i>7)step(i,-1.7,false);
      const current=draw(i);
      expect(current.x).toBeGreaterThanOrEqual(0);
      expect(current.x).toBeLessThanOrEqual(bank);
      bank=current.x;
    }
    expect(bank).toBe(0);
  });
});

describe("guard, recovery and reordering",()=>{
  it.each(["shortbowman","legionary","horse_archer","trebuchet","torsion_catapult",
    "heavy_howitzer","combat_walker","stellar_siege_titan","singularity_colossus"])(
    "carries through a real exchange, then accepts movement while recovering (%s)",id=>{
      const {step,draw}=probe(id,id==="legionary"?"melee":"ranged");
      const order={orderType:ORDER_ATTACK,animBits:ANIM_BIT_ATTACKING};
      step(0,0,false);
      let prior=draw(0);
      for(let i=1;i<=55;i++){
        step(i,0,false,{...order,cooldownTicks:56-i});
        expect(draw(i-1).gesture).toBeCloseTo(prior.gesture,5);
        prior=draw(i);
        if(i===1)expect(prior.gesture).toBeGreaterThan(.8);
        if(i>=23 && i<54)expect(prior.gesture).toBeLessThan(-.25);
        if(i>=23)expect(prior.gesture).toBeLessThanOrEqual(0);
      }
      step(56,0,false,{...order,cooldownTicks:55});
      expect(draw(55).gesture).toBeCloseTo(prior.gesture,5);
      expect(draw(56).gesture).toBeGreaterThan(.8);
      step(57,1);
      expect(draw(56.5).facing).toBeGreaterThan(0);
      expect(draw(57).gesture).toBeGreaterThan(.8);
      for(let i=58;i<85;i++)step(i,1);
      expect(draw(84).gesture).toBe(0);
    });
});

describe("costume follow-through",()=>{
  it.each(["bastion_knight","legionary","exo_trooper"])("retains the original stride and variant on signed turns (%s)",id=>{
    const a=probe(id),straight=probe(id);
    let positive=false,negative=false,last=0;
    for(let tick=0;tick<36;tick++){
      // Axis-aligned legs keep identical fixed-point distances, independent
      // of the bearing. Interpolate through each transition.
      // Reverse the turn with a right angle, avoiding the ambiguous
      // direction of an exactly half-circle yaw after fixed-point rounding.
      const course=tick<3 || tick>=7 ? 0 : Math.PI/2;
      a.step(tick,course);straight.step(tick,0);
      for(const alpha of [.25,.5,1]){
        const sample=a.draw(tick-1+alpha),base=straight.draw(tick-1+alpha);
        const turn=Math.floor(sample.x/16+.5);
        positive||=turn>0;negative||=turn<0;last=turn;
        expect(Math.abs(turn)).toBeLessThanOrEqual(64);
        expect(sample.x-16*turn).toBeCloseTo(base.x,3);
        expect(sample.y).toBe(base.y);
        expect(sample.gesture).toBe(base.gesture);
      }
    }
    expect(positive&&negative).toBe(true);
    expect(last).toBe(0);
  });
});
