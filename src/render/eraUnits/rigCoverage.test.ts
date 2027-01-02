import type { BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import units from "../../../data/units.json";
import mercenaries from "../../../data/mercenaries.json";
import { MARCH_KIND, marchRig } from "../marchRig";
import { buildEraUnitKit } from ".";
import { ARM_MOTION } from "./form";
import { MARCH_LIFT } from "./motion";
import { WALKER_STEP, walkerProfile } from "./walkerProfiles";
import { lookFor } from "./wardrobe";

const roster=[...units.filter(u=>u.age>1),...mercenaries];
const tiers=["close","combat","strategic"] as const;

function inspect(id:string,check:(g:BufferGeometry,tier:typeof tiers[number])=>void):void {
  const kit=buildEraUnitKit(id);
  try {
    for(const tier of tiers) check(kit[tier],tier);
  } finally {
    for(const tier of tiers) kit[tier].dispose();
  }
}

function tagged(g:BufferGeometry):Set<number> {
  const a=g.getAttribute("marchMotion"), tags=new Set<number>();
  for(let i=0;i<a.count;i++)tags.add(a.getZ(i));
  return tags;
}

// Exclude ambient breathing, gait, turning wheels, propellers and rowing.
// An idle sway or a spinning rotor by itself cannot deliver an attack.
function releaseChannel(z:number):boolean {
  // Negative secondary channels also move headwear, textiles, running
  // lights and moving vents. Those must never stand in for the release.
  if((z>=-79 && z<=-75) || z<=-115)return false;
  return z<0 || (z>40 && z<=80) || z===ARM_MOTION.bracer || (z>=84 && z<=90) ||
    z===ARM_MOTION.gauntlet || z===ARM_MOTION.floatRecoil || z===101;
}

describe("later-unit motion bindings at every level of detail",()=>{
  it("retains the active role of each catalogue and Guild kit",()=>{
    for(const {id,attack,upgrade_line:line} of roster) inspect(id,(g,tier)=>{
      const label=id+" "+tier, tags=tagged(g), {model}=lookFor(id);
      if(marchRig(id).kind===MARCH_KIND.foot){
        // The common infantry shader excludes all mechanism-only joints.
        for(const tag of tags)if(Math.abs(tag)>80)expect([81,84,85,86,87,88,89,96,97,100],label).toContain(tag);
      }
      if(attack) expect([...tags].some(releaseChannel),label).toBe(true);
      if(line==="field_medic" || line==="mystic_priest") {
        expect(tags.has(ARM_MOTION.cast)||tags.has(ARM_MOTION.floatCast),label).toBe(true);
      }
      if(line==="calamity_seer") expect(tags.has(id==="weather_controller"?-114:ARM_MOTION.cast),label).toBe(true);
      if(line==="naval_eco") expect(tags.has(94),label).toBe(true);
      if(model==="prop") expect(tags.has(126),label).toBe(true);
      if(model==="rotor") expect(tags.has(110),label).toBe(id!=="orbital_gunship");
      if(model==="engine") expect(tags.has(id==="trebuchet"?-112:-95),label).toBe(true);
      if(id==="swarm_titan" || id==="singularity_colossus") expect(tags.has(ARM_MOTION.gauntlet),label).toBe(true);
      if(id==="merc_void_corsair") expect(tags.has(ARM_MOTION.floatRecoil),label).toBe(true);
      if(id==="battering_ram") expect([...tags].some(z=>z>64&&z<=80),label).toBe(true);
    });
  });

  it("retains both footfall phases only on walking rigs and the draught team",()=>{
    for(const {id} of roster) inspect(id,(g,tier)=>{
      const kind=marchRig(id).kind;
      const walks=kind<=MARCH_KIND.walker || id==="copper_war_cart";
      const p=g.getAttribute("position"), a=g.getAttribute("marchMotion");
      let phases=0;
      for(let i=0;i<a.count;i++) {
        if(Math.abs(a.getZ(i))>80 || !a.getX(i) || a.getY(i)<=0 || p.getY(i)>.2)continue;
        phases|=a.getX(i)<0?1:2;
      }
      expect(phases,id+" "+tier).toBe(walks?3:0);
    });
  });

  it("uses each fitted walker's foot travel for its stride clock, even at strategic zoom",()=>{
    for (const {id} of roster) {
      if (lookFor(id).model!=="walker") continue;
      const {step}=walkerProfile(id);
      expect(marchRig(id).cycle,id).toBeCloseTo(step*WALKER_STEP/16);
      inspect(id,(g,tier)=>{
        const p=g.getAttribute("position"),a=g.getAttribute("marchMotion"),feet=new Set<number>();
        for(let i=0;i<a.count;i++) {
          if (p.getY(i)<.1 && a.getX(i)!==0) feet.add(a.getX(i));
        }
        expect(feet,id+" "+tier).toEqual(new Set([-step,step]));
      });
    }
  });

  it("retains independent companion, joint and suspended-weight bindings",()=>{
    for(const [id,tag] of [["scout_hound",81],["trebuchet",-113],["swarm_titan",ARM_MOTION.wing],
      ["stellar_siege_titan",ARM_MOTION.bracer],["combat_walker",ARM_MOTION.bracer],
      ["merc_void_saboteur",ARM_MOTION.recoil]] as const) {
      inspect(id,(g,tier)=>{
        const visible=tier!=="strategic" || tag===ARM_MOTION.bracer || tag===ARM_MOTION.recoil;
        if(visible)expect(tagged(g).has(tag),id+" "+tier).toBe(true);
      });
    }
  });

  it("keeps the rolling tyre within the ground clearance over a full revolution",()=>{
    for(const {id} of roster) {
      if(marchRig(id).kind!==MARCH_KIND.rolling)continue;
      inspect(id,(g,tier)=>{
        const p=g.getAttribute("position"),a=g.getAttribute("marchMotion");
        let clearance=Infinity;
        for(let i=0;i<a.count;i++){
          if(a.getZ(i)!==92)continue;
          const dy=a.getX(i)/64,dz=a.getY(i)/64;
          clearance=Math.min(clearance,MARCH_LIFT+p.getY(i)-dy-Math.hypot(dy,dz));
        }
        expect(Number.isFinite(clearance),id+" "+tier).toBe(true);
        expect(clearance,id+" "+tier).toBeGreaterThan(0);
      });
    }
  });

  it("leaves the support legs planted when heavy hand equipment recoils",()=>{
    for(const id of ["aa_gun_squad","de_aa_squad"]) inspect(id,(g,tier)=>{
      if(tier==="strategic")return;
      const p=g.getAttribute("position"),a=g.getAttribute("marchMotion");
      let supports=0;
      for(let i=0;i<a.count;i++) {
        if(p.getY(i)>.1 || Math.abs(p.getX(i))<.28)continue;
        supports++;
        expect(a.getZ(i)).toBe(0);
      }
      expect(supports).toBe(6);
    });
  });

  it("joins both strings and the arrow to the draw hand, with tips fixed to the limbs",()=>{
    inspect("shortbowman",(g,tier)=>{
      if(tier==="strategic")return;
      const p=g.getAttribute("position"),a=g.getAttribute("marchMotion");
      const tags=tagged(g);
      expect(tags.has(ARM_MOTION.bow)&&tags.has(ARM_MOTION.draw)).toBe(true);
      if(tier!=="close")return;
      const near=(x:number,y:number,z:number)=>{
        const found=[];
        for(let i=0;i<p.count;i++){
          if(Math.hypot(p.getX(i)-x,p.getY(i)-y,p.getZ(i)-z)<.019)found.push(a.getZ(i));
        }
        return found;
      };
      expect(near(-.092,1.211,.175)).toEqual([...Array(6).fill(ARM_MOTION.draw),...Array(3).fill(ARM_MOTION.arrow)]);
      for(const s of [-1,1]){
        expect(near(.116+s*.087,1.179+.537*s,.434)).toEqual(Array(6).fill(ARM_MOTION.bow));
      }
    });
  });
});
