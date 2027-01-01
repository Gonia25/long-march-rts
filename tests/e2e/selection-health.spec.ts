import {readFileSync} from 'node:fs';
import {expect,test,type Page} from '@playwright/test';
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from '../../src/sim/data/registry';
import {defaultSkirmishLobbyConfig} from '../../src/sim/serialization/lobbySettings';
import {createDawnRuntime,saveHistory} from '../../src/sim/simWorker';
import {spawnCatalogUnit} from '../../src/sim/pathing';
import {fxFromJsonNumber} from '../../src/sim/math/fixed';
import {serializeSimWorld} from '../../src/sim/worldState';
import {attachConsoleGuards,assertNoBrowserErrors} from './helpers';

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
async function saveFixture(page:Page){
 const lobby=defaultSkirmishLobbyConfig(registry,13579);lobby.mapTypeId='great_plains';lobby.mapSizeId='tiny';lobby.gameModeId='deathmatch';lobby.endAge=1;
 const rt=createDawnRuntime(registry,lobby.seed,2,{lobby});
 const x0=rt.homeTileX+7,y0=rt.homeTileY+7;
 const slots:number[]=[];
 for(let i=0;i<48;i++){
  const slot=spawnCatalogUnit(rt.session,{contentId:i<32?'clubman':'rock_slinger',owner:0,x:fxFromJsonNumber(x0+(i%8)*.9),y:fxFromJsonNumber(y0+Math.floor(i/8)*.9)});
  expect(slot).toBeGreaterThanOrEqual(0);slots.push(slot);
  if(i<4)rt.world.entities.hp[slot]=Math.floor(rt.world.entities.hpMax[slot]!/5);
  else if(i<8)rt.world.entities.hp[slot]=Math.floor(rt.world.entities.hpMax[slot]!*3/5);
 }
 const data={version:1,run:'selection-health',savedAt:1,lobby,tick:rt.world.tick,age:1,camera:{x:x0+3,z:y0+2,yaw:45,zoom:25},deposits:[],binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),history:saveHistory(rt),groups:[slots,[],[],[],[]]};
 await page.goto('./');await page.evaluate(async data=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open('long-march-games',1);req.onupgradeneeded=()=>req.result.createObjectStore('matches');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  await new Promise<void>((resolve,reject)=>{const tx=db.transaction('matches','readwrite');tx.objectStore('matches').put({...data,binary:Uint8Array.from(data.binary).buffer},'manual');tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});db.close();
 },data);await page.reload();
 const hp=slots.reduce((n,id)=>n+rt.world.entities.hp[id]!,0),max=slots.reduce((n,id)=>n+rt.world.entities.hpMax[id]!,0);
 const club=slots.slice(0,32).reduce((n,id)=>n+rt.world.entities.hp[id]!,0),clubMax=slots.slice(0,32).reduce((n,id)=>n+rt.world.entities.hpMax[id]!,0);
 return {slots,hp:Math.floor(hp*100/max),club:Math.floor(club*100/clubMax)};
}
test('native loaded 48-unit force shows truthful injury by type, and old group selection orders still work exactly',async({page},info)=>{
 test.setTimeout(180000);const sink=attachConsoleGuards(page);const fixture=await saveFixture(page);const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
 const button=(id:string)=>page.getByTestId(id);const tap=async(id:string)=>{if(touch)await button(id).tap();else await button(id).click();};
 await tap('menu-continue');await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);await tap('group-1');
 await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds.length)).toBe(48);
 await expect(button('work-status')).toHaveText('48 selected · '+fixture.hp+'% HP · 8 wounded · 4 critical');
 const club=button('pick-clubman'),slinger=button('pick-rock_slinger');
 await expect(club).toHaveAttribute('data-health','critical');await expect(club).toHaveAttribute('aria-label',`Select · 32 × Clubman · ${fixture.club}% HP · 8 wounded · 4 critical`);
 await expect(slinger).toHaveAttribute('data-health','healthy');await expect(slinger).toHaveAttribute('aria-label','Select · 16 × Rock Slinger · 100% HP');
 const before=await club.boundingBox();await page.screenshot({path:info.outputPath('48-force.png')});
 // The health meter and tooltip cannot intercept or move the existing control.
 const messages=await page.evaluateHandle(()=>{const sent:{type:string;ids:number[]}[]=[];Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){const m=args[0];if(m.type==='commands'||m.type==='resume')for(const c of m.commands??[])sent.push({type:c.type,ids:c.entityIds??[]});return Reflect.apply(send,worker,args);}});return sent;});
 await tap('pick-rock_slinger');await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual(fixture.slots.slice(32));
 await expect(button('work-status')).toHaveText('16 selected · 100% HP');await tap('group-1');await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds.length)).toBe(48);
 expect(await club.boundingBox()).toEqual(before);
 await tap('btn_attack_move');await expect(button('cmd-attack-move')).toHaveAttribute('aria-pressed','true');await expect(button('work-status')).toContainText('Advance');
 const point=await page.evaluate(()=>({x:innerWidth*.5,y:innerHeight*.45}));if(touch)await page.touchscreen.tap(point.x,point.y);else await page.mouse.click(point.x,point.y);
 await expect.poll(()=>messages.jsonValue()).toEqual([{type:'attackMove',ids:fixture.slots}]);
 await expect(button('cmd-attack-move')).toHaveAttribute('aria-pressed','false');assertNoBrowserErrors(sink);
});
