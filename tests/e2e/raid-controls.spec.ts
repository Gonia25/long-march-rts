import { expect, test } from "@playwright/test";
import { assertNoBrowserErrors, attachConsoleGuards } from "./helpers";

test.use({ viewport:{width:1024,height:740}, isMobile:true, hasTouch:true });

test("Take command keeps the raid plan, group recall and rapid touch orders separate",async({page})=>{
  const errors=attachConsoleGuards(page);
  const button=(id:string)=>page.getByTestId(id);
  const tap=(id:string)=>button(id).tap();
  const selection=()=>page.evaluate(()=>window.__LONG_MARCH__?.selectedIds.length);
  await page.goto("./");
  await tap("menu-example");
  await tap("replay-join");
  await expect(button("raid-briefing")).toBeVisible({timeout:45000});
  await tap("raid-plan");
  await expect(button("plan")).toBeVisible();
  await expect.poll(selection).toBe(9);
  // Observe the real UI-to-worker boundary. Do not inject orders, change
  // timing or drive the simulation via a debug API.
  const messages=await page.evaluateHandle(()=>{
    const sent:string[]=[];
    let release:Event|undefined;
    // Preserve the actual button event as a witness to synchronous delivery.
    document.addEventListener("click",event=>{
      if((event.target as Element)?.closest?.('[data-testid="plan-run"]'))release=event;
    },true);
    Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{
      apply(send,worker,args){
        const m=args[0];
        if(m.type==="resume" && !release?.eventPhase)sent.push("late resume");
        if(m.type==="commands" || m.type==="resume"){
          for(const command of m.commands??[])sent.push(m.type+"/"+command.type+"/"+command.entityIds?.length);
        }
        return Reflect.apply(send,worker,args);
      },
    });
    return sent;
  });
  await tap("group-2");
  await expect.poll(selection).toBe(1);
  await tap("group-1");
  await expect.poll(selection).toBe(9);
  await tap("btn_attack_move");
  await expect(button("cmd-attack-move")).toHaveAttribute("aria-pressed","true");
  await page.touchscreen.tap(302,258);
  await expect(button("plan")).toContainText("1 order");
  await tap("cmd-hold");
  await expect(button("plan")).toContainText("2 orders");
  await tap("plan-undo");
  await expect(button("plan")).toContainText("1 order");
  expect(await messages.jsonValue()).toEqual([]);
  await tap("plan-run");
  await expect.poll(()=>messages.jsonValue()).toEqual(["resume/attackMove/9"]);
  await tap("btn_attack_move");
  await page.touchscreen.tap(790,222);
  await expect.poll(()=>messages.jsonValue()).toEqual(["resume/attackMove/9","commands/attackMove/9"]);
  await expect(button("btn_attack_move")).toHaveAttribute("aria-pressed","false");
  await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__?.snapshotTick)).toBeGreaterThan(5461);
  assertNoBrowserErrors(errors);
});
