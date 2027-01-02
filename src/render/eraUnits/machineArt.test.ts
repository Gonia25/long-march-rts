import { BufferAttribute, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import units from "../../../data/units.json";
import { SCALE } from "../../sim/math/fixed";
import { ANIM_BIT_MOVING } from "../../sim/world/siteDisplay";
import { MarchPoses } from "../marchPoses";
import { marchRig } from "../marchRig";
import { buildEraUnitKit } from ".";
import { BALLOON_LIFT } from "./air";
import { ARM_MOTION, FLIGHT } from "./form";
import { FOAM, LINK, NET_RIM, PETAL, SPRING, VENT } from "./ornamentMotion";
import { walkerProfile } from "./walkerProfiles";
import { lookFor } from "./wardrobe";

function inspect(id:string,check:(g:BufferGeometry)=>void):void {
  const kit=buildEraUnitKit(id);
  try { check(kit.close); }
  finally { kit.close.dispose(); kit.combat.dispose(); kit.strategic.dispose(); }
}

// Observe the actual four-float pose attribute consumed by the instanced
// colour and depth shaders. No private animation clock on the model.
function travel(id:string) {
  const poses=new MarchPoses(),rig=marchRig(id);
  const a=new BufferAttribute(new Float32Array(4),4);
  return (tick:number,x:number,heading:number,moving=true)=>{
    const actor={slot:9,owner:0,typeIndex:24,posX:Math.round(SCALE*x),posY:0,
      hp:10,hpMax:10,flags:0,facing:Math.round(heading*SCALE),animBits:moving?ANIM_BIT_MOVING:0};
    poses.begin(tick);
    poses.write(actor,tick,a,0,"ranged",false,0,rig);
    return {angle:a.getX(0),phase:Math.floor(a.getY(0)*.5),action:a.getZ(0)};
  };
}

describe("machine ornament bindings",()=>{
  it("binds separated return links to both sides of each tracked hull and holds axle phase at rest",()=>{
    for(const {id,age} of units) {
      if(age<=1||lookFor(id).model!=="armor")continue;
      inspect(id,g=>{
        const m=g.getAttribute("marchMotion"), p=g.getAttribute("position");
        const left=new Set<number>(),right=new Set<number>();
        for(let i=0;i<m.count;i++) {
          if(m.getZ(i)!==LINK)continue;
          const phase=m.getX(i)/64, span=m.getY(i)/64;
          (p.getX(i)<0?left:right).add(phase);
          // The still mesh and moving loop must agree at zero travel.
          expect(Math.abs(p.getZ(i)-(phase-.5)*span),id).toBeLessThan(.04);
        }
        expect(left.size,id).toBeGreaterThan(1);
        expect(right,id).toEqual(left);
      });
      const draw=travel(id);
      const start=draw(0,0,0),rolling=draw(1,.17,0);
      expect(rolling.angle,id).toBeGreaterThan(start.angle);
      expect(draw(2,.17,.4,false).angle,id).toBe(rolling.angle);
      expect(draw(3,.17,1.2,false).angle,id).toBe(rolling.angle);
    }
  });

  it("pins the four suspension cables to the envelope while their lower ends follow the basket",()=>{
    const id="obs_balloon";
    inspect(id,g=>{
      const m=g.getAttribute("marchMotion"), p=g.getAttribute("position"), faces=g.getIndex()!;
      const upperTag=Math.round(FLIGHT[2]*256);
      const corners=new Set<string>();
      for(let j=0;j<faces.count;j+=3) {
        const tri=[faces.getX(j),faces.getX(j+1),faces.getX(j+2)];
        const foot=tri.find(i=>m.getZ(i)===-117);
        const head=tri.find(i=>m.getZ(i)===upperTag);
        if(foot===undefined||head===undefined)continue;
        expect(p.getY(foot)).toBeLessThan(BALLOON_LIFT+.8);
        expect(p.getY(head)).toBeGreaterThan(BALLOON_LIFT+1.4);
        corners.add(Math.sign(p.getX(foot))+"/"+Math.sign(p.getZ(foot)));
      }
      expect(corners.size).toBe(4);
    });
    const draw=travel(id),idle=draw(0,0,0),turn=draw(1,.21,1.5);
    expect(turn.angle).not.toBe(idle.angle);
    expect(turn.phase).toBe(idle.phase);
    expect(turn.action).toBe(0);
  });

  it("binds reflective roof paint to the exact phase and amplitude of the moving cab",()=>{
    for(const id of ["mobile_flak","mobile_sam"])inspect(id,g=>{
      const m=g.getAttribute("marchMotion"), base=new Set<string>(),paint=new Set<string>();
      for(let i=0;i<m.count;i++) {
        if(m.getZ(i)!==SPRING)continue;
        const key=m.getX(i)+"/"+Math.abs(m.getY(i));
        (m.getY(i)<0?paint:base).add(key);
      }
      expect(paint.size,id).toBeGreaterThan(0);
      for(const binding of paint)expect(base.has(binding),id).toBe(true);
    });
  });

  it("shares the fishing net's yoke with the loose rim, leaving its confirmed lift intact",()=>{
    inspect("fishing_raft",g=>{
      const m=g.getAttribute("marchMotion"),p=g.getAttribute("position");
      const yoke:[number,number][]=[], rim:[number,number][]=[];
      for(let i=0;i<m.count;i++) {
        if(m.getZ(i)===94)yoke.push([p.getY(i)-m.getX(i)/64,p.getZ(i)-m.getY(i)/64]);
        if(m.getZ(i)===NET_RIM)rim.push([m.getX(i)/64,m.getY(i)/64]);
      }
      expect(yoke.length).toBeGreaterThan(0);
      expect(rim.length).toBeGreaterThan(0);
      const [y,z]=rim[0]!;
      for(const pin of rim)expect(pin).toEqual([y,z]);
      for(const [a,b] of yoke) {
        expect(Math.abs(a-y)).toBeLessThan(.017);
        expect(Math.abs(b-z)).toBeLessThan(.017);
      }
    });
  });

  it("keeps the submarine glints near the visible waterline on both sides of each hull",()=>{
    for(const id of ["attack_sub","nuclear_sub","drone_sub"])inspect(id,g=>{
      const m=g.getAttribute("marchMotion"),p=g.getAttribute("position"), sides=new Set<number>();
      for(let i=0;i<m.count;i++) {
        if(m.getZ(i)!==FOAM)continue;
        sides.add(Math.sign(p.getX(i)));
        expect(p.getY(i),id).toBeLessThan(.15);
        expect(Math.abs(p.getZ(i)*m.getX(i)/64),id).toBeLessThan(.5);
      }
      expect(sides,id).toEqual(new Set([-1,1]));
    });
  });

  it("keeps all exhaust stages at a common funnel, with a cadence independent of hull bank",()=>{
    for(const id of ["ironclad","steam_transport","steam_trawler","gunboat_destroyer"]) {
      inspect(id,g=>{
        const m=g.getAttribute("marchMotion"), p=g.getAttribute("position");
        const stages=new Set<number>(),origins=new Set<string>();
        for(let i=0;i<m.count;i++) {
          const tag=m.getZ(i);
          if(tag>VENT||tag<=PETAL)continue;
          stages.add(tag);
          origins.add(m.getX(i)+"/"+m.getY(i));
          expect(Math.abs(p.getY(i)-m.getY(i)/64),id).toBeLessThan(.21);
          expect(Math.abs(p.getZ(i)-m.getX(i)/64),id).toBeLessThan(.16);
        }
        expect(stages,id).toEqual(new Set([VENT,VENT-1,VENT-2]));
        expect(origins.size,id).toBe(1);
      });
      const draw=travel(id),idle=draw(0,0,0),turn=draw(1,.12,1.5);
      expect(turn.phase,id).not.toBe(idle.phase);
      expect(turn.phase%16,id).toBe(idle.phase%16);
      expect(turn.action,id).toBe(0);
    }
  });

  it("replaces floating shoulder orbits with fitted compact guard plates and chest crown",()=>{
    const id="singularity_colossus", {scale}=walkerProfile(id);
    inspect(id,g=>{
      const m=g.getAttribute("marchMotion"),p=g.getAttribute("position");
      const sides=new Set<number>();let crest=0,orbits=0;
      for(let i=0;i<m.count;i++) {
        if(m.getZ(i)===-119)orbits++;
        if(m.getZ(i)===-108)crest++;
        if(m.getZ(i)!==-78||p.getZ(i)>-.15||p.getY(i)<1.50*scale)continue;
        const x=p.getX(i),y=p.getY(i);sides.add(Math.sign(x));
        expect(Math.abs(x)).toBeLessThan(.95*.824*scale);
        expect(y).toBeLessThan(2.15*scale);
      }
      expect(orbits).toBe(0);expect(crest).toBeGreaterThan(0);
      expect(sides).toEqual(new Set([-1,1]));
    });
  });

  it("keeps opening petals separate from the launch tray, work gear and treatment arms",()=>{
    for(const [id,live] of [["drone_carrier",Math.round(.212*256)],
      ["auto_harvester_ship",94],["nano_medic",ARM_MOTION.floatCast]] as const) {
      inspect(id,g=>{
        const m=g.getAttribute("marchMotion"), p=g.getAttribute("position");
        let petals=0,mechanism=0;
        for(let i=0;i<m.count;i++) {
          if(m.getZ(i)===live)mechanism++;
          if(m.getZ(i)!==PETAL)continue;
          const r=Math.hypot(p.getX(i)-m.getX(i)/64,p.getZ(i)-m.getY(i)/64);
          expect(r,id).toBeLessThan(.5);
          petals++;
        }
        expect(petals,id).toBeGreaterThan(0);
        expect(mechanism,id).toBeGreaterThan(0);
      });
    }
  });
});
