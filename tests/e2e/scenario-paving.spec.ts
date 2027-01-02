import {readFileSync} from "node:fs";
import {expect,test} from "@playwright/test";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {createScenarioFromMap,exportScenarioJson,generatedFromScenario,type ScenarioFile} from "../../src/sim/serialization/scenario";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
function roadFixture(){
 const map=createScenarioFromMap(registry,97531,'tiny','great_plains',2,'Paved garden'),g=generatedFromScenario(map,registry),home=map.starts.find(s=>s.playerId===0)!;
 const sites=new Set(map.sites.map(s=>s.tileY*map.width+s.tileX));const clear=(x:number,y:number)=>x>=0&&y>=0&&x<map.width&&y<map.height&&g.map.tiles[y*map.width+x]===0&&g.map.elevation[y*map.width+x]!<3&&!g.map.occupied[y*map.width+x]&&!sites.has(y*map.width+x)&&!map.starts.some(s=>x>=s.tileX&&x<s.tileX+4&&y>=s.tileY&&y<s.tileY+4);
 // The native Home Base reveals these clear dry tiles in its actual first tick.
 for(let dy=5;dy<=11;dy++)for(let dx=-3;dx<=3;dx++){
   const x=home.tileX+dx,y=home.tileY+dy;
   if(Array.from({length:6},(_,i)=>clear(x+i,y)&&clear(x+i,y-1)&&clear(x+i,y+1)).every(Boolean))return{map,x,y};
 }
 throw new Error('No clear connected road near native starting home');
}

test.describe("real scenario-editor paving",()=>{
 test.use({viewport:{width:1024,height:740},hasTouch:true,isMobile:true});
 test("genuine tablet taps and fast connected stroke export, erase, undo and survive native Play/Save/Continue",async({page,browserName},testInfo)=>{
  test.setTimeout(180000);const sink=attachConsoleGuards(page);const {map,x,y}=roadFixture();
  await page.goto('./');await page.getByTestId('menu-mapEditor').tap();
  await page.getByTestId('editor-import').setInputFiles({name:'road-fixture.json',mimeType:'application/json',buffer:Buffer.from(exportScenarioJson(map))});
  await expect(page.getByTestId('editor-name')).toHaveValue(map.name);
  const exportMap=async()=>{const [dl]=await Promise.all([page.waitForEvent('download'),page.getByTestId('editor-export').tap()]);return JSON.parse(readFileSync((await dl.path())!,'utf8')) as ScenarioFile;};
  expect(await exportMap()).toEqual(map);await expect(page.getByTestId('editor-pave-auto')).toHaveAttribute('aria-pressed','true');
  const canvas=page.getByTestId('editor-canvas');const point=async(tx:number,ty:number)=>{await canvas.scrollIntoViewIfNeeded();const box=(await canvas.boundingBox())!;return {x:box.x+(tx+.5)*box.width/map.width,y:box.y+(ty+.5)*box.height/map.height};};
  await page.getByTestId('editor-pave-boulevard').tap();await expect(page.getByTestId('editor-pave-boulevard')).toHaveAttribute('aria-pressed','true');
  const a=await point(x,y),b=await point(x+5,y);
  if(browserName==='chromium'){
   // Actual browser trusted touch down/move/up, including a deliberately
   // fast jump over four intervening tiles; not synthetic DOM events.
   const cdp=await page.context().newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[b]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
  }else{
   // WebKit Playwright offers native taps only. A real mouse drag verifies
   // the shared pointer handler; separate taps below cover touch on WebKit.
   await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y);await page.mouse.up();
  }
  const painted=await exportMap();expect(painted.paving?.auto).toBe(false);expect(painted.tiles).toEqual(map.tiles);expect(painted.elevation).toEqual(map.elevation);expect(painted.starts).toEqual(map.starts);expect(painted.sites).toEqual(map.sites);
  for(let i=0;i<6;i++)expect(painted.paving?.cells).toContainEqual({tileX:x+i,tileY:y,kind:'road'});
  expect(painted.paving?.cells.filter(c=>c.kind==='sidewalk').length).toBeGreaterThanOrEqual(12);
  await page.getByTestId('editor-pave-undo').tap();expect(await exportMap()).toEqual(map);
  await page.getByTestId('editor-import').setInputFiles({name:'painted.json',mimeType:'application/json',buffer:Buffer.from(exportScenarioJson(painted))});
  await expect(page.getByTestId('editor-pave-count')).toContainText(String(painted.paving!.cells.length));
  expect(await exportMap()).toEqual(painted);
  // Genuine tablet taps to change and erase a visible authored tile.
  await page.getByTestId('editor-pave-plaza').tap();const target=await point(x+2,y);await page.touchscreen.tap(target.x,target.y);expect((await exportMap()).paving?.cells).toContainEqual({tileX:x+2,tileY:y,kind:'plaza'});
  await page.getByTestId('editor-pave-erase').tap();const eraseTarget=await point(x+2,y);await page.touchscreen.tap(eraseTarget.x,eraseTarget.y);expect((await exportMap()).paving?.cells.some(c=>c.tileX===x+2&&c.tileY===y)).toBe(false);
  await page.getByTestId('editor-pave-undo').tap();await page.getByTestId('editor-pave-undo').tap();expect(await exportMap()).toEqual(painted);
  await page.screenshot({path:testInfo.outputPath("authored-editor.png"),fullPage:true});
  await page.getByTestId('editor-play').tap();await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true,null,{timeout:60000});
  await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__?.inspect?.().paving.count??0),{timeout:30000}).toBeGreaterThan(0);
  const count=await page.evaluate(()=>window.__LONG_MARCH__!.inspect!().paving);expect(count.styles).toEqual([6]);expect(count.count).toBeLessThanOrEqual(painted.paving!.cells.length);
  await page.screenshot({path:testInfo.outputPath("native-authored-road.png")});
  await page.getByTestId('hud-menu').tap();await page.getByTestId('pause-save').tap();await expect(page.getByTestId('save-status')).toContainText('Saved on this device');
  // Real game save contains the original optional scenario JSON, not altered
  // native tile bytes; test both actual contents and the normal continue path.
  const savedScenario=await page.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open('long-march-games',1);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    const values=await new Promise<Array<{scenarioJson?:string}>>((resolve,reject)=>{const req=db.transaction('matches','readonly').objectStore('matches').getAll();req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});db.close();return values.find(v=>v.scenarioJson)?.scenarioJson;
  });expect(savedScenario).toBeDefined();expect(JSON.parse(savedScenario!).paving).toEqual(painted.paving);
  await page.getByTestId('pause-quit').tap();await expect(page.getByTestId('menu-continue')).toBeVisible({timeout:30000});await page.getByTestId('menu-continue').tap();
  await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true,null,{timeout:60000});await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__?.inspect?.().paving.count??0),{timeout:30000}).toBeGreaterThan(0);
  expect(await page.evaluate(()=>window.__LONG_MARCH__!.inspect!().paving.styles)).toEqual([6]);assertNoBrowserErrors(sink);
 });
});
