import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from '../../src/sim/data/registry';
import {createScenarioFromMap,type ScenarioFile} from '../../src/sim/serialization/scenario';
import {prepareScenarioLaunch} from '../../src/ui/scenarioLaunch';
import {checkScenarioActor,actorContains,type ScenarioActor} from '../../src/scenarioActors';
import {assertNoBrowserErrors,attachConsoleGuards} from './helpers';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
function fixture(){const s:ScenarioFile={...createScenarioFromMap(registry,1,'tiny','river_valley',2),startAge:18,terrainTheme:'mars'};const home=s.starts[0]!;
 const choose=(kind:ScenarioActor['kind'],id:string,cx:number,cy:number)=>{
  for(let r=0;r<20;r++)for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++){if(Math.max(Math.abs(x-cx),Math.abs(y-cy))!==r)continue;const a={kind,id,playerId:0,tileX:x,tileY:y};if(!checkScenarioActor(registry,s,a)){s.actors=[...(s.actors??[]),a];return a;}}
  throw new Error('No visible native fixture coordinate for '+id);
 };
 const avatar=choose('unit','singularity_avatar',home.tileX-2,home.tileY+5),hero=choose('unit','hero_a18',home.tileX+5,home.tileY+4),building=choose('building','wonder_singularity_core',home.tileX+6,home.tileY+6);
 const free=[];for(let y=home.tileY-3;y<home.tileY+9;y++)for(let x=home.tileX-4;x<home.tileX+8;x++){if(x<0||y<0||x>=s.width||y>=s.height||s.tiles[y*s.width+x]!==0||s.elevation[y*s.width+x]!>=3||s.sites.some(q=>q.tileX===x&&q.tileY===y)||s.actors?.some(a=>actorContains(registry,a,x,y))||s.starts.some(p=>x>=p.tileX&&x<p.tileX+4&&y>=p.tileY&&y<p.tileY+4))continue;free.push({tileX:x,tileY:y});}
 expect(free.length).toBeGreaterThan(5);const road=free[1]!,decor=free[2]!,resource=free[3]!;
 // Preflight the same actual native engine that Play invokes, before any UI actions.
 prepareScenarioLaunch(registry,JSON.stringify(s));return {s,avatar,hero,building,road,decor,resource};
}
test.describe('seamless in-game sandbox scenario designer',()=>{
 test.use({viewport:{width:1024,height:740},hasTouch:true,isMobile:true});
 test('chooses style and age, places native assets and decorations, saves design locally, and directly plays without files',async({page},testInfo)=>{
  test.setTimeout(180000);const sink=attachConsoleGuards(page);const {s,avatar,hero,building,road,decor,resource}=fixture();
  await page.goto('./');await page.getByTestId('menu-mapEditor').tap();
  await page.getByTestId('editor-name').fill('My Mars metropolis');await page.getByTestId('editor-start-age').selectOption('18');await page.getByTestId('editor-landscape').selectOption('mars');
  const canvas=page.getByTestId('editor-canvas');const tapTile=async(x:number,y:number)=>{await canvas.scrollIntoViewIfNeeded();const box=(await canvas.boundingBox())!;await page.touchscreen.tap(box.x+(x+.5)*box.width/s.width,box.y+(y+.5)*box.height/s.height);};
  const place=async(a:ScenarioActor,cat:string)=>{await page.getByTestId('editor-actor-category').selectOption(cat);await page.getByTestId('editor-actor-id').selectOption(a.id);await page.getByTestId('editor-place-actor').tap();await tapTile(a.tileX,a.tileY);};
  await place(avatar,'units');await place(hero,'heroes');await place(building,'buildings');await expect(page.getByTestId('editor-actor-count')).toContainText('3 /');
  await page.getByTestId('editor-erase-actor').tap();await tapTile(avatar.tileX,avatar.tileY);await expect(page.getByTestId('editor-actor-count')).toContainText('2 /');await page.getByTestId('editor-undo-actor').tap();await expect(page.getByTestId('editor-actor-count')).toContainText('3 /');
  await page.getByTestId('editor-pave-road').tap();await tapTile(road.tileX,road.tileY);await expect(page.getByTestId('editor-pave-count')).toContainText('1 /');
  await page.getByTestId('editor-decor-rock').tap();await tapTile(decor.tileX,decor.tileY);await expect(page.getByTestId('editor-decoration-count')).toContainText('1 /');
  // Resource paint and erase are actual editor actions, not a loaded file.
  await page.getByTestId('editor-resource').selectOption('aquifer');await page.getByTestId('editor-place-resource').tap();await tapTile(resource.tileX,resource.tileY);await page.getByTestId('editor-erase-resource').tap();await tapTile(resource.tileX,resource.tileY);
  await page.getByTestId('editor-save-design').tap();await expect(page.getByTestId('editor-status')).toContainText('saved on this device');
  await page.getByTestId('editor-erase-actor').tap();await tapTile(avatar.tileX,avatar.tileY);await page.getByTestId('editor-saved-designs').selectOption('My Mars metropolis');await page.getByTestId('editor-load-design').tap();await expect(page.getByTestId('editor-actor-count')).toContainText('3 /');await expect(page.getByTestId('editor-landscape')).toHaveValue('mars');await expect(page.getByTestId('editor-start-age')).toHaveValue('18');
  await page.getByTestId('editor-actor-category').selectOption('buildings');await page.getByTestId('editor-actor-id').selectOption(building.id);await expect(page.getByTestId('editor-asset-preview')).toContainText(registry.buildingsById.get(building.id)!.name);
  const pane=await page.locator('.lm-editor-tools').boundingBox(),mapPane=await page.locator('.lm-editor-map').boundingBox();expect(pane!.x+pane!.width).toBeLessThanOrEqual(mapPane!.x);
  await page.getByTestId('editor-actor-id').scrollIntoViewIfNeeded();await page.screenshot({path:testInfo.outputPath('sandbox-palette.png')});await canvas.scrollIntoViewIfNeeded();await page.screenshot({path:testInfo.outputPath('sandbox-layout.png')});
  await page.getByTestId('editor-play').tap();await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true,null,{timeout:60000});await expect(page.getByTestId('hud-age')).toContainText(registry.agesById.get(18)!.name);
  await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__?.trainedCount??0),{timeout:30000}).toBe(8);
  await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__?.inspect?.().buildings.some(b=>b.type==='wonder_singularity_core'&&b.owner===0)??false),{timeout:30000}).toBe(true);
  const actual=await page.evaluate(()=>window.__LONG_MARCH__!.inspect!());expect(actual.terrainTheme).toBe('mars');expect(actual.paving.count).toBeGreaterThan(0);expect(actual.decorations).toBeGreaterThan(0);
  await page.screenshot({path:testInfo.outputPath('actual-native-mars-city.png')});
  await page.getByTestId('hud-menu').tap();await page.getByTestId('pause-return-editor').tap();await expect(page.getByTestId('pause-return-editor')).toContainText('confirm');await page.getByTestId('pause-return-editor').tap();
  await expect(page.getByTestId('screen-scenario-editor')).toBeVisible({timeout:30000});await expect(page.getByTestId('editor-name')).toHaveValue('My Mars metropolis');await expect(page.getByTestId('editor-start-age')).toHaveValue('18');await expect(page.getByTestId('editor-landscape')).toHaveValue('mars');await expect(page.getByTestId('editor-size')).toHaveValue('tiny');await expect(page.getByTestId('editor-type')).toHaveValue('river_valley');await expect(page.getByTestId('editor-actor-count')).toContainText('3 /');await expect(page.getByTestId('editor-pave-count')).toContainText('1 /');await expect(page.getByTestId('editor-decoration-count')).toContainText('1 /');
  await page.getByTestId('editor-saved-designs').selectOption('My Mars metropolis');await page.getByTestId('editor-load-design').tap();await expect(page.getByTestId('editor-actor-count')).toContainText('3 /');await canvas.scrollIntoViewIfNeeded();await page.screenshot({path:testInfo.outputPath('returned-to-same-design.png')});assertNoBrowserErrors(sink);
 });
 test('confirms deletion of exactly one saved local design without changing open draft',async({page})=>{
  const sink=attachConsoleGuards(page);await page.goto('./');await page.getByTestId('menu-mapEditor').tap();
  const name=page.getByTestId('editor-name'),saved=page.getByTestId('editor-saved-designs'),del=page.getByTestId('editor-delete-design');
  await name.fill('Keep this design');await page.getByTestId('editor-save-design').tap();
  await name.fill('Delete only this saved copy');await page.getByTestId('editor-save-design').tap();
  await name.fill('Open unsaved draft');await saved.selectOption('Delete only this saved copy');
  page.once('dialog',d=>d.dismiss());await del.tap();await expect(saved.locator('option[value="Delete only this saved copy"]')).toHaveCount(1);
  page.once('dialog',d=>d.accept());await del.tap();await expect(saved.locator('option[value="Delete only this saved copy"]')).toHaveCount(0);
  await expect(saved.locator('option[value="Keep this design"]')).toHaveCount(1);await expect(name).toHaveValue('Open unsaved draft');
  assertNoBrowserErrors(sink);
 });

});
