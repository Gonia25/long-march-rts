import { readFileSync } from "node:fs";
import { describe,expect,it } from "vitest";
import { DATA_FILE_NAMES,DataRegistry,type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromJsonNumber as fx } from "../../src/sim/math/fixed";
import { attachCombatPathing,spawnCatalogUnit } from "../../src/sim/pathing";
import { applyQueuedCommands } from "../../src/sim/systems/attackMove";
import { killBuilding,killUnit } from "../../src/sim/systems/casualties";
import { stepProduction } from "../../src/sim/systems/production";
import { stepMatch } from "../../src/sim/step";
import { completeBuilding,placeBuildingFoundation } from "../../src/sim/world/placement";
import { wrapEconomySession } from "../../src/sim/world/session";
import { createSimWorld,computeSimStateHash64,deserializeSimWorld,enqueueCommand,serializeSimWorld,spawnBuilding,spawnEntity } from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function game(){
  const world=createSimWorld({registry,seed:153,playerCount:2});
  const session=attachCombatPathing(world,registry,{width:64,height:64,docs});
  const economy=wrapEconomySession(world,registry);
  world.players.stock.fill(2000);world.players.popCap.fill(200);
  const unit=(id:string,x:number,y:number,owner=0)=>spawnCatalogUnit(session,{contentId:id,owner,x:fx(x),y:fx(y)});
  function place(id:string,x:number,y:number){
    const made=placeBuildingFoundation(economy,0,id,x,y);
    expect(made.ok).toBe(true);completeBuilding(economy,made.slot!);return made.slot!;
  }
  const ticks=(n:number)=>{for(let i=0;i<n;i++)stepMatch(economy,{aiMode:"none"});};
  return {world,session,economy,unit,place,ticks,e:world.entities,m:world.match,b:world.buildings};
}

describe("Delayed commands do not redirect to unrelated reused live slots",()=>{
  it("only moves surviving members of a queued group and allows the dead slot to recycle after execution",()=>{
    const {world,session,unit,ticks,e}=game();
    const doomed=unit("civilian",10.5,10.5),survivor=unit("civilian",15.5,15.5);
    enqueueCommand(world,{type:"move",playerId:0,entityIds:[doomed,survivor],tick:5,x:fx(25.5),y:fx(20.5)});
    killUnit(session,doomed);
    const recruit=unit("civilian",40.5,40.5);
    expect(recruit).not.toBe(doomed);
    const restored=game();
    deserializeSimWorld(serializeSimWorld(world),restored.world,registry);
    attachCombatPathing(restored.world,registry,{width:64,height:64,docs});
    ticks(9);
    restored.ticks(9);
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(world));
    expect(e.posX[survivor]).toBeGreaterThan(fx(15.5));
    expect(e.posX[recruit]).toBe(fx(40.5));
    expect(e.posY[recruit]).toBe(fx(40.5));
    expect(e.orderType[recruit]).toBe(0);
    expect(unit("civilian",42.5,40.5)).toBe(doomed);
  });

  it("does not retarget a future unit attack to a different enemy in a recycled index",()=>{
    const {world,session,unit,ticks,e,m}=game();
    const attacker=unit("clubman",10.5,10.5);
    const old=unit("civilian",35.5,35.5,1);
    enqueueCommand(world,{type:"attack",playerId:0,entityIds:[attacker],targetId:old,targetKind:"unit",tick:5});
    killUnit(session,old);
    const rival=unit("civilian",42.5,40.5,1);
    expect(rival).not.toBe(old);
    ticks(8);
    expect(e.orderTarget[attacker]).not.toBe(rival);
    expect(m.targetKind[attacker]).toBe(0);
    expect(unit("civilian",45.5,40.5,1)).toBe(old);
  });

  it("does not charge or queue training for an unrelated replacement War Camp",()=>{
    const {world,session,economy,place,ticks,b}=game();
    const old=place("war_camp",10,10);
    enqueueCommand(world,{type:"train",playerId:0,buildingSlot:old,unitId:"clubman",tick:5});
    killBuilding(session,old);
    const camp=place("war_camp",42,42);
    expect(camp).not.toBe(old);
    const stock=Array.from(world.players.stock);
    ticks(8);
    expect(Array.from(world.players.stock)).toEqual(stock);
    expect(b.queueCount[camp]).toBe(0);
    expect(economy.queues[camp]).toHaveLength(0);
    expect(place("war_camp",48,42)).toBe(old);
  });

  it("leaves a full building pool unchanged until the sole held dead building ID is released",()=>{
    const {world,session,economy,place,b}=game();
    const old=place("war_camp",10,10);
    const wall=registry.buildings.findIndex(d=>d.id==="palisade_wall");
    while(b.count<b.capacity)expect(spawnBuilding(world,{owner:1,typeIndex:wall,tileX:1,tileY:1,hp:100})).toBeGreaterThanOrEqual(0);
    enqueueCommand(world,{type:"train",playerId:0,buildingSlot:old,unitId:"clubman",tick:5});
    killBuilding(session,old);
    const stock=Array.from(world.players.stock);
    expect(placeBuildingFoundation(economy,0,"war_camp",42,42)).toEqual({ok:false,reason:"world full"});
    expect(Array.from(world.players.stock)).toEqual(stock);
    world.tick=6;
    stepProduction(economy);
    expect(placeBuildingFoundation(economy,0,"war_camp",42,42).slot).toBe(old);
  });

  it("does not allocate the only held dead unit ID at full unit capacity",()=>{
    const {world,session,unit,e}=game();
    const old=unit("civilian",10.5,10.5);
    const typeIndex=registry.units.findIndex(u=>u.id==="civilian");
    const recruit={owner:0,typeIndex,kind:0,x:fx(40.5),y:fx(40.5),facing:0,hp:30};
    while(e.count<e.capacity)expect(spawnEntity(world,recruit)).toBeGreaterThanOrEqual(0);
    enqueueCommand(world,{type:"move",playerId:0,entityIds:[old],tick:5,x:fx(24),y:fx(24)});
    killUnit(session,old);
    expect(spawnEntity(world,recruit)).toBe(-1);
    world.tick=6;
    applyQueuedCommands(world);
    expect(spawnEntity(world,recruit)).toBe(old);
  });
});
