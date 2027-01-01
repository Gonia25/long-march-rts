import {expect,test} from "@playwright/test";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";

for(const preview of [false,true])test("difficulty labels reflect fair-resource strategy "+(preview?"in preview":"in actual lobby"),async({page})=>{
 const sink=attachConsoleGuards(page);await page.goto(preview?"./ui-preview.html?screen=lobby":"./");
 if(!preview)await page.getByTestId("menu-skirmish").click();
 const select=page.getByTestId((preview?"lobby-diff-":"wave4-lobby-diff-")+"1");
 await expect(select).toBeVisible();
 const entries=await select.locator("option").evaluateAll(options=>options.map(e=>({label:e.textContent,value:(e as HTMLOptionElement).value})));
 console.log("difficulty actual options",JSON.stringify(entries));
 expect(entries).toEqual([{label:"Easy",value:"Easy (0.75x)"},{label:"Normal",value:"Normal (1.0x Fair)"},{label:"Hard",value:"Hard (1.15x)"},{label:"Brutal",value:"Brutal (1.35x)"}]);
 await select.selectOption("Hard (1.15x)");await expect(select).toHaveValue("Hard (1.15x)");
 if(!preview){
  const sent=await page.evaluateHandle(()=>{
   const values:string[]=[];
   Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){
    const m=args[0];if(m?.type==="init" && m.lobby)values.push(m.lobby.slots[1]?.aiDifficulty);
    return Reflect.apply(send,worker,args);
   }});return values;
  });
  await page.getByTestId("lobby-map-size").selectOption("tiny");
  await page.getByTestId("lobby-start").click();
  await expect.poll(()=>sent.jsonValue()).toEqual(["Hard (1.15x)"]);
  await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 }
 assertNoBrowserErrors(sink);
});
