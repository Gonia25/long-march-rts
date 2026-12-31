import { readFileSync } from "node:fs";
import { describe,expect,it } from "vitest";
import { DATA_FILE_NAMES,DataRegistry,type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromJsonNumber as fx } from "../../src/sim/math/fixed";
import { attachCombatPathing } from "../../src/sim/pathing";
import { bindLobbyMatch } from "../../src/sim/serialization/matchRules";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { enqueueTrain,stepProduction } from "../../src/sim/systems/production";
import { stepMatch } from "../../src/sim/step";
import { completeBuilding,placeBuildingFoundation } from "../../src/sim/world/placement";
import { restoreProduction } from "../../src/sim/world/playerLedger";
import { OrderKind,syncSessionQueuesToMatch,wrapEconomySession } from "../../src/sim/world/session";
import { createSimWorld,computeSimStateHash64,deserializeSimWorld,enqueueCommand,serializeSimWorld } from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function game(mode:"own"|"ally"|"enemy"){
  const world=createSimWorld({registry,seed:981,playerCount:2});
  const session=attachCombatPathing(world,registry,{width:40,height:40,docs});
  const economy=wrapEconomySession(world,registry);
  world.players.age.fill(2);world.players.stock.fill(5000);world.players.popCap.fill(200);
  if(mode==="ally"){
    const lobby=defaultSkirmishLobbyConfig(registry,981);
    lobby.lockTeams=true;lobby.slots[0]!.team=lobby.slots[1]!.team=1;
    bindLobbyMatch(world,lobby);
  }
  function place(id:string,x:number,y:number,owner=0){
    const made=placeBuildingFoundation(economy,owner,id,x,y);
    expect(made.ok).toBe(true);completeBuilding(economy,made.slot!);return made.slot!;
  }
  const camp=place("war_camp",10,10);
  const owner=mode==="own"?0:1,gate=place("wall_gate",10,9,owner);
  // Worker runtime registers constructed gate footprints before pathing.
  session.grid.addGate(gate,owner,10,9,"3x1");
  for(let x=9;x<=13;x++)for(let y=9;y<=13;y++){
    if(x>=10&&x<=12&&y>=10&&y<=12)continue;
    if(y===9&&x>=10&&x<=12)continue;
    place("palisade_wall",x,y);
  }
  session.grid.syncFromTileMap(economy.map);
  enqueueCommand(world,{type:"rally",playerId:0,buildingSlot:camp,tick:world.tick,x:fx(11.5),y:fx(5.5)});
  expect(enqueueTrain(economy,0,camp,"clubman").ok).toBe(true);
  economy.queues[camp]![0]!.remainingFx=1;
  return {world,session,economy,camp,gate,e:world.entities,b:world.buildings};
}

describe("Ground producer uses an existing legal gate rather than a blocked wall",()=>{
  it.each(["own","ally"] as const)("releases the trained recruit through its only physically passable %s gate",mode=>{
    const {world,session,economy,camp,gate,e,b}=game(mode);
    expect(session.grid.isWalkable(11,9,0)).toBe(true);
    syncSessionQueuesToMatch(economy);
    const restored=game(mode);
    deserializeSimWorld(serializeSimWorld(world),restored.world,registry);
    const restoredGrid=attachCombatPathing(restored.world,registry,{width:40,height:40,docs}).grid;
    restoredGrid.addGate(gate,b.owner[gate]!,10,9,"3x1");
    restoreProduction(restored.economy);
    stepProduction(economy);
    stepProduction(restored.economy);
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(world));
    expect(e.count).toBe(1);
    expect(b.queueCount[camp]).toBe(0);
    expect(e.posY[0]!>>16).toBe(9);
    expect(session.grid.gateOwner[session.grid.index(e.posX[0]!>>16,9)]).toBe(b.owner[gate]);
    expect(e.orderType[0]).toBe(OrderKind.Move);
    let sawOpen=false;
    for(let i=0;i<100;i++){
      stepMatch(economy,{aiMode:"none"});
      stepMatch(restored.economy,{aiMode:"none"});
      sawOpen ||= !!session.grid.gates.find(g=>g.slot===gate)?.open;
    }
    expect(sawOpen).toBe(true);
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(world));
    expect(e.orderType[0]).toBe(OrderKind.None);
    expect(e.posY[0]!>>16).toBe(5);
  });

  it("does not turn a hostile gate into a usable production exit",()=>{
    const {session,economy,camp,e,b}=game("enemy");
    expect(session.grid.isWalkable(11,9,0)).toBe(false);
    stepProduction(economy);
    expect(e.count).toBe(0);
    expect(b.queueCount[camp]).toBe(1);
  });
});
