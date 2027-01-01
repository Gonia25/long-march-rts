import { describe, expect, it } from "vitest";
import units from "../../../data/units.json";
import mercenaries from "../../../data/mercenaries.json";
import { lookFor } from "./wardrobe";
import { ARM_MOTION, Form } from "./form";
import { buildEraUnitKit } from "./index";
import { SIZE, Surface, swatches, swatchU, swatchV } from "./surfaces";

describe("character fabrics and moving adornments",()=>{
  it("isolates all nine metallic weaves from skin and ordinary materials",()=>{
    const texture=swatches();
    try {
      const cloth=texture.image.data!;
      const used=new Set<number>();
      for(let tile=Surface.Grain;tile<=Surface.Wings;tile++){
        const right=swatchU(tile,1),bottom=swatchV(tile,1);
        let low=255,high=0;
        for(let y=swatchV(tile,0);y<=bottom;y++)for(let x=swatchU(tile,0);x<=right;x++){
          const i=y*SIZE+x;
          if(used.has(i))throw new Error("Overlapping character swatches");
          used.add(i);
          high=Math.max(high,cloth[i]!);
          low=Math.min(low,cloth[i]!);
        }
        if(tile<Surface.Sun)expect(high).toBeLessThanOrEqual(232);
        else {
          expect(high).toBeGreaterThan(240);
          expect(low).toBeLessThan(100);
        }
        // The extra texel closes the mip seam at both lower edges.
        expect(cloth[(bottom+1)*SIZE+right+1]).toBe(cloth[bottom*SIZE+right]);
      }
    } finally { texture.dispose(); }
  });

  it("turns the head without detaching cloth, grip or airborne release",()=>{
    for(const [id,channel] of [["hero_a5",ARM_MOTION.slash],["hero_a18",ARM_MOTION.cast],
      ["singularity_avatar",ARM_MOTION.floatCast],["bastion_swordsman",ARM_MOTION.slash]] as const) {
      const kit=buildEraUnitKit(id);
      try {
        for(const tier of ["close","combat"] as const) {
          const motion=kit[tier].getAttribute("marchMotion"), tags=new Set<number>();
          for(let i=0;i<motion.count;i++)tags.add(motion.getZ(i));
          expect(tags.has(-75),id).toBe(true);
          expect(tags.has(-79),id).toBe(true);
          expect(tags.has(channel),id).toBe(true);
          if(id==="hero_a18" || id==="singularity_avatar")expect(tags.has(-78),id).toBe(true);
        }
      } finally {
        for(const tier of ["close","combat","strategic"] as const)kit[tier].dispose();
      }
    }
  });

  it("retains a neck joint and an independently weighted garment or plume on all foot and mounted kits",()=>{
    const roles=new Set(["bow","spear","axe","blade","shield","crossbow","oracle","leader","healer",
      "assassin","shooter","scout","longarm","marksman","heavy","launcher","avatar","horse"]);
    const roster=[...units.filter(u=>u.age>1),...mercenaries].filter(u=>roles.has(lookFor(u.id).model));
    expect(roster).toHaveLength(85);
    for(const {id} of roster){
      const kit=buildEraUnitKit(id);
      try {
        for(const tier of ["close","combat"] as const){
          const a=kit[tier].getAttribute("marchMotion");
          let mobile=false, head=false;
          for(let i=0;i<a.count;i++){
            const t=a.getZ(i);
            if(t===-75)head=true;
            if(t>=-79 && t<=-76 && a.getX(i)>0)mobile=true;
          }
          expect(head,id+" "+tier+" neck").toBe(true);
          expect(mobile,id+" "+tier+" trim").toBe(true);
        }
      } finally {
        for(const tier of ["close","combat","strategic"] as const)kit[tier].dispose();
      }
    }
  });

  it("shares the elbow ring through a bend parallel to its initial lateral axis",()=>{
    const f=new Form(true);
    f.bend([[[0,.5,0],.1,0x936444],[[.4,.5,0],.08,0x542020],[[.4,.2,.3],.09,0xffffff]]);
    const g=f.geometry();
    expect(g.getAttribute("position").count).toBe(12);
    expect(g.getAttribute("position").array.every(Number.isFinite)).toBe(true);
    expect(g.index!.count/3).toBe(18);
    g.dispose();
  });
});
