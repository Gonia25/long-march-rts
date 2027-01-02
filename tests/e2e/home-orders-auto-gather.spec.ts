import {readFileSync} from "node:fs";
import {expect,test,type Page} from "@playwright/test";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,saveHistory,stepDawnRuntime} from "../../src/sim/simWorker";
import {enqueueCommand,serializeSimWorld,setPlayerStock} from "../../src/sim/worldState";
import {openTile} from "../../src/sim/pathing/perimeter";
import {embarked} from "../../src/sim/world/navalOrders";
import {completeBuilding,placeBuildingFoundation} from "../../src/sim/world/placement";
import type {PlayerCommand} from "../../src/sim/types";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
 name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);

// Explicit marked SOLO setup, not an activation of the default fresh lobby.
// Prior to browser boot this real native save only establishes a modest food
// reserve and large other stocks so the best useful resource is observable.
// Every subsequent toggle/rally/paid recruit is actual menu/field input.
function saveFixture(residentMode=false){
 const lobby=defaultSkirmishLobbyConfig(registry,13579);
 Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",gameModeId:"standard",
  startAge:1,endAge:2,gameSpeed:"1.35x Fast",gameplayRulesVersion:2,homeOrdersVersion:1});
 lobby.slots[1]!.aiDifficulty="Easy (0.75x)";
 const rt=createDawnRuntime(registry,lobby.seed,2,{lobby});
 for(let r=0;r<registry.resources.types.length;r++)setPlayerStock(rt.world,0,r,r===0?260:5000);
 stepDawnRuntime(rt,"none");
 const home=Array.from({length:rt.world.buildings.count},(_,i)=>i).find(i=>rt.world.buildings.alive[i]&&rt.world.buildings.owner[i]===0&&
  registry.buildings[rt.world.buildings.typeIndex[i]!]!.id==="home_base")!;
 expect(home).toBeDefined();
 const b=rt.world.buildings,e=rt.world.entities;
 const residents:number[]=[];
 if(residentMode){
  const command=(c:unknown)=>expect(enqueueCommand(rt.world,c as PlayerCommand).ok).toBe(true);
  command({type:"autoGather",buildingSlot:home,enabled:true,playerId:0,tick:rt.world.tick});stepDawnRuntime(rt,"none");
  residents.push(...Array.from({length:e.count},(_,i)=>i).filter(i=>e.alive[i]&&e.owner[i]===0&&registry.units[e.typeIndex[i]!]!.id==="civilian").slice(0,3));
  expect(residents).toHaveLength(3);
  command({type:"populate",buildingSlot:home,entityIds:residents,playerId:0,tick:rt.world.tick});
  for(let i=0;i<500&&rt.economy.populated[home]!==3;i++)stepDawnRuntime(rt,"none");
  expect(rt.economy.populated[home]).toBe(3);
  expect(residents.every(i=>embarked(e,i))).toBe(true);
  const x=b.tileX[home]!,y=b.tileY[home]!,rim:Array<[number,number]>=[];
  for(let n=0;n<4;n++)rim.push([x+n,y-1],[x+n,y+4],[x-1,y+n],[x+4,y+n]);
  const vacant=rim.filter(([tx,ty])=>openTile(rt.world,tx,ty)&&!Array.from({length:e.count},(_,i)=>i).some(i=>e.alive[i]&&(e.posX[i]!>>16)===tx&&(e.posY[i]!>>16)===ty));
  expect(vacant.length).toBeGreaterThan(0);
  const exit=vacant[0]!;
  // Pay for and complete ordinary legal walls, leaving exactly one cardinal
  // exit; existing natural obstacles also count. No occupancy is forged.
  for(const [tx,ty] of rim){
   if((tx===exit[0]&&ty===exit[1])||!openTile(rt.world,tx,ty))continue;
   const wall=placeBuildingFoundation(rt.economy,0,"palisade_wall",tx,ty);
   expect(wall.ok,wall.reason).toBe(true);completeBuilding(rt.economy,wall.slot!);
  }
  expect(rim.filter(([tx,ty])=>openTile(rt.world,tx,ty))).toEqual([exit]);
 }
 const history=saveHistory(rt),{tiles,occupied,recording,...ledger}=history;
 return {home,residents,save:{version:1,run:"optional-home-orders-acceptance",savedAt:1,lobby,tick:rt.world.tick,age:1,
  camera:{x:b.tileX[home]!+2,z:b.tileY[home]!+2,yaw:45,zoom:25},deposits:[],binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),
  history:{...ledger,tiles:Array.from(tiles??[]),occupied:Array.from(occupied??[]),
   recording:recording?{...recording,bytes:Array.from(new Uint8Array(recording.bytes))}:null}}};
}
async function boot(page:Page,residentMode=false){
 const {home,residents,save}=saveFixture(residentMode);
 await page.goto("./");
 await page.evaluate(data=>new Promise<void>((resolve,reject)=>{
  const req=indexedDB.open("long-march-games",1);req.onupgradeneeded=()=>req.result.createObjectStore("matches");req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction("matches","readwrite"),store=tx.objectStore("matches");
   const {binary,history,...metadata}=data,{tiles,occupied,recording,...ledger}=history;
   store.put({...metadata,binary:Uint8Array.from(binary).buffer,history:{...ledger,tiles:Uint8Array.from(tiles),occupied:Uint8Array.from(occupied),
    ...(recording?{recording:{...recording,bytes:Uint8Array.from(recording.bytes).buffer}}:{})}},"manual-layout-v2");
   tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};
  };
 }),save);
 await page.reload();
 await page.getByTestId("menu-continue").click();
 await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 await page.waitForFunction(()=>!!window.__LONG_MARCH__?.inspect?.()?.report);
 return {home,residents};
}

test("actual optional Home Base Auto Work, manual resource rally, clear and OFF preserve human choice",async({page},info)=>{
 test.setTimeout(240000);
 const errors=attachConsoleGuards(page),{home}=await boot(page);
 const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
 const control=async(id:string)=>{const target=page.getByTestId(id);if(touch)await target.tap();else await target.click();};
 const inspect=()=>page.evaluate(()=>window.__LONG_MARCH__!.inspect!());
 const ids=()=>page.evaluate(()=>window.__LONG_MARCH__!.friendlyScreens.map(f=>f.slot));
 // Structural witness remains valid when source is copied onto the marked
 // reader/feature branch; this does not add fields to production runtime.
 const report=async()=>{const r=(await inspect()).report!.workshops[home]!;return r as typeof r & {autoGather?:boolean};};
 const jobs=async()=>(await inspect()).report?.jobs??{};
 const stock=async()=>(await inspect()).stocks.food??0;
 const nativeCommands=await page.evaluateHandle(()=>{
  const commands:{type:string;buildingSlot?:number;enabled?:boolean;unitId?:string}[]=[];
  Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){
   const m=args[0];
   if(m?.type==="commands"||m?.type==="resume")for(const c of m.commands??[])commands.push({
    type:c.type,buildingSlot:c.buildingSlot,enabled:c.enabled,unitId:c.unitId,
   });
   if(m?.type==="debugSpawn")commands.push({type:"debugSpawn"});
   return Reflect.apply(send,worker,args);
  }});return commands;
 });
 const initial=await ids(),idle=Number(await page.getByTestId("idle-civ-count").innerText());
 expect(initial.length).toBeGreaterThanOrEqual(6);expect(idle).toBeGreaterThanOrEqual(6);
 const survivors=new Set(initial);
 await control("hud-age");
 const toggle=page.getByTestId("home-auto-gather"),clear=page.getByTestId("clear-rally");
 await expect(toggle).toHaveAttribute("aria-pressed","false");
 await expect(toggle).toContainText("Auto work OFF");
 await expect(clear).toBeDisabled();
 await expect.poll(async()=>(await report()).autoGather).toBe(false);
 expect((await report()).rally).toBeUndefined();

 await control("home-auto-gather");
 await expect(toggle).toHaveAttribute("aria-pressed","true");
 await expect(toggle).toContainText("Auto work ON");
 await expect.poll(async()=>(await report()).autoGather).toBe(true);
 const foodBefore=await stock();
 // Two paid native births from real production controls.
 await control("train-civilian");await control("train-civilian");
 await expect.poll(async()=>(await report()).queue.filter(q=>q.id==="civilian").length).toBe(2);
 expect(await stock()).toBeLessThan(foodBefore);
 await expect.poll(async()=>(await ids()).filter(id=>!survivors.has(id)).length,{timeout:90000}).toBe(2);
 const first=(await ids()).filter(id=>!survivors.has(id));first.forEach(id=>survivors.add(id));
 await expect.poll(async()=>{const j=await jobs();return first.map(id=>j[id]);}).toEqual([0,0]);
 expect((await inspect()).sites.some(s=>(s.kind===6||s.kind===10||s.kind===11||s.kind===13||s.kind===8)&&s.workers>0)).toBe(true);
 await expect(page.getByTestId("idle-civ-count")).toHaveText(String(idle));
 expect((await jobs())[initial[0]!]).toBeUndefined(); // existing workers were not retasked.

 // Tap a visible stationary woodland resource through actual canvas input.
 // Reject map edge/HUD points rather than selecting via internal debug hooks.
 const viewport=page.viewportSize()!;
 const wood=(await inspect()).sites.find(s=>s.kind===7&&s.remaining>0&&s.x>35&&s.x<viewport.width-35&&s.y>100&&s.y<viewport.height-150);
 expect(wood).toBeDefined();
 if(touch)await page.touchscreen.tap(wood!.x,wood!.y);else await page.mouse.click(wood!.x,wood!.y);
 await expect.poll(async()=>(await report()).rally!==undefined).toBe(true);
 await expect(toggle).toHaveAttribute("aria-pressed","true");
 await expect(toggle).toContainText("rally wins");
 await expect(clear).toBeEnabled();
 await page.screenshot({path:info.outputPath("auto-work-manual-rally-wins.png")});
 // Manual woodland rally wins even while the inferred food shortage remains.
 await control("train-civilian");
 await expect.poll(async()=>(await ids()).filter(id=>!survivors.has(id)).length,{timeout:60000}).toBe(1);
 const manual=(await ids()).find(id=>!survivors.has(id))!;survivors.add(manual);
 await expect.poll(async()=>(await jobs())[manual]).toBe(2);
 await expect.poll(async()=>(await inspect()).sites.some(s=>s.slot===wood!.slot&&s.workers>0)).toBe(true);

 await control("clear-rally");
 await expect.poll(async()=>(await report()).rally).toBeUndefined();
 await expect(clear).toBeDisabled();
 await expect(toggle).toHaveAttribute("aria-pressed","true");
 await expect.poll(async()=>(await report()).autoGather).toBe(true);
 await control("train-civilian");
 await expect.poll(async()=>(await ids()).filter(id=>!survivors.has(id)).length,{timeout:60000}).toBe(1);
 const afterClear=(await ids()).find(id=>!survivors.has(id))!;survivors.add(afterClear);
 // Actual visible assignment resumes, not the previously cleared rally.
 await expect.poll(async()=>(await jobs())[afterClear]).toBe(0);
 expect((await jobs())[manual]).toBe(2);

 await control("home-auto-gather");
 await expect(toggle).toHaveAttribute("aria-pressed","false");
 await expect.poll(async()=>(await report()).autoGather).toBe(false);
 await control("train-civilian");
 await expect.poll(async()=>(await ids()).filter(id=>!survivors.has(id)).length,{timeout:60000}).toBe(1);
 const off=(await ids()).find(id=>!survivors.has(id))!;
 await expect(page.getByTestId("idle-civ-count")).toHaveText(String(idle+1));
 expect((await jobs())[off]).toBeUndefined();
 expect((await report()).rally).toBeUndefined();
 expect((await jobs())[first[0]!]).toBe(0);
 expect((await jobs())[manual]).toBe(2);
 expect((await jobs())[afterClear]).toBe(0);
 const commands=await nativeCommands.jsonValue();
 expect(commands.filter(c=>c.type==="autoGather").map(c=>[c.buildingSlot,c.enabled])).toEqual([[home,true],[home,false]]);
 expect(commands.filter(c=>c.type==="clearRally").map(c=>c.buildingSlot)).toEqual([home]);
 expect(commands.filter(c=>c.type==="rally").map(c=>c.buildingSlot)).toEqual([home]);
 expect(commands.filter(c=>c.type==="train").map(c=>[c.buildingSlot,c.unitId])).toEqual(Array(5).fill([home,"civilian"]));
 expect(commands.some(c=>c.type==="debugSpawn"||c.type==="gather")).toBe(false);
 console.log("home orders actual paid native worker jobs",JSON.stringify({first,manual,afterClear,off,jobs:await jobs(),foodBefore,foodAfter:await stock()}));
 assertNoBrowserErrors(errors);
});

test("actual Ungarrison releases one native resident through a single exit and explains the housed remainder",async({page},info)=>{
 test.setTimeout(120000);
 const errors=attachConsoleGuards(page),{home,residents}=await boot(page,true);
 const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
 const control=async(id:string)=>{const target=page.getByTestId(id);if(touch)await target.tap();else await target.click();};
 const ids=()=>page.evaluate(()=>window.__LONG_MARCH__!.friendlyScreens.map(f=>f.slot));
 const report=()=>page.evaluate(slot=>{
  const r=window.__LONG_MARCH__!.inspect!().report?.workshops[slot];
  return r as (typeof r & {autoGather?:boolean;lastRelease?:{released:number;remaining:number}})|undefined;
 },home);
 const initial=await ids(),pop=await page.getByTestId("hud-pop").locator("span").last().innerText(),idle=Number(await page.getByTestId("idle-civ-count").innerText());
 expect(initial.some(id=>residents.includes(id))).toBe(false);
 await control("hud-age");
 const release=page.getByTestId("ungarrison");
 await expect(release).toContainText("Ungarrison · 3");
 await expect(page.getByTestId("home-auto-gather")).toHaveAttribute("aria-pressed","true");
 await expect.poll(async()=>(await report())?.occupants).toBe(3);
 // Record actual response when the native command is sent; its transient
 // lastRelease may legitimately expire before a slow renderer next paints.
 const witness=await page.evaluateHandle(({home})=>{
  const results:{released:number;remaining:number}[]=[],commands:number[]=[],releasedSlots:number[][]=[],feedback:string[]=[];
  // Record even a momentary false ready toast, not just the final DOM.
  const host=document.querySelector('[data-testid="hud-toasts"]');
  if(host)new MutationObserver(records=>{
   for(const record of records)for(const node of record.addedNodes)
    if(node instanceof HTMLElement&&["order-feedback","production-feedback"].includes(node.dataset.testid??""))
     feedback.push(node.textContent??"");
  }).observe(host,{childList:true});
  let attached=false;
  Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){
   const m=args[0];
   if(m?.type==="commands"||m?.type==="resume")for(const c of m.commands??[])if(c.type==="releaseResidents"){
    commands.push(c.buildingSlot);
    if(!attached){attached=true;(worker as Worker).addEventListener("message",ev=>{
     const r=ev.data?.hud?.report?.workshops?.[home]?.lastRelease;
     if(r&&!results.some(x=>x.released===r.released&&x.remaining===r.remaining)){results.push({released:r.released,remaining:r.remaining});releasedSlots.push(r.releasedSlots);}
    });}
   }
   return Reflect.apply(send,worker,args);
  }});return {commands,results,releasedSlots,feedback};
 },{home});
 await control("ungarrison");
 await expect.poll(async()=>(await witness.jsonValue()).results).toContainEqual({released:1,remaining:2});
 await expect(page.getByTestId("order-feedback")).toContainText("Released 1 civilian · 2 civilians remain housed; move workers clear and retry");
 await expect(release).toContainText("Ungarrison · 2");
 await page.screenshot({path:info.outputPath("ungarrison-partial-feedback.png")});
 await expect.poll(async()=>(await report())?.occupants).toBe(2);
 await expect.poll(async()=>(await ids()).filter(id=>residents.includes(id))).toEqual([residents[0]]);
 await expect(page.getByTestId("hud-pop").locator("span").last()).toHaveText(pop);
 await expect(page.getByTestId("idle-civ-count")).toHaveText(String(idle+1));
 expect(await page.evaluate(id=>window.__LONG_MARCH__!.inspect!().report?.jobs?.[id],residents[0]!)).toBeUndefined();
 expect((await witness.jsonValue()).commands).toEqual([home]);
 expect((await witness.jsonValue()).releasedSlots).toContainEqual([residents[0]]);
 expect((await witness.jsonValue()).feedback).not.toContain("Civilian ready");
 assertNoBrowserErrors(errors);
});

test("Home utility row preserves visible production cards and Cancel on landscape and portrait",async({page},info)=>{
 test.setTimeout(150000);const errors=attachConsoleGuards(page);await boot(page,true);
 const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
 const control=async(id:string)=>{const b=page.getByTestId(id);if(touch)await b.tap();else await b.click();};
 const native=await page.evaluateHandle(()=>{const sent:string[]=[];Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){const m=args[0];if(m?.type==="commands"||m?.type==="resume")for(const c of m.commands??[])sent.push(c.type);return Reflect.apply(send,worker,args);}});return sent;});
 await control("hud-age");await expect(page.getByTestId("ungarrison")).toHaveText("Ungarrison · 3");
 await expect(page.getByTestId("home-auto-gather")).toHaveAttribute("aria-pressed","true");
 const measure=()=>page.evaluate(()=>{
  const dock=document.querySelector<HTMLElement>('[data-testid="hud-command-dock"]')!,panel=document.querySelector<HTMLElement>('[data-testid="hud-command-panel"]')!;
  const cancel=document.querySelector<HTMLElement>('[data-testid="cancel-deselect"]')!,grid=panel.querySelector<HTMLElement>('.lm-cmd')!,row=panel.querySelector<HTMLElement>('.lm-home-orders')!;
  const rect=(el:HTMLElement)=>{const r=el.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
  const c=rect(cancel),g=rect(grid),u=rect(row),d=rect(dock);
  const overlap=(a:typeof c,b:typeof c)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
  const visible=(a:typeof c)=>a.width>0&&a.height>0&&a.left>=-1&&a.top>=-1&&a.right<=innerWidth+1&&a.bottom<=innerHeight+1;
  const buttons=[...row.querySelectorAll<HTMLButtonElement>('button:not([hidden])')].map(rect);
  return {viewport:[innerWidth,innerHeight],cancel:c,dock:d,grid:g,utility:u,collision:overlap(c,g)||overlap(c,u),fits:visible(c)&&visible(d)&&buttons.length===3&&buttons.every(b=>visible(b)&&b.height>=44&&b.width>=44)};
 });
 const initial=page.viewportSize()!;
 for(const size of [{width:1194,height:834},{width:834,height:1194},{width:1280,height:720},{width:540,height:720}]){
  await page.setViewportSize(size);
  await expect.poll(measure).toMatchObject({collision:false,fits:true});
  await expect(page.getByTestId("ungarrison")).toHaveText("Ungarrison · 3");
  await expect(page.getByTestId("home-auto-gather")).toHaveAttribute("aria-pressed","true");
  const result=await measure();console.log("actual Home responsive layout",JSON.stringify(result));
  if(size.width===1194||size.width===834)await page.screenshot({path:info.outputPath("home-layout-"+size.width+"x"+size.height+".png")});
 }
 await page.setViewportSize(initial);await expect.poll(measure).toMatchObject({collision:false,fits:true});
 await control("cancel-deselect");await expect(page.getByTestId("home-orders")).not.toBeVisible();expect(await native.jsonValue()).toEqual([]);assertNoBrowserErrors(errors);
});
