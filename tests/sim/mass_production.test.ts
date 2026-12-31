import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {createEconomySession} from "../../src/sim/world/session";
import {enqueueCommand,spawnBuilding,getPlayerStock,setPlayerStock} from "../../src/sim/worldState";
import {buildingTypeIndex,resourceIndexOf} from "../../src/sim/world/dataAccess";
import {stepProduction} from "../../src/sim/systems/production";
import {fxFromInt} from "../../src/sim/math/fixed";
import {QUEUE_SLOT_CAP} from "../../src/sim/world/matchState";
import {trainingQuote} from "../../src/sim/data/advances";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function fixture(){
  const s=createEconomySession({seed:11,playerCount:2,registry,generateMap:false});
  s.world.players.age.fill(1);
  s.world.players.popCap.fill(25);
  const camps=[0,1,2].map(n=>{
    const slot=spawnBuilding(s.world,{owner:0,typeIndex:buildingTypeIndex(registry,"war_camp"),tileX:4+n*4,tileY:6,hp:500});
    s.buildingComplete[slot]=1;
    s.world.buildings.buildProgress[slot]=fxFromInt(1);
    return slot;
  });
  const price=trainingQuote(registry,-1,registry.unitsById.get("clubman")!,0).cost;
  const stock=(n:number)=>{for(const r of registry.resources.types)setPlayerStock(s.world,0,resourceIndexOf(registry,r.id),(price[r.id as keyof typeof price]??0)*n);};
  const train=(slots:number[])=>{for(const slot of slots)enqueueCommand(s.world,{type:"train",playerId:0,tick:s.world.tick,buildingSlot:slot,unitId:"clubman"});stepProduction(s);};
  return {s,camps,price,stock,train};
}
describe("existing lockstep training validation for batched selection",()=>{
  it("charges exactly each affordable unit and refuses excess without negative resources",()=>{
    const {s,camps,price,stock,train}=fixture();
    stock(2);train(camps);
    expect(camps.map(slot=>s.queues[slot]!.length)).toEqual([1,1,0]);
    for(const r of registry.resources.types) if(price[r.id as keyof typeof price])expect(getPlayerStock(s.world,0,resourceIndexOf(registry,r.id))).toBe(0);
  });
  it("enforces each individual queue limit and current population gate",()=>{
    const {s,camps,stock,train}=fixture();
    stock(100);
    for(let i=0;i<QUEUE_SLOT_CAP+1;i++)train([camps[0]!]);
    expect(s.queues[camps[0]!]!.length).toBe(QUEUE_SLOT_CAP);
    train(camps);expect(camps.map(slot=>s.queues[slot]!.length)).toEqual([QUEUE_SLOT_CAP,1,1]);
    s.world.players.pop[0]=s.world.players.popCap[0]!;
    train(camps);expect(camps.map(slot=>s.queues[slot]!.length)).toEqual([QUEUE_SLOT_CAP,1,1]);
  });
});
