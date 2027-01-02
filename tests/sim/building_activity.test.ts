import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {createDawnRuntime,restoreDawnGame,serializeSnapshot,stepDawnRuntime} from "../../src/sim/simWorker";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {computeSimStateHash64,createSimWorld,enqueueCommand,serializeSimWorld} from "../../src/sim/worldState";
import {BuildingActivity,visibleBuildingActivity} from "../../src/sim/world/buildingActivity";
import {attachCombatPathing,spawnCatalogUnit,spawnCatalogBuilding} from "../../src/sim/pathing";
import {fxFromJsonNumber as fx,SCALE} from "../../src/sim/math/fixed";
import {stepMatch} from "../../src/sim/step";
import {completeBuilding,placeBuildingFoundation} from "../../src/sim/world/placement";
import {wrapEconomySession} from "../../src/sim/world/session";
import {QueueKindCode,queueOffset} from "../../src/sim/world/matchState";
import {decodeRenderSnapshot} from "../../src/render/snapshot";
import {applyFogToSnapshot} from "../../src/render/visibleSnapshot";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
function fixture(){
 const lobby=defaultSkirmishLobbyConfig(registry,37);
 Object.assign(lobby,{mapTypeId:"river_valley",mapSizeId:"tiny",startAge:1,endAge:18,gameplayRulesVersion:2,homeOrdersVersion:1});
 const rt=createDawnRuntime(registry,37,2,{lobby}),{world}=rt;
 const home=(owner:number)=>Array.from({length:world.buildings.count},(_,i)=>i).find(i=>world.buildings.alive[i]&&world.buildings.owner[i]===owner&&registry.buildings[world.buildings.typeIndex[i]!]?.id==="home_base")!;
 return {rt,world,home:home(0),enemy:home(1),lobby};
}
function rows(packet:Int32Array){const m=new Map<number,[number,number]>();for(let i=0;i<packet.length;i+=3)m.set(packet[i]!,[packet[i+1]!,packet[i+2]!]);return m;}
describe("observer-safe building activity sideband",()=>{
 it("exposes only the actual native gate opening along ordinary friendly travel without changing state",()=>{
   const {rt,world}=fixture(),grid=rt.session.grid,m=world.match;
   // Find a genuinely walkable quiet patch of this generated map. Starting
   // scenario entities are fixtures; the movement and gate state are native.
   let x=0,y=0;
   outer:for(let yy=8;yy<grid.height-8;yy++)for(let xx=8;xx<grid.width-8;xx++){
    if(!Array.from({length:9},(_,i)=>yy+i-4).every(ty=>[xx,xx+1,xx+2].every(tx=>grid.isWalkable(tx,ty,0))))continue;
    if(Array.from({length:world.entities.count},(_,i)=>i).some(i=>world.entities.alive[i]&&Math.abs(world.entities.posX[i]!/SCALE-xx)<8&&Math.abs(world.entities.posY[i]!/SCALE-yy)<8))continue;
    x=xx;y=yy;break outer;
   }
   expect(x).toBeGreaterThan(0);
   const slot=spawnCatalogBuilding(rt.session,{owner:0,contentId:"wall_gate",tileX:x,tileY:y});
   completeBuilding(rt.economy,slot);
   const actor=spawnCatalogUnit(rt.session,{owner:0,contentId:"clubman",x:fx(x+1.5),y:fx(y-3.5)});
   const gate=()=>grid.gates.find(g=>g.slot===slot)!;
   expect(gate().open).toBe(false);
   expect(enqueueCommand(world,{type:"move",tick:world.tick,playerId:0,entityIds:[actor],x:fx(x+1.5),y:fx(y+3.5)}).ok).toBe(true);
   const full=new Uint8Array(m.mapWidth*m.mapHeight).fill(2),hidden=new Uint8Array(full.length);
   const observed:boolean[]=[];let wasOpen=false;
   for(let i=0;i<150;i++){
    stepDawnRuntime(rt,"none");
    const opened=gate().open;
    const before=computeSimStateHash64(world);
    const packet=rows(serializeSnapshot(rt).buildingActivity).get(slot);
    expect(!!(packet?.[0]&&packet[0]&BuildingActivity.GateOpen)).toBe(opened);
    expect(rows(visibleBuildingActivity(world,1,hidden,-1,0,grid.gates)).has(slot)).toBe(false);
    expect(!!(rows(visibleBuildingActivity(world,1,full,-1,0,grid.gates)).get(slot)?.[0])).toBe(opened);
    expect(computeSimStateHash64(world)).toBe(before);
    if(!observed.length||observed.at(-1)!==opened)observed.push(opened);
    if(opened)wasOpen=true;
    if(wasOpen&&!opened&&world.entities.posY[actor]!>fx(y+2))break;
   }
   expect(observed).toEqual([false,true,false]);
   expect(world.entities.posY[actor]!).toBeGreaterThan(fx(y+2));
   expect(rows(visibleBuildingActivity(world,0,full,-1,0,[])).has(slot)).toBe(false);
   const hostile=spawnCatalogUnit(rt.session,{owner:1,contentId:"clubman",x:fx(x+1.5),y:fx(y-.5)});
   expect(hostile).toBeGreaterThanOrEqual(0);
   for(let i=0;i<5;i++){stepDawnRuntime(rt,"none");expect(gate().open).toBe(false);expect(rows(serializeSnapshot(rt).buildingActivity).has(slot)).toBe(false);}
   // Stale record with wrong owner/tile never gives a visible opening.
   expect(rows(visibleBuildingActivity(world,0,full,-1,0,[{...gate(),owner:1,open:true}])).has(slot)).toBe(false);
   expect(rows(visibleBuildingActivity(world,0,full,-1,0,[{...gate(),tiles:[0],open:true}])).has(slot)).toBe(false);
   console.log("NATIVE_GATE_OPEN_CLOSE",{slot,sequence:observed,hostileClosed:!gate().open,hash:String(computeSimStateHash64(world))});
 });

 it("a genuinely paid training queue displays work, then real native unload displays exactly the credited resource",()=>{
  const {rt,world,home,lobby}=fixture();
  const cmd=(c:Parameters<typeof enqueueCommand>[1])=>{expect(enqueueCommand(world,c).ok).toBe(true);stepDawnRuntime(rt,"none");};
  stepDawnRuntime(rt,"none");
  cmd({type:"autoGather",buildingSlot:home,enabled:true,playerId:0,tick:world.tick});
  const before=world.entities.count;
  cmd({type:"train",buildingSlot:home,unitId:"civilian",playerId:0,tick:world.tick});
  expect(rows(serializeSnapshot(rt).buildingActivity).get(home)?.[0]!&BuildingActivity.Training).toBe(BuildingActivity.Training);
  for(let i=0;i<2000&&world.entities.count===before;i++)stepDawnRuntime(rt,"none");
  expect(world.entities.count).toBe(before+1);
  expect((rows(serializeSnapshot(rt).buildingActivity).get(home)?.[0]??0)&BuildingActivity.Training).toBe(0);
  let deposit:{slot:number;resource:number;amount:number}|undefined;
  rt.economy.onDeposit=(p,r,amount,slot)=>{if(p===0&&amount>0&&slot!==undefined)deposit={slot,resource:r,amount};};
  for(let i=0;i<950&&!deposit;i++)stepDawnRuntime(rt,"none");
  expect(deposit).toBeDefined();
  const hash=computeSimStateHash64(world),bytes=serializeSimWorld(world);
  const event=rows(serializeSnapshot(rt).buildingActivity).get(deposit!.slot)!;
  expect(event[0]&BuildingActivity.Deposit).toBe(BuildingActivity.Deposit);
  expect(event[1]&(1<<deposit!.resource)).toBe(1<<deposit!.resource);
  expect(computeSimStateHash64(world)).toBe(hash);
  expect(serializeSimWorld(world)).toEqual(bytes);
  const restored=createDawnRuntime(registry,37,2,{lobby});
  restoreDawnGame(restored,bytes);
  expect(computeSimStateHash64(restored.world)).toBe(hash);
  expect((rows(serializeSnapshot(restored).buildingActivity).get(deposit!.slot)?.[0]??0)&BuildingActivity.Deposit).toBe(0);
 });
 it("a real farm food gain, not a reserved or walking gather order, marks its own farm",()=>{
  const world=createSimWorld({registry,seed:1,playerCount:2});
  const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
  const session=attachCombatPathing(world,registry,{width:40,height:40,docs}),economy=wrapEconomySession(world,registry);
  world.players.age.fill(1);world.players.stock.fill(5000);world.players.popCap.fill(200);
  const place=(id:string,x:number,y:number)=>{
    const p=placeBuildingFoundation(economy,0,id,x,y);expect(p.ok).toBe(true);
    completeBuilding(economy,p.slot!);return p.slot!;
  };
  place("home_base",4,4);const granary=place("granary_silo",11,10);
  const farm=place("farm_plot",13,10);
  const site=Array.from({length:world.resourceSites.count},(_,i)=>i).find(i=>world.match.siteOwnerFarm[i]===farm)!;
  expect(site).toBeDefined();
  const worker=spawnCatalogUnit(session,{contentId:"civilian",owner:0,x:fx(5.5),y:fx(10.5)});
  const fog=new Uint8Array(1600).fill(2);
  expect(enqueueCommand(world,{type:"research",playerId:0,buildingSlot:granary,techId:"tech_a1_eco",tick:world.tick}).ok).toBe(true);
  expect(enqueueCommand(world,{type:"gather",playerId:0,siteId:site,entityIds:[worker],tick:world.tick}).ok).toBe(true);
  for(let i=0;i<500;i++){
    stepMatch(economy,{aiMode:"none"});
    const view=rows(visibleBuildingActivity(world,0,fog));
    const signal=view.get(farm)?.[0]??0;
    if(i===0)expect((view.get(granary)?.[0]??0)&BuildingActivity.Research).toBe(BuildingActivity.Research);
    if(world.match.carryAmount[worker]!>0){
      expect(signal&BuildingActivity.FarmWork).toBe(BuildingActivity.FarmWork);
      expect(rows(visibleBuildingActivity(world,1,fog)).has(farm)).toBe(false);
      for(let j=0;j<800&&!economy.researched[0]?.has("tech_a1_eco");j++)stepMatch(economy,{aiMode:"none"});
      expect(economy.researched[0]?.has("tech_a1_eco")).toBe(true);
      expect((rows(visibleBuildingActivity(world,0,fog)).get(granary)?.[0]??0)&BuildingActivity.Research).toBe(0);
      return;
    }
    expect(signal&BuildingActivity.FarmWork).toBe(0);
  }
  throw new Error("Native farm worker never harvested");
 });
 it("private queue state never crosses the opposing owner's packet even while visible",()=>{
  const {world,home,enemy}=fixture(),m=world.match,b=world.buildings;
  const fog=new Uint8Array(m.mapWidth*m.mapHeight).fill(2);
  for(const slot of [home,enemy]){
   b.queueCount[slot]=1;m.queueKind[queueOffset(slot,0)]=QueueKindCode.Unit;m.queueRemainingFx[queueOffset(slot,0)]=100;
  }
  expect(rows(visibleBuildingActivity(world,0,fog)).get(home)?.[0]).toBe(BuildingActivity.Training);
  expect(rows(visibleBuildingActivity(world,0,fog)).has(enemy)).toBe(false);
  expect(rows(visibleBuildingActivity(world,1,fog)).get(enemy)?.[0]).toBe(BuildingActivity.Training);
  expect(rows(visibleBuildingActivity(world,1,fog)).has(home)).toBe(false);
  m.queueRemainingFx[queueOffset(home,0)]=0;
  expect(rows(visibleBuildingActivity(world,0,fog)).has(home)).toBe(false);
  m.queueKind[queueOffset(home,0)]=QueueKindCode.Tech;m.queueRemainingFx[queueOffset(home,0)]=100;
  expect(rows(visibleBuildingActivity(world,0,fog)).get(home)?.[0]).toBe(BuildingActivity.Research);
  m.queueKind[queueOffset(home,0)]=QueueKindCode.Age;
  expect(rows(visibleBuildingActivity(world,0,fog)).get(home)?.[0]).toBe(BuildingActivity.AgeUp);
 });
 it("filter rejects foreign private bits, missing rows, fogged public cues and malformed tails",()=>{
  const {rt,world,home,enemy}=fixture(),m=world.match;
  const snapshot=decodeRenderSnapshot(serializeSnapshot(rt).snapshot);
  snapshot.buildingActivity=Int32Array.from([home,9,2,enemy,63,63,4000,63,63,1]);
  const fog=new Uint8Array(m.mapWidth*m.mapHeight).fill(2);
  const visible=applyFogToSnapshot(snapshot,fog,m.mapWidth,0);
  expect(rows(visible.buildingActivity!).get(home)).toEqual([9,2]);
  expect(rows(visible.buildingActivity!).get(enemy)).toEqual([BuildingActivity.GateOpen,0]);
  expect(rows(visible.buildingActivity!).has(4000)).toBe(false);
  fog.fill(0);
  expect(rows(applyFogToSnapshot(snapshot,fog,m.mapWidth,0).buildingActivity!).has(enemy)).toBe(false);
 });
});
