import { readFileSync } from "node:fs";
import { describe,expect,it } from "vitest";
import { DATA_FILE_NAMES,DataRegistry,type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromJsonNumber as fx } from "../../src/sim/math/fixed";
import { attachCombatPathing,spawnCatalogUnit } from "../../src/sim/pathing";
import { bindLobbyMatch } from "../../src/sim/serialization/matchRules";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { stepMatch } from "../../src/sim/step";
import { saveEraHistory,restoreEraHistory } from "../../src/sim/serialization/eraHistory";
import { attachShieldAnchors } from "../../src/sim/systems/shieldAnchor";
import { completeBuilding,placeBuildingFoundation } from "../../src/sim/world/placement";
import { OrderKind,wrapEconomySession } from "../../src/sim/world/session";
import { embarked,fortTarget } from "../../src/sim/world/navalOrders";
import { createSimWorld,computeSimStateHash64,deserializeSimWorld,enqueueCommand,serializeSimWorld } from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function game(mode:"own"|"ally"|"enemy",preBoard:boolean){
  const world=createSimWorld({registry,seed:981,playerCount:2});
  const session=attachCombatPathing(world,registry,{width:40,height:40,docs});
  const economy=wrapEconomySession(world,registry);
  world.players.age.fill(3);world.players.stock.fill(5000);world.players.popCap.fill(200);
  if(mode==="ally"){
    const lobby=defaultSkirmishLobbyConfig(registry,981);
    lobby.lockTeams=true;lobby.slots[0]!.team=lobby.slots[1]!.team=1;
    bindLobbyMatch(world,lobby);
  }
  spawnCatalogUnit(session,{contentId:"civilian",owner:1,x:fx(35.5),y:fx(35.5)});
  function place(id:string,x:number,y:number,owner=0){
    const made=placeBuildingFoundation(economy,owner,id,x,y);
    expect(made.ok).toBe(true);completeBuilding(economy,made.slot!);return made.slot!;
  }
  const fort=place("timber_fort",10,10);
  const troop=spawnCatalogUnit(session,{contentId:"copper_axeman",owner:0,x:fx(11.5),y:fx(preBoard?9.5:5.5)});
  world.players.pop[0]=registry.unitsById.get("copper_axeman")!.pop;
  const hp=world.entities.hp[troop]=50;
  const ticks=(n:number)=>{for(let i=0;i<n;i++)stepMatch(economy,{aiMode:"none"});};
  const populate=(ids:number[])=>enqueueCommand(world,{type:"populate",playerId:0,buildingSlot:fort,entityIds:ids,tick:world.tick});
  if(preBoard){
    expect(populate([troop]).ok).toBe(true);
    ticks(1);
    expect(embarked(world.entities,troop)).toBe(true);
  }
  const owner=mode==="own"?0:1,gate=place("wall_gate",10,9,owner);
  session.grid.addGate(gate,owner,10,9,"3x1");
  for(let x=9;x<=14;x++)for(let y=9;y<=14;y++){
    if(x>=10&&x<=13&&y>=10&&y<=13)continue;
    if(y===9&&x>=10&&x<=12)continue;
    place("palisade_wall",x,y);
  }
  session.grid.syncFromTileMap(economy.map);
  return {world,session,economy,fort,gate,hp,troop,populate,ticks,e:world.entities};
}

describe("Fort logistics through a genuinely passable gate",()=>{
  it.each(["own","ally"] as const)("garrisons through the sole %s gate without standing inside blocked walls",mode=>{
    const {world,session,fort,troop,populate,ticks,e,hp}=game(mode,false);
    expect(session.grid.isWalkable(11,9,0)).toBe(true);
    expect(populate([troop]).ok).toBe(true);
    ticks(1);
    expect(e.orderType[troop]).toBe(OrderKind.Populate);
    for(let i=0;i<200&&!embarked(e,troop);i++)ticks(1);
    expect(embarked(e,troop)).toBe(true);
    expect(e.orderTarget[troop]).toBe(fortTarget(fort));
    expect(e.hp[troop]).toBe(hp);
    expect(world.players.pop[0]).toBe(registry.unitsById.get("copper_axeman")!.pop);
  });

  it.each(["own","ally"] as const)("releases the same sheltered soldier through the sole %s gate",mode=>{
    const {world,session,economy,gate,troop,populate,ticks,e,hp}=game(mode,true);
    expect(embarked(e,troop)).toBe(true);
    attachShieldAnchors(world,registry);
    const history=saveEraHistory(economy);
    const restored=game(mode,true);
    deserializeSimWorld(serializeSimWorld(world),restored.world,registry);
    const grid=attachCombatPathing(restored.world,registry,{width:40,height:40,docs}).grid;
    grid.addGate(gate,world.buildings.owner[gate]!,10,9,"3x1");
    attachShieldAnchors(restored.world,registry);
    restoreEraHistory(restored.economy,structuredClone(history));
    expect(populate([]).ok).toBe(true);
    expect(restored.populate([]).ok).toBe(true);
    ticks(1);restored.ticks(1);
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(world));
    expect(saveEraHistory(restored.economy)).toEqual(saveEraHistory(economy));
    expect(e.alive[troop]).toBe(1);
    expect(e.posY[troop]!>>16).toBe(9);
    expect(session.grid.isWalkable(e.posX[troop]!>>16,9,0)).toBe(true);
    expect(e.hp[troop]).toBe(hp);
    expect(world.players.pop[0]).toBe(registry.unitsById.get("copper_axeman")!.pop);
  });

  it("does not board or deploy through a hostile gate",()=>{
    const inbound=game("enemy",false);
    expect(inbound.populate([inbound.troop]).ok).toBe(true);inbound.ticks(20);
    expect(embarked(inbound.e,inbound.troop)).toBe(false);
    const outbound=game("enemy",true);
    expect(outbound.populate([]).ok).toBe(true);outbound.ticks(20);
    expect(embarked(outbound.e,outbound.troop)).toBe(true);
  });
});
