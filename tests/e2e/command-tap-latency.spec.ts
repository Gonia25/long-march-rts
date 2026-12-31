import {expect,test} from "@playwright/test";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";

test.use({viewport:{width:1024,height:740},hasTouch:true,isMobile:true});

test("trusted short command tap is not swallowed if its release arrives after the inspect timer",async({page,browserName})=>{
 test.skip(browserName!=="chromium","Native event timestamp stress uses Chromium Input domain");
 const errors=attachConsoleGuards(page);
 await page.goto("./");
 await page.getByTestId("menu-hearth").tap();
 await expect(page.locator("html")).toHaveAttribute("data-boot-ready","true",{timeout:45000});
 await page.getByTestId("hud-age").tap();
 const train=page.getByTestId("train-civilian");
 await expect(train).toBeVisible();
 const logs=await train.evaluateHandle(button=>{
  const events:Array<{type:string;time:number;trusted:boolean;detail:number}>=[];
  for(const name of ["pointerdown","pointerup","click"])button.addEventListener(name,e=>events.push({type:e.type,time:e.timeStamp,trusted:e.isTrusted,detail:(e as MouseEvent).detail}));
  return events;
 });
 const commands=await page.evaluateHandle(()=>{
  const sent:string[]=[];
  Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){
   const message=args[0];if(message?.type==="commands")for(const c of message.commands??[])if(c.type==="train")sent.push(c.unitId);
   return Reflect.apply(send,worker,args);
  }});return sent;
 });
 const native=await page.context().newCDPSession(page);
 const hold=async(physicalMs:number,waitForPeek:boolean)=>{
  const rect=(await train.boundingBox())!;
  const timestamp=Date.now()/1000;
  await native.send("Input.dispatchTouchEvent",{type:"touchStart",timestamp,touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:0}]});
  if(waitForPeek)await expect(page.getByTestId("command-info")).toBeVisible();
  await native.send("Input.dispatchTouchEvent",{type:"touchEnd",timestamp:timestamp+physicalMs/1000,touchPoints:[]});
 };
 const queue=()=>page.evaluate(()=>window.__LONG_MARCH__!.inspect!().report?.workshops[0]?.queue.map(q=>q.id)??[]);
 expect(await queue()).toEqual([]);
 // Simulate a physically short tap whose queued release is delivered after
 // the UI inspection timer. Its native event timestamps remain 100 ms apart.
 await hold(100,true);
 const samples=await logs.jsonValue();console.log("trusted command touch timestamps "+JSON.stringify(samples));
 const downs=samples.filter(e=>e.type==="pointerdown"),ups=samples.filter(e=>e.type==="pointerup");
 expect(downs).toHaveLength(1);expect(ups).toHaveLength(1);
 expect(samples.every(e=>e.trusted)).toBe(true);
 expect(ups[0]!.time-downs[0]!.time).toBeCloseTo(100,0);
 // Chromium may suppress its synthesized click after delayed delivery.
 // The native pointer timestamps are authoritative; exactly one order must arrive.
 await expect.poll(queue).toEqual(["civilian"]);
 const tick=await page.evaluate(()=>window.__LONG_MARCH__!.snapshotTick);
 await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.snapshotTick)).toBeGreaterThan(tick+3);
 expect(await queue()).toEqual(["civilian"]);
 expect(await commands.jsonValue()).toEqual(["civilian"]);
 console.log("native delayed-tap commands "+JSON.stringify(await commands.jsonValue()));
 assertNoBrowserErrors(errors);
});

test("real long press only inspects; a later normal touch tap recruits once",async({page,browserName})=>{
 test.skip(browserName!=="chromium","Native held touch uses Chromium Input domain");
 const errors=attachConsoleGuards(page);
 await page.goto("./");
 await page.getByTestId("menu-hearth").tap();
 await expect(page.locator("html")).toHaveAttribute("data-boot-ready","true",{timeout:45000});
 await page.getByTestId("hud-age").tap();
 const train=page.getByTestId("train-civilian");
 await expect(train).toBeVisible();
 const native=await page.context().newCDPSession(page);
 const rect=(await train.boundingBox())!;
 await native.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:0}]});
 await expect(page.getByTestId("command-info")).toBeVisible();
 await page.waitForTimeout(300);
 await native.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
 await expect(page.getByTestId("command-info")).toHaveCount(0);
 const queue=()=>page.evaluate(()=>window.__LONG_MARCH__!.inspect!().report?.workshops[0]?.queue.map(q=>q.id)??[]);
 // Give the native worker several subsequent ticks to reveal accidental orders.
 const tick=await page.evaluate(()=>window.__LONG_MARCH__!.snapshotTick);
 await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.snapshotTick)).toBeGreaterThan(tick+3);
 expect(await queue()).toEqual([]);
 await train.tap();
 await expect.poll(queue).toEqual(["civilian"]);
 assertNoBrowserErrors(errors);
});
