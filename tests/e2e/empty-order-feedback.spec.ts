import {expect,test} from '@playwright/test';
import {attachConsoleGuards,assertNoBrowserErrors} from './helpers';

test('native quick start explains unavailable shortcuts without orders, and only announces real training',async({page},info)=>{
 test.setTimeout(120000);const sink=attachConsoleGuards(page);await page.goto('./');const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
 const button=(id:string)=>page.getByTestId(id);const tap=async(id:string)=>{if(touch)await button(id).tap();else await button(id).click();};
 await tap('menu-hearth');await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 await expect(button('idle-civ-count')).toHaveText('6');await expect(button('idle-mil-count')).toHaveText('0');
 await expect(button('order-feedback')).toHaveCount(0);
 const messages=await page.evaluateHandle(()=>{const sent:string[]=[];Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){const m=args[0];if(m.type==='commands'||m.type==='resume')for(const c of m.commands??[])sent.push(c.type);return Reflect.apply(send,worker,args);}});return sent;});
 for(const [id,message] of [['btn_idle_mil','No idle troops · train military units first'],['btn_attack_move','Select units first, then tap Advance'],['btn_alert_jump','No combat alert yet']] as const){
  await tap(id);await expect(button('order-feedback')).toHaveText(message);expect(await page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual([]);expect(await page.evaluate(()=>window.__LONG_MARCH__!.attackMoveArmed)).toBe(false);expect(await messages.jsonValue()).toEqual([]);await page.screenshot({path:info.outputPath(id+'.png')});
 }
 await expect(button('filter-all')).toHaveAttribute('aria-pressed','true');await tap('filter-military');await expect(button('filter-military')).toHaveAttribute('aria-pressed','true');await expect(button('filter-all')).toHaveAttribute('aria-pressed','false');await tap('filter-all');
 await expect(button('multi-select-idle')).toHaveAttribute('aria-pressed','false');await tap('multi-select-idle');await expect(button('multi-select-idle')).toHaveAttribute('aria-pressed','true');await tap('btn_idle_civ');await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds.length)).toBe(6);await tap('cancel-deselect');await tap('multi-select-idle');
 await tap('hud-pop');await tap('village-dispatch');await expect(button('idle-civ-count')).toHaveText('0');await tap('btn_idle_civ');await expect(button('order-feedback')).toHaveText('No idle workers · tap population to find working civilians');await page.screenshot({path:info.outputPath('workers.png')});
 expect(await messages.jsonValue()).toEqual(Array(6).fill('gather'));
 await tap('hud-age');await tap('train-civilian');await expect.poll(()=>messages.jsonValue()).toEqual([...Array(6).fill('gather'),'train']);
 await expect(button('order-feedback')).toHaveText('Civilian ready',{timeout:90000});await expect(button('idle-civ-count')).toHaveText('1');assertNoBrowserErrors(sink);
});
