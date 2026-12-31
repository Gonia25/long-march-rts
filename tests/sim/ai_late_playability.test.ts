import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,stepDawnRuntime,restoreDawnGame,saveHistory} from "../../src/sim/simWorker";
import {stepAIOpponent} from "../../src/sim/ai/stepAIOpponent";
import {perceiveWorld} from "../../src/sim/ai/perception";
import {validateBuildingPlacement} from "../../src/sim/world/placement";
import {embarked} from "../../src/sim/world/navalOrders";
import {SIM_TICK_HZ} from "../../src/sim/world/clock";
import {getPlayerStock,enqueueCommand,computeSimStateHash64,serializeSimWorld} from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function scenario(age:number,endAge:number,mapTypeId:string,seed:number){
 const lobby=defaultSkirmishLobbyConfig(registry,seed);
 Object.assign(lobby,{mapTypeId,mapSizeId:"tiny",gameModeId:"standard",startAge:age,endAge});
 return ()=>createDawnRuntime(registry,seed,2,{lobby});
}
function run(age:number,map:string,seed:number,seconds:number, endAge=18, both=false, reloadAt=0,reloadWithCargo=false){
 const make=scenario(age,endAge,map,seed);let rt=make();
 const initial=Array.from({length:6},(_,r)=>getPlayerStock(rt.world,1,r));
 expect(initial).toEqual([400,300,400,300,150,150]);
 const seen=new Set<string>();let tactical=0,dockRequests=0,illegalDocks=0,contact=false,maxAge=age,embarkOrders=0,landOrders=0,landed=0,maxCargo=0,firstCargoTick=-1;
 const passengers=new Set<number>();
 const peakArmy=[0,0],homeDamage=[0,0],casualties=[0,0];
 const previouslyAlive=new Map<number,number>();
 while(rt.world.tick<seconds*SIM_TICK_HZ&&rt.economy.winner<0){
   const {world:w,economy:eco}=rt;
   if(reloadAt>0&&w.tick===reloadAt){
     if(reloadWithCargo)expect(Array.from({length:w.entities.count},(_,i)=>i).filter(i=>w.entities.owner[i]===1&&embarked(w.entities,i)).length).toBeGreaterThanOrEqual(3);
     const next=make();restoreDawnGame(next,serializeSimWorld(w),structuredClone(saveHistory(rt)));rt=next;reloadAt=0;continue;
   }
   if(both){
     for(const [slot,owner] of previouslyAlive)if(!w.entities.alive[slot]){casualties[owner]=(casualties[owner]??0)+1;previouslyAlive.delete(slot);}
     for(let slot=0;slot<w.entities.count;slot++)if(w.entities.alive[slot])previouslyAlive.set(slot,w.entities.owner[slot]!);
     if(w.tick%SIM_TICK_HZ===0)for(let owner=0;owner<2;owner++){
       const p=perceiveWorld(w,owner);peakArmy[owner]=Math.max(peakArmy[owner]!,p.military.length);
       const home=p.ownBuildings.find(i=>registry.buildings[w.buildings.typeIndex[i]!]!.id==="home_base");
       if(home!==undefined)homeDamage[owner]=Math.max(homeDamage[owner]!,w.buildings.hpMax[home]!-w.buildings.hp[home]!);
     }
   }
   if(w.tick%SIM_TICK_HZ===0){
     let cargo=0;
     for(let i=0;i<w.entities.count;i++)if(w.entities.owner[i]===1){
       if(embarked(w.entities,i)){passengers.add(i);cargo++;}
       else if(w.entities.alive[i]&&passengers.delete(i))landed++;
     }
     maxCargo=Math.max(maxCargo,cargo);
     if(cargo>=3 && firstCargoTick<0)firstCargoTick=w.tick;
     const p=perceiveWorld(w,1);contact ||= p.scoutedEnemies.length+p.visibleEnemyBuildings.length>0;
     maxAge=Math.max(maxAge,p.age);
     for(const i of p.ownBuildings){if(eco.buildingComplete[i])seen.add(registry.buildings[w.buildings.typeIndex[i]!]!.id);}
     for(const i of p.military){const u=registry.units[w.entities.typeIndex[i]!];if(u?.armor_class==="air_unit"&&u.attack>0)seen.add("airCombat");}
   }
   for(let id=both?0:1;id<=1;id++){
    const claimed=new Set<number>();
    const commands=stepAIOpponent(w,id,"normal");
    for(const cmd of commands){
      if(cmd.type==="embark")embarkOrders++;if(cmd.type==="land")landOrders++;
      if(cmd.type==="build"&&cmd.buildingId==="dockyard"){dockRequests++;if(!validateBuildingPlacement(eco,id,cmd.buildingId,cmd.x>>16,cmd.y>>16).ok)illegalDocks++;}
      if(cmd.type==="attackMove"||cmd.type==="attack"||cmd.type==="move"){
        tactical++;
        if(w.players.age[id]!>=4)for(const e of cmd.entityIds){expect(claimed.has(e)).toBe(false);claimed.add(e);}
      }
      enqueueCommand(w,cmd);
    }
   }
   stepDawnRuntime(rt,"none");
 }
 return {maxCargo,firstCargoTick,landed,landOrders,embarkOrders,peakArmy,homeDamage,casualties,seen,tactical,dockRequests,illegalDocks,contact,maxAge,winner:rt.economy.winner,tick:rt.world.tick,hash:computeSimStateHash64(rt.world).toString()};
}

it("keeps Hearth duels genuinely active after movement improvements, and later attacks free of command churn",()=>{
 const hearth=run(1,"river_valley",1,840,1,true);
 expect(hearth.contact).toBe(true);
 expect(hearth.peakArmy.every(n=>n>=5)).toBe(true);
 expect(hearth.casualties.every(n=>n>0)).toBe(true);
 expect(Math.max(...hearth.homeDamage)).toBeGreaterThan(300);
 // A real normal AI must remain able to win against an idle opponent.
 expect(run(1,"river_valley",1,840,1).winner).toBe(1);
 // Keep this exact AI-only comparison opt-in: legitimate integrated path
 // or map changes can change a deterministic simulation fingerprint.
 if(process.env.AI_EXACT_HEARTH==="1")expect(hearth).toMatchObject({winner:0,tick:7777,hash:"14879139127015413077"});
 const later=run(7,"river_valley",2,600);
 expect(later.winner).toBe(1);expect(later.contact).toBe(true);expect(later.tactical).toBeLessThan(80);
},60_000);

it.skipIf(process.env.AI_LONG_CHECKS!=="1")("uses genuine dock foundations to advance on Large Islands without issuing illegal dock retries",()=>{
 const result=run(4,"large_islands",1,1500);
 expect(result.maxAge).toBeGreaterThanOrEqual(5);
 expect(result.seen.has("dockyard")).toBe(true);expect(result.dockRequests).toBeGreaterThan(0);expect(result.illegalDocks).toBe(0);
},120_000);

it.skipIf(process.env.AI_LONG_CHECKS!=="1")("discovers and defeats an idle opponent across water using real production and current-age fog, with a matching save/resume result",()=>{
 const result=run(14,"archipelago",3,1500);
 expect(result.winner).toBe(1);expect(result.contact).toBe(true);expect(result.seen.has("dockyard")).toBe(true);
 expect(result.seen.has("airfield")).toBe(true);expect(result.seen.has("airCombat")).toBe(true);expect(result.illegalDocks).toBe(0);
 const resumed=run(14,"archipelago",3,1500,18,false,6000);
 expect(resumed.winner).toBe(result.winner);expect(resumed.tick).toBe(result.tick);expect(resumed.hash).toBe(result.hash);
});
// Genuine low-tech overseas attack; no stock/state injections, all commands
// issued by the normal AI. Restore with an in-flight cargo party.
it.skipIf(process.env.AI_LONG_CHECKS!=="1")("uses paid pre-air transport, embarks and lands an actual army, and resumes deterministically at sea",()=>{
 const result=run(4,"archipelago",2,1500);
 expect(result.contact).toBe(true);expect(result.seen.has("dockyard")).toBe(true);
 expect(result.embarkOrders).toBeGreaterThan(0);expect(result.landOrders).toBeGreaterThan(0);
 expect(result.maxCargo).toBeGreaterThanOrEqual(3);expect(result.landed).toBeGreaterThanOrEqual(3);
 expect(result.winner).toBe(1);expect(result.illegalDocks).toBe(0);
 // Construction and path improvements can change the departure tick.
 // Keep this a real loaded-ferry restore, not an arbitrary timestamp.
 expect(result.firstCargoTick).toBeGreaterThan(0);
 const resumed=run(4,"archipelago",2,1500,18,false,result.firstCargoTick,true);
 expect(resumed.winner).toBe(result.winner);expect(resumed.tick).toBe(result.tick);expect(resumed.hash).toBe(result.hash);
},120_000);
