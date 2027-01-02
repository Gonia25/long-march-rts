import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { BufferAttribute, type InstancedMesh } from "three";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../sim/data/registry";
import { SCALE } from "../sim/math/fixed";
import { ORDER_ATTACK, ORDER_ATTACK_MOVE, ORDER_PATROL, ORDER_HOLD, ORDER_MOVE } from "../sim/pathing/session";
import { NavalOrder } from "../sim/world/navalOrders";
import { ANIM_BIT_ATTACKING, ANIM_BIT_CAST, ANIM_BIT_DELAY, ANIM_BIT_MOVING } from "../sim/world/siteDisplay";
import { IsometricRenderer } from "./IsometricRenderer";
import { MarchPoses, type MarchActionStyle } from "./marchPoses";
import { marchRig, MARCH_KIND } from "./marchRig";
import { catalogFromRegistry } from "./renderConfig";
import { Age1Environment } from "./terrain/Age1Environment";
import type { SnapshotEntity, RenderSnapshot } from "./types";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>
  [name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const catalog=catalogFromRegistry(registry);
const actor:SnapshotEntity={slot:7,typeIndex:catalog.unitIdByTypeIndex.indexOf("legionary"),owner:0,flags:0,hp:100,hpMax:100,
  posX:48*SCALE,posY:48*SCALE,facing:0,orderType:ORDER_ATTACK,animBits:0,cooldownTicks:0};
function play(id="legionary",style:MarchActionStyle="melee") {
  const poses=new MarchPoses(),data=new BufferAttribute(new Float32Array(4),4),rig=marchRig(id);
  const typeIndex=catalog.unitIdByTypeIndex.indexOf(id);
  let unit=actor;
  const observe=(tick:number,fields:Partial<SnapshotEntity>)=>{
    unit={...actor,typeIndex,...fields};
    poses.begin(tick);
    poses.observe(unit,rig);
  };
  const paint=(time:number)=>{
    poses.write(unit,time,data,0,style,true,0,rig);
    return {drive:data.getX(0),lift:data.getY(0),gesture:data.getZ(0),hit:data.getW(0)-2*rig.kind};
  };
  return {observe,paint,poses};
}

describe("visible March playback",()=>{
  it("starts a fresh visible body after a distant same-owner same-type slot discontinuity",()=>{
    const old=play(),fresh=play();
    old.observe(0,{});
    old.observe(1,{hp:75,cooldownTicks:26,animBits:ANIM_BIT_ATTACKING});
    expect(old.paint(1).gesture).toBeGreaterThan(.8);
    expect(old.paint(1).hit).toBeGreaterThan(0);
    const newBody={posX:actor.posX+20*SCALE,hp:65,cooldownTicks:19,facing:SCALE,animBits:0};
    old.observe(2,newBody);fresh.observe(2,newBody);
    expect(old.paint(2)).toEqual(fresh.paint(2));
    expect(old.poses.facingRad).toBe(fresh.poses.facingRad);
    expect(old.poses.fallen).toHaveLength(0);
    old.observe(2,newBody);
    expect(old.paint(2)).toEqual(fresh.paint(2));
    const short={...newBody,posX:newBody.posX+SCALE/2,animBits:ANIM_BIT_MOVING,orderType:ORDER_MOVE};
    old.observe(3,short);fresh.observe(3,short);
    expect(old.paint(3)).toEqual(fresh.paint(3));
  });

  it("uses measured distance, including interpolated frames, and plants the supporting boot",()=>{
    const a=play(),b=play();
    const step=(offset:number)=>({posX:actor.posX+offset,animBits:ANIM_BIT_MOVING,orderType:ORDER_MOVE});
    a.observe(0,{}); b.observe(0,{});
    for(let i=1;i<=6;i++)a.observe(i,step(i*8192));
    for(let i=1;i<=3;i++)b.observe(i,step(i*16384));
    expect(a.paint(6)).toEqual(b.paint(3));
    const prior=b.paint(2+1/3);
    const next=b.paint(2+2/3);
    const side=prior.lift>0 ? -1 : 1;
    expect((next.drive-prior.drive)*.25*1.55*side).toBeCloseTo(-1/12,5);
    expect(b.paint(2+1/3)).toEqual(prior);
    for(let i=4;i<=8;i++)b.observe(i,step(3*16384));
    expect(b.paint(8).drive).toBe(0);
    expect(b.paint(8).lift).toBeGreaterThan(1.5);
    b.observe(9,step(4*SCALE));
    expect(b.paint(9).drive).toBe(0);
  });

  it("eases breathing out over the first stride and back in at the stop",()=>{
    const {observe,paint}=play();
    const sample=(frame:number)=>{
      const {lift}=paint(frame);
      const rest=Math.round(lift/4);
      const clearance=lift-4*rest;
      expect(Math.abs(clearance)).toBeLessThanOrEqual(1);
      return rest ? (rest-513)/512 : 0;
    };
    observe(0,{});
    let last=sample(0);
    for(let i=1;i<=7;i++){
      observe(i,{posX:actor.posX+Math.min(i,3)*8192,animBits:i<=3?ANIM_BIT_MOVING:0});
      expect(sample(i-1)).toBeCloseTo(last,4);
      for(let j=1;j<=6;j++){
        const breath=sample(i-1+j/6);
        expect(Math.abs(breath-last)).toBeLessThan(.14);
        last=breath;
      }
      if(i===2 || i===3)expect(last).toBe(0);
    }
    expect(Math.abs(last)).toBeGreaterThan(.1);
  });

  it.each([ORDER_ATTACK,ORDER_ATTACK_MOVE,ORDER_PATROL,ORDER_HOLD])("winds up while engaged on order %i, then follows a confirmed contact",orderType=>{
    const {observe,paint}=play();
    const shot=(cooldownTicks:number)=>({cooldownTicks,animBits:ANIM_BIT_ATTACKING,orderType});
    observe(0,{});
    for(let t=1;t<=26;t++) {
      observe(t,shot(27-t));
      if (t===1) expect(paint(t).gesture).toBeGreaterThan(.8);
      if (t===23) expect(paint(t).gesture).toBeLessThan(-.65);
      if (t>=17) expect(paint(t).gesture).toBeLessThanOrEqual(0);
    }
    const before=paint(26);
    observe(27,shot(26));
    expect(paint(26)).toEqual(before);
    const samples=[26,26+1/3,26+2/3,27,28,29].map(t=>paint(t).gesture);
    for(let i=1;i<samples.length;i++){
      expect(samples[i]).toBeGreaterThan(samples[i-1]!);
      expect(samples[i]!-samples[i-1]!).toBeLessThan(.36);
    }
    expect(samples.at(-1)).toBeCloseTo(1);
    observe(28,{...shot(25),orderType:ORDER_MOVE,animBits:ANIM_BIT_MOVING|ANIM_BIT_ATTACKING});
    expect(paint(28).gesture).toBeGreaterThan(.8);
  });

  it("a jam cannot create a return shot and health upgrades cannot cause flinching",()=>{
    const {observe,paint}=play("medium_ap_tank","ranged");
    observe(0,{});
    observe(1,{cooldownTicks:20,animBits:ANIM_BIT_ATTACKING|ANIM_BIT_DELAY,hp:86});
    expect(paint(1).gesture).toBe(0);
    expect(paint(1).hit).toBeGreaterThan(.5);
    for(let i=2;i<=20;i++)observe(i,{cooldownTicks:21-i,animBits:ANIM_BIT_ATTACKING,hp:86});
    expect(paint(19.5).gesture).toBe(0);
    observe(21,{hp:80,hpMax:90});
    expect(paint(21).hit).toBe(0);
  });

  it("keeps the stopped wheel angle and banks a turning airframe without animating a stationary target change",()=>{
    const truck=play("recon_jeep"),jet=play("supersonic_jet");
    for(const a of [truck,jet]) {
      a.observe(0,{});
      a.observe(1,{facing:SCALE});
      expect(a.paint(1).drive).toBe(0);
      a.observe(2,{posX:actor.posX+8192,facing:0,animBits:ANIM_BIT_MOVING});
      expect(Math.abs(a.paint(2).drive)).toBeGreaterThan(0);
      for(let t=3;t<=15;t++)a.observe(t,{posX:actor.posX+8192});
    }
    expect(truck.paint(15).drive).toBeCloseTo(.125/.196);
    expect(Math.abs(jet.paint(15).drive)).toBeLessThan(.001);
  });

  it("continuous cargo gains advance a haul, and an interrupted job does not restart itself",()=>{
    const {observe,paint}=play("fishing_boat","work");
    observe(0,{});
    const action=[];
    for(let i=1;i<12;i++){
      observe(i,{orderType:NavalOrder.Fishing,carryAmount:i});
      if (i===1) {
        expect(paint(0).gesture).toBe(0);
        expect(paint(.5).gesture).toBeCloseTo(.18);
      }
      action.push(paint(i).gesture);
    }
    expect(action[7]!-action[0]!).toBeGreaterThan(.55);
    observe(12,{orderType:ORDER_MOVE,carryAmount:11});
    expect(paint(12).gesture).toBe(0);
    observe(13,{orderType:NavalOrder.Fishing,carryAmount:11});
    expect(paint(13).gesture).toBe(0);
  });

  it("finishes a confirmed final catch during the return trip, without hauling on delivery",()=>{
    const {observe,paint}=play("steam_trawler","work");
    observe(0,{orderType:NavalOrder.Fishing,carryAmount:14});
    observe(1,{orderType:NavalOrder.FishDropoff,carryAmount:15});
    expect(paint(1).gesture).toBeGreaterThan(.3);
    for(let i=2;i<=8;i++)observe(i,{posX:actor.posX+i*8192,animBits:ANIM_BIT_MOVING,
      orderType:NavalOrder.FishDropoff,carryAmount:15});
    expect(paint(8).gesture).toBeGreaterThan(.9);
    observe(9,{orderType:NavalOrder.Fishing,carryAmount:0});
    expect(paint(9).gesture).toBe(0);
  });

  it.each(["storm_caller","elder_prophet","weather_controller","singularity_harbinger"])("requires an observed cast for %s",id=>{
    const {observe,paint}=play(id,"ranged");
    observe(1,{animBits:ANIM_BIT_CAST});
    expect(paint(1).gesture).toBe(0);
    observe(2,{});
    observe(3,{animBits:ANIM_BIT_CAST});
    for(let i=4;i<=19;i++){
      observe(i,{});
      if (i===7) expect(paint(i).gesture).toBeGreaterThan(.95);
    }
    expect(paint(19).gesture).toBe(0);
    observe(5,{});
    expect(paint(5).gesture).toBe(0);
  });

  it("assigns the physical model independently of its simulation armour",()=>{
    expect(marchRig("hero_a18").kind).toBe(MARCH_KIND.foot);
    expect(marchRig("combat_walker").kind).toBe(MARCH_KIND.walker);
    expect(marchRig("merc_void_corsair").kind).toBe(MARCH_KIND.hover);
    expect(marchRig("ironclad").kind).toBe(MARCH_KIND.vessel);
    expect(marchRig("hero_a6").kind).toBe(MARCH_KIND.horse);
    expect(marchRig("gatling_team").kind).toBe(MARCH_KIND.rolling);
    expect(marchRig("obs_balloon").kind).toBe(MARCH_KIND.air);
  });

  it("retains bounded visible losses across LODs, without a new target, phantom fall, or stale slot",()=>{
    const load=vi.spyOn(Age1Environment.prototype,"startLoad").mockResolvedValue();
    const r=new IsometricRenderer({canvas:{} as HTMLCanvasElement,width:1280,height:720,quality:"low",
      mapWidthTiles:96,mapHeightTiles:96,catalog,registry});
    const present=(tick:number,entities:SnapshotEntity[],confirmedDeaths?:Set<number>)=>{
      const s:RenderSnapshot={tick,entities,buildings:[],resources:[],playerCivIndex:[0],...(confirmedDeaths?{confirmedDeaths}:{})};
      r.observeTick(s);
      r.applySnapshot(s,true);
      r.render(16);
    };
    const screen={x0:0,y0:0,x1:1280,y1:720};
    try {
      r.cameraController.jumpToWorld(48,48);
      const squad=Array.from({length:42},(_,slot)=>({...actor,slot}));
      present(1,squad);
      const batch=(r as unknown as {unitBatches:Map<string,{opaque:InstancedMesh}>}).unitBatches.get("legionary")!;
      const packed=()=>batch.opaque.geometry.getAttribute("instanceMarch");
      expect(batch.opaque.customDepthMaterial).toBeDefined();
      present(2,[],new Set());
      expect(batch.opaque.count).toBe(0);
      present(3,squad);
      present(4,[],new Set(squad.map(e=>e.slot)));
      expect(batch.opaque.count).toBe(32);
      expect(packed().getW(0)).toBeLessThan(0);
      expect(r.getUnitsInScreenRect(screen)).toEqual([]);
      r.cameraController.setZoomTiles(68);
      present(5,[actor]);
      expect(batch.opaque.count).toBe(33);
      expect(packed().getW(0)).toBe(0);
      expect(packed().getW(1)).toBeLessThan(0);
      expect(r.getUnitsInScreenRect(screen)).toEqual([actor.slot]);
      present(32,[actor]);
      expect(batch.opaque.count).toBe(1);
      present(33,[],new Set([actor.slot]));
      expect(batch.opaque.count).toBe(1);
      r.resetPlayback();
      present(1,[]);
      expect(batch.opaque.count).toBe(0);
    } finally { r.dispose();load.mockRestore(); }
  });
});
