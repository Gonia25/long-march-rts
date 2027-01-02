import { afterEach, describe, expect, it, vi } from "vitest";
const values={ graphicsPreset:"auto_ipad",masterVolume:1,musicVolume:1,sfxVolume:1,voiceVolume:1,leftHandedHud:false,lassoDefault:false };
const defaults={dynamicShadows:true,treeShadows:true,cinematicColorGrade:true};
afterEach(()=>{vi.unstubAllGlobals();vi.resetModules();});
describe("independent graphics preferences",()=>{
  it("old or missing preferences keep quality enabled; choices survive reload and unrelated settings",async()=>{
    let saved=JSON.stringify({quality:"auto_ipad",leftHanded:false,lasso:false});
    vi.stubGlobal("localStorage",{getItem:()=>saved,setItem:(_:string,s:string)=>{saved=s;}});
    const first=await import("../../src/ui/playerSettings");
    expect(first.playerSettings()).toMatchObject(defaults);
    first.storePlayerSettings({...values,treeShadows:false,cinematicColorGrade:false});
    first.storePlayerSettings({...values,dynamicShadows:false});
    vi.resetModules();
    const restored=await import("../../src/ui/playerSettings");
    expect(restored.playerSettings()).toMatchObject({dynamicShadows:false,treeShadows:false,cinematicColorGrade:false});
    restored.storePlayerSettings({...values,dynamicShadows:true,leftHandedHud:true});
    expect(restored.playerSettings()).toMatchObject({dynamicShadows:true,treeShadows:false,cinematicColorGrade:false,leftHanded:true});
    const setter={setDynamicShadows:vi.fn(),setTreeShadows:vi.fn(),setCinematicColorGrade:vi.fn()};
    restored.applyGraphicsDisplaySettings(setter);
    expect(setter.setDynamicShadows).toHaveBeenCalledWith(true);
    expect(setter.setTreeShadows).toHaveBeenCalledWith(false);
    expect(setter.setCinematicColorGrade).toHaveBeenCalledWith(false);
  });
  it("works session-only when storage fails",async()=>{
    vi.stubGlobal("localStorage",{getItem:()=>{throw Error("blocked")},setItem:()=>{throw Error("blocked")}});
    const settings=await import("../../src/ui/playerSettings");
    expect(settings.playerSettings()).toMatchObject(defaults);
    settings.storePlayerSettings({...values,treeShadows:false});
    expect(settings.playerSettings().treeShadows).toBe(false);
  });
});
