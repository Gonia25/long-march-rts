import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {expect,test} from "@playwright/test";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,saveHistory} from "../../src/sim/simWorker";
import {serializeSimWorld} from "../../src/sim/worldState";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";

test("a truncated newer slot cannot hide a valid legacy manual save or recovery",async({page})=>{
 const sink=attachConsoleGuards(page);
 const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
 const lobby=defaultSkirmishLobbyConfig(registry,13579);
 lobby.mapSizeId="tiny";lobby.mapLayoutVersion=1;delete lobby.gameplayRulesVersion;delete lobby.homeOrdersVersion;
 const rt=createDawnRuntime(registry,lobby.seed,2,{lobby});
 const data={version:1,run:"good",savedAt:1,lobby,tick:rt.world.tick,age:1,
  camera:{x:rt.homeTileX,z:rt.homeTileY,yaw:45,zoom:25},deposits:[],
  binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),history:saveHistory(rt)};
 await page.goto("./");
 await page.evaluate(async data=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
   const req=indexedDB.open("long-march-games",1);req.onupgradeneeded=()=>req.result.createObjectStore("matches");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction("matches","readwrite"),store=tx.objectStore("matches");
   const binary=Uint8Array.from(data.binary).buffer;
   store.put({...data,binary},"manual");
   store.put({...data,binary,run:"good-recovery"},"recovery");
   const broken={...data,lobby:{...data.lobby,mapLayoutVersion:2},savedAt:2,binary:binary.slice(0,48)};
   store.put(broken,"manual-layout-v2");
   store.put(broken,"recovery-layout-v2");
   tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
  });db.close();
 },data);
 await page.reload();
 await expect(page.getByTestId("menu-continue")).toBeVisible();
 await expect(page.getByTestId("menu-recover")).toBeVisible();
 await page.getByTestId("menu-continue").click();
 await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 await expect(page.getByTestId("game-canvas")).toBeVisible();
 assertNoBrowserErrors(sink);
});

test("a real aborted background IndexedDB checkpoint retries and becomes durable",async({page})=>{
 test.setTimeout(120000);
 const sink=attachConsoleGuards(page);
 await page.goto("./");
 await page.getByTestId("menu-skirmish").click();
 await page.getByTestId("lobby-map-size").selectOption("tiny");
 await page.getByTestId("lobby-start").click();
 await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 await page.waitForFunction(()=>(window.__LONG_MARCH__?.snapshotTick??0)>=110);
 const proof=await page.evaluateHandle(()=>{
  const state={attempts:0,aborts:0,tick:window.__LONG_MARCH__!.snapshotTick,key:""};
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value:unknown,key?:IDBValidKey){
   const req=put.call(this,value,key);
   if(this.name==="matches"&&(key==="recovery-layout-v2"||key==="recovery-rules-v2"||key==="recovery-home-orders-v1"||key==="recovery-crowd-navigation-v1"||key==="recovery-crowd-navigation-v2"||key==="recovery-crowd-navigation-v3")){
    state.key=key;
    state.attempts++;
    if(state.attempts===1){state.aborts++;this.transaction.abort();}
   }
   return req;
  };
  return state;
 });
 // Trigger the actual hidden-page handler without relying on browser UI
 // focus scheduling. The worker, IndexedDB transaction/abort and retry
 // remain real; only the lifecycle notification is supplied by the test.
 await page.evaluate(()=>{
  Object.defineProperty(document,"hidden",{configurable:true,value:true});
  document.dispatchEvent(new Event("visibilitychange"));
  Reflect.deleteProperty(document,"hidden");
 });
 await expect.poll(async()=>page.evaluate(async key=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
   const req=indexedDB.open("long-march-games",1);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  const result=await new Promise<{tick:number;header:number}|null>((resolve,reject)=>{
   const req=db.transaction("matches","readonly").objectStore("matches").get(key);
   req.onsuccess=()=>{const v=req.result;resolve(v?{tick:v.tick,header:new DataView(v.binary).getInt32(4,true)}:null);};
   req.onerror=()=>reject(req.error);
  });db.close();return result;
 },(await proof.jsonValue()).key||"recovery-layout-v2")).toMatchObject({tick:expect.any(Number),header:expect.any(Number)});
 // The first write is aborted by the browser; the later durable record
 // came from the retried worker save and must match its native tick.
 const observed=await proof.jsonValue();
 expect(observed.attempts).toBe(2);expect(observed.aborts).toBe(1);
 expect(observed.key).toBe("recovery-crowd-navigation-v3");
 const saved=await page.evaluate(async key=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open("long-march-games",1);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  const v=await new Promise<{tick:number;binary:ArrayBuffer}>((resolve,reject)=>{
   const req=db.transaction("matches","readonly").objectStore("matches").get(key);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });db.close();return {tick:v.tick,header:new DataView(v.binary).getInt32(4,true)};
 },observed.key);
 expect(saved.tick).toBeGreaterThanOrEqual(observed.tick??110);expect(saved.header).toBe(saved.tick);
 await page.reload();
 await page.getByTestId("menu-recover").click();
 await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__?.snapshotTick??0)).toBeGreaterThanOrEqual(saved.tick);
 assertNoBrowserErrors(sink);
});

test("marked rules use independent browser save slots and retain older slot bytes",async({page})=>{
 test.setTimeout(120000);
 const sink=attachConsoleGuards(page);
 const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
 const oldLobby=defaultSkirmishLobbyConfig(registry,13579);
 delete oldLobby.gameplayRulesVersion;delete oldLobby.homeOrdersVersion;oldLobby.mapSizeId="tiny";oldLobby.startAge=oldLobby.endAge=1;
 const rt=createDawnRuntime(registry,oldLobby.seed,2,{lobby:oldLobby});
 const old={version:1,run:"old-slot",savedAt:1,lobby:oldLobby,tick:rt.world.tick,age:1,
  camera:{x:rt.homeTileX,z:rt.homeTileY,yaw:45,zoom:25},deposits:[],binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),history:saveHistory(rt)};
 await page.goto("./");
 await page.evaluate(old=>{
  return new Promise<void>((resolve,reject)=>{
   const open=indexedDB.open("long-march-games",1);open.onupgradeneeded=()=>open.result.createObjectStore("matches");open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{const db=open.result,tx=db.transaction("matches","readwrite"),store=tx.objectStore("matches");
    const saved={...old,binary:Uint8Array.from(old.binary).buffer};store.put(saved,"manual-layout-v2");store.put({...saved,run:"older-recovery"},"recovery-layout-v2");
    tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};
   };
  });
 },old);
 const marked={...oldLobby,seed:24680,startAge:2,endAge:2,gameplayRulesVersion:2};
 await page.evaluate(lobby=>sessionStorage.setItem("long-march-next-game-rules-v2",JSON.stringify({lobby,resume:false})),marked);
 await page.reload();await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 await page.getByTestId("hud-menu").click();await page.getByTestId("pause-save").click();
 await expect(page.getByTestId("save-status")).toContainText("Saved on this device");
 await page.getByTestId("pause-quit").click();
 await expect(page.getByTestId("menu-continue")).toBeVisible();
 const slots=await page.evaluate(async()=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open("long-march-games",1);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  const store=db.transaction("matches","readonly").objectStore("matches");
  const read=(key:string)=>new Promise<{run:string;seed:number;marker?:number;tick:number;header:number;digest:string} |null>((resolve,reject)=>{
   const req=store.get(key);req.onsuccess=async()=>{const v=req.result;if(!v){resolve(null);return;}
    try{const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",v.binary));resolve({run:v.run,seed:v.lobby.seed,marker:v.lobby.gameplayRulesVersion,tick:v.tick,header:new DataView(v.binary).getInt32(4,true),digest:Array.from(hash,b=>b.toString(16).padStart(2,"0")).join("")});}catch(e){reject(e);}
   };req.onerror=()=>reject(req.error);
  });
  const result=await Promise.all(["manual-layout-v2","recovery-layout-v2","manual-rules-v2","recovery-rules-v2"].map(read));db.close();return result;
 });
 expect(slots[0]?.run).toBe("old-slot");expect(slots[1]?.run).toBe("older-recovery");
 const digest=createHash("sha256").update(Uint8Array.from(old.binary)).digest("hex");
 expect(slots[0]?.digest).toBe(digest);expect(slots[1]?.digest).toBe(digest);
 expect(slots[2]).toMatchObject({seed:marked.seed,marker:2});expect(slots[3]).toMatchObject({seed:marked.seed,marker:2});
 expect(slots[2]?.header).toBe(slots[2]?.tick);expect(slots[3]?.header).toBe(slots[3]?.tick);
 await page.getByTestId("menu-continue").click();await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__?.snapshotTick??0)).toBeGreaterThanOrEqual(slots[2]!.tick);
 assertNoBrowserErrors(sink);
});
