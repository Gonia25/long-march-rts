import { readFileSync } from "node:fs";
import { expect,test } from "@playwright/test";
import { DataRegistry,DATA_FILE_NAMES,type DataBundleInput } from "../../src/sim/data/registry";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { createDawnRuntime,saveHistory } from "../../src/sim/simWorker";
import { completeBuilding,placeBuildingFoundation } from "../../src/sim/world/placement";
import { enqueueTrain } from "../../src/sim/systems/production";
import { syncSessionQueuesToMatch } from "../../src/sim/world/session";
import { serializeSimWorld,setPlayerStock } from "../../src/sim/worldState";
import { assertNoBrowserErrors,attachConsoleGuards } from "./helpers";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);

// A normal save fixture sets up two completed camps, one unfinished camp,
// and a nonmatching home. All subsequent gameplay uses real browser input.
function saveFixture(shortage=false){
  const lobby=defaultSkirmishLobbyConfig(registry,12345);
  lobby.mapTypeId="river_valley";lobby.mapSizeId="tiny";lobby.gameModeId="deathmatch";
  lobby.endAge=2;
  const rt=createDawnRuntime(registry,lobby.seed,2,{lobby});
  const center=rt.homeTileX+2, cy=rt.homeTileY+2;
  const slots:number[]=[];
  for(let radius=5;radius<=16 && slots.length<3;radius++) {
    for(let i=-radius;i<=radius && slots.length<3;i++) {
      for(const [x,y] of [[center+i,cy-radius],[center+i,cy+radius],[center-radius,cy+i],[center+radius,cy+i]]) {
        const p=placeBuildingFoundation(rt.economy,0,"war_camp",x!,y!);
        if(p.ok && p.slot!==undefined) {
          slots.push(p.slot);
          if(slots.length<3)completeBuilding(rt.economy,p.slot);
          if(slots.length>=3)break;
        }
      }
    }
  }
  expect(slots.length).toBe(3);
  if(shortage){
    expect(enqueueTrain(rt.economy,0,slots[0]!,"clubman").ok).toBe(true);
    const cost=registry.unitsById.get("clubman")!.cost;
    for(const [i,res] of registry.resources.types.entries())setPlayerStock(rt.world,0,i,cost[res.id as keyof typeof cost]??0);
    syncSessionQueuesToMatch(rt.economy);
  }
  const target=slots[0]!, b=rt.world.buildings;
  return {slots,save:{version:1,run:"mass-production-test",savedAt:1,lobby,tick:rt.world.tick,age:1,
    camera:{x:b.tileX[target]!+1.5,z:b.tileY[target]!+1.5,yaw:45,zoom:22},
    deposits:[],binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),history:saveHistory(rt)}};
}

for(const mode of ["mouse","touch"] as const){
  test.describe(mode,()=>{
    test.use({viewport:{width:1024,height:740},hasTouch:mode==="touch",isMobile:mode==="touch"});
    test("double taps real camp and two rapid recruit taps distribute orders",async({page,browserName},testInfo)=>{
      const errors=attachConsoleGuards(page);
      const {slots,save}=saveFixture();
      await page.goto("./");
      await page.evaluate(async data=>{
        const db=await new Promise<IDBDatabase>((resolve,reject)=>{
          const req=indexedDB.open("long-march-games",1);
          req.onupgradeneeded=()=>req.result.createObjectStore("matches");
          req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
        });
        await new Promise<void>((resolve,reject)=>{
          const tx=db.transaction("matches","readwrite");
          tx.objectStore("matches").put({...data,binary:Uint8Array.from(data.binary).buffer},"manual");
          tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
        });db.close();
      },save);
      await page.reload();
      await page.getByTestId("menu-continue").click();
      await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
      await page.waitForFunction(()=>!!window.__LONG_MARCH__?.inspect?.()?.report);
      const inspect=()=>page.evaluate(()=>window.__LONG_MARCH__!.inspect!());
      const point=(await inspect()).buildings.find(b=>b.slot===slots[0])!;
      expect(point).toBeTruthy();
      const messages=await page.evaluateHandle(()=>{
        const sent:number[]=[];
        Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{
          apply(send,worker,args){
            const m=args[0];
            if(m.type==="commands")for(const c of m.commands??[])if(c.type==="train")sent.push(c.buildingSlot);
            return Reflect.apply(send,worker,args);
          },
        }); return sent;
      });
      if(mode==="mouse")await page.mouse.dblclick(point.x,point.y,{delay:30});
      else {
        const releases=await page.getByTestId("game-canvas").evaluateHandle(canvas=>{
          const events:Array<{time:number;trusted:boolean;x:number;y:number}>=[];
          const record=(event:Event)=>{
            const e=event as PointerEvent;
            if(e.pointerType!=="touch")return;
            events.push({time:e.timeStamp,trusted:e.isTrusted,x:e.clientX,y:e.clientY});
            if(events.length===2)canvas.removeEventListener("pointerup",record,true);
          };
          canvas.addEventListener("pointerup",record,true);
          return events;
        });
        if(browserName==="chromium"){
          // Two independently awaited Playwright taps can be physically
          // >300ms apart on a loaded renderer. Deliver an actual native
          // double-tap with explicit physical timestamps, not a wider
          // production double-tap interval or synthetic DOM events.
          const native=await page.context().newCDPSession(page);
          try {
            const start=Date.now()/1000-.15;
            for(const offset of [0,.1]){
              await native.send("Input.dispatchTouchEvent",{type:"touchStart",timestamp:start+offset,
                touchPoints:[{x:point.x,y:point.y,id:0}]});
              await native.send("Input.dispatchTouchEvent",{type:"touchEnd",timestamp:start+offset+.02,touchPoints:[]});
            }
          } finally {await native.detach();}
        } else {
          await page.touchscreen.tap(point.x,point.y);
          await page.touchscreen.tap(point.x,point.y);
        }
        await expect.poll(()=>releases.jsonValue()).toHaveLength(2);
        const taps=await releases.jsonValue();
        expect(taps.every(e=>e.trusted)).toBe(true);
        expect(taps[0]!.x).toBe(taps[1]!.x);expect(taps[0]!.y).toBe(taps[1]!.y);
        const gap=taps[1]!.time-taps[0]!.time;
        expect(gap).toBeGreaterThanOrEqual(0);
        expect(gap).toBeLessThanOrEqual(300);
        if(browserName==="chromium")expect(gap).toBeCloseTo(100,0);
        console.log(browserName+" trusted building double-tap gap "+gap+"ms");
        await releases.dispose();
      }
      await expect(page.getByTestId("work-status")).toContainText("2 buildings");
      const train=page.getByTestId("train-clubman");
      await expect(train).toBeVisible();
      if(mode==="mouse"){await train.click();await train.click();}
      else {await train.tap();await train.tap();}
      await expect.poll(()=>messages.jsonValue()).toEqual([slots[0],slots[1],slots[0],slots[1]]);
      await expect.poll(async()=>{const r=(await inspect()).report!.workshops;return slots.map(s=>r[s]?.queue.filter(q=>q.id==="clubman").length)}).toEqual([2,2,0]);
      await expect(page.getByTestId("work-status")).toContainText("4 queued");
      await page.screenshot({path:testInfo.outputPath("group-production.png")});
      console.log(mode+" actual command slots "+JSON.stringify(await messages.jsonValue()));
      assertNoBrowserErrors(errors);
    });
  });
}

test("Hearth mixed home and war camp selections train each unit only at matching producers",async({page})=>{
  const errors=attachConsoleGuards(page);
  const {slots,save}=saveFixture();
  await page.goto("./");
  await page.evaluate(async data=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const req=indexedDB.open("long-march-games",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("matches");
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction("matches","readwrite");
      tx.objectStore("matches").put({...data,binary:Uint8Array.from(data.binary).buffer},"manual");
      tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
    });db.close();
  },save);
  await page.reload();
  await page.getByTestId("menu-continue").click();
  await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
  const inspect=()=>page.evaluate(()=>window.__LONG_MARCH__!.inspect!());
  await page.waitForFunction(()=>!!window.__LONG_MARCH__?.inspect?.()?.report);
  const home=(await inspect()).buildings.find(b=>b.owner===0 && b.type==="home_base")!;
  expect(home).toBeTruthy();
  // Use native HUD to select the home, then the existing Shift select to
  // add the camp. The combined panel must expose both production rosters.
  await page.getByTestId("hud-age").click();
  const camp=(await inspect()).buildings.find(b=>b.slot===slots[0])!;
  expect(camp).toBeTruthy();
  await page.keyboard.down("Shift");
  await page.mouse.click(camp.x,camp.y);
  await page.keyboard.up("Shift");
  await expect(page.getByTestId("work-status")).toContainText("2 buildings");
  await expect(page.getByTestId("train-civilian")).toBeVisible();
  await expect(page.getByTestId("train-clubman")).toBeVisible();
  await page.getByTestId("train-civilian").click();
  await page.getByTestId("train-clubman").click();
  await expect.poll(async()=>{const r=(await inspect()).report!.workshops;return [home.slot,camp.slot].map(s=>r[s]?.queue.map(q=>q.id));}).toEqual([["civilian"],["clubman"]]);
  assertNoBrowserErrors(errors);
});


test("constrained group recruitment favors the empty queue and refunds each visible tail once",async({page,browserName},info)=>{
  const errors=attachConsoleGuards(page);const {slots,save}=saveFixture(true);
  await page.goto("./");await page.evaluate(async data=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open("long-march-games",1);req.onupgradeneeded=()=>req.result.createObjectStore("matches");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    await new Promise<void>((resolve,reject)=>{const tx=db.transaction("matches","readwrite");tx.objectStore("matches").put({...data,binary:Uint8Array.from(data.binary).buffer},"manual");tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});db.close();
  },save);await page.reload();await page.getByTestId("menu-continue").click();await expect(page.locator("html")).toHaveAttribute("data-boot-ready","true",{timeout:45000});
  const inspect=()=>page.evaluate(()=>window.__LONG_MARCH__!.inspect!());
  const point=(await inspect()).buildings.find(b=>b.slot===slots[0])!;
  const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
  const releases=await page.getByTestId("game-canvas").evaluateHandle(canvas=>{
    const witness:{time:number;trusted:boolean;x:number;y:number}[]=[];
    const capture=(ev:Event)=>{const e=ev as PointerEvent;witness.push({time:e.timeStamp,trusted:e.isTrusted,x:e.clientX,y:e.clientY});if(witness.length===2)canvas.removeEventListener("pointerup",capture,true);};
    canvas.addEventListener("pointerup",capture,true);return witness;
  });
  if(browserName==="chromium"){
    // Physically intended 100ms double-tap/click, using trusted native
    // events even when software rendering delays protocol delivery.
    const native=await page.context().newCDPSession(page);const start=Date.now()/1000-.15;
    try{for(let i=0;i<2;i++){
      if(touch){
        await native.send("Input.dispatchTouchEvent",{type:"touchStart",timestamp:start+i*.1,touchPoints:[{x:point.x,y:point.y,id:0}]});
        await native.send("Input.dispatchTouchEvent",{type:"touchEnd",timestamp:start+i*.1+.01,touchPoints:[]});
      }else{
        await native.send("Input.dispatchMouseEvent",{type:"mousePressed",timestamp:start+i*.1,x:point.x,y:point.y,button:"left",buttons:1,clickCount:i+1});
        await native.send("Input.dispatchMouseEvent",{type:"mouseReleased",timestamp:start+i*.1+.01,x:point.x,y:point.y,button:"left",buttons:0,clickCount:i+1});
      }
    }}finally{await native.detach();}
  }else if(!touch)await page.mouse.dblclick(point.x,point.y,{delay:30});
  else {await page.touchscreen.tap(point.x,point.y);await page.touchscreen.tap(point.x,point.y);}
  const witness=await releases.jsonValue();console.log("native mass grouping pointer releases",JSON.stringify(witness));
  expect(witness).toHaveLength(2);expect(witness.every(e=>e.trusted)).toBe(true);
  expect(witness[1]!.time-witness[0]!.time).toBeGreaterThanOrEqual(0);
  expect(witness[1]!.time-witness[0]!.time).toBeLessThanOrEqual(300);
  if(browserName==="chromium")expect(witness[1]!.time-witness[0]!.time).toBeCloseTo(100,0);
  await releases.dispose();
  await expect(page.getByTestId("work-status")).toContainText("2 buildings");
  const messages=await page.evaluateHandle(()=>{const sent:{type:string;slot:number}[]=[];Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){const m=args[0];if(m.type==="commands")for(const c of m.commands??[])if(c.type==="train"||c.type==="cancelLast")sent.push({type:c.type,slot:c.buildingSlot});return Reflect.apply(send,worker,args);}});return sent;});
  const queue=async()=>{const r=(await inspect()).report!.workshops;return slots.map(s=>r[s]?.queue.filter(q=>q.id==="clubman").length);};
  expect(await queue()).toEqual([1,0,0]);
  const train=page.getByTestId("train-clubman");if(touch)await train.tap();else await train.click();
  await expect.poll(()=>messages.jsonValue()).toEqual([{type:"train",slot:slots[1]},{type:"train",slot:slots[0]}]);
  await expect(page.getByTestId("order-feedback")).toContainText("1 of 2 eligible buildings");
  await expect.poll(queue).toEqual([1,1,0]);
  // Do not block a live 15-second queue on screenshot encoding before
  // the user-facing refund tap. Keep every queue/order assertion.
  const refund=page.getByTestId("queue-cancel");await expect(refund).toHaveText(/Refund · 2/);if(touch)await refund.tap();else await refund.click();
  await expect.poll(queue).toEqual([0,0,0]);
  expect(await messages.jsonValue()).toEqual([{type:"train",slot:slots[1]},{type:"train",slot:slots[0]},{type:"cancelLast",slot:slots[0]},{type:"cancelLast",slot:slots[1]}]);
  console.log("native scarce train + group refund: "+JSON.stringify(await messages.jsonValue()));
  await page.screenshot({path:info.outputPath("group-refunded.png")});assertNoBrowserErrors(errors);
});
