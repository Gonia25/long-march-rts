import {readFileSync} from "node:fs";
import {expect,test} from "@playwright/test";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {createScenarioFromMap,exportScenarioJson} from "../../src/sim/serialization/scenario";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
 name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);

test("imported scenario launches with authored seed, map type, size, number of players and local start",async({page})=>{
 const sink=attachConsoleGuards(page);
 const scenario=createScenarioFromMap(registry,97531,"small","great_plains",3,"Player authored Great Plains");
 const home=scenario.starts.find(s=>s.playerId===0)!;
 // Reordering a valid file must not give Player 1 another player's start.
 scenario.starts.reverse();
 await page.addInitScript(()=>{
   const trace:unknown[]=[];
   (window as unknown as {scenarioInit:unknown[]}).scenarioInit=trace;
   Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){
     const m=args[0];
     if(m.type==="init")trace.push({seed:m.seed,mapSize:m.mapSize,mapType:m.mapType,playerCount:m.playerCount,lobby:m.lobby});
     return Reflect.apply(send,worker,args);
   }});
 });
 await page.goto("./");
 await page.getByTestId("menu-mapEditor").click();
 await page.getByTestId("editor-import").setInputFiles({name:"three-player.json",mimeType:"application/json",buffer:Buffer.from(exportScenarioJson(scenario))});
 await expect(page.getByTestId("editor-name")).toHaveValue(scenario.name);
 await page.getByTestId("editor-play").click();
 await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 const init=await page.evaluate(()=>(window as unknown as {scenarioInit:Array<{seed:number;mapSize:string;mapType:string;playerCount:number}>}).scenarioInit[0]);
 expect(init).toMatchObject({seed:97531,mapSize:"small",mapType:"great_plains",playerCount:3});
 const inspect=await page.evaluate(()=>window.__LONG_MARCH__?.inspect?.());
 expect(inspect).toMatchObject({width:128,height:128});
 expect(inspect!.camera.x).toBeCloseTo(home.tileX+2.74,2);
 expect(inspect!.camera.y).toBeCloseTo(home.tileY+2.74,2);
 assertNoBrowserErrors(sink);
});

test("failed import leaves previous scene playable and provides a recoverable error",async({page})=>{
 const sink=attachConsoleGuards(page);
 await page.goto("./");
 await page.getByTestId("menu-mapEditor").click();
 const name=page.getByTestId("editor-name");
 await name.fill("Keep my edited scenario");
 await page.getByTestId("editor-import").setInputFiles({name:"broken.json",mimeType:"application/json",buffer:Buffer.from("{broken")});
 await expect(page.getByTestId("editor-status")).toContainText("Import failed");
 await expect(name).toHaveValue("Keep my edited scenario");
 await expect(page.getByTestId("editor-play")).toBeEnabled();
 // An invalid authored start can be corrected; the editor remains open.
 const canvas=page.getByTestId("editor-canvas");
 await canvas.scrollIntoViewIfNeeded();
 await page.getByTestId("editor-start-player").selectOption("0");
 await page.getByTestId("editor-place-start").click();
 await canvas.scrollIntoViewIfNeeded();
 const next=(await canvas.boundingBox())!;
 await page.mouse.click(next.x+next.width-1,next.y+next.height-1);
 await page.getByTestId("editor-play").click();
 await expect(page.getByTestId("editor-status")).toContainText("Player 1 needs room");
 await expect(page.getByTestId("screen-scenario-editor")).toBeVisible();
 assertNoBrowserErrors(sink);
});

test("one player-start tap moves that player; a terrain stroke cannot repeatedly raise a tile or continue after release",async({page})=>{
 const sink=attachConsoleGuards(page);
 await page.goto("./");
 await page.getByTestId("menu-mapEditor").click();
 const exportMap=async()=>{
   const [download]=await Promise.all([page.waitForEvent("download"),page.getByTestId("editor-export").click()]);
   return JSON.parse(readFileSync((await download.path())!,"utf8")) as ReturnType<typeof createScenarioFromMap>;
 };
 const original=await exportMap();
 await page.getByTestId("editor-start-player").selectOption("0");
 await page.getByTestId("editor-place-start").click();
 const canvas=page.getByTestId("editor-canvas");
 await canvas.scrollIntoViewIfNeeded();
 let box=(await canvas.boundingBox())!;
 const target=original.starts.find(s=>s.playerId===0)!;
 const point=(x:number,y:number)=>({x:box.x+(x+.5)*box.width/original.width,y:box.y+(y+.5)*box.height/original.height});
 const destination=point(target.tileX+1,target.tileY);
 await page.mouse.click(destination.x,destination.y);
 const moved=await exportMap();
 expect(moved.starts).toHaveLength(original.starts.length);
 expect(moved.starts.find(s=>s.playerId===0)).toEqual({...target,tileX:target.tileX+1});
 expect(moved.starts.find(s=>s.playerId===1)).toEqual(original.starts.find(s=>s.playerId===1));
 await page.getByTestId("editor-raise").click();
 await canvas.scrollIntoViewIfNeeded();
 box=(await canvas.boundingBox())!;
 const x=5,y=5,tile=y*original.width+x,p=point(x,y);
 await page.mouse.move(p.x,p.y);
 await page.mouse.down();
 await page.mouse.move(p.x+1,p.y);
 await page.mouse.move(p.x-1,p.y);
 await page.mouse.move(p.x,p.y);
 await page.mouse.move(Math.max(0,box.x-10),p.y);
 await page.mouse.up();
 await page.mouse.move(p.x,p.y+box.height/original.height*2);
 const painted=await exportMap();
 expect(painted.elevation[tile]).toBe(original.elevation[tile]!+1);
 expect(painted.elevation[(y+2)*original.width+x]).toBe(original.elevation[(y+2)*original.width+x]);
 assertNoBrowserErrors(sink);
});

test.describe("tablet touch",()=>{
 test.use({viewport:{width:1024,height:740},hasTouch:true,isMobile:true});
 test("single touch moves exactly one selected player and water uses the existing Spring resource kind",async({page})=>{
  const sink=attachConsoleGuards(page);
  await page.goto("./");
  await page.getByTestId("menu-mapEditor").tap();
  const exportMap=async()=>{
    const [download]=await Promise.all([page.waitForEvent("download"),page.getByTestId("editor-export").tap()]);
    return JSON.parse(readFileSync((await download.path())!,"utf8")) as ReturnType<typeof createScenarioFromMap>;
  };
  const original=await exportMap();
  const player=original.starts.find(s=>s.playerId===1)!;
  await page.getByTestId("editor-start-player").selectOption("1");
  await page.getByTestId("editor-place-start").tap();
  const canvas=page.getByTestId("editor-canvas");
  const point=async(x:number,y:number)=>{
    await canvas.scrollIntoViewIfNeeded();
    const box=(await canvas.boundingBox())!;
    return {x:box.x+(x+.5)*box.width/original.width,y:box.y+(y+.5)*box.height/original.height};
  };
  const p=await point(player.tileX+1,player.tileY);
  await page.touchscreen.tap(p.x,p.y);
  const moved=await exportMap();
  expect(moved.starts).toHaveLength(2);
  expect(moved.starts.find(s=>s.playerId===1)).toEqual({...player,tileX:player.tileX+1});
  await page.getByTestId("editor-resource").selectOption("water");
  await page.getByTestId("editor-place-resource").tap();
  const siteTile=original.tiles.findIndex((t,i)=>t===0 && i%original.width>8 && i%original.width<original.width-8);
  const x=siteTile%original.width,y=Math.floor(siteTile/original.width);
  const q=await point(x,y);
  await page.touchscreen.tap(q.x,q.y);
  const edited=await exportMap();
  expect(edited.sites.find(s=>s.tileX===x && s.tileY===y)).toMatchObject({resourceId:"water",kind:"spring"});
  assertNoBrowserErrors(sink);
 });
});
