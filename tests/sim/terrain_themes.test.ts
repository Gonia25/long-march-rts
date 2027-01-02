import {describe,expect,it} from "vitest";
import {TERRAIN_CHOICES,resolveTerrainTheme,isTerrainThemeChoice} from "../../src/terrainThemes";
describe("selectable terrain art",()=>{
  it("old games and untrusted unknown choices keep classic art",()=>{
    expect(resolveTerrainTheme(undefined,18)).toBe("original");
    expect(resolveTerrainTheme("unknown",5)).toBe("original");
  });
  it("all explicit profiles stay fixed regardless of age",()=>{
    expect(TERRAIN_CHOICES.length).toBe(10);
    for(const choice of TERRAIN_CHOICES.filter(t=>t.id!=="auto_age")){
      expect(isTerrainThemeChoice(choice.id)).toBe(true);
      for(let age=1;age<=18;age++)expect(resolveTerrainTheme(choice.id,age)).toBe(choice.id);
    }
  });
  it("automatic choice covers all eighteen starting ages",()=>{
    expect(Array.from({length:18},(_,a)=>resolveTerrainTheme("auto_age",a+1))).toEqual([
      "primal","primal","primal","classical","classical","medieval","medieval","medieval","wartime","wartime","wartime","modern","modern","modern","modern","mars","lunar","singularity"
    ]);
  });
});
