import {readFileSync} from "node:fs";
import {expect,test} from "@playwright/test";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,saveHistory,stepDawnRuntime} from "../../src/sim/simWorker";
import {enqueueCommand,serializeSimWorld} from "../../src/sim/worldState";
import {planIdleGatherSites} from "../../src/sim/systems/autoGather";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
test("selected workers have an always-reachable Stop outside the late-age build roster",async({page})=>{
 test.setTimeout(150000);const errors=attachConsoleGuards(page);
 const lobby=defaultSkirmishLobbyConfig(registry,13579);Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:18,endAge:18,gameplayRulesVersion:2,homeOrdersVersion:1});
 const rt=createDawnRuntime(registry,lobby.seed,2,{lobby}),world=rt.world;
 for(let n=0;n<20;n++)stepDawnRuntime(rt,"none");
 const jobs=planIdleGatherSites(rt.economy,0).slice(0,2);expect(jobs).toHaveLength(2);
 for(const j of jobs)expect(enqueueCommand(world,{type:"gather",playerId:0,tick:world.tick,entityIds:[j.workerSlot],siteId:j.siteId}).ok).toBe(true);
 stepDawnRuntime(rt,"none");
 const selected=jobs[0]!.workerSlot,other=jobs[1]!.workerSlot,history=saveHistory(rt);
 const save={version:1,run:"civilian-stop-control",savedAt:1,lobby,tick:world.tick,age:18,camera:{x:rt.homeTileX+2,z:rt.homeTileY+2,yaw:45,zoom:25},deposits:[],groups:[[selected],[],[],[],[]],binary:Array.from(new Uint8Array(serializeSimWorld(world))),history};
 await page.goto("./");await page.evaluate(async data=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open("long-march-games",1);req.onupgradeneeded=()=>req.result.createObjectStore("matches");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  await new Promise<void>((resolve,reject)=>{const tx=db.transaction("matches","readwrite");tx.objectStore("matches").put({...data,binary:Uint8Array.from(data.binary).buffer},"manual-home-orders-v1");tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});db.close();
 },save);await page.reload();await page.getByTestId("menu-continue").click();await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true,undefined,{timeout:45000});
 const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);const tap=async(id:string)=>{const b=page.getByTestId(id);if(touch)await b.tap();else await b.click();};
 const sent=await page.evaluateHandle(()=>{const commands:{type:string;ids:number[]}[]=[];Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){const m=args[0];if(m?.type==="commands"||m?.type==="resume")for(const c of m.commands??[])commands.push({type:c.type,ids:c.entityIds??[]});return Reflect.apply(send,worker,args);}});return commands;});
 await tap("group-1");await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual([selected]);
 const readJobs=()=>page.evaluate(({selected,other})=>{const jobs=window.__LONG_MARCH__!.inspect!().report?.jobs??{};return [jobs[selected]??null,jobs[other]??null];},{selected,other});
 await expect.poll(readJobs).toEqual(jobs.map(j=>registry.resources.types.findIndex(r=>r.id===j.resource)));
 await expect(page.getByTestId("cmd-stop")).toBeVisible();await expect(page.getByTestId("command-latest")).toBeVisible();
 await tap("command-latest");expect(await sent.jsonValue()).toEqual([]);
 const measure=()=>page.evaluate(()=>{
  const stop=document.querySelector<HTMLElement>('[data-testid="cmd-stop"]')!,grid=document.querySelector<HTMLElement>('.lm-cmd')!,cancel=document.querySelector<HTMLElement>('[data-testid="cancel-deselect"]')!;
  const r=stop.getBoundingClientRect(),g=grid.getBoundingClientRect(),c=cancel.getBoundingClientRect();const overlap=(a:DOMRect,b:DOMRect)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
  return {outsideGrid:!grid.contains(stop),size:r.width>=44&&r.height>=44,visible:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,collision:overlap(r,g)||overlap(r,c),hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===stop};
 });
 const initial=page.viewportSize()!;for(const size of [{width:1194,height:834},{width:834,height:1194},{width:1280,height:720},{width:540,height:720}]){await page.setViewportSize(size);await expect.poll(measure).toEqual({outsideGrid:true,size:true,visible:true,collision:false,hit:true});}
 await page.setViewportSize(initial);await tap("cmd-stop");await expect.poll(()=>sent.jsonValue()).toEqual([{type:"stop",ids:[selected]}]);
 await expect.poll(readJobs).toEqual([null,registry.resources.types.findIndex(r=>r.id===jobs[1]!.resource)]);
 await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual([selected]);assertNoBrowserErrors(errors);
});
