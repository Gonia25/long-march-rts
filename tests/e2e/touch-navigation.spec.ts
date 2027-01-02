import {expect,test} from '@playwright/test';
import {attachConsoleGuards,assertNoBrowserErrors} from './helpers';

test.use({viewport:{width:1024,height:740},hasTouch:true,isMobile:true});
test('native touch terrain pan, minimap drag and pinch preserve selection and never issue accidental orders',async({page,browserName},info)=>{
  test.setTimeout(150000);
  test.skip(browserName!=='chromium','Native multi-contact test uses Chromium Input domain; WebKit tap and selection regressions are separate');
  const errors=attachConsoleGuards(page);await page.goto('./');await page.getByTestId('menu-hearth').tap();await expect(page.locator('html')).toHaveAttribute('data-boot-ready','true',{timeout:45000});
  const button=(id:string)=>page.getByTestId(id);const read=()=>page.evaluate(()=>window.__LONG_MARCH__!.inspect!());
  await button('btn_idle_civ').tap();await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds.length)).toBe(1);
  const ids=await page.evaluate(()=>window.__LONG_MARCH__!.selectedIds);
  const messages=await page.evaluateHandle(()=>{const sent:{type:string;ids:number[]}[]=[];Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){const m=args[0];if(m.type==='commands'||m.type==='resume')for(const c of m.commands??[])sent.push({type:c.type,ids:c.entityIds??[]});return Reflect.apply(send,worker,args);}});return sent;});
  const events=await button('game-canvas').evaluateHandle(canvas=>{
    const events:{type:string;trusted:boolean;pointerType:string;time:number;camera?:{x:number;y:number;zoom:number}}[]=[];
    for(const type of ['pointerdown','pointermove','pointerup'])canvas.addEventListener(type,event=>{
      const e=event as PointerEvent,camera=type==='pointerup'?window.__LONG_MARCH__!.inspect!().camera:undefined;
      events.push({type:e.type,trusted:e.isTrusted,pointerType:e.pointerType,time:e.timeStamp,...(camera?{camera}:{})});
    });
    return events;
  });
  const native=await page.context().newCDPSession(page);
  const gesture=async(points:{x:number;y:number;id?:number}[][],fast=false)=>{
    const start=Date.now()/1000;
    const stamp=(index:number)=>fast?{timestamp:start+index*.025}:{};
    const first=points[0]!;await native.send('Input.dispatchTouchEvent',{type:'touchStart',...stamp(0),touchPoints:first.map((p,i)=>({...p,id:p.id??i}))});
    for(const [index,frame] of points.slice(1).entries())await native.send('Input.dispatchTouchEvent',{type:'touchMove',...stamp(index+1),touchPoints:frame.map((p,i)=>({...p,id:p.id??i}))});
    await native.send('Input.dispatchTouchEvent',{type:'touchEnd',...stamp(points.length),touchPoints:[]});
  };
  try{
    const map=await button('minimap').boundingBox();expect(map).toBeTruthy();
    await page.touchscreen.tap(map!.x+map!.width*.55,map!.y+map!.height*.55);
    const world=await read();await expect.poll(async()=>Math.abs((await read()).camera.x-world.width*.55)).toBeLessThan(2);
    const before=(await read()).camera;
    const emptyPoint=()=>page.evaluate(()=>{
      const api=window.__LONG_MARCH__!,w=innerWidth,h=innerHeight;
      const actors=[...api.friendlyScreens,...api.inspect!().buildings,...api.inspect!().sites];
      return [.38,.47,.56].flatMap(y=>[.32,.42,.52].map(x=>({x:w*x,y:h*y})))
        .find(p=>[p,{x:p.x+110,y:p.y+55}].every(q=>document.elementFromPoint(q.x,q.y)?.getAttribute('data-testid')==='game-canvas')&&actors.every(a=>Math.hypot(a.x-p.x,a.y-p.y)>42));
    });const point=await emptyPoint();expect(point).toBeTruthy();
    await gesture([[point!],[{x:point!.x+45,y:point!.y+20}],[{x:point!.x+110,y:point!.y+55}]],true);
    await expect.poll(async()=>{const c=(await read()).camera;return Math.hypot(c.x-before.x,c.y-before.y);}).toBeGreaterThan(1);
    expect(await page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual(ids);expect(await messages.jsonValue()).toEqual([]);
    const pressedRelease=(await events.jsonValue()).filter(e=>e.type==='pointerup').at(-1)!;
    expect(pressedRelease.camera).toBeTruthy();
    // Inertia is a deliberately bounded brief presentation tail. On a
    // software renderer with a stale frame, it is intentionally skipped.
    await page.waitForTimeout(240);
    const settled=(await read()).camera,coastDistance=Math.hypot(settled.x-pressedRelease.camera!.x,settled.y-pressedRelease.camera!.y);
    expect(coastDistance).toBeLessThan(108*settled.zoom/1024+.3);
    console.log('native touch flick evidence',JSON.stringify({coastDistance,release:pressedRelease,events:(await events.jsonValue()).map(e=>({type:e.type,time:e.time,trusted:e.trusted}))}));
    // A real short touch on empty terrain still issues the selected order.
    const tapPoint=await emptyPoint();expect(tapPoint).toBeTruthy();await page.touchscreen.tap(tapPoint!.x,tapPoint!.y);
    await expect.poll(()=>messages.jsonValue()).toEqual([{type:'move',ids}]);
    await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.lastCommandType)).toBe('move');
    // Minimap movement is immediate camera navigation, never a world order.
    await gesture([[{x:map!.x+map!.width*.25,y:map!.y+map!.height*.28}],[{x:map!.x+map!.width*.46,y:map!.y+map!.height*.42}],[{x:map!.x+map!.width*.71,y:map!.y+map!.height*.65}]]);
    await expect.poll(async()=>Math.abs((await read()).camera.x-world.width*.71)).toBeLessThan(2);
    await expect.poll(async()=>Math.abs((await read()).camera.y-world.height*.65)).toBeLessThan(2);
    expect(await messages.jsonValue()).toEqual([{type:'move',ids}]);
    await button('hud-age').tap();await expect.poll(async()=>Math.hypot((await read()).buildings.find(b=>b.owner===0&&b.type==='home_base')!.x-512,(await read()).buildings.find(b=>b.owner===0&&b.type==='home_base')!.y-370)).toBeLessThan(80);
    // Home selects a building and opens its real production controls. The
    // previous move can carry our first worker beneath that dock at different
    // times on different renderers. Dismiss the dock via the public control,
    // then survey the stationary starting group in the current camera frame.
    await expect(button('cancel-deselect')).toBeVisible();
    await button('cancel-deselect').tap();
    await expect(button('cancel-deselect')).toBeHidden();
    await button('lasso-toggle').tap();await expect(button('lasso-toggle')).toHaveAttribute('aria-pressed','true');
    const group=await page.evaluate(movingIds=>{
      const all=window.__LONG_MARCH__!.friendlyScreens;
      const actors=all.filter(u=>!movingIds.includes(u.slot)&&u.x>285&&u.x<innerWidth-45&&u.y>95&&u.y<innerHeight-170);
      if(actors.length<2)return undefined;
      const x0=Math.min(...actors.map(u=>u.x))-30,x1=Math.max(...actors.map(u=>u.x))+30;
      const y0=Math.min(...actors.map(u=>u.y))-30,y1=Math.max(...actors.map(u=>u.y))+30;
      const points=[{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1},{x:x0,y:y0}];
      if(!points.every(p=>document.elementFromPoint(p.x,p.y)?.getAttribute('data-testid')==='game-canvas'))return undefined;
      return {points,stationaryIds:actors.map(u=>u.slot),ids:all.filter(u=>u.x>=x0&&u.x<=x1&&u.y>=y0&&u.y<=y1).map(u=>u.slot)};
    },ids);expect(group).toBeTruthy();
    await gesture(group!.points.map(p=>[p]));
    await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds.length)).toBeGreaterThan(1);
    const groupIds=await page.evaluate(()=>window.__LONG_MARCH__!.selectedIds);
    expect(groupIds).toEqual(expect.arrayContaining(group!.stationaryIds));
    expect(groupIds.every(id=>group!.ids.includes(id))).toBe(true);
    await button('lasso-toggle').tap();
    const home=()=>read().then(v=>v.buildings.find(b=>b.owner===0&&b.type==='home_base')!);
    const anchor=await home(),zoom=(await read()).camera.zoom;
    await gesture([[{x:anchor.x-65,y:anchor.y,id:0},{x:anchor.x+65,y:anchor.y,id:1}],[{x:anchor.x-90,y:anchor.y,id:0},{x:anchor.x+90,y:anchor.y,id:1}],[{x:anchor.x-115,y:anchor.y,id:0},{x:anchor.x+115,y:anchor.y,id:1}]]);
    await expect.poll(async()=>(await read()).camera.zoom).toBeLessThan(zoom*.8);
    const anchored=await home();expect(Math.hypot(anchored.x-anchor.x,anchored.y-anchor.y)).toBeLessThan(8);
    expect(await messages.jsonValue()).toEqual([{type:'move',ids}]);
    expect(await page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual(groupIds);
    const actual=await events.jsonValue();expect(actual.length).toBeGreaterThan(4);expect(actual.every(e=>e.trusted&&e.pointerType==='touch')).toBe(true);
    console.log('native touch navigation evidence',JSON.stringify({before,after:(await read()).camera,anchorError:Math.hypot(anchored.x-anchor.x,anchored.y-anchor.y),trustedEvents:actual.length,orders:await messages.jsonValue()}));await page.screenshot({path:info.outputPath('touch-pinch.png')});
  }finally{await native.detach();}
  assertNoBrowserErrors(errors);
});
