import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../sim/data/registry";
import { hearthBonusIds } from "../../sim/data/hearthBonuses";
import { parseLobbySettings } from "../../sim/serialization/lobbySettings";
import type { InputWorldView } from "../../input/types";
import { manualEntries } from "../hearthManual";
import { benefits, COUNSEL, hearthDuel } from "./hearthDuel";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(file=>[
  file.slice(0,-5),JSON.parse(readFileSync("data/"+file,"utf8")) as unknown,
])) as unknown as DataBundleInput);
describe("Hearth Age council",()=>{
  it("keeps the original quick match and supports a custom single-age challenge",()=>{
    const quick=hearthDuel(registry);
    expect(quick.mapTypeId).toBe("river_valley");
    expect(quick.seed).toBe(1);
    expect(quick.slots.filter(s=>s.occupied).map(s=>s.civId)).toEqual(["civ_valen","civ_khorvath"]);
    const difficulty=parseLobbySettings(registry).aiDifficulties[2]!;
    const custom=hearthDuel(registry,{player:"civ_redmarch",opponent:"civ_dunes",map:"tournament",difficulty,seed:734});
    expect([custom.startAge,custom.endAge,custom.mapTypeId,custom.seed]).toEqual([1,1,"tournament",734]);
    expect(custom.slots.map(s=>s.civId).slice(0,2)).toEqual(["civ_redmarch","civ_dunes"]);
    expect(custom.slots[1]!.aiDifficulty).toBe(difficulty);
    expect(hearthDuel(registry,{player:"x",opponent:"x",map:"x",difficulty:"x",seed:-1})).toEqual(quick);
  });
  it("explains all and only the active traits, including the two hero effects",()=>{
    for(const [index,civ] of registry.civilizations.entries()) {
      const active=hearthBonusIds(registry,index);
      const shown=benefits(registry,index);
      expect(shown.length).toBe(active.length+Number(active.includes("mil_hero_hp_25")));
      expect(shown.every(b=>b.value!=="+0%")).toBe(true);
      expect(COUNSEL[civ.id]).toBeTruthy();
    }
  });
  it("displays discounted training and improved reach only in their actual age bracket",()=>{
    const report=(civilization:string,endAge:number,id:string)=>{
      const world={stocks:{},playerId:0,endAge,playerCivs:[registry.civilizations.findIndex(c=>c.id===civilization)]} as unknown as InputWorldView;
      return manualEntries(registry,"Units",world).find(entry=>entry.icon===id)!;
    };
    expect(report("civ_redmarch",1,"clubman").numbers).toContain("12.75s");
    expect(report("civ_redmarch",1,"clubman").numbers).toContain("108 HP");
    expect(report("civ_redmarch",18,"clubman").numbers).toContain("15s");
    expect(report("civ_valen",1,"rock_slinger").numbers).toContain("6.33 range");
    expect(report("civ_solari",1,"hearth_shaman").numbers).toContain("7.5 range");
  });
});
