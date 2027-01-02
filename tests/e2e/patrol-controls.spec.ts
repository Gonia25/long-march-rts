import {readFileSync} from "node:fs";
import {expect,test} from "@playwright/test";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,saveHistory} from "../../src/sim/simWorker";
import {spawnCatalogUnit} from "../../src/sim/pathing";
import {serializeSimWorld} from "../../src/sim/worldState";
import {SCALE} from "../../src/sim/math/fixed";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function fixture(){
  const lobby=defaultSkirmishLobbyConfig(registry,13579);
  lobby.mapTypeId="great_plains";lobby.mapSizeId="tiny";lobby.gameModeId="deathmatch";lobby.startAge=1;lobby.endAge=2;lobby.gameplayRulesVersion=2;
  const rt=createDawnRuntime(registry,lobby.seed,2,{lobby}),m=rt.world.match;
  const h={x:rt.homeTileX+2,y:rt.homeTileY+2};
  let pos:{x:number;y:number}|undefined;
  for(let r=4;r<=12&&!pos;r++)for(let d=-r;d<=r&&!pos;d++)for(const [x,y] of [[h.x+d,h.y-r],[h.x+d,h.y+r],[h.x-r,h.y+d],[h.x+r,h.y+d]]){
    const i=y!*m.mapWidth+x!;if(x!>2&&y!>2&&x!<m.mapWidth-3&&y!<m.mapHeight-3&&m.tiles[i]===0&&!m.occupied[i]){pos={x:x!+.5,y:y!+.5};break;}
  }
  expect(pos).toBeTruthy();const point=pos!;
  const soldier=spawnCatalogUnit(rt.session,{owner:0,contentId:"clubman",x:Math.round(point.x*SCALE),y:Math.round(point.y*SCALE)});
  return {soldier,save:{version:1,run:"corrected-patrol-control",savedAt:1,lobby,tick:rt.world.tick,age:1,
    camera:{x:point.x,z:point.y,yaw:45,zoom:25},deposits:[],binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),history:saveHistory(rt)}};
}

test("actual solo marked Patrol is explicit, aims once, reports Patrolling and stops",async({page},info)=>{
  test.setTimeout(150000);const errors=attachConsoleGuards(page);const {soldier,save}=fixture();
  await page.goto("./");await page.evaluate(async data=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open("long-march-games",1);req.onupgradeneeded=()=>req.result.createObjectStore("matches");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    await new Promise<void>((resolve,reject)=>{const tx=db.transaction("matches","readwrite");tx.objectStore("matches").put({...data,binary:Uint8Array.from(data.binary).buffer},"manual");tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});db.close();
  },save);await page.reload();await page.getByTestId("menu-continue").click();await expect(page.locator("html")).toHaveAttribute("data-boot-ready","true",{timeout:45000});
  const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
  const tap=async(id:string)=>{const b=page.getByTestId(id);if(touch)await b.tap();else await b.click();};
  const at=async(x:number,y:number)=>{if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);};
  const point=await page.evaluate(slot=>window.__LONG_MARCH__!.friendlyScreens.find(u=>u.slot===slot),soldier);
  expect(point).toBeTruthy();await at(point!.x,point!.y);
  await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual([soldier]);
  const sent=await page.evaluateHandle(()=>{const orders:{type:string;ids:number[]}[]=[];Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){const m=args[0];if(m.type==="commands"||m.type==="resume")for(const c of m.commands??[])orders.push({type:c.type,ids:c.entityIds??[]});return Reflect.apply(send,worker,args);}});return orders;});
  await tap("cmd-patrol");await expect(page.getByTestId("cmd-patrol")).toHaveAttribute("aria-pressed","true");
  await expect(page.getByTestId("work-status")).toContainText("Patrol · choose a destination");expect(await sent.jsonValue()).toEqual([]);
  const target=await page.evaluate(()=>{
    const api=window.__LONG_MARCH__!,actors=[...api.friendlyScreens,...api.inspect!().buildings,...api.inspect!().sites];
    return [.32,.43,.57].flatMap(y=>[.37,.48,.59].map(x=>({x:innerWidth*x,y:innerHeight*y})))
      .find(p=>document.elementFromPoint(p.x,p.y)?.getAttribute("data-testid")==="game-canvas"&&actors.every(a=>Math.hypot(a.x-p.x,a.y-p.y)>42));
  });expect(target).toBeTruthy();await at(target!.x,target!.y);
  await expect.poll(()=>sent.jsonValue()).toEqual([{type:"patrol",ids:[soldier]}]);
  await expect(page.getByTestId("cmd-patrol")).toHaveAttribute("aria-pressed","false");
  await expect(page.getByTestId("work-status")).toContainText("Patrolling");
  await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.lastCommandType)).toBe("patrol");
  await page.screenshot({path:info.outputPath("native-patrol.png")});
  await tap("cmd-stop");await expect.poll(()=>sent.jsonValue()).toEqual([{type:"patrol",ids:[soldier]},{type:"stop",ids:[soldier]}]);
  await expect(page.getByTestId("work-status")).not.toContainText("Patrolling");
  console.log("native solo patrol and stop commands",JSON.stringify(await sent.jsonValue()));assertNoBrowserErrors(errors);
});
