import {readFileSync} from "node:fs";
import {expect,test,type Page} from "@playwright/test";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,saveHistory} from "../../src/sim/simWorker";
import {completeBuilding,placeBuildingFoundation} from "../../src/sim/world/placement";
import {beginResearch} from "../../src/sim/systems/tech";
import {syncSessionQueuesToMatch} from "../../src/sim/world/session";
import {spawnCatalogUnit} from "../../src/sim/pathing";
import {fxFromJsonNumber,SCALE} from "../../src/sim/math/fixed";
import type {PlayerCommand,RallyCommand} from "../../src/sim/types";
import {enqueueCommand,serializeSimWorld} from "../../src/sim/worldState";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
 name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function fixture(repairFort=false){
 const lobby=defaultSkirmishLobbyConfig(registry,13579);
 lobby.mapTypeId="great_plains";lobby.mapSizeId="tiny";lobby.gameModeId="deathmatch";lobby.startAge=lobby.endAge=18;
 const rt=createDawnRuntime(registry,lobby.seed,2,{lobby});
 const x0=rt.homeTileX+2,y0=rt.homeTileY+2;
 const place=(type:string)=>{
  for(let r=5;r<16;r++)for(let i=-r;i<=r;i++)for(const [x,y] of [[x0+i,y0-r],[x0+i,y0+r],[x0-r,y0+i],[x0+r,y0+i]]){
   const made=placeBuildingFoundation(rt.economy,0,type,x!,y!);
   if(made.ok&&made.slot!==undefined){completeBuilding(rt.economy,made.slot);return made.slot;}
  }
  throw new Error("Cannot place "+type);
 };
 const a=place("research_hall"),b=place("research_hall"),fort=place("citadel_fort");
 expect(beginResearch(rt.economy,0,a,"tech_a17_eco").ok).toBe(true);
 syncSessionQueuesToMatch(rt.economy);
 const units=["phase_sniper","bio_restorer","singularity_avatar"].map((id,i)=>
  spawnCatalogUnit(rt.session,{contentId:id,owner:0,x:fxFromJsonNumber(x0+3+i*1.6),y:fxFromJsonNumber(y0+4)}));
 expect(units.every(u=>u>=0)).toBe(true);
 if(repairFort){
  const b=rt.world.buildings;
  b.hp[fort]=Math.floor(b.hpMax[fort]!/3);
  const repairer=spawnCatalogUnit(rt.session,{contentId:"civilian",owner:0,x:fxFromJsonNumber(b.tileX[fort]!-.9),y:fxFromJsonNumber(b.tileY[fort]!+.5)});
  expect(repairer).toBeGreaterThanOrEqual(0);
  expect(enqueueCommand(rt.world,{type:"repair",tick:20,playerId:0,entityIds:[repairer],buildingSlot:fort}).ok).toBe(true);
 }
 return {academy:b,fort,units,save:{version:1,run:"active-match-qol",savedAt:1,lobby,tick:rt.world.tick,age:18,
  camera:{x:x0,z:y0,yaw:45,zoom:25},deposits:[],binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),history:saveHistory(rt)}};
}
async function boot(page:Page,repairFort=false){
 const f=fixture(repairFort);
 await page.goto("./");
 await page.evaluate(async data=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
   const req=indexedDB.open("long-march-games",1);req.onupgradeneeded=()=>req.result.createObjectStore("matches");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction("matches","readwrite");
   tx.objectStore("matches").put({...data,binary:Uint8Array.from(data.binary).buffer},"manual");
   tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
  });db.close();
 },f.save);
 await page.reload();
 await page.getByTestId("menu-continue").click();
 await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 await page.waitForFunction(()=>!!window.__LONG_MARCH__?.inspect?.()?.report);
 return f;
}
async function selectBuilding(page:Page,slot:number,touch=false){
 const point=await page.evaluate(s=>window.__LONG_MARCH__!.inspect!().buildings.find(b=>b.slot===s)!,slot);
 if(touch)await page.touchscreen.tap(point.x,point.y);else await page.mouse.click(point.x,point.y);
 await expect(page.getByTestId("hud-command-dock")).toBeVisible();
}
test("researching elsewhere is labelled pending rather than encouraging a rejected duplicate",async({page})=>{
 const sink=attachConsoleGuards(page);const f=await boot(page);
 await selectBuilding(page,f.academy);
 const tech=page.getByTestId("research-tech_a17_eco");
 await expect(tech).toHaveAttribute("data-study","pending");
 await expect(tech).toHaveAttribute("aria-disabled","true");
 assertNoBrowserErrors(sink);
});
test("field map permits rally for a fort that trains infantry through the shared production rules",async({page})=>{
 const sink=attachConsoleGuards(page);const f=await boot(page);
 await selectBuilding(page,f.fort);
 await page.getByTestId("map-expand").click();
 await expect(page.getByTestId("map-rally")).toBeEnabled();
 await page.getByTestId("map-rally").click();
 const map=page.getByTestId("map-sheet");
 await map.click({position:{x:50,y:70}});
 await expect.poll(async()=>page.evaluate(s=>window.__LONG_MARCH__!.inspect!().report?.workshops[s]?.rally!==undefined,f.fort)).toBe(true);
 assertNoBrowserErrors(sink);
});
test("late-age production reaches latest command without scrolling the inherited roster",async({page})=>{
 const sink=attachConsoleGuards(page);await boot(page);
 await page.getByTestId("hud-age").click();
 const target=page.getByTestId("train-hero_a18");
 await expect(target).toHaveCount(1);
 const info=()=>target.evaluate(el=>{
  const grid=el.parentElement!,a=el.getBoundingClientRect(),b=grid.getBoundingClientRect();
  return {visible:a.top>=b.top && a.bottom<=b.bottom+1,scroll:grid.scrollTop,max:grid.scrollHeight-grid.clientHeight};
 });
 const before=await info();
 expect(before.visible).toBe(false);
 await page.getByTestId("command-latest").click();
 await expect.poll(async()=>(await info()).visible).toBe(true);
 console.log("latest command grid before/after "+JSON.stringify({before,after:await info()}));
 // Scrolling only, never sends a train command itself.
 expect(await page.evaluate(()=>window.__LONG_MARCH__!.lastCommandType)).not.toBe("train");
 await target.click();
 await expect.poll(async()=>page.evaluate(()=>window.__LONG_MARCH__!.inspect!().report?.workshops[0]?.queue.some(q=>q.id==="hero_a18"))).toBe(true);
 assertNoBrowserErrors(sink);
});
test.describe("tablet touch",()=>{
 test.use({viewport:{width:1024,height:740},hasTouch:true,isMobile:true});
 test("mixed selected late-age force has visible type names and one tap selects the intended type",async({page})=>{
  const sink=attachConsoleGuards(page);const f=await boot(page);
  // Existing one-tap idle-army multi-selection avoids test-induced timing
  // variance between two physical taps on a saturated software renderer.
  await page.getByTestId("multi-select-idle").tap();
  await page.getByTestId("btn_idle_mil").tap();
  await expect(page.getByTestId("hud-multi-portraits")).toBeVisible();
  for(const id of ["phase_sniper","bio_restorer","singularity_avatar"]){
   const name=registry.unitsById.get(id)!.name;
   await expect(page.getByTestId("pick-"+id).locator(".lm-roster-name")).toHaveText(name);
  }
  await page.getByTestId("pick-bio_restorer").tap();
  await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual([f.units[1]]);
  assertNoBrowserErrors(sink);
 });
});

test.describe("tablet safe area",()=>{
 test.use({viewport:{width:1024,height:740},hasTouch:true,isMobile:true});
 test("all essential controls stay inside nonzero device safe-area insets",async({page,browserName})=>{
  test.skip(browserName!=="chromium","CDP inset emulation is Chromium-specific");
  const sink=attachConsoleGuards(page);await boot(page);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride",{insets:{top:24,left:18,right:18,bottom:22}});
  const safe=await page.evaluate(()=>{
   const probe=document.createElement("div");probe.style.padding="env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
   document.body.append(probe);const computed=getComputedStyle(probe).padding;probe.remove();return computed;
  });
  expect(safe).toBe("24px 18px 22px");
  await page.getByTestId("hud-age").tap();
  await expect(page.getByTestId("hud-command-dock")).toBeVisible();
  const bounds=()=>page.evaluate(()=>{
   const labels=["hud-menu","hud-age","minimap","hud-command-dock","control-groups","cancel-deselect","match-diplomacy-toggle","hud-power-grid"];
   return labels.map(id=>{const el=document.querySelector<HTMLElement>("[data-testid='"+id+"']")!;const r=el.getBoundingClientRect();return {id,left:r.left,top:r.top,right:r.right,bottom:r.bottom};});
  });
  const result=await bounds();console.log("safe control bounds "+JSON.stringify(result));
  for(const row of result){
   expect(row.left,row.id+" left").toBeGreaterThanOrEqual(17.5);
   expect(row.top,row.id+" top").toBeGreaterThanOrEqual(23.5);
   expect(row.right,row.id+" right").toBeLessThanOrEqual(1006.5);
   expect(row.bottom,row.id+" bottom").toBeLessThanOrEqual(718.5);
  }
  expect(result.find(r=>r.id==="match-diplomacy-toggle")!.top).toBeGreaterThanOrEqual(result.find(r=>r.id==="hud-menu")!.bottom);
  const resources=await page.evaluate(()=>[...document.querySelectorAll<HTMLElement>(".lm-top .lm-res")].map(e=>{
   const cell=e.getBoundingClientRect(),num=e.querySelector("b")!.getBoundingClientRect();
   return {id:e.dataset.resource,left:num.left,right:num.right,cellLeft:cell.left,cellRight:cell.right};
  }));
  console.log("safe resource readouts "+JSON.stringify(resources));
  for(const r of resources){
   expect(r.left,r.id+" readout left").toBeGreaterThanOrEqual(r.cellLeft-.5);
   expect(r.right,r.id+" readout right").toBeLessThanOrEqual(r.cellRight+.5);
  }
  assertNoBrowserErrors(sink);
 });
});

test.describe("tablet field map",()=>{
 test.use({viewport:{width:1024,height:740},hasTouch:true,isMobile:true});
 test("touch fort rally sends a real order and minimap camera jump does not issue unit commands",async({page})=>{
  const sink=attachConsoleGuards(page);const f=await boot(page);
  // Observe the actual commands delivered to the worker, not just renderer
  // feedback (lastCommandType is updated asynchronously during a paint).
  const messages=await page.evaluateHandle(()=>{
   const sent:PlayerCommand[]=[];
   Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{
    apply(send,worker,args){
     const packet=args[0];
     if(packet.type==="commands"||packet.type==="resume")sent.push(...(packet.commands??[]));
     return Reflect.apply(send,worker,args);
    },
   });
   return sent;
  });
  const rally=()=>page.evaluate(s=>window.__LONG_MARCH__!.inspect!().report?.workshops[s]?.rally,f.fort);
  const original=await rally();
  await selectBuilding(page,f.fort,true);
  await page.getByTestId("map-expand").tap();
  await page.getByTestId("map-rally").tap();
  const box=(await page.getByTestId("map-sheet").boundingBox())!;
  await page.touchscreen.tap(box.x+box.width*.45,box.y+box.height*.55);
  await expect.poll(()=>messages.jsonValue()).toEqual([expect.objectContaining({type:"rally",buildingSlot:f.fort,playerId:0})]);
  const sent=await messages.jsonValue();
  const order=sent[0]! as RallyCommand;
  const destination={x:order.x/SCALE,y:order.y/SCALE};
  expect(destination).not.toEqual(original);
  await expect.poll(rally).toEqual(destination);
  await expect(page.getByTestId("field-map")).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.lastCommandType)).toBe("rally");
  const readyTick=await page.evaluate(()=>window.__LONG_MARCH__!.snapshotTick);
  const mini=(await page.getByTestId("minimap").boundingBox())!;
  await page.touchscreen.tap(mini.x+mini.width*.4,mini.y+mini.height*.6);
  await expect.poll(async()=>page.evaluate(()=>{const w=window.__LONG_MARCH__!.inspect!();return Math.hypot(w.camera.x-w.width*.4,w.camera.y-w.height*.6);})).toBeLessThan(1.5);
  // Allow the simulation to advance after the observed camera jump: it must
  // leave the already acknowledged worker command sequence and rally intact.
  const jumpedTick=await page.evaluate(()=>window.__LONG_MARCH__!.snapshotTick);
  await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.snapshotTick)).toBeGreaterThan(jumpedTick);
  expect(await messages.jsonValue()).toEqual(sent);
  expect(await rally()).toEqual(destination);
  expect(await page.evaluate(()=>window.__LONG_MARCH__!.lastCommandType)).toBe("rally");
  console.log("touch minimap command evidence "+JSON.stringify({sent,before:readyTick,jump:jumpedTick,after:await page.evaluate(()=>window.__LONG_MARCH__!.snapshotTick),rally:await rally()}));
  await messages.dispose();
  assertNoBrowserErrors(sink);
 });
});

test("mixed building selections identify the actual group and primary health without implying all are one type",async({page})=>{
 const sink=attachConsoleGuards(page);const f=await boot(page);
 await selectBuilding(page,f.academy);
 await page.keyboard.down("Shift");
 await selectBuilding(page,f.fort);
 await page.keyboard.up("Shift");
 await expect(page.getByTestId("work-status")).toContainText("2 buildings");
 await expect(page.getByTestId("hud-portrait").locator(".lm-portrait-name")).toHaveText("2 buildings");
 await expect(page.getByTestId("hud-portrait").locator(".lm-hp")).toHaveAttribute("aria-label",/Grand Academy.*HP/);
 assertNoBrowserErrors(sink);
});

test("mixed building selection exposes actual production from completed secondary buildings",async({page})=>{
 const sink=attachConsoleGuards(page);const f=await boot(page);
 // The research hall is the primary building, but it does not train this infantry.
 // Adding a completed fort must expose its legal production without losing academy research.
 await selectBuilding(page,f.academy);
 await page.keyboard.down("Shift");
 await selectBuilding(page,f.fort);
 await page.keyboard.up("Shift");
 await expect(page.getByTestId("work-status")).toContainText("2 buildings");
 await expect(page.getByTestId("research-tech_a17_eco")).toHaveCount(1);
 const train=page.getByTestId("train-singularity_vanguard");
 await expect(train).toHaveCount(1);
 await train.click();
 await expect.poll(async()=>page.evaluate(s=>window.__LONG_MARCH__!.inspect!().report?.workshops[s]?.queue.some(q=>q.id==="singularity_vanguard"),f.fort)).toBe(true);
 expect(await page.evaluate(s=>window.__LONG_MARCH__!.inspect!().report?.workshops[s]?.queue.some(q=>q.id==="singularity_vanguard"),f.academy)).not.toBe(true);
 assertNoBrowserErrors(sink);
});


test.describe("touch portrait health",()=>{
 test.use({viewport:{width:1024,height:740},hasTouch:true,isMobile:true});
 test("real building repairs update health without replacing the selected portrait",async({page})=>{
  const sink=attachConsoleGuards(page);const f=await boot(page,true);
  await selectBuilding(page,f.fort,true);
  const portrait=page.getByTestId("hud-portrait");
  const hp=portrait.locator(".lm-hp");
  const name=portrait.locator(".lm-portrait-name");
  const before=await hp.getAttribute("aria-label");
  expect(before).toMatch(/HP/);
  const samePortrait=await name.elementHandle();
  const sameHealth=await hp.elementHandle();
  await expect.poll(()=>hp.getAttribute("aria-label"),{timeout:25000}).not.toEqual(before);
  const after=await hp.getAttribute("aria-label");
  expect(Number(/(\d+) \/ /.exec(after!)?.[1])).toBeGreaterThan(Number(/(\d+) \/ /.exec(before!)?.[1]));
  // The actual simulation is changing HP. A fresh DOM node would reset
  // focus, image state, and any in-flight pointer interaction each tick.
  expect(await samePortrait!.evaluate(el=>el.isConnected)).toBe(true);
  expect(await sameHealth!.evaluate(el=>el.isConnected)).toBe(true);
  console.log("native repair HP with stable nodes "+JSON.stringify({before,after}));
  assertNoBrowserErrors(sink);
 });
});
