import { describe, expect, it, vi } from "vitest";
import { Form } from "./form";
import { localPositions, triangleIndices } from "../modelBuffers";
import { instanceGeometry } from "../age1/units/instanceBuffers";
import { buildEraUnitKit } from ".";

describe("compact local models",()=>{
  it("reserves the primitive-restart index and keeps the original arrays when instancing",()=>{
    expect(triangleIndices([0,5,254],255).array).toBeInstanceOf(Uint8Array);
    expect(triangleIndices([1,4,255],256).array).toBeInstanceOf(Uint16Array);
    expect(triangleIndices([1,4,65535],65536).array).toBeInstanceOf(Uint32Array);
    const kit=buildEraUnitKit("hero_a18");
    for(const g of Object.values(kit)){
      const clone=instanceGeometry(g);
      for(const field of ["position","normal","marchMotion","uv","teamMask"]) {
        expect(clone.getAttribute(field)).not.toBe(g.getAttribute(field));
        expect(clone.getAttribute(field).array).toBe(g.getAttribute(field).array);
      }
      expect(clone.index!.array).toBe(g.index!.array);
      clone.dispose();g.dispose();
    }
  });

  it("works on engines lacking native half-floats",()=>{
    try {
      vi.stubGlobal("Float16Array",undefined);
      const positions=localPositions([-.25,1.375,.5]);
      expect(positions.array).toBeInstanceOf(Float32Array);
      expect(positions.getY(0)).toBe(1.375);
    } finally { vi.unstubAllGlobals(); }
  });
});

it("keeps the interceptor's swept tips behind the cabin at every zoom",()=>{
  for(const g of Object.values(buildEraUnitKit("void_interceptor"))){
    const p=g.getAttribute("position");
    let outer=0;
    for(let i=0;i<p.count;i++){
      if(Math.abs(p.getX(i))<1.04)continue;
      outer++;
      expect(p.getZ(i)).toBeLessThan(0);
    }
    expect(outer).toBeGreaterThan(1);
    g.dispose();
  }
});

describe("secondary costume motion",()=>{
  it.each(["cape","flag","plume"] as const)("pins a scaled %s to its seam and leaves the end free",mode=>{
    const f=new Form(true);
    const y=mode==="plume"?2:mode==="flag"?1:0;
    f.fabric([[-.25,1,0],[.25,1,0],[.375,y,mode==="flag"?-1:0]],0xdab859);
    f.drape(0,mode==="flag"?0:1,mode==="plume"?-1:1,mode);
    f.glance(0);
    f.fit(0,.75,.2,.4,.32,.625,.5);
    const g=f.geometry(),motion=g.getAttribute("marchMotion");
    for(let i=0;i<6;i++) {
      expect(motion.getX(i)).toBe(i%3===2?64:0);
      expect(motion.getY(i)).toBe(mode==="flag"?-32:-48);
      expect(motion.getZ(i)).toBe(mode==="cape"?-79:mode==="plume"?-77:-76);
    }
    g.dispose();
  });

  it("keeps face, halo and crown orbit in their own fitted coordinates",()=>{
    const f=new Form(true);
    for(const mode of ["halo","orbit","face"] as const){
      const start=f.mark;
      f.panel([[.5,1.25,0],[0,1.5,.25],[0,1.25,0]],0xe4c688);
      if(mode==="face") f.glance(start,0,.25);
      else f.ornament(start,mode,0,mode==="halo"?1:.25);
    }
    f.fit(0,.75,.2,.4,.32,.625,.5);
    const g=f.geometry(),a=g.getAttribute("marchMotion");
    expect([a.getX(0),a.getY(0),a.getZ(0)]).toEqual([20,12,-119]);
    expect([a.getX(3),a.getY(3),a.getZ(3)]).toEqual([20,-8,-115]);
    expect([a.getX(6),a.getY(6),a.getZ(6)]).toEqual([20,-8,-75]);
    g.dispose();
  });
});
