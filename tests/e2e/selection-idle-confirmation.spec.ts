import {readFileSync} from "node:fs";
import {expect,test} from "@playwright/test";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,saveHistory} from "../../src/sim/simWorker";
import {completeBuilding,placeBuildingFoundation} from "../../src/sim/world/placement";
import {spawnCatalogUnit} from "../../src/sim/pathing";
import {SCALE} from "../../src/sim/math/fixed";
import {serializeSimWorld} from "../../src/sim/worldState";
import {attachConsoleGuards,assertNoBrowserErrors,dragSelectStartingUnits} from "./helpers";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function fixture(){
  const lobby=defaultSkirmishLobbyConfig(registry,13579);lobby.mapTypeId="great_plains";lobby.mapSizeId="tiny";
  lobby.gameModeId="deathmatch";lobby.startAge=1;lobby.endAge=2;lobby.revealMap="All Visible";lobby.gameplayRulesVersion=2;
  const rt=createDawnRuntime(registry,lobby.seed,2,{lobby}),m=rt.world.match;
  const cx=rt.homeTileX+3,cy=rt.homeTileY+3;
  let enemy=-1;
  for(let r=7;r<=15&&enemy<0;r++)for(let d=-r;d<=r&&enemy<0;d++)
    for(const [x,y] of [[cx+r,cy+d],[cx+d,cy-r],[cx-r,cy+d],[cx+d,cy+r]]){
      const p=placeBuildingFoundation(rt.economy,1,"dwelling",x!,y!);
      if(p.ok&&p.slot!==undefined){enemy=p.slot;completeBuilding(rt.economy,enemy);break;}
    }
  expect(enemy).toBeGreaterThanOrEqual(0);
  let point:{x:number;y:number}|undefined;
  for(let r=2;r<=6&&!point;r++)for(let d=-r;d<=r&&!point;d++)for(const [x,y] of [[cx+r,cy+d],[cx+d,cy-r],[cx-r,cy+d],[cx+d,cy+r]]){
    const i=y!*m.mapWidth+x!;if(x!>1&&y!>1&&x!<m.mapWidth-2&&y!<m.mapHeight-2&&m.tiles[i]===0&&!m.occupied[i]){point={x:x!+.5,y:y!+.5};break;}
  }
  expect(point).toBeTruthy();
  const soldier=spawnCatalogUnit(rt.session,{owner:0,contentId:"clubman",x:Math.round(point!.x*SCALE),y:Math.round(point!.y*SCALE)});
  return {soldier,enemy,save:{version:1,run:"selection-idle-confirmation",savedAt:1,lobby,tick:rt.world.tick,age:1,
    camera:{x:cx,z:cy,yaw:45,zoom:36},deposits:[],binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),history:saveHistory(rt)}};
}

test("actual desktop boxes and recalls groups, cycles idle workers and soldiers, and confirms a hostile target",async({page},info)=>{
  test.setTimeout(180000);const errors=attachConsoleGuards(page);const {soldier,enemy,save}=fixture();
  await page.goto("./");await page.evaluate(async data=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open("long-march-games",1);req.onupgradeneeded=()=>req.result.createObjectStore("matches");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    await new Promise<void>((resolve,reject)=>{const tx=db.transaction("matches","readwrite");tx.objectStore("matches").put({...data,binary:Uint8Array.from(data.binary).buffer},"manual");tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});db.close();
  },save);await page.reload();await page.getByTestId("menu-continue").click();await expect(page.locator("html")).toHaveAttribute("data-boot-ready","true",{timeout:45000});
  const pick=(id:string)=>page.getByTestId(id);const selected=()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds);
  const witness=await pick("game-canvas").evaluateHandle(canvas=>{
    const events:{type:string;trusted:boolean;pointerType:string}[]=[];
    for(const type of ["pointerdown","pointermove","pointerup"])canvas.addEventListener(type,ev=>{const e=ev as PointerEvent;events.push({type:e.type,trusted:e.isTrusted,pointerType:e.pointerType});},true);
    return events;
  });
  const commands=await page.evaluateHandle(()=>{const sent:{type:string;ids:number[];target?:number}[]=[];Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){const m=args[0];if(m.type==="commands"||m.type==="resume")for(const c of m.commands??[])sent.push({type:c.type,ids:c.entityIds??[],...(c.targetId===undefined?{}:{target:c.targetId})});return Reflect.apply(send,worker,args);}});return sent;});
  await dragSelectStartingUnits(page);const group=await selected();expect(group.length).toBeGreaterThan(1);
  await expect(pick("selection-count")).toContainText("Selected");
  await page.keyboard.press("Control+1");await expect(pick("group-1")).toHaveAttribute("data-count",String(group.length));expect(await commands.jsonValue()).toEqual([]);
  await pick("btn_idle_civ").click();await expect.poll(selected).toHaveLength(1);
  await page.keyboard.press("1");await expect.poll(selected).toEqual(group);
  const mouse=await witness.jsonValue();expect(mouse.some(e=>e.type==="pointerdown")).toBe(true);expect(mouse.some(e=>e.type==="pointermove")).toBe(true);expect(mouse.some(e=>e.type==="pointerup")).toBe(true);expect(mouse.every(e=>e.pointerType==="mouse"&&e.trusted)).toBe(true);
  await pick("multi-select-idle").click();await expect(pick("multi-select-idle")).toHaveAttribute("aria-pressed","true");
  const count=Number(await pick("idle-civ-count").textContent());expect(count).toBeGreaterThan(1);
  await pick("btn_idle_civ").click();await expect.poll(selected).toHaveLength(count);
  await pick("multi-select-idle").click();await expect(pick("multi-select-idle")).toHaveAttribute("aria-pressed","false");
  await expect(pick("idle-mil-count")).toHaveText("1");await pick("btn_idle_mil").click();await expect.poll(selected).toEqual([soldier]);expect(await commands.jsonValue()).toEqual([]);
  await expect(pick("work-status")).toContainText("Idle");
  await page.screenshot({path:info.outputPath("selected-idle-soldier.png")});
  // A real hostile target uses exact native identity, not a red marker for
  // a rejected click or an order to the target's abandoned tile.
  const target=await page.evaluate(slot=>window.__LONG_MARCH__!.inspect!().buildings.find(b=>b.slot===slot),enemy);expect(target).toBeTruthy();
  await expect.poll(()=>page.evaluate(p=>document.elementFromPoint(p!.x,p!.y)?.getAttribute("data-testid"),target)).toBe("game-canvas");
  await page.mouse.click(target!.x,target!.y);
  await expect.poll(()=>commands.jsonValue()).toEqual([{type:"attack",ids:[soldier],target:enemy}]);
  await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.lastCommandType)).toBe("attack");
  await expect(pick("field-cues")).toBeVisible();await expect(pick("work-status")).toContainText("Attacking");
  await page.screenshot({path:info.outputPath("hostile-target-confirmation.png")});
  await expect(pick("idle-mil-count")).toHaveText("0");await pick("btn_idle_mil").click();await expect(pick("order-feedback")).toContainText("No idle troops");
  expect(await commands.jsonValue()).toEqual([{type:"attack",ids:[soldier],target:enemy}]);expect(await selected()).toEqual([soldier]);
  await pick("cmd-stop").click();await expect.poll(()=>commands.jsonValue()).toEqual([{type:"attack",ids:[soldier],target:enemy},{type:"stop",ids:[soldier]}]);
  await expect(pick("idle-mil-count")).toHaveText("1");await pick("btn_idle_mil").click();await expect.poll(selected).toEqual([soldier]);
  console.log("trusted desktop selection, idle and actual target proof",JSON.stringify({mouseEvents:mouse.length,group,allIdleCivilians:count,selected:await selected(),nativeCommands:await commands.jsonValue()}));
  assertNoBrowserErrors(errors);
});
