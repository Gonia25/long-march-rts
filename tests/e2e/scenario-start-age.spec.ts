import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from '../../src/sim/data/registry';
import {createScenarioFromMap,exportScenarioJson,type ScenarioFile} from '../../src/sim/serialization/scenario';
import {assertNoBrowserErrors,attachConsoleGuards} from './helpers';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
test.describe('explicit scenario start age',()=>{
 test.use({viewport:{width:1024,height:740},hasTouch:true,isMobile:true});
 test('chooses, exports, imports and plays native Singularity-age authored city',async({page},testInfo)=>{
  test.setTimeout(150000);const sink=attachConsoleGuards(page);
  const scenario:ScenarioFile={...createScenarioFromMap(registry,97531,'tiny','great_plains',2,'Future city'),paving:{auto:false,cells:Array.from({length:6},(_,i)=>({tileX:7+i,tileY:15,kind:'road' as const}))}};
  await page.goto('./');await page.getByTestId('menu-mapEditor').tap();
  const fi=page.getByTestId('editor-import');await fi.setInputFiles({name:'legacy-map.json',mimeType:'application/json',buffer:Buffer.from(exportScenarioJson(scenario))});
  const ages=page.getByTestId('editor-start-age');await expect(ages).toHaveValue('');
  await ages.selectOption('18');const [dl]=await Promise.all([page.waitForEvent('download'),page.getByTestId('editor-export').tap()]);
  const chosen=JSON.parse(readFileSync((await dl.path())!,'utf8')) as ScenarioFile;expect(chosen).toEqual({...scenario,startAge:18});
  await ages.selectOption('');await fi.setInputFiles({name:'future-map.json',mimeType:'application/json',buffer:Buffer.from(exportScenarioJson(chosen))});await expect(ages).toHaveValue('18');
  await page.getByTestId('editor-play').tap();await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true,null,{timeout:60000});
  await expect(page.getByTestId('hud-age')).toContainText(registry.agesById.get(18)!.name);
  await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__?.inspect?.().paving.count??0),{timeout:30000}).toBeGreaterThan(0);
  expect(await page.evaluate(()=>window.__LONG_MARCH__!.inspect!().paving.styles)).toEqual([5]);
  await page.screenshot({path:testInfo.outputPath('singularity-custom-city.png')});assertNoBrowserErrors(sink);
 });
});
