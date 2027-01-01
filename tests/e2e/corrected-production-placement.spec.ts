import {readFileSync} from "node:fs";
import {expect,test} from "@playwright/test";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,saveHistory} from "../../src/sim/simWorker";
import {completeBuilding,placeBuildingFoundation,validateBuildingPlacement} from "../../src/sim/world/placement";
import {placementRisk} from "../../src/sim/world/placementRisk";
import {parseFootprint} from "../../src/sim/world/dataAccess";
import {enqueueTrain} from "../../src/sim/systems/production";
import {syncSessionQueuesToMatch} from "../../src/sim/world/session";
import {serializeSimWorld,setPlayerStock} from "../../src/sim/worldState";
import {SCALE} from "../../src/sim/math/fixed";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);

function fixture(){
  const lobby=defaultSkirmishLobbyConfig(registry,13579);
  lobby.mapTypeId="great_plains";lobby.mapSizeId="tiny";lobby.gameModeId="deathmatch";lobby.startAge=7;lobby.endAge=18;lobby.gameplayRulesVersion=2;
  const rt=createDawnRuntime(registry,lobby.seed,2,{lobby}),type="cartwright_pit",wall="palisade_wall";
  const {w,h}=parseFootprint(registry.buildingsById.get(type)!.footprint);
  const ring=(x:number,y:number,width=w,height=h)=>Array.from({length:(width+2)*(height+2)},(_,i)=>({x:x-1+i%(width+2),y:y-1+Math.floor(i/(width+2))}))
    .filter(p=>p.x===x-1||p.x===x+width||p.y===y-1||p.y===y+height);
  let pad:{x:number;y:number}|undefined;
  const hx=rt.homeTileX+2,hy=rt.homeTileY+2;
  for(let r=5;r<=20&&!pad;r++)for(let d=-r;d<=r&&!pad;d++)
    for(const [x,y] of [[hx+d,hy-r],[hx+d,hy+r],[hx-r,hy+d],[hx+r,hy+d]]){
      if(validateBuildingPlacement(rt.economy,0,type,x!,y!).ok&&ring(x!,y!).every(p=>validateBuildingPlacement(rt.economy,0,wall,p.x,p.y).ok)){pad={x:x!,y:y!};break;}
    }
  expect(pad).toBeTruthy();
  const {x,y}=pad!;
  const put=(id:string,a:number,b:number)=>{
    const p=placeBuildingFoundation(rt.economy,0,id,a,b);expect(p.ok).toBe(true);completeBuilding(rt.economy,p.slot!);return p.slot!;
  };
  const producer=put(type,x,y),gap={x,y:y-1};
  const walls=new Map<string,number>();
  for(const p of ring(x,y))if(p.x!==gap.x||p.y!==gap.y)walls.set(p.x+","+p.y,put(wall,p.x,p.y));
  const neighbors=[walls.get((gap.x-1)+","+gap.y)!,walls.get((gap.x+1)+","+gap.y)!];
  const worker=Array.from({length:rt.world.entities.count},(_,i)=>i).find(i=>rt.world.entities.alive[i]&&rt.world.entities.owner[i]===0&&registry.units[rt.world.entities.typeIndex[i]!]!.upgrade_line==="civilian")!;
  const risk=(buildingId:string,a:number,b:number)=>placementRisk(rt.economy,[{type:"build",playerId:0,tick:rt.world.tick,entityIds:[worker],buildingId,x:a*SCALE,y:b*SCALE}]);
  expect(risk(wall,gap.x,gap.y)).toMatchObject({workers:0,producers:1});
  // Real legal terrain and foundations, not fabricated occupancy bytes.
  const house=parseFootprint(registry.buildingsById.get("dwelling")!.footprint);
  let sealed:{x:number;y:number}|undefined;
  for(let r=9;r<=24&&!sealed;r++)for(let d=-r;d<=r&&!sealed;d++)
    for(const [a,b] of [[hx+d,hy-r],[hx+d,hy+r],[hx-r,hy+d],[hx+r,hy+d]]){
      if(validateBuildingPlacement(rt.economy,0,"dwelling",a!,b!).ok&&ring(a!,b!,house.w,house.h).every(p=>validateBuildingPlacement(rt.economy,0,wall,p.x,p.y).ok)){sealed={x:a!,y:b!};break;}
    }
  expect(sealed).toBeTruthy();const sx=sealed!.x,sy=sealed!.y;
  const sealedWalls=new Map<string,number>();
  for(const p of ring(sx,sy,house.w,house.h))sealedWalls.set(p.x+","+p.y,put(wall,p.x,p.y));
  // Orthographic screen projection of the intended top-left cell center
  // is world north + west − northwest. All reference walls are real.
  const sealedRefs=[sealedWalls.get(sx+","+(sy-1))!,sealedWalls.get((sx-1)+","+sy)!,sealedWalls.get((sx-1)+","+(sy-1))!];
  expect(validateBuildingPlacement(rt.economy,0,"dwelling",sx,sy).ok).toBe(true);
  expect(risk("dwelling",sx,sy)).toEqual({workers:0,resources:[],unreachableFoundations:1});
  let reachable:{x:number;y:number}|undefined;
  for(let r=4;r<=12&&!reachable;r++)for(let d=-r;d<=r&&!reachable;d++)
    for(const [a,b] of [[hx+d,hy-r],[hx+d,hy+r],[hx-r,hy+d],[hx+r,hy+d]]){
      if(validateBuildingPlacement(rt.economy,0,"dwelling",a!,b!).ok&&risk("dwelling",a!,b!)===undefined){reachable={x:a!,y:b!};break;}
    }
  expect(reachable).toBeTruthy();
  for(let i=0;i<6;i++)setPlayerStock(rt.world,0,i,50000);
  expect(enqueueTrain(rt.economy,0,producer,"field_cannon").ok).toBe(true);
  syncSessionQueuesToMatch(rt.economy);
  return {producer,neighbors,gap,sealed:sealed!,sealedRefs,reachable:reachable!,save:{version:1,run:"corrected-production-placement",savedAt:1,lobby,tick:rt.world.tick,age:7,
    camera:{x:x+w/2,z:y+h/2,yaw:45,zoom:22},deposits:[],binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),history:saveHistory(rt)}};
}

test("corrected later queue refund and producer-exit warning survive native saved-match entry",async({page},info)=>{
  test.setTimeout(240000);const errors=attachConsoleGuards(page);const {producer,neighbors,gap,sealed,sealedRefs,reachable,save}=fixture();
  await page.goto("./");await page.evaluate(async data=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open("long-march-games",1);req.onupgradeneeded=()=>req.result.createObjectStore("matches");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    await new Promise<void>((resolve,reject)=>{const tx=db.transaction("matches","readwrite");tx.objectStore("matches").put({...data,binary:Uint8Array.from(data.binary).buffer},"manual");tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});db.close();
  },save);
  await page.reload();await page.getByTestId("menu-continue").click();await expect(page.locator("html")).toHaveAttribute("data-boot-ready","true",{timeout:45000});
  const read=()=>page.evaluate(()=>window.__LONG_MARCH__!.inspect!());
  const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
  const tap=async(id:string)=>{const b=page.getByTestId(id);if(touch)await b.tap();else await b.click();};
  const at=async(x:number,y:number)=>{if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);};
  const before=await read(),pit=before.buildings.find(b=>b.slot===producer)!;
  expect(before.report!.workshops[producer]!.queue.map(q=>q.id)).toEqual(["field_cannon"]);
  await at(pit.x,pit.y);await expect(page.getByTestId("queue-cancel")).toHaveAttribute("aria-label","Cancel Field Bombard");
  await tap("queue-cancel");
  await expect.poll(async()=>(await read()).report!.workshops[producer]!.queue.length).toBe(0);
  await expect.poll(async()=>Object.values((await read()).stocks)).toEqual([50000,50000,50000,50000,50000,50000]);
  console.log("corrected actual later refund stock",JSON.stringify((await read()).stocks));
  await tap("btn_idle_civ");await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds.length)).toBe(1);
  const map=await page.getByTestId("minimap").boundingBox();expect(map).toBeTruthy();
  await at(map!.x+map!.width*(gap.x+.5)/before.width,map!.y+map!.height*(gap.y+.5)/before.height);
  await expect.poll(async()=>Math.abs((await read()).camera.x-(gap.x+.5))).toBeLessThan(2);
  const n=await read(),a=n.buildings.find(b=>b.slot===neighbors[0])!,b=n.buildings.find(b=>b.slot===neighbors[1])!;
  const point={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  const initial=n.buildings.filter(b=>b.owner===0).length;
  await tap("build-palisade_wall");await at(point.x,point.y);
  const advisory=page.getByTestId("placement-risk");await expect(advisory).toContainText("block the last exit for new units at 1 production building");
  await expect(advisory).not.toContainText("working civilian");
  await page.screenshot({path:info.outputPath("producer-exit-advisory.png")});
  await tap("placement-risk-cancel");await expect(advisory).toHaveCount(0);
  expect((await read()).buildings.filter(b=>b.owner===0)).toHaveLength(initial);
  // A deliberately accepted second placement reaches the ordinary native
  // foundation path; dismissal alone must never create a wall.
  if(!(await page.getByTestId("build-palisade_wall").isVisible()))await tap("btn_idle_civ");
  await tap("build-palisade_wall");await at(point.x,point.y);
  await expect(advisory).toContainText("block the last exit");
  await tap("placement-risk-accept");await expect(advisory).toHaveCount(0);
  await expect.poll(async()=>(await read()).buildings.filter(b=>b.owner===0).length).toBe(initial+1);
  console.log("actual producer advisory cancel then accept",JSON.stringify({initial,after:(await read()).buildings.filter(b=>b.owner===0).length}));
  await tap("btn_idle_civ");await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds.length)).toBe(1);
  await at(map!.x+map!.width*(sealed.x+.5)/before.width,map!.y+map!.height*(sealed.y+.5)/before.height);
  await expect.poll(async()=>Math.abs((await read()).camera.x-(sealed.x+.5))).toBeLessThan(2);
  const closed=await read(),refs=sealedRefs.map(slot=>closed.buildings.find(b=>b.slot===slot)!);
  const center={x:refs[0]!.x+refs[1]!.x-refs[2]!.x,y:refs[0]!.y+refs[1]!.y-refs[2]!.y};
  const ownedBefore=closed.buildings.filter(b=>b.owner===0).length;
  await tap("build-dwelling");await at(center.x,center.y);
  await expect(advisory).toContainText("No selected civilian can reach 1 proposed foundation from their current positions");
  await expect(advisory).not.toContainText("block the last exit");
  await page.screenshot({path:info.outputPath("sealed-foundation-advisory.png")});
  await tap("placement-risk-cancel");await expect(advisory).toHaveCount(0);expect((await read()).buildings.filter(b=>b.owner===0).length).toBe(ownedBefore);
  await tap("build-dwelling");await at(center.x,center.y);
  await expect(advisory).toContainText("No selected civilian can reach 1 proposed foundation");
  await tap("placement-risk-accept");await expect(advisory).toHaveCount(0);
  await expect.poll(async()=>(await read()).buildings.filter(b=>b.owner===0).length).toBe(ownedBefore+1);
  console.log("actual remote legal foundation advisory with native reachable comparison",JSON.stringify({sealed,reachable,ownedBefore,after:(await read()).buildings.filter(b=>b.owner===0).length}));
  assertNoBrowserErrors(errors);
});
