import {describe,expect,it} from "vitest";
import {BufferAttribute} from "three";
import {SCALE} from "../sim/math/fixed";
import {ANIM_BIT_MOVING,ANIM_BIT_ATTACKING,ANIM_BIT_CAST} from "../sim/world/siteDisplay";
import {ORDER_MOVE,ORDER_ATTACK} from "../sim/pathing/session";
import {MarchPoses} from "./marchPoses";
import {marchRig} from "./marchRig";
import {interpolateSnapshots} from "./visibleSnapshot";
import type {RenderSnapshot,SnapshotEntity} from "./types";

const base:SnapshotEntity={slot:7,typeIndex:0,owner:0,flags:0,hp:100,hpMax:100,posX:40*SCALE,posY:40*SCALE,facing:0,orderType:ORDER_MOVE,animBits:ANIM_BIT_MOVING,cooldownTicks:0};
const turnDelta=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const fixture=(id:string)=>{
  const rig=marchRig(id),poses=new MarchPoses(),data=new BufferAttribute(new Float32Array(4),4);
  let row=base;
  const observe=(tick:number,fields:Partial<SnapshotEntity>)=>{
    row={...row,...fields};poses.begin(tick);return poses.observe(row,rig);
  };
  const paint=(tick:number)=>{poses.write(row,tick,data,0,"legacy",true,0,rig);return poses.facingRad;};
  return {rig,poses,observe,paint};
};
describe("generic native locomotion presentation",()=>{
  it.each(["legionary","bastion_knight","combat_walker","recon_jeep","main_battle_tank","war_trireme","fleet_carrier","biplane_fighter","attack_heli","supersonic_jet","hover_dreadnought"])("%s turns gradually immediately, preserving native travelled distance",id=>{
    const f=fixture(id);f.observe(0,{});
    let position=base.posX;
    let before=f.paint(0);
    for(let i=1;i<=16;i++){
      position+=SCALE/8;
      const p=f.observe(i,{posX:position,facing:Math.round(Math.PI*SCALE)});
      expect(p.distance).toBeCloseTo(i/8,9);
      expect(p.x).toBe(position);
      const end=f.paint(i);
      if(i===1)expect(Math.abs(turnDelta(before,end))).toBeGreaterThan(0);
      expect(Math.abs(turnDelta(before,end))).toBeLessThanOrEqual(f.rig.turn+1e-8);
      before=end;
    }
  });
  it.each(["legionary","bastion_knight","combat_walker"])("%s eases low-speed corrections, resumes and plants on stop",id=>{
    const f=fixture(id);f.observe(0,{});
    let position=base.posX;
    for(let i=1;i<=6;i++){
      position+=64;const p=f.observe(i,{posX:position});
      expect(p.weight).toBeLessThan(.02);
    }
    for(let i=7;i<=9;i++){
      position+=SCALE/8;const p=f.observe(i,{posX:position});
      if(i===9)expect(p.weight).toBe(1);
    }
    let distance=0;
    for(let i=10;i<=13;i++){
      const p=f.observe(i,{animBits:0});
      if(i===10)distance=p.distance;
      expect(p.distance).toBe(distance);
      if(i===13)expect(p.weight).toBe(0);
    }
  });
  it("uses the exact prior presentation sample through a seam and a coalesced packet",()=>{
    const f=fixture("legionary");
    f.observe(0,{facing:Math.round((Math.PI-.03)*SCALE)});
    const prior=f.paint(0);
    f.observe(1,{facing:Math.round((-Math.PI+.04)*SCALE),posX:base.posX+SCALE/8});
    expect(f.paint(0)).toBe(prior);
    const end=f.paint(1);
    f.observe(4,{facing:Math.round((-Math.PI+.8)*SCALE),posX:base.posX+SCALE/2});
    expect(f.paint(1)).toBe(end);
    expect(f.paint(1)).toBe(end);
  });
  it("reverses immediately toward the changed native heading without overshoot",()=>{
    const f=fixture("legionary");f.observe(0,{});
    f.observe(1,{posX:base.posX+SCALE/8,facing:SCALE});
    const old=f.paint(1);
    f.observe(2,{posX:base.posX,facing:-SCALE});
    const end=f.paint(2);
    expect(turnDelta(old,end)).toBeLessThan(0);
    expect(end).toBeGreaterThan(-1);
  });
  it("does not alter the actual native interpolation of position",()=>{
    const s=(tick:number,e:SnapshotEntity):RenderSnapshot=>({tick,entities:[e],resources:[],buildings:[],playerCivIndex:[0]});
    const to={...base,posX:base.posX+SCALE/2,posY:base.posY-SCALE/4};
    const blended=interpolateSnapshots(s(0,base),s(1,to),.5).entities[0]!;
    expect(blended.posX).toBe(base.posX+SCALE/4);expect(blended.posY).toBe(base.posY-SCALE/8);
  });
  it("resets a distant same-slot discontinuity without a smear",()=>{
    const f=fixture("legionary");f.observe(0,{});
    f.observe(1,{posX:base.posX+20*SCALE,facing:SCALE});
    expect(f.paint(1)).toBe(1);
  });
  it("preserves immediate confirmed native contact facing",()=>{
    const f=fixture("legionary");f.observe(0,{orderType:ORDER_ATTACK,animBits:0});
    f.observe(1,{facing:SCALE,animBits:ANIM_BIT_ATTACKING,cooldownTicks:24});
    expect(f.paint(1)).toBe(1);
  });
  it("preserves immediate confirmed native cast facing",()=>{
    const f=fixture("legionary");f.observe(0,{orderType:ORDER_ATTACK,animBits:0});
    f.observe(1,{facing:SCALE,animBits:ANIM_BIT_CAST});
    expect(f.paint(1)).toBe(1);
  });
});
