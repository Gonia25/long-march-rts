import { readFileSync } from "node:fs";
import { describe,expect,it } from "vitest";
import { DATA_FILE_NAMES,DataRegistry,type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromJsonNumber as fx } from "../../src/sim/math/fixed";
import { attachCombatPathing } from "../../src/sim/pathing";
import { enqueueTrain,stepProduction } from "../../src/sim/systems/production";
import { stepMatch } from "../../src/sim/step";
import { completeBuilding,placeBuildingFoundation } from "../../src/sim/world/placement";
import { OrderKind,syncSessionQueuesToMatch,wrapEconomySession } from "../../src/sim/world/session";
import { Terrain } from "../../src/sim/world/tileMap";
import { restoreProduction } from "../../src/sim/world/playerLedger";
import { perimeterPoint } from "../../src/sim/pathing/perimeter";
import { createSimWorld,computeSimStateHash64,deserializeSimWorld,enqueueCommand,serializeSimWorld } from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function game(){
  const world=createSimWorld({registry,seed:714,playerCount:2});
  attachCombatPathing(world,registry,{width:40,height:40,docs});
  const economy=wrapEconomySession(world,registry);
  world.players.age.fill(18);world.players.stock.fill(5000);world.players.popCap.fill(200);
  function place(id:string,x:number,y:number){
    const made=placeBuildingFoundation(economy,0,id,x,y);
    expect(made.ok).toBe(true);completeBuilding(economy,made.slot!);return made.slot!;
  }
  function seal(x:number,y:number,w:number,h:number,kind:"wall"|"water"){
    for(let i=x-1;i<=x+w;i++)for(let j=y-1;j<=y+h;j++){
      if(i>=x&&i<x+w&&j>=y&&j<y+h)continue;
      if(kind==="wall")place("palisade_wall",i,j);
      else world.match.tiles[j*40+i]=Terrain.Water;
    }
  }
  return {world,economy,place,seal,e:world.entities,b:world.buildings};
}

describe("Air production uses its own travel domain",()=>{
  it.each(["wall","water"] as const)("releases a ready aircraft despite a completely sealed ground perimeter (%s)",kind=>{
    const {world,economy,place,seal,e,b}=game();
    const airfield=place("airfield",10,10);
    seal(10,10,4,4,kind);
    enqueueCommand(world,{type:"rally",playerId:0,buildingSlot:airfield,tick:world.tick,x:fx(23.5),y:fx(12)});
    expect(enqueueTrain(economy,0,airfield,"biplane_fighter").ok).toBe(true);
    economy.queues[airfield]![0]!.remainingFx=1;
    const stock=Array.from(world.players.stock);
    syncSessionQueuesToMatch(economy);
    const restored=game();
    deserializeSimWorld(serializeSimWorld(world),restored.world,registry);
    attachCombatPathing(restored.world,registry,{width:40,height:40,docs});
    restoreProduction(restored.economy);
    stepProduction(economy);
    stepProduction(restored.economy);
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(world));
    expect(Array.from(world.players.stock)).toEqual(stock);
    expect(e.count).toBe(1);
    expect(b.queueCount[airfield]).toBe(0);
    expect(registry.units[e.typeIndex[0]!]!.id).toBe("biplane_fighter");
    expect(e.posX[0]).toBe(fx(12));expect(e.posY[0]).toBe(fx(12));
    expect(e.orderType[0]).toBe(OrderKind.Move);
    for(let i=0;i<80;i++){
      stepMatch(economy,{aiMode:"none"});stepMatch(restored.economy,{aiMode:"none"});
    }
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(world));
    expect(e.posX[0]).toBe(fx(23.5));
    expect(e.posY[0]).toBe(fx(12));
    expect(e.orderType[0]).toBe(OrderKind.None);
  });

  it("preserves the original ordinary perimeter takeoff when it exists",()=>{
    const {world,economy,place,e}=game();
    const airfield=place("airfield",10,10);
    const expected=perimeterPoint(world,{x:10,y:10,w:4,h:4},fx(10),fx(14),true);
    expect(expected).toBeDefined();
    expect(enqueueTrain(economy,0,airfield,"biplane_fighter").ok).toBe(true);
    economy.queues[airfield]![0]!.remainingFx=1;
    stepProduction(economy);
    expect([e.posX[0],e.posY[0]]).toEqual([expected!.x,expected!.y]);
  });

  it("still prevents a ground recruit leaving a fully enclosed ground producer",()=>{
    const {economy,place,seal,e,b}=game();
    const camp=place("war_camp",10,10);
    seal(10,10,3,3,"wall");
    expect(enqueueTrain(economy,0,camp,"clubman").ok).toBe(true);
    economy.queues[camp]![0]!.remainingFx=1;
    stepProduction(economy);
    expect(e.count).toBe(0);
    expect(b.queueCount[camp]).toBe(1);
    expect(economy.queues[camp]![0]!.remainingFx).toBe(0);
  });
});
