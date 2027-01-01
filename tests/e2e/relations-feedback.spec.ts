import {readFileSync} from 'node:fs';
import {expect,test,type Page} from '@playwright/test';
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from '../../src/sim/data/registry';
import {defaultSkirmishLobbyConfig} from '../../src/sim/serialization/lobbySettings';
import {createDawnRuntime,saveHistory} from '../../src/sim/simWorker';
import {placeBuildingFoundation,completeBuilding} from '../../src/sim/world/placement';
import {spawnCatalogUnit} from '../../src/sim/pathing';
import {fxFromJsonNumber} from '../../src/sim/math/fixed';
import {serializeSimWorld} from '../../src/sim/worldState';
import {arePlayersAllied,arePlayersHostile} from '../../src/sim/serialization/matchRules';
import {attachConsoleGuards,assertNoBrowserErrors} from './helpers';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
async function saveFixture(page:Page){
 const lobby=defaultSkirmishLobbyConfig(registry,13579);lobby.mapTypeId='great_plains';lobby.mapSizeId='small';lobby.gameModeId='deathmatch';lobby.endAge=1;lobby.revealMap='All Visible';
 lobby.slots[1]!.team=1;lobby.slots[1]!.stance='Ally';
 Object.assign(lobby.slots[2]!,{occupied:true,kind:'ai',team:2,stance:'Neutral'});Object.assign(lobby.slots[3]!,{occupied:true,kind:'ai',team:3,stance:'Enemy'});
 const rt=createDawnRuntime(registry,lobby.seed,4,{lobby});
 expect(arePlayersAllied(rt.world,0,1)).toBe(true);expect(arePlayersHostile(rt.world,0,2)).toBe(false);expect(arePlayersHostile(rt.world,0,3)).toBe(true);
 const x0=rt.homeTileX+3,y0=rt.homeTileY+3;
 const made:number[]=[];
 for(const owner of [1,2,3]){
  let slot=-1;
  for(let r=7;r<17&&slot<0;r++)for(let i=-r;i<=r&&slot<0;i++)for(const [x,y] of [[x0+i,y0-r],[x0+i,y0+r],[x0-r,y0+i],[x0+r,y0+i]]){
   const made=placeBuildingFoundation(rt.economy,owner,'dwelling',x!,y!);
   if(made.ok&&made.slot!==undefined){completeBuilding(rt.economy,made.slot);slot=made.slot;break;}
  }
  expect(slot).toBeGreaterThanOrEqual(0);made.push(slot);
 }
 const soldier=spawnCatalogUnit(rt.session,{contentId:'clubman',owner:0,x:fxFromJsonNumber(x0+2),y:fxFromJsonNumber(y0+2)});expect(soldier).toBeGreaterThanOrEqual(0);
 const save={version:1,run:'relations-test',savedAt:1,lobby,tick:rt.world.tick,age:1,camera:{x:x0,z:y0,yaw:45,zoom:36},deposits:[],binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),history:saveHistory(rt),groups:[[soldier],[],[],[],[]]};
 await page.goto('./');await page.evaluate(async data=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open('long-march-games',1);req.onupgradeneeded=()=>req.result.createObjectStore('matches');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  await new Promise<void>((resolve,reject)=>{const tx=db.transaction('matches','readwrite');tx.objectStore('matches').put({...data,binary:Uint8Array.from(data.binary).buffer},'manual');tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});db.close();
 },save);await page.reload();return {made,soldier};
}
const watchCommands=async(page:Page)=>page.evaluateHandle(()=>{const sent:{type:string;target?:number}[]=[];Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){const m=args[0];if(m.type==='commands'||m.type==='resume')for(const c of m.commands??[])sent.push({type:c.type,target:c.targetId});return Reflect.apply(send,worker,args);}});return sent;});
test('native diplomatic relations prevent only rejected attack feedback across real updates and reload',async({page},info)=>{
 test.setTimeout(180000);const sink=attachConsoleGuards(page);const fixture=await saveFixture(page);const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
 const button=(id:string)=>page.getByTestId(id);const tap=async(id:string)=>{if(touch)await button(id).tap();else await button(id).click();};
 const target=async(i:number,right=false)=>{
  const point=await page.evaluate(id=>window.__LONG_MARCH__!.inspect!().buildings.find(b=>b.slot===id),fixture.made[i]!);expect(point).toBeTruthy();
  expect(await page.evaluate(p=>document.elementFromPoint(p!.x,p!.y)?.getAttribute('data-testid'),point)).toBe('game-canvas');
  if(touch)await page.touchscreen.tap(point!.x,point!.y);else await page.mouse.click(point!.x,point!.y,right?{button:'right'}:{});
 };
 await tap('menu-continue');await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);await tap('group-1');await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual([fixture.soldier]);
 await tap('cmd-hold');await expect(button('work-status')).toContainText('Holding');
 let messages=await watchCommands(page);
 for(const [i,relation] of [[0,'Ally'],[1,'Neutral']] as const){
  await target(i,i===1);await expect(button('observed-details')).toContainText(relation+' (not hostile)');
  expect(await messages.jsonValue()).toEqual([]);await expect(button('work-status')).toContainText('Holding');
  await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual([fixture.soldier]);
  console.log(relation,await button('observed-details').innerText(),'native commands',await messages.jsonValue());await page.screenshot({path:info.outputPath(relation+'.png')});
 }
 await target(2);await expect.poll(()=>messages.jsonValue()).toEqual([{type:'attack',target:fixture.made[2]}]);await expect(button('work-status')).toContainText('Attacking');await expect(button('observed-card')).not.toBeVisible();await page.screenshot({path:info.outputPath('Enemy.png')});
 // Change the real diplomatic stance, wait for the worker-confirmed update,
 // and prove the very same previously neutral building now accepts Attack.
 await tap('match-diplomacy-toggle');await button('tribute-target').selectOption('2');await button('diplomacy-stance').selectOption('Enemy');const tick=await page.evaluate(()=>window.__LONG_MARCH__!.snapshotTick);await tap('diplomacy-apply');await expect(button('diplomacy-result')).toContainText('Player 3 · Enemy');
 await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.snapshotTick)).toBeGreaterThan(tick+1);await tap('match-diplomacy-toggle');await target(1,true);
 await expect.poll(()=>messages.jsonValue()).toEqual([{type:'attack',target:fixture.made[2]},{type:'attack',target:fixture.made[1]}]);
 await tap('hud-menu');await tap('pause-save');await expect(button('save-status')).toContainText('Saved on this device');await page.reload();await tap('menu-continue');await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);await tap('group-1');await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual([fixture.soldier]);messages=await watchCommands(page);
 // The reloaded native stance retains its authoritative target eligibility.
 await target(1,true);await expect.poll(()=>messages.jsonValue()).toEqual([{type:'attack',target:fixture.made[1]}]);await expect(button('observed-card')).not.toBeVisible();assertNoBrowserErrors(sink);
});
