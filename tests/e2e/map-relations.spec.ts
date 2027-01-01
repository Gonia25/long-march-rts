import {readFileSync} from 'node:fs';
import {expect,test,type Page} from '@playwright/test';
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from '../../src/sim/data/registry';
import {defaultSkirmishLobbyConfig} from '../../src/sim/serialization/lobbySettings';
import {createDawnRuntime,saveHistory} from '../../src/sim/simWorker';
import {serializeSimWorld} from '../../src/sim/worldState';
import {placeBuildingFoundation,completeBuilding} from '../../src/sim/world/placement';
import {attachConsoleGuards,assertNoBrowserErrors} from './helpers';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
async function saveFixture(page:Page,fog=false){
 const lobby=defaultSkirmishLobbyConfig(registry,13579);lobby.mapTypeId='great_plains';lobby.mapSizeId='small';lobby.gameModeId='deathmatch';lobby.endAge=1;lobby.revealMap=fog?'Normal Fog':'All Visible';
 lobby.slots[1]!.team=1;lobby.slots[1]!.stance='Ally';Object.assign(lobby.slots[2]!,{occupied:true,kind:'ai',team:2,stance:'Neutral'});Object.assign(lobby.slots[3]!,{occupied:true,kind:'ai',team:3,stance:'Enemy'});
 const rt=createDawnRuntime(registry,lobby.seed,4,{lobby});
 const homes=Array.from({length:rt.world.buildings.count},(_,slot)=>slot).filter(slot=>rt.world.buildings.alive[slot]&&registry.buildings[rt.world.buildings.typeIndex[slot]!]?.id==='home_base').map(slot=>({slot,owner:rt.world.buildings.owner[slot]!,x:rt.world.buildings.tileX[slot]!+2,y:rt.world.buildings.tileY[slot]!+2})).sort((a,b)=>a.owner-b.owner);expect(homes).toHaveLength(4);
 const markers:{slot:number;owner:number;x:number;y:number}[]=[];
 for(const home of homes){
  let slot=-1;
  for(let r=9;r<15&&slot<0;r++)for(let i=-r;i<=r&&slot<0;i++)for(const [x,y] of [[home.x+i,home.y-r],[home.x+i,home.y+r],[home.x-r,home.y+i],[home.x+r,home.y+i]]){
   const made=placeBuildingFoundation(rt.economy,home.owner,'dwelling',x!,y!);
   if(made.ok&&made.slot!==undefined){completeBuilding(rt.economy,made.slot);slot=made.slot;break;}
  }
  expect(slot).toBeGreaterThanOrEqual(0);markers.push({slot,owner:home.owner,x:rt.world.buildings.tileX[slot]!+1,y:rt.world.buildings.tileY[slot]!+1});
 }
 const save={version:1,run:'map-relations',savedAt:1,lobby,tick:rt.world.tick,age:1,camera:{x:rt.homeTileX+2,z:rt.homeTileY+2,yaw:45,zoom:36},deposits:[],binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),history:saveHistory(rt)};
 await page.goto('./');await page.evaluate(async data=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open('long-march-games',1);req.onupgradeneeded=()=>req.result.createObjectStore('matches');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  await new Promise<void>((resolve,reject)=>{const tx=db.transaction('matches','readwrite');tx.objectStore('matches').put({...data,binary:Uint8Array.from(data.binary).buffer},'manual');tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});db.close();
 },save);await page.reload();return {homes:markers,width:rt.mapWidth,height:rt.mapHeight};
}
const sample=async(page:Page,id:string,fixture:Awaited<ReturnType<typeof saveFixture>>)=>page.getByTestId(id).evaluate((raw,data)=>{
 const canvas=raw as HTMLCanvasElement,brush=canvas.getContext('2d')!,chart=canvas.clientWidth>=228;
 return data.homes.map(h=>{
  const x=h.x/data.width*canvas.width,y=h.y/data.height*canvas.height,r=Math.ceil((chart?2.8:1.6)*canvas.width/canvas.clientWidth);
  const pixel=brush.getImageData(Math.floor(x-r),Math.floor(y-r),r*2+1,r*2+1).data;
  const colors:Record<string,number>={};for(let i=0;i<pixel.length;i+=4){const c='#'+[pixel[i],pixel[i+1],pixel[i+2]].map(n=>n!.toString(16).padStart(2,'0')).join('');colors[c]=(colors[c]??0)+1;}
  return colors;
 });
},fixture);
const palettePresence=(rows:Record<string,number>[],colors:readonly string[])=>rows.map((row,i)=>row[colors[i]!]??0);
const centerCamera=async(page:Page,fixture:Awaited<ReturnType<typeof saveFixture>>,touch:boolean)=>{
 const button=page.getByTestId('minimap');if(touch)await button.tap();else await button.click();
 await expect.poll(async()=>Math.abs(await page.evaluate(()=>window.__LONG_MARCH__!.inspect!().camera.x)-fixture.width/2)).toBeLessThan(2);
};
const palette=['#498fff','#4adbb1','#e7bd72','#fc5244'] as const;
async function verifyPalette(page:Page,id:string,fixture:Awaited<ReturnType<typeof saveFixture>>,expected:readonly string[]){
 await expect.poll(async()=>palettePresence(await sample(page,id,fixture),expected).every(n=>n>0)).toBe(true);
 console.log(id,'own/ally/neutral/enemy exact marker pixels',palettePresence(await sample(page,id,fixture),expected));
}
test('native minimap and field map distinguish actual diplomatic relations and retain existing map orders',async({page},info)=>{
 test.setTimeout(180000);const sink=attachConsoleGuards(page);const fixture=await saveFixture(page);const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
 const button=(id:string)=>page.getByTestId(id);const tap=async(id:string)=>{if(touch)await button(id).tap();else await button(id).click();};
 await tap('menu-continue');await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.inspect!().buildings.filter(b=>b.type==='home_base').length)).toBe(4);
 const commands=await page.evaluateHandle(()=>{const sent:{type:string;ids:number[]}[]=[];Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){const m=args[0];if(m.type==='commands'||m.type==='resume')for(const c of m.commands??[])sent.push({type:c.type,ids:c.entityIds??[]});return Reflect.apply(send,worker,args);}});return sent;});
 await centerCamera(page,fixture,touch);expect(await commands.jsonValue()).toEqual([]);
 await verifyPalette(page,'minimap',fixture,palette);await expect(button('minimap')).toHaveAttribute('aria-label',/teal allies, amber neutral players, red enemies/);await page.screenshot({path:info.outputPath('minimap.png')});
 await tap('map-expand');await verifyPalette(page,'map-sheet',fixture,palette);await expect(button('map-sheet')).toHaveAttribute('aria-label',/teal allies, amber neutral players, red enemies/);await expect(button('map-legend').locator('span')).toHaveText(['Yours','Ally','Neutral','Enemy','Food','Water','Wood','Stone','Gold','Copper']);await page.screenshot({path:info.outputPath('map-sheet.png')});await tap('map-close');
 await tap('match-diplomacy-toggle');await button('tribute-target').selectOption('2');await button('diplomacy-stance').selectOption('Enemy');const tick=await page.evaluate(()=>window.__LONG_MARCH__!.snapshotTick);await tap('diplomacy-apply');await expect(button('diplomacy-result')).toContainText('Player 3 · Enemy');await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.snapshotTick)).toBeGreaterThan(tick+1);await tap('match-diplomacy-toggle');
 const after=['#498fff','#4adbb1','#fc5244','#fc5244'];await verifyPalette(page,'minimap',fixture,after);await tap('map-expand');await verifyPalette(page,'map-sheet',fixture,after);await expect(button('map-legend').locator('span')).toHaveText(['Yours','Ally','Neutral','Enemy','Food','Water','Wood','Stone','Gold','Copper']);await tap('map-close');
 await tap('btn_idle_civ');await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds.length)).toBe(1);const ids=await page.evaluate(()=>window.__LONG_MARCH__!.selectedIds);await tap('map-expand');await tap('map-move');await tap('map-sheet');await expect.poll(()=>commands.jsonValue()).toEqual([{type:'move',ids}]);await expect(button('field-map')).not.toBeVisible();assertNoBrowserErrors(sink);
});
test('relation palette does not add hidden enemy buildings in normal fog',async({page},info)=>{
 test.setTimeout(120000);const sink=attachConsoleGuards(page);const fixture=await saveFixture(page,true);const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
 const button=(id:string)=>page.getByTestId(id);const tap=async(id:string)=>{if(touch)await button(id).tap();else await button(id).click();};
 await tap('menu-continue');await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);await centerCamera(page,fixture,touch);
 const enemy=fixture.homes[3]!;
 expect(await page.evaluate(slot=>window.__LONG_MARCH__!.inspect!().buildings.some(b=>b.slot===slot),enemy.slot)).toBe(false);
 for(const id of ['minimap','map-sheet']){
  if(id==='map-sheet')await tap('map-expand');
  // Require a painted native own marker before evaluating absence under fog.
  await expect.poll(async()=>(await sample(page,id,fixture))[0]?.['#498fff']??0).toBeGreaterThan(0);
  const rows=await sample(page,id,fixture),hidden=rows[3]!;
  expect(hidden['#fc5244']??0).toBe(0);expect(hidden['#ff5036']??0).toBe(0);expect(hidden['#4adbb1']??0).toBe(0);expect(hidden['#e7bd72']??0).toBe(0);
  console.log(id,'hidden enemy marker pixels',hidden['#fc5244']??0);await page.screenshot({path:info.outputPath(id+'-fog.png')});
 }
 assertNoBrowserErrors(sink);
});
