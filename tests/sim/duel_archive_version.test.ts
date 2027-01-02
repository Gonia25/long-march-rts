import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {compactLobby} from "../../src/sim/serialization/lobbySettings";
import {DuelCapture,readDuel} from "../../src/sim/serialization/duelTape";
import {hearthDuel} from "../../src/ui/screens/hearthDuel";
import {chooseDuelArchive} from "../../src/ui/duelArchive";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
 name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function fixture(version:2|3|4|5,finalState:string){
 const lobby=compactLobby(hearthDuel(registry));
 delete lobby.gameplayRulesVersion;delete lobby.homeOrdersVersion;delete lobby.crowdNavigationVersion;
 lobby.mapLayoutVersion=version===2?1:2;
 if(version===4){lobby.navalBerthVersion=2;lobby.endAge=2;}
 if(version===5)lobby.gameplayRulesVersion=2;
 const tape=new DuelCapture(lobby).serialize(4,finalState)!;
 expect(new DataView(tape.bytes).getUint16(4,true)).toBe(version);
 return {lobby,tape};
}
describe("versioned completed duel archive compatibility",()=>{
 it("selects newest playable v2/v3/v5, preserves historical v4 without offering an invalid Hearth viewer",()=>{
  const legacy=fixture(2,"legacy").tape,layout=fixture(3,"layout").tape;
  const naval=fixture(4,"naval").tape,rules=fixture(5,"rules").tape;
  const records=[{tape:layout,savedAt:2,legacyFinalState:legacy.finalState},{tape:naval,savedAt:3,legacyFinalState:legacy.finalState}];
  expect(()=>readDuel(naval)).toThrow();
  expect(chooseDuelArchive({...legacy,archivedAt:1},records)).toBe(layout);
  expect(chooseDuelArchive({...legacy,archivedAt:1},[...records,{tape:rules,savedAt:4,legacyFinalState:legacy.finalState}])).toBe(rules);
  const oldAgain={...legacy,finalState:"old-again",archivedAt:5};
  expect(chooseDuelArchive(oldAgain,[...records,{tape:rules,savedAt:4,legacyFinalState:legacy.finalState}])).toBe(oldAgain);
  const oldUntimed={...legacy,finalState:"older-client-replaced"};
  expect(chooseDuelArchive(oldUntimed,[...records,{tape:rules,savedAt:4,legacyFinalState:legacy.finalState}])).toBe(oldUntimed);
  expect(chooseDuelArchive(legacy,[...records,{tape:rules,savedAt:4,legacyFinalState:legacy.finalState}])).toBe(rules);
 });
 it("refuses a cross-rules resumed capture instead of relabeling historical orders",()=>{
  const legacy=fixture(3,"legacy"),marked=fixture(5,"marked");
  expect(DuelCapture.begin(marked.lobby,4,legacy.tape)).toBeUndefined();
  expect(DuelCapture.begin(legacy.lobby,4,marked.tape)).toBeUndefined();
  expect(DuelCapture.begin(marked.lobby,4,marked.tape)).toBeDefined();
 });
});
