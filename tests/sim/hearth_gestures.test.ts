import {afterEach, describe, expect, it, vi} from "vitest";
import {PerformanceMeter, performanceLabel} from "../../src/ui/performanceMeter";

describe("In-game performance readout",()=>{
  it("measures frame rate from elapsed time, excluding the initial timestamp",()=>{
    const meter=new PerformanceMeter();
    // Five frames over 1.25s produce 4 FPS, even if a slow frame exceeds
    // the 125ms animation cap and the last callback misses the 1s boundary.
    for (const t of [50,250,450,650,850]) expect(meter.frame(t)).toBeUndefined();
    expect(meter.frame(1300)).toEqual({fps:4,p95Ms:450});
    for(let i=1;i<120;i++) expect(meter.frame(1300+i*1000/120)).toBeUndefined();
    const sample=meter.frame(2300)!;
    expect(sample.fps).toBe(120);
    expect(sample.p95Ms).toBeCloseTo(1000/120);
  });

  it("reports the nearest-rank p95, real draw calls and visible triangles",()=>{
    const meter=new PerformanceMeter();
    meter.frame(0);
    for(let i=1;i<=18;i++)meter.frame(i*30);
    meter.frame(620);
    const sample=meter.frame(1000)!;
    expect(sample).toEqual({fps:20,p95Ms:80});
    const label=performanceLabel(sample,{drawCalls:117,visibleTriangles:138574});
    expect(label).toContain("FPS 20");
    expect(label).toContain("p95 80.0 ms");
    expect(label).toContain("117 calls");
    expect(label).toContain("138,574 tris");
  });

  it("discards paused time and ignores duplicate frame callbacks",()=>{
    const meter=new PerformanceMeter();
    meter.frame(100);
    meter.frame(350);
    meter.reset();
    for(let i=0;i<50;i++) {
      expect(meter.frame(51200+i*20)).toBeUndefined();
      expect(meter.frame(51200+i*20)).toBeUndefined();
    }
    expect(meter.frame(52200)).toEqual({fps:50,p95Ms:20});
  });
});

describe("Performance preference",()=>{
  afterEach(()=>{
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  const options={
    graphicsPreset:"auto_ipad",leftHandedHud:false,lassoDefault:false,
    masterVolume:.7,musicVolume:.5,voiceVolume:.9,sfxVolume:.8,
  };

  it("starts off for older saves, persists on-device, and survives unrelated options",async()=>{
    let saved=JSON.stringify({quality:"auto_ipad",lasso:false,leftHanded:false});
    vi.stubGlobal("localStorage",{getItem:()=>saved,setItem:(_:string,s:string)=>{saved=s;}});
    const initial=await import("../../src/ui/playerSettings");
    expect(initial.playerSettings().showPerformance).toBe(false);
    initial.storePlayerSettings({...options,showPerformance:true});
    vi.resetModules();
    const restored=await import("../../src/ui/playerSettings");
    expect(restored.playerSettings()).toMatchObject({quality:"auto_ipad",showPerformance:true});
    restored.storePlayerSettings({...options,leftHandedHud:true});
    expect(restored.playerSettings()).toMatchObject({leftHanded:true,showPerformance:true});
    restored.storePlayerSettings({...options,showPerformance:false});
    expect(JSON.parse(saved).showPerformance).toBe(false);
  });

  it("works for the current session when storage is disabled",async()=>{
    const denied=()=>{throw new Error("storage disabled");};
    vi.stubGlobal("localStorage",{getItem:denied,setItem:denied});
    const settings=await import("../../src/ui/playerSettings");
    expect(settings.playerSettings().showPerformance).toBe(false);
    settings.storePlayerSettings({...options,showPerformance:true});
    expect(settings.playerSettings().showPerformance).toBe(true);
  });
});
