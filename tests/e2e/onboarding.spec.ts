import {expect,test} from '@playwright/test';
import {attachConsoleGuards,assertNoBrowserErrors} from './helpers';

test('newcomer follows actual current tutorial highlights and resumes progress',async({page},info)=>{
 test.setTimeout(180000);const sink=attachConsoleGuards(page);await page.goto('./');
 const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
 const control=(id:string)=>page.getByTestId(id);
 const tap=async(id:string)=>{const el=control(id);if(touch)await el.tap();else await el.click();};
 const guide=control('hearth-guide');
 const highlight=async(id:string)=>expect(control(id)).toHaveClass(/\blm-guided\b/);
 const dump=async(label:string)=>{console.log(label,JSON.stringify({guide:await guide.innerText(),tick:await page.evaluate(()=>window.__LONG_MARCH__!.snapshotTick),highlight:await page.locator('.lm-guided').getAttribute('data-testid').catch(()=>null),selection:await page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)}));await page.screenshot({path:info.outputPath(label+'.png')});};
 await tap('menu-tutorial');await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 await expect(guide).toContainText('Explore the valley');await highlight('minimap');await dump('01-open');
 const map=await control('minimap').boundingBox();const x=map!.x+map!.width*.55,y=map!.y+map!.height*.55;
 if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
 await expect(guide).toContainText('Choose a civilian');await highlight('btn_idle_civ');await tap('btn_idle_civ');
 await expect(guide).toContainText('Bring home food');
 for (const [resource,title] of [['food','Cut timber'],['wood','Draw water'],['water','Quarry stone'],['stone','Find gold'],['gold','Mine copper'],['copper','Grow your settlement']] as const){
  await highlight('res-'+resource);await tap('res-'+resource);await highlight('site-assign');await expect(guide).toContainText('Tap + Idle worker');
  if(resource==='food')await dump('02-food');
  await expect(control('site-assign')).toBeEnabled();await tap('site-assign');await expect(guide).toContainText(title);
 }
 await highlight('hud-age');await tap('hud-age');await highlight('train-civilian');await tap('train-civilian');
 await expect(guide).toContainText('Civilian queued');await expect(guide).toContainText('Store your harvest',{timeout:90000});await highlight('btn_idle_civ');await dump('03-builder');
 await tap('btn_idle_civ');await highlight('build-granary_silo');await tap('build-granary_silo');await expect(guide).toContainText('Tap clear ground for the foundation');
 // The starting build pad may move under the command HUD after the
 // camera follows a worker. Choose only actual exposed field points.
 const field=await control('game-canvas').boundingBox();
 const points=await page.evaluate(()=>[window.__LONG_MARCH__!.placeScreen,...[.42,.50,.58,.35,.65,.25,.75].flatMap(y=>[.5,.4,.6,.3,.7,.2,.8].map(x=>({x:x*innerWidth,y:y*innerHeight})))].filter(p=>p&&document.elementFromPoint(p.x,p.y)?.getAttribute('data-testid')==='game-canvas'));
 expect(field).not.toBeNull();
 const placed=()=>page.evaluate(()=>window.__LONG_MARCH__!.inspect!().buildings.some(b=>b.owner===0&&b.type==='granary_silo'));
 for(const point of points){
  if(await placed())break;
  if(await page.evaluate(()=>window.__LONG_MARCH__!.placementBuildingId)!=='granary_silo')break;
  if(touch)await page.touchscreen.tap(point!.x,point!.y);else await page.mouse.click(point!.x,point!.y);
  await page.waitForTimeout(100);
 }
 await expect.poll(placed,{timeout:15000}).toBe(true);
 await expect(guide).toContainText('Shorten the walk',{timeout:90000});
 await tap('hud-menu');await tap('pause-save');await expect(control('save-status')).toContainText('Saved on this device');await page.reload();await tap('menu-continue');await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 await expect(guide).toContainText('Shorten the walk');assertNoBrowserErrors(sink);
});

test('newcomer can reassign a working civilian instead of getting stuck with no idle workers',async({page},info)=>{
 test.setTimeout(120000);const sink=attachConsoleGuards(page);await page.goto('./');const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
 const button=(id:string)=>page.getByTestId(id);const tap=async(id:string)=>{if(touch)await button(id).tap();else await button(id).click();};
 const guide=button('hearth-guide');await tap('menu-tutorial');await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 const map=await button('minimap').boundingBox(),x=map!.x+map!.width*.55,y=map!.y+map!.height*.55;
 if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
 await tap('btn_idle_civ');await expect(guide).toContainText('Bring home food');await tap('hud-pop');await tap('village-dispatch');
 await expect(button('idle-civ-count')).toHaveText('0');await expect(guide).toContainText('Find gold');await tap('res-gold');
 // The originally selected worker may still be selected, or the player may
 // have dismissed selection while inspecting. Both paths remain usable.
 if(!(await page.evaluate(()=>window.__LONG_MARCH__!.selectedIds.length))){
  await expect(guide).toContainText('Tap population');await tap('hud-pop');await tap('village-workers');await tap('res-gold');
 }
 await expect(guide).toContainText('No idle workers. Tap the deposit on the field');await page.screenshot({path:info.outputPath('reassign-gold.png')});
 const gold=await page.evaluate(()=>window.__LONG_MARCH__!.inspect!().sites.filter(s=>s.kind===4).sort((a,b)=>Math.hypot(a.x-innerWidth/2,a.y-innerHeight/2)-Math.hypot(b.x-innerWidth/2,b.y-innerHeight/2))[0]);
 expect(gold).toBeTruthy();if(touch)await page.touchscreen.tap(gold!.x,gold!.y);else await page.mouse.click(gold!.x,gold!.y);
 await expect(guide).toContainText('Mine copper');assertNoBrowserErrors(sink);
});
