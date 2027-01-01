import {readFileSync} from "node:fs";
import {expect,test,type Page} from "@playwright/test";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,saveHistory} from "../../src/sim/simWorker";
import {completeBuilding,placeBuildingFoundation,validateBuildingPlacement} from "../../src/sim/world/placement";
import {spawnCatalogUnit} from "../../src/sim/pathing";
import {fxFromJsonNumber} from "../../src/sim/math/fixed";
import {openTile,perimeterPoint} from "../../src/sim/pathing/perimeter";
import {SiteKind,syncSessionQueuesToMatch} from "../../src/sim/world/session";
import {enqueueTrain} from "../../src/sim/systems/production";
import {serializeSimWorld} from "../../src/sim/worldState";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function fixture(seed=13579){
 const lobby=defaultSkirmishLobbyConfig(registry,seed);
 lobby.mapTypeId="great_plains";lobby.mapSizeId="tiny";lobby.gameModeId="deathmatch";lobby.endAge=2;
 return {lobby,rt:createDawnRuntime(registry,lobby.seed,2,{lobby})};
}
function save(f:ReturnType<typeof fixture>,x:number,y:number,run:string,zoom=18){
 return {version:1,run,savedAt:1,lobby:f.lobby,tick:f.rt.world.tick,age:1,
  camera:{x,z:y,yaw:0,zoom},deposits:[],binary:Array.from(new Uint8Array(serializeSimWorld(f.rt.world))),history:saveHistory(f.rt)};
}
async function boot(page:Page,data:ReturnType<typeof save>){
 await page.goto("./");
 await page.evaluate(async data=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
   const req=indexedDB.open("long-march-games",1);req.onupgradeneeded=()=>req.result.createObjectStore("matches");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction("matches","readwrite");tx.objectStore("matches").put({...data,binary:Uint8Array.from(data.binary).buffer},"manual");tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
  });db.close();
 },data);
 await page.reload();await page.getByTestId("menu-continue").click();
 await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 await page.waitForFunction(()=>!!window.__LONG_MARCH__?.inspect?.()?.report);
}
async function repairFixture(){
 const f=fixture(),{rt}=f;
 let pair:{x:number;y:number}|undefined;
 const hx=rt.homeTileX+2,hy=rt.homeTileY+2;
 for(let radius=5;radius<16&&!pair;radius++)for(let dx=-radius;dx<=radius&&!pair;dx++)for(const [x,y] of [[hx+dx,hy-radius],[hx+dx,hy+radius],[hx-radius,hy+dx],[hx+radius,hy+dx]]){
  if(!openTile(rt.world,x!+2,y!) || !openTile(rt.world,x!+2,y!+1))continue;
  if(!validateBuildingPlacement(rt.economy,0,"dwelling",x!,y!).ok || !validateBuildingPlacement(rt.economy,0,"dwelling",x!+3,y!).ok)continue;
  pair={x:x!,y:y!};break;
 }
 if(!pair)throw Error("No legal adjacent dwelling footprints");
 const west=placeBuildingFoundation(rt.economy,0,"dwelling",pair.x,pair.y);
 const east=placeBuildingFoundation(rt.economy,0,"dwelling",pair.x+3,pair.y);
 expect(west.ok&&east.ok).toBe(true);
 completeBuilding(rt.economy,west.slot!);
 const hp=Math.floor(rt.world.buildings.hpMax[west.slot!]!/3);
 rt.world.buildings.hp[west.slot!]=hp;
 const x=pair.x+2.5,y=pair.y+.5;
 const worker=spawnCatalogUnit(rt.session,{owner:0,contentId:"civilian",x:fxFromJsonNumber(x),y:fxFromJsonNumber(y)});
 return {worker,west:west.slot!,hp,data:save(f,x,y,"repair-recovery")};
}
function gatherFixture(){
 for(const seed of [71,13579,73,81,901,555,12345,61,65,57]){
  const f=fixture(seed),{rt}=f;
  const sites=rt.world.resourceSites,wood=[];
  for(let i=0;i<sites.count;i++)if(sites.alive[i]&&rt.economy.siteKind[i]===SiteKind.Wood)wood.push({slot:i,x:sites.tileX[i]!,y:sites.tileY[i]!,remaining:sites.remaining[i]!});
  for(const a of wood)for(const b of wood){
   if(b.slot<=a.slot || Math.hypot(a.x-b.x,a.y-b.y)!==2)continue;
   const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
   if(!openTile(rt.world,x,y))continue;
   if(Math.hypot(x-rt.homeTileX-2,y-rt.homeTileY-2)<5 || Math.hypot(x-rt.homeTileX-2,y-rt.homeTileY-2)>18)continue;
   if(wood.some(t=>t.slot<a.slot && Math.hypot(t.x-x,t.y-y)<=1))continue;
   const worker=spawnCatalogUnit(rt.session,{owner:0,contentId:"civilian",x:fxFromJsonNumber(x+.5),y:fxFromJsonNumber(y+.5)});
   return {worker,a,b,seed,data:save(f,x+.5,y+.5,"gather-recovery")};
  }
 }
 throw Error("No native tree pair");
}
function queueFixture(popLimited=false){
 const f=fixture(),{rt}=f, hx=rt.homeTileX+2,hy=rt.homeTileY+2;
 const pads: {x:number;y:number}[]=[];
 for(let r=5;r<16;r++)for(let i=-r;i<=r;i++)for(const [x,y] of [[hx+i,hy-r],[hx+i,hy+r],[hx-r,hy+i],[hx+r,hy+i]])if(validateBuildingPlacement(rt.economy,0,"war_camp",x!,y!).ok)pads.push({x:x!,y:y!});
 const ring=(x:number,y:number)=>Array.from({length:25},(_,i)=>({x:x-1+i%5,y:y-1+Math.floor(i/5)})).filter(p=>p.x<x||p.x>=x+3||p.y<y||p.y>=y+3);
 const a=pads.find(p=>ring(p.x,p.y).every(t=>validateBuildingPlacement(rt.economy,0,"palisade_wall",t.x,t.y).ok));
 if(!a)throw Error("No legal enclosed camp");
 const first=placeBuildingFoundation(rt.economy,0,"war_camp",a.x,a.y);expect(first.ok).toBe(true);completeBuilding(rt.economy,first.slot!);
 if(!popLimited)for(const t of ring(a.x,a.y)){
  const result=placeBuildingFoundation(rt.economy,0,"palisade_wall",t.x,t.y);expect(result.ok).toBe(true);completeBuilding(rt.economy,result.slot!);
 }
 const b=pads.find(p=>Math.hypot(p.x-a.x,p.y-a.y)>=6&&Math.hypot(p.x-a.x,p.y-a.y)<=10&&validateBuildingPlacement(rt.economy,0,"war_camp",p.x,p.y).ok);
 if(!b)throw Error("No second legal camp");
 const second=placeBuildingFoundation(rt.economy,0,"war_camp",b.x,b.y);expect(second.ok).toBe(true);completeBuilding(rt.economy,second.slot!);
 expect(enqueueTrain(rt.economy,0,first.slot!,"clubman").ok).toBe(true);
 rt.economy.queues[first.slot!]![0]!.remainingFx=0;
 if(popLimited){
  const cells=[];
  for(let dy=-6;dy<=6;dy++)for(let dx=-6;dx<=6;dx++)if(openTile(rt.world,hx+dx,hy+dy))cells.push({x:hx+dx+.5,y:hy+dy+.5});
  const civ=registry.unitsById.get("civilian")!;
  let i=0;
  while(rt.world.players.pop[0]!<rt.world.players.popCap[0]!){
   const point=cells[i++%cells.length]!;
   expect(spawnCatalogUnit(rt.session,{owner:0,contentId:"civilian",x:fxFromJsonNumber(point.x),y:fxFromJsonNumber(point.y)})).toBeGreaterThanOrEqual(0);
   rt.world.players.pop[0]=rt.world.players.pop[0]!+civ.pop;
  }
 }
 else {
  expect(perimeterPoint(rt.world,{x:a.x,y:a.y,w:3,h:3},0,0,true)).toBeUndefined();
  expect(enqueueTrain(rt.economy,0,second.slot!,"clubman").ok).toBe(true);
 }
 syncSessionQueuesToMatch(rt.economy);
 return {first:first.slot!,second:second.slot!,data:save(f,(a.x+b.x)/2+1.5,(a.y+b.y)/2+1.5,"group-queue-recovery",25)};
}
async function watchOrders(page:Page){
 return page.evaluateHandle(()=>{
  const sent:any[]=[];
  Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){
   const m=args[0];if(m?.type==="commands")for(const c of m.commands??[])sent.push(c);return Reflect.apply(send,worker,args);
  }});return sent;
 });
}
test.describe("touch commands",()=>{
 test.use({viewport:{width:1024,height:740},hasTouch:true,isMobile:true});
 test("refund queue cell does not move an already-targeted recruitment button",async({page})=>{
  const sink=attachConsoleGuards(page);await page.goto("./");await page.getByTestId("menu-hearth").tap();
  await expect(page.locator("html")).toHaveAttribute("data-boot-ready","true",{timeout:45000});await page.getByTestId("hud-age").tap();
  const train=page.getByTestId("train-civilian"),refund=page.getByTestId("queue-cancel");
  await expect(train).toBeVisible();await expect(refund).toHaveCount(0);
  const orders=await watchOrders(page);
  const queue=()=>page.evaluate(()=>window.__LONG_MARCH__!.inspect!().report?.workshops[0]?.queue.map(q=>q.id)??[]);
  const rect=(await train.boundingBox())!;
  const tap=()=>page.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2);
  await tap();await expect.poll(queue).toEqual(["civilian"]);await expect(refund).toBeVisible();
  const after=(await train.boundingBox())!;
  await tap();await expect.poll(queue).toEqual(["civilian","civilian"]);
  expect(Math.abs(after.y-rect.y)).toBeLessThan(1);
  await refund.tap();await expect.poll(queue).toEqual(["civilian"]);
  await refund.tap();await expect.poll(queue).toEqual([]);await expect(refund).toHaveCount(0);
  await tap();await expect.poll(queue).toEqual(["civilian"]);
  console.log("refund target stability",JSON.stringify({rect,after,orders:await orders.jsonValue()}));
  expect((await orders.jsonValue()).filter(c=>c.type==="train"||c.type==="cancelLast").map(c=>c.type)).toEqual(["train","train","cancelLast","cancelLast","train"]);
  assertNoBrowserErrors(sink);
 });
 test("repair restores the real damaged dwelling next to unrelated construction",async({page},testInfo)=>{
  const sink=attachConsoleGuards(page),f=await repairFixture();await boot(page,f.data);
  const worker=await page.evaluate(s=>window.__LONG_MARCH__!.friendlyScreens.find(u=>u.slot===s)!,f.worker);
  await page.touchscreen.tap(worker.x,worker.y);await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual([f.worker]);
  const orders=await watchOrders(page);
  const target=await page.evaluate(s=>window.__LONG_MARCH__!.inspect!().buildings.find(b=>b.slot===s)!,f.west);
  await page.touchscreen.tap(target.x,target.y);
  await expect.poll(()=>orders.jsonValue()).toEqual([expect.objectContaining({type:"repair",buildingSlot:f.west,entityIds:[f.worker]})]);
  await page.getByTestId("cancel-deselect").tap();await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual([]);
  await page.touchscreen.tap(target.x,target.y);
  const hp=page.getByTestId("hud-portrait").locator(".lm-hp");await expect(hp).toHaveAttribute("aria-label",/Dwelling.*HP/);
  await expect.poll(async()=>Number(/(\d+) \/ /.exec((await hp.getAttribute("aria-label"))??"")?.[1]),{timeout:25000}).toBeGreaterThan(f.hp);
  console.log("repair native HP",await hp.getAttribute("aria-label"));await page.screenshot({path:testInfo.outputPath("native-repair.png")});assertNoBrowserErrors(sink);
 });
 test("gather between two native trees harvests the selected tree only",async({page},testInfo)=>{
  const sink=attachConsoleGuards(page),f=gatherFixture();await boot(page,f.data);
  const worker=await page.evaluate(s=>window.__LONG_MARCH__!.friendlyScreens.find(u=>u.slot===s)!,f.worker);
  await page.touchscreen.tap(worker.x,worker.y);await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual([f.worker]);
  const orders=await watchOrders(page);
  const target=await page.evaluate(s=>window.__LONG_MARCH__!.inspect!().sites.find(b=>b.slot===s)!,f.b.slot);
  await page.touchscreen.tap(target.x,target.y);
  await expect.poll(()=>orders.jsonValue()).toEqual([expect.objectContaining({type:"gather",siteId:f.b.slot,entityIds:[f.worker]})]);
  const remaining=(slot:number)=>page.evaluate(s=>window.__LONG_MARCH__!.inspect!().sites.find(b=>b.slot===s)?.remaining,slot);
  await expect.poll(()=>remaining(f.b.slot),{timeout:25000}).toBeLessThan(f.b.remaining);expect(await remaining(f.a.slot)).toBe(f.a.remaining);
  console.log("gather native",JSON.stringify({seed:f.seed,assignedBefore:f.b.remaining,assignedAfter:await remaining(f.b.slot),other:await remaining(f.a.slot)}));await page.screenshot({path:testInfo.outputPath("native-gather.png")});assertNoBrowserErrors(sink);
 });
});
for(const popLimited of [false,true])test("group production shows "+(popLimited?"population limit":"a blocked exit and next active ETA"),async({page})=>{
 const sink=attachConsoleGuards(page),f=queueFixture(popLimited);await boot(page,f.data);
 const targets=await page.evaluate(ids=>window.__LONG_MARCH__!.inspect!().buildings.filter(b=>ids.includes(b.slot)),[f.first,f.second]);
 const first=targets.find(b=>b.slot===f.first)!,second=targets.find(b=>b.slot===f.second)!;
 await page.mouse.click(first.x,first.y);await page.keyboard.down("Shift");await page.mouse.click(second.x,second.y);await page.keyboard.up("Shift");
 const status=page.getByTestId("work-status");await expect(status).toContainText("2 buildings");
 await expect(status).toContainText(popLimited?"0 active · 1 queued · 1 pop-limited":/1 active · 2 queued · Next \d+s · 1 waiting for space/);
 console.log("native group queue feedback",await status.textContent());assertNoBrowserErrors(sink);
});
