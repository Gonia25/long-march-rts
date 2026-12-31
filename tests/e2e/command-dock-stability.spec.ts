import {expect,test} from "@playwright/test";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";

test.use({viewport:{width:1024,height:740},hasTouch:true,isMobile:true});

test("command button does not slide out from under a stationary touch when its help appears",async({page,browserName})=>{
 test.skip(browserName!=="chromium","Native held touch uses Chromium Input domain");
 const errors=attachConsoleGuards(page);
 await page.goto("./");
 await page.getByTestId("menu-hearth").tap();
 await expect(page.locator("html")).toHaveAttribute("data-boot-ready","true",{timeout:45000});
 await page.getByTestId("hud-age").tap();
 const train=page.getByTestId("train-civilian");
 await expect(train).toBeVisible();
 const original=(await train.boundingBox())!;
 const point={x:original.x+original.width/2,y:original.y+original.height/2};
 const native=await page.context().newCDPSession(page);
 await native.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{...point,id:0}]});
 await expect(page.getByTestId("command-info")).toBeVisible();
 const state=await train.evaluate((button,p)=>{
  const r=button.getBoundingClientRect();
  return {x:r.x,y:r.y,width:r.width,height:r.height,hit:document.elementFromPoint(p.x,p.y)?.closest("button")?.dataset.testid,
   status:document.querySelector("[data-testid='work-status']")?.textContent};
 },point);
 console.log("touch dock geometry "+JSON.stringify({original,held:state}));
 // Native pointer capture is no excuse for moving a visually stationary button.
 expect(Math.abs(state.x-original.x)).toBeLessThan(2);
 expect(Math.abs(state.y-original.y)).toBeLessThan(2);
 expect(state.hit).toBe("train-civilian");
 await native.send("Input.dispatchTouchEvent",{type:"touchCancel",touchPoints:[]});
 assertNoBrowserErrors(errors);
});

test.describe("desktop pointer",()=>{
 test.use({viewport:{width:1440,height:900},hasTouch:false,isMobile:false});
 test("hovering a production tooltip keeps the exact mouse target stable and recruits the intended unit",async({page})=>{
  const errors=attachConsoleGuards(page);
  await page.goto("./");
  await page.getByTestId("menu-hearth").click();
  await expect(page.locator("html")).toHaveAttribute("data-boot-ready","true",{timeout:45000});
  await page.getByTestId("hud-age").click();
  const train=page.getByTestId("train-civilian");
  await expect(train).toBeVisible();
  const original=(await train.boundingBox())!;
  const point={x:original.x+original.width/2,y:original.y+original.height/2};
  await page.mouse.move(point.x,point.y);
  await expect(page.getByTestId("work-status")).toContainText("Train Civilian");
  const held=(await train.boundingBox())!;
  expect(Math.abs(held.x-original.x)).toBeLessThan(2);
  expect(Math.abs(held.y-original.y)).toBeLessThan(2);
  await page.mouse.click(point.x,point.y);
  await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.inspect!().report?.workshops[0]?.queue.map(q=>q.id)??[])).toEqual(["civilian"]);
  console.log("desktop stable production target "+JSON.stringify({original,held}));
  assertNoBrowserErrors(errors);
 });
});
