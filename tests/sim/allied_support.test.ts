import { readFileSync } from "node:fs";
import { describe,expect,it } from "vitest";
import { DATA_FILE_NAMES,DataRegistry,type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromJsonNumber as fx } from "../../src/sim/math/fixed";
import { attachCombatPathing,spawnCatalogUnit } from "../../src/sim/pathing";
import { bindLobbyMatch,stanceBetween,setPlayerStance } from "../../src/sim/serialization/matchRules";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { saveEraHistory,restoreEraHistory } from "../../src/sim/serialization/eraHistory";
import { attachShieldAnchors } from "../../src/sim/systems/shieldAnchor";
import { stepMatch } from "../../src/sim/step";
import { completeBuilding,placeBuildingFoundation } from "../../src/sim/world/placement";
import { wrapEconomySession } from "../../src/sim/world/session";
import { createSimWorld,computeSimStateHash64,deserializeSimWorld,enqueueCommand,serializeSimWorld } from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};

function game(age:number,locked:boolean,diplomacy=true) {
  const world=createSimWorld({registry,seed:635,playerCount:4});
  const session=attachCombatPathing(world,registry,{width:40,height:40,docs});
  attachShieldAnchors(world,registry);
  const economy=wrapEconomySession(world,registry);
  world.players.age.fill(age);world.players.stock.fill(5000);world.players.popCap.fill(200);
  const lobby=defaultSkirmishLobbyConfig(registry,635);
  lobby.lockTeams=locked;lobby.diplomacy=diplomacy;
  const slots=lobby.slots;
  slots[0]!.team=1;slots[0]!.stance="Ally";
  slots[1]!.team=1;slots[1]!.stance=locked?"Enemy":"Ally";
  slots[2]!.team=2;slots[2]!.stance="Neutral";
  slots[3]!.team=3;slots[3]!.stance="Enemy";
  bindLobbyMatch(world,lobby);
  expect(stanceBetween(world,0,1)).toBe(locked||diplomacy?"Ally":"Enemy");
  expect(stanceBetween(world,0,2)).toBe(locked||!diplomacy?"Enemy":"Neutral");
  expect(stanceBetween(world,0,3)).toBe("Enemy");
  const unit=(id:string,owner:number,x:number,y:number,wounded=false)=>{
    const slot=spawnCatalogUnit(session,{contentId:id,owner,x:fx(x),y:fx(y)});
    if(wounded)world.entities.hp[slot]=5;
    return slot;
  };
  const ticks=(count:number)=>{for(let i=0;i<count;i++)stepMatch(economy,{aiMode:"none"});};
  return {world,session,economy,unit,ticks,e:world.entities};
}

describe("Friendly support follows actual diplomacy, not numeric ownership only",()=>{
  it.each([false,true])("Hearth shaman treats the nearest explicit ally while ignoring hostile/neutral patients, locked=%s",locked=>{
    const {unit,ticks,e}=game(1,locked);
    unit("hearth_shaman",0,10.5,10.5);
    const own=unit("civilian",0,15.5,10.5,true);
    const ally=unit("civilian",1,12.5,10.5,true);
    const neutral=unit("civilian",2,11.5,10.5,true);
    const hostile=unit("civilian",3,11.5,11.5,true);
    ticks(20);
    expect(e.hp[ally]).toBe(15);
    expect(e.hp[own]).toBe(5);
    expect(e.hp[neutral]).toBe(5);
    expect(e.hp[hostile]).toBe(5);
  });

  it("does not grant cross-owner treatment when unlocked diplomacy is disabled",()=>{
    const {unit,ticks,e}=game(1,false,false);
    unit("hearth_shaman",0,10.5,10.5);
    const own=unit("civilian",0,15.5,10.5,true);
    const formerAlly=unit("civilian",1,12.5,10.5,true);
    unit("civilian",2,35.5,35.5);unit("civilian",3,35.5,34.5);
    ticks(20);
    expect(e.hp[own]).toBe(15);
    expect(e.hp[formerAlly]).toBe(5);
  });

  it("two allied Hearth shamans do not double-treat the same nearest wounded patient",()=>{
    const {unit,ticks,e}=game(1,true);
    unit("hearth_shaman",0,10.5,10.5);
    unit("hearth_shaman",1,10.5,11.5);
    const patient=unit("civilian",1,12.5,10.5,true);
    unit("civilian",2,35.5,35.5);
    unit("civilian",3,35.5,34.5);
    ticks(20);
    expect(e.hp[patient]).toBe(15);
  });

  it.each([false,true])("Field Clinic heals own and explicit allied bio only at the data rate, locked=%s",locked=>{
    const {world,economy,unit,ticks,e}=game(5,locked);
    const made=placeBuildingFoundation(economy,0,"field_clinic",10,10);
    expect(made.ok).toBe(true);
    completeBuilding(economy,made.slot!);
    const own=unit("civilian",0,15.5,12.5,true);
    const ally=unit("civilian",1,15.5,13.5,true);
    const farAlly=unit("civilian",1,30.5,30.5,true);
    const neutral=unit("civilian",2,15.5,14.5,true);
    const hostile=unit("civilian",3,15.5,15.5,true);
    ticks(20);
    expect(e.hp[own]).toBe(11);
    expect(e.hp[ally]).toBe(11);
    expect(e.hp[farAlly]).toBe(5);
    expect(e.hp[neutral]).toBe(5);
    expect(e.hp[hostile]).toBe(5);
    if(!locked){
      expect(setPlayerStance(world,1,"Neutral")).toBe(true);
      ticks(20);
      expect(e.hp[ally]).toBe(11);
      expect(e.hp[own]).toBe(17);
    }
  });

  it("does not extend cross-owner support to a defeated allied seat",()=>{
    const {world,unit,ticks,e}=game(1,true);
    unit("hearth_shaman",0,10.5,10.5);
    const own=unit("civilian",0,15.5,10.5,true);
    const defeated=unit("civilian",1,12.5,10.5,true);
    unit("civilian",2,35.5,35.5);unit("civilian",3,35.5,34.5);
    world.players.defeated[1]=1;
    ticks(20);
    expect(e.hp[own]).toBe(15);
    expect(e.hp[defeated]).toBe(5);
  });

  it("preserves fractional allied clinic healing and updated neutrality across exact cold restore",()=>{
    const live=game(5,false);
    const made=placeBuildingFoundation(live.economy,0,"field_clinic",10,10);
    expect(made.ok).toBe(true);completeBuilding(live.economy,made.slot!);
    const own=live.unit("civilian",0,15.5,12.5,true);
    const ally=live.unit("civilian",1,15.5,13.5,true);
    live.unit("civilian",2,35.5,35.5);live.unit("civilian",3,35.5,34.5);
    live.ticks(7);
    const restored=game(5,false);
    const history=saveEraHistory(live.economy);
    deserializeSimWorld(serializeSimWorld(live.world),restored.world,registry);
    attachCombatPathing(restored.world,registry,{width:40,height:40,docs});
    restoreEraHistory(restored.economy,structuredClone(history));
    live.ticks(13);restored.ticks(13);
    expect(live.e.hp[ally]).toBe(11);
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(live.world));
    expect(saveEraHistory(restored.economy)).toEqual(saveEraHistory(live.economy));
    for(const f of [live,restored])expect(setPlayerStance(f.world,1,"Neutral")).toBe(true);
    live.ticks(20);restored.ticks(20);
    expect(live.e.hp[ally]).toBe(11);
    expect(live.e.hp[own]).toBe(17);
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(live.world));
    expect(saveEraHistory(restored.economy)).toEqual(saveEraHistory(live.economy));
  });

  it("Hearth attack-move escort tends its allied wounded rank without changing direct movement",()=>{
    const {world,unit,ticks,e}=game(1,true);
    const healer=unit("hearth_shaman",0,10.5,10.5);
    unit("civilian",1,10.5,17.5,true);
    unit("civilian",2,34.5,34.5);unit("civilian",3,35.5,35.5);
    enqueueCommand(world,{type:"attackMove",playerId:0,entityIds:[healer],tick:world.tick,x:fx(29.5),y:fx(10.5)});
    ticks(1);
    expect(e.posY[healer]).toBeGreaterThan(fx(10.5));
    expect(e.posX[healer]).toBe(fx(10.5));
    enqueueCommand(world,{type:"move",playerId:0,entityIds:[healer],tick:world.tick,x:fx(29.5),y:e.posY[healer]!});
    ticks(1);
    expect(e.posX[healer]).toBeGreaterThan(fx(10.5));
  });

  it("later priest and medic treatment follows the allied relation at existing rates",()=>{
    const oracle=game(4,true);
    oracle.unit("temple_oracle",0,10.5,10.5);
    const own=oracle.unit("civilian",0,15.5,10.5,true),ally=oracle.unit("civilian",1,12.5,10.5,true);
    const foe=oracle.unit("civilian",2,11.5,10.5,true);
    oracle.unit("civilian",3,35.5,35.5);
    oracle.ticks(20);
    expect(oracle.e.hp[own]).toBe(19);expect(oracle.e.hp[ally]).toBe(19);expect(oracle.e.hp[foe]).toBe(5);
    const medic=game(11,true);
    medic.unit("trauma_team",0,10.5,10.5);
    const laterOwn=medic.unit("civilian",0,15.5,10.5,true),laterAlly=medic.unit("civilian",1,12.5,10.5,true);
    const laterFoe=medic.unit("civilian",2,11.5,10.5,true);
    medic.unit("civilian",3,35.5,35.5);
    medic.ticks(10);
    expect(medic.e.hp[laterAlly]).toBe(20);
    expect(medic.e.hp[laterOwn]).toBe(5);
    expect(medic.e.hp[laterFoe]).toBe(5);
  });
});
