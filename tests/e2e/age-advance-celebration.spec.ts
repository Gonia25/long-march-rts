import {readFileSync} from "node:fs";
import {expect,test} from "@playwright/test";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,saveHistory} from "../../src/sim/simWorker";
import {serializeSimWorld} from "../../src/sim/worldState";
import {syncSessionQueuesToMatch} from "../../src/sim/world/session";
import {fxFromInt} from "../../src/sim/math/fixed";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function fixture(age:number,transition:boolean){
  const lobby=defaultSkirmishLobbyConfig(registry,5103);
  lobby.mapTypeId="river_valley";lobby.mapSizeId="tiny";lobby.gameModeId="deathmatch";lobby.startAge=age;lobby.endAge=18;
  const rt=createDawnRuntime(registry,lobby.seed,2,{lobby});
  const b=rt.world.buildings;const homeIndex=registry.buildings.findIndex(d=>d.id==="home_base");
  const slot=Array.from({length:b.count},(_,i)=>i).find(i=>b.alive[i]&&b.owner[i]===0&&b.typeIndex[i]===homeIndex)!;
  expect(slot).toBeDefined();
  if(transition){
    // Normal saved research already queued, near its finish. The real worker
    // advances the age using stepAgeUp; no page/worker state injection.
    rt.economy.queues[slot]!.unshift({kind:"age",id:String(age+1),remainingFx:fxFromInt(2)});
    rt.economy.ageUpBuilding[0]=slot;syncSessionQueuesToMatch(rt.economy);
  }
  return {version:1,run:"age-advance-visual-fixture",savedAt:1,lobby,tick:rt.world.tick,age,
    camera:{x:b.tileX[slot]!+2,z:b.tileY[slot]!+3,yaw:45,zoom:22},deposits:[],
    binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),history:saveHistory(rt)};
}
for(const age of [1,4,5,14])test(`observed Age ${age} advancement announces canonical Age ${age+1} without blocking controls`,async({page},info)=>{
  const errors=attachConsoleGuards(page);await page.goto("./");
  await page.evaluate(async data=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const r=indexedDB.open("long-march-games",1);r.onupgradeneeded=()=>r.result.createObjectStore("matches");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
    });
    await new Promise<void>((resolve,reject)=>{const tx=db.transaction("matches","readwrite");tx.objectStore("matches").put({...data,binary:Uint8Array.from(data.binary).buffer},"manual");tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});db.close();
  },fixture(age,true));
  await page.reload();await page.getByTestId("menu-continue").click();
  await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
  // The starting/loaded age itself is never an achievement.
  const banner=page.getByTestId("age-advance-celebration");
  await expect(page.getByTestId("hud-age")).toContainText(registry.agesById.get(age+1)!.name,{timeout:30000});
  await expect(banner).toContainText(registry.agesById.get(age+1)!.name);
  expect(await banner.evaluate(n=>getComputedStyle(n).pointerEvents)).toBe("none");
  expect(await page.evaluate(()=>window.__LONG_MARCH__?.webgl)).toBe(true);
  // Screenshots are optional visual evidence, not a second assertion on a
  // possibly oversubscribed software compositor in ordinary CI.
  if(process.env.AGE_VISUAL_EVIDENCE==="1")await page.screenshot({path:info.outputPath(`Age-${age+1}-celebration.png`)});
  await expect(banner).toHaveCount(0,{timeout:8000});
  await expect(page.getByTestId("hud-age")).toContainText(registry.agesById.get(age+1)!.name);
  assertNoBrowserErrors(errors);
});
