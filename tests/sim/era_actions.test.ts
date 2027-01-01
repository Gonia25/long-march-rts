import {decodeRenderSnapshot} from "../../src/render/snapshot";
import {ANIM_BIT_CAST} from "../../src/sim/world/siteDisplay";
import {recordImpact} from "../../src/sim/world/fieldEvents";
import { embarked,fortTarget } from "../../src/sim/world/navalOrders";
import { resolveLoss } from "../../src/sim/systems/casualties";
import { placeBuildingFoundation } from "../../src/sim/world/placement";
import { trainsHere } from "../../src/sim/data/forts";
import { stepWonders } from "../../src/sim/systems/wonders";
import { stepPowerGrid } from "../../src/sim/systems/powerGrid";
import { validateBuildingPlacement } from "../../src/sim/world/placement";
import { stepProduction, enqueueTrain } from "../../src/sim/systems/production";
import { setPlayerStock,getPlayerStock } from "../../src/sim/worldState";
import { beginResearch,stepTech } from "../../src/sim/systems/tech";
import { stepGather,gatherRateFx } from "../../src/sim/systems/gather";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt as fx } from "../../src/sim/math/fixed";
import { spawnCatalogUnit } from "../../src/sim/pathing/session";
import { createDawnRuntime, stepDawnRuntime, serializeSnapshot, restoreDawnGame, saveHistory } from "../../src/sim/simWorker";
import { getAntiquity } from "../../src/sim/systems/morale";
import { bindModernSim, radarDetectRadiusFx } from "../../src/sim/systems/powerGrid";
import { getShieldRuntime } from "../../src/sim/systems/shieldAnchor";
import { completeBuilding } from "../../src/sim/world/placement";
import { enqueueCommand, serializeSimWorld, spawnBuilding } from "../../src/sim/worldState";
import { encodeReplay,decodeReplay } from "../../src/sim/serialization/replay";
import type { SpecialAction } from "../../src/sim/data/actions";
import type { AbilityCommand } from "../../src/sim/types";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);

function game(calamities=true,corrected=false,age=18) {
  return createDawnRuntime(registry, 194, 2, { lobby: {
    startAge: age, endAge: age, mapSizeId: "tiny", wonders: true, calamities,
    ...(corrected?{gameplayRulesVersion:2 as const}:{}),
  } });
}
type Game = ReturnType<typeof game>;
function build(rt: Game, id: string, x: number, y: number, owner = 0) {
  const typeIndex = registry.buildings.findIndex(b => b.id === id);
  const slot = spawnBuilding(rt.world, { owner, typeIndex, tileX: x, tileY: y, hp: registry.buildings[typeIndex]!.hp });
  completeBuilding(rt.economy, slot);
  return slot;
}
function add(rt:Game,id:string,x:number,owner=0) {
  return spawnCatalogUnit(rt.session,{owner,contentId:id,x:fx(x),y:fx(31)});
}
function order(source:number,action:SpecialAction,playerId=0,tick=0):AbilityCommand {
  return {type:"ability",source,action,tick,playerId,x:fx(32),y:fx(31)};
}
describe("later-age field orders",()=>{
  it.each([
    ["storm_caller","tremor"],["storm_caller","blight"],
    ["elder_prophet","ashfall"],["elder_prophet","gale"],
    ["weather_controller","ion"],["weather_controller","seismic"],
    ["singularity_harbinger","flare"],["singularity_harbinger","gravity"],
  ] as const)("resolves %s / %s once via the command queue", (id,action)=>{
    const rt=game(), w=rt.world;
    const seer=add(rt,id,28), bio=add(rt,"civilian",32,1), friendly=add(rt,"civilian",33);
    const radar=build(rt,"radar_array",31,30,1);
    const before=w.entities.hp[bio]!, safe=w.entities.hp[friendly]!, tower=w.buildings.hp[radar]!;
    enqueueCommand(w,order(seer,action));
    stepDawnRuntime(rt,"none");
    const cast=()=>decodeRenderSnapshot(serializeSnapshot(rt).snapshot).entities.filter(e=>(e.animBits??0)&ANIM_BIT_CAST).map(e=>e.slot);
    expect(cast()).toEqual([seer]);
    const status=getAntiquity(w);
    expect(serializeSnapshot(rt).hud.era?.cooldowns["u"+seer]).toBe(60);
    expect(w.entities.hp[friendly]).toBe(safe);
    expect(w.commandQueue.count).toBe(0);
    switch(action){
      case "tremor": case "seismic": case "ashfall":
        expect(w.buildings.hp[radar]).toBeLessThan(tower);
        if(action==="tremor")expect(w.entities.hp[bio]).toBe(before);
        else expect(w.entities.hp[bio]).toBeLessThan(before);
        break;
      case "gale": expect(status.slowTicks[bio]).toBeGreaterThan(0);expect(w.entities.hp[bio]).toBeLessThan(before);break;
      case "ion":
        expect(getShieldRuntime(w).disableTicks[radar]).toBe(159);
        expect(radarDetectRadiusFx(w,1,"radar_array",radar)).toBe(0);
        break;
      case "blight": expect(status.blightTicks[bio]).toBe(119);break;
      case "flare": expect(status.burnTicks[bio]).toBe(139);break;
      case "gravity": expect(w.match.stunTicks[bio]).toBeGreaterThan(0);break;
    }
    enqueueCommand(w,order(seer,action,0,1));
    stepDawnRuntime(rt,"none");
    expect(serializeSnapshot(rt).hud.era?.result?.text).toContain("cooldown");
    expect(cast()).toEqual([]);
  });
  it("rejects disabled, wrong-line, foreign and out-of-range requests before consuming a charge",()=>{
    for(const variant of ["disabled","foreign","unavailable","out of range"]){
      const rt=game(variant!=="disabled");
      const seer=add(rt,"storm_caller",variant==="out of range"?70:28,variant==="foreign"?1:0);
      enqueueCommand(rt.world,order(seer,variant==="unavailable"?"seismic":"blight"));
      stepDawnRuntime(rt,"none");
      expect(getAntiquity(rt.world).calamityCooldown[seer]).toBe(0);
      expect(serializeSnapshot(rt).hud.era?.result?.text).not.toContain("confirmed");
    }
  });
  it("serializes delayed targeting, remembers a blight, never changes machinery and inflicts the exact nonstacking total",()=>{
    const rt=game();
    const seer=add(rt,"storm_caller",28);
    const bio=add(rt,"civilian",32,1), tank=add(rt,"battering_ram",33,1);
    const before=rt.world.entities.hp[bio]!;
    const commands=[order(seer,"blight",0,2),order(seer,"tremor",0,4),order(1,"launch",0,7)];
    const bytes=encodeReplay({header:{seed:194,playerCount:2,mapTypeId:"river_valley",mapSizeId:"tiny",durationTicks:12,popCap:1200},commands});
    expect(decodeReplay(bytes).commands).toEqual(commands);
    enqueueCommand(rt.world,commands[0]!);
    for(let i=0;i<3;i++)stepDawnRuntime(rt,"none");
    expect(getAntiquity(rt.world).blightTicks[tank]).toBe(0);
    const resumed=game();
    restoreDawnGame(resumed,serializeSimWorld(rt.world),structuredClone(saveHistory(rt)));
    for(let i=0;i<119;i++)stepDawnRuntime(resumed,"none");
    expect(getAntiquity(resumed.world).blightTicks[bio]).toBe(0);
    expect(resumed.world.entities.hp[bio]).toBe(before-36);
  });
  it("requires ownership and power, then publishes the real warning and cooldown",()=>{
    const rt=game(), {world}=rt;
    const silo=build(rt,"strategic_silo",14,14);
    const state=bindModernSim(rt.economy);
    enqueueCommand(world,order(silo,"launch"));
    stepDawnRuntime(rt,"none");
    expect(serializeSnapshot(rt).hud.era?.result?.text).toContain("insufficient power");
    build(rt,"power_plant",10,10);
    enqueueCommand(world,order(silo,"launch",1,1));
    stepDawnRuntime(rt,"none");
    expect(state.siloPending[silo]).toBe(0);
    enqueueCommand(world,order(silo,"launch",0,2));
    stepDawnRuntime(rt,"none");
    const hud=serializeSnapshot(rt).hud.era!;
    expect(hud.warning).toBe(25);
    expect(hud.generated).toBeGreaterThanOrEqual(50);
    expect(hud.cooldowns["b"+silo]).toBe(25);
    expect(state.siloPending[silo]).toBe(1);
    expect(hud.danger).toMatchObject([{x:32,y:31,remaining:25}]);
    for(let n=0;n<500;n++)stepDawnRuntime(rt,"none");
    const strike=serializeSnapshot(rt).hud.era!;
    expect(strike.danger).toBeUndefined();
    expect(strike.impacts).toMatchObject([{kind:"warhead",tick:503,x:32,y:31}]);
  });
  it("keeps hidden Seers off the wire and expires short impact packets",()=>{
    const rt=game(), tile=31*rt.world.match.mapWidth+32;
    recordImpact(rt.world,1,"blight",fx(32),fx(31),3);
    stepDawnRuntime(rt,"none");
    rt.session.fog[0]![tile]=1;
    expect(serializeSnapshot(rt).hud.era?.impacts).toBeUndefined();
    rt.session.fog[0]![tile]=2;
    expect(serializeSnapshot(rt).hud.era?.impacts).toEqual([{tick:1,kind:"blight",x:32,y:31,radius:3}]);
    for(let n=0;n<8;n++)stepDawnRuntime(rt,"none");
    expect(serializeSnapshot(rt).hud.era?.impacts).toBeUndefined();
  });
});

describe("research at the point of use",()=>{
  function learn(rt:Game,id:string){
    const tech=registry.technologiesById.get(id)!;
    const at=build(rt,tech.building_id,9,32);
    for(let r=0;r<6;r++)setPlayerStock(rt.world,0,r,50000);
    expect(beginResearch(rt.economy,0,at,id)).toEqual({ok:true});
    for(let i=0;i<=tech.research_time_s*20+1 && !rt.economy.researched[0]?.has(id);i++)stepTech(rt.economy,false);
    expect(rt.economy.researched[0]?.has(id)).toBe(true);
    stepTech(rt.economy,true);
  }

  it("uses an owner-specific stat cache, grants health once, and can rewind to before a technology",()=>{
    const rt=game(),w=rt.world;
    const tank=add(rt,"medium_ap_tank",20),other=add(rt,"medium_ap_tank",50,1);
    const air=add(rt,"biplane_bomber",16);
    const soldier=add(rt,"breech_rifleman",21);
    const aa=add(rt,"mobile_flak",14);
    const metrics=(slot:number)=>rt.session.statsForSlot(slot)!;
    const start=metrics(tank),baseAir=metrics(air),rifle=metrics(soldier),flak=metrics(aa);
    stepDawnRuntime(rt,"none");
    const pre=serializeSimWorld(w),log=saveHistory(rt);
    learn(rt,"tech_a10_mil");
    learn(rt,"tech_a12_mil");
    learn(rt,"tech_a9_mil");
    learn(rt,"tech_a16_mil");
    learn(rt,"tech_a12_util");
    expect(metrics(tank).attack).toBe(Math.round(start.attack*1.15));
    expect(metrics(other).attack).toBe(start.attack);
    expect(metrics(air).speedFx).toBe(Math.round(baseAir.speedFx*1.15));
    expect(metrics(soldier).cooldownFx).toBeLessThan(rifle.cooldownFx);
    expect(metrics(aa).rangeFx).toBe(Math.round(flak.rangeFx*1.2));
    expect(metrics(aa).attack).toBe(Math.round(flak.attack*1.2));
    expect(w.entities.hpMax[tank]).toBe(Math.round(start.hp*1.2));
    const next=add(rt,"medium_ap_tank",56);
    expect(w.entities.hpMax[next]).toBe(w.entities.hpMax[tank]);
    const after=game();
    restoreDawnGame(after,serializeSimWorld(w),structuredClone(saveHistory(rt)));
    expect(after.session.statsForSlot(tank)).toEqual(metrics(tank));
    expect(after.world.entities.hpMax[tank]).toBe(Math.round(start.hp*1.2));
    restoreDawnGame(rt,pre,log);
    expect(metrics(tank)).toEqual(start);
    expect(w.entities.hpMax[tank]).toBe(start.hp);
  });

  it("keeps a discounted artillery order across a save and protects the later queue from Hearth cancellation",()=>{
    const rt=game(),w=rt.world;
    learn(rt,"tech_a7_eco");
    learn(rt,"tech_a17_util");
    const pit=build(rt,"cartwright_pit",21,31);
    const before=getPlayerStock(w,0,0);
    const unit=registry.unitsById.get("field_cannon")!;
    enqueueCommand(w,{type:"train",unitId:unit.id,playerId:0,buildingSlot:pit,tick:0});
    stepDawnRuntime(rt,"none");
    expect(getPlayerStock(w,0,0)).toBe(before-Math.round(unit.cost.food*.9));
    expect(rt.economy.queues[pit]![0]!.remainingFx).toBeLessThan(fx(unit.train_time_s)*.75);
    const next=game();
    restoreDawnGame(next,serializeSimWorld(w),structuredClone(saveHistory(rt)));
    expect(next.economy.queues[pit]).toEqual(rt.economy.queues[pit]);
    enqueueCommand(next.world,{type:"cancelLast",buildingSlot:pit,expectedLength:1,tick:1,playerId:0});
    stepDawnRuntime(next,"none");
    expect(next.economy.queues[pit]).toHaveLength(1);
    expect(getPlayerStock(next.world,0,0)).toBe(before-Math.round(unit.cost.food*.9));
  });


  it("refunds marked later-age artillery, research and discounted mercenary queues exactly once after restore",()=>{
    const check=(rt:Game,slot:number,train:()=>void,restore:()=>Game)=>{
      const w=rt.world;
      for(let r=0;r<6;r++)setPlayerStock(w,0,r,50000);
      const stock=(g:Game)=>Array.from({length:6},(_,r)=>getPlayerStock(g.world,0,r));
      const initial=stock(rt);
      train();stepDawnRuntime(rt,"none");
      const paid=stock(rt);
      expect(paid).not.toEqual(initial);
      expect(rt.economy.queues[slot]).toHaveLength(1);
      const next=restore();
      restoreDawnGame(next,serializeSimWorld(w),structuredClone(saveHistory(rt)));
      expect(next.economy.queues[slot]).toEqual(rt.economy.queues[slot]);
      expect(stock(next)).toEqual(paid);
      const cancel={type:"cancelLast" as const,buildingSlot:slot,expectedLength:1,tick:next.world.tick,playerId:0};
      enqueueCommand(next.world,cancel);enqueueCommand(next.world,cancel);
      stepDawnRuntime(next,"none");
      expect(next.economy.queues[slot]).toHaveLength(0);
      expect(stock(next)).toEqual(initial);
    };
    const rt=game(true,true);
    learn(rt,"tech_a7_eco");
    learn(rt,"tech_a17_util");
    const pit=build(rt,"cartwright_pit",21,31);
    check(rt,pit,()=>{enqueueCommand(rt.world,{type:"train",unitId:"field_cannon",playerId:0,buildingSlot:pit,tick:rt.world.tick});},()=>game(true,true));
    const techHome=build(rt,"home_base",16,27);
    check(rt,techHome,()=>{enqueueCommand(rt.world,{type:"research",techId:"tech_a2_eco",playerId:0,buildingSlot:techHome,tick:rt.world.tick});},()=>game(true,true));
    const mercGame=game(true,true,4);
    learn(mercGame,"tech_a4_util");
    const guild=build(mercGame,"mercenary_guild",21,31);
    check(mercGame,guild,()=>{enqueueCommand(mercGame.world,{type:"train",unitId:"merc_veiled_blade",playerId:0,buildingSlot:guild,tick:mercGame.world.tick});},()=>game(true,true,4));
  });

  it("changes real harvesting and clinic recovery and produces timber only after forest exhaustion",()=>{
    const rt=game(),w=rt.world;
    const water=registry.resources.types.findIndex(r=>r.id==="water");
    const wood=registry.resources.types.findIndex(r=>r.id==="wood");
    const old=gatherRateFx(rt.economy,0,water,0);
    learn(rt,"tech_a14_eco");
    expect(gatherRateFx(rt.economy,0,water,0)).toBe(old+Math.floor(old*.30));
    learn(rt,"tech_a14_util");
    learn(rt,"tech_timber_biopolymer");
    const tank=add(rt,"medium_ap_tank",15);
    w.entities.hp[tank]=100;
    for(let t=0;t<20;t++)stepDawnRuntime(rt,"none");
    expect(w.entities.hp[tank]).toBe(112);
    const before=getPlayerStock(w,0,wood);
    w.tick=60;
    stepGather(rt.economy);
    expect(getPlayerStock(w,0,wood)).toBe(before);
    const sites=w.resourceSites;
    for(let i=0;i<sites.count;i++)if(sites.resourceIndex[i]===wood)sites.remaining[i]=0;
    for(let t=1;t<=60;t++){w.tick=t*20;stepGather(rt.economy);}
    expect(getPlayerStock(w,0,wood)).toBe(before+40);
  });

  it("absorbs actual hostile fire under a powered dome and preserves the remaining pool",()=>{
    const rt=game(),w=rt.world;
    build(rt,"power_plant",28,42);
    build(rt,"power_plant",30,42);
    const anchor=build(rt,"shield_anchor",26,32);
    const victim=add(rt,"civilian",30);
    const attacker=add(rt,"breech_rifleman",32,1);
    stepDawnRuntime(rt,"none");
    const dome=getShieldRuntime(w),before=dome.domeHp[anchor]!;
    const hp=w.entities.hp[victim]!;
    expect(before).toBeGreaterThan(0);
    enqueueCommand(w,{tick:w.tick,playerId:1,type:"attack",entityIds:[attacker],targetId:victim,targetKind:"unit"});
    for(let i=0;i<48;i++)stepDawnRuntime(rt,"none");
    expect(dome.domeHp[anchor]).toBeLessThan(before);
    expect(w.entities.hp[victim]).toBe(hp);
  });
});

describe("Wonder benefits during actual holds",()=>{
  it("collects Aqueduct water at the advertised rate and cannot stack Citadel max HP",()=>{
    const rt=game(),water=registry.resources.types.findIndex(r=>r.id==="water");
    const old=gatherRateFx(rt.economy,0,water,0);
    const tower=build(rt,"watchtower",20,31);
    const b=rt.world.buildings;
    const hp=b.hpMax[tower]!;
    const aque=build(rt,"wonder_grand_aqueduct",26,34);
    build(rt,"wonder_iron_spire",44,42);
    build(rt,"wonder_iron_spire",54,35);
    stepWonders(rt.economy);
    expect(gatherRateFx(rt.economy,0,water,0)).toBe(old+Math.floor(old*.25));
    expect(b.hpMax[tower]).toBe(hp+Math.trunc(hp*.35));
    b.hp[tower]=100;
    b.hp[aque]=b.alive[aque]=0;
    stepWonders(rt.economy);
    expect(b.hp[tower]).toBe(100);
    expect(gatherRateFx(rt.economy,0,water,0)).toBe(old);
  });
  it("doubles live radar exactly once and marks only enemy production anchors",()=>{
    const rt=game(),world=rt.world;
    build(rt,"power_plant",44,34);
    build(rt,"radar_array",22,27);
    build(rt,"war_camp",72,44,1);
    stepPowerGrid(rt.economy);
    const initial=radarDetectRadiusFx(world,0,"radar_array")!;
    build(rt,"wonder_world_observatory",50,50);
    rt.session.fog[0]!.fill(0);
    for(let i=0;i<3;i++){stepPowerGrid(rt.economy);stepWonders(rt.economy);}
    expect(radarDetectRadiusFx(world,0,"radar_array")).toBe(initial*2);
    expect(rt.session.fog[0]![rt.session.grid.index(72,44)]).toBe(2);
    expect(rt.session.fog[0]![rt.session.grid.index(71,44)]).toBe(0);
  });
  it("credits exactly 200 of each metal in a minute and speeds Airfield work only while held",()=>{
    const rt=game(),eco=rt.economy,w=rt.world;
    const port=build(rt,"airfield",41,31);
    for(let r=0;r<6;r++)setPlayerStock(w,0,r,10000);
    expect(enqueueTrain(eco,0,port,"biplane_fighter").ok).toBe(true);
    const head=eco.queues[port]![0]!;
    const initial=head.remainingFx;
    const metals=()=>["gold","copper"].map(id=>getPlayerStock(w,0,registry.resources.types.findIndex(r=>r.id===id)));
    const before=metals();
    const tether=build(rt,"wonder_orbital_elevator",52,42);
    for(let t=0;t<1200;t++)stepWonders(eco);
    expect(metals()).toEqual(before.map(n=>n+200));
    stepProduction(eco);
    const fast=initial-head.remainingFx;
    const old=head.remainingFx;
    w.buildings.alive[tether]=w.buildings.hp[tether]=0;
    stepWonders(eco);
    stepProduction(eco);
    expect((old-head.remainingFx)/fast).toBeCloseTo(.7,2);
  });
  it("rejects a disabled Wonder before payment",()=>{
    const rt=createDawnRuntime(registry,194,2,{lobby:{startAge:18,endAge:18,wonders:false}});
    expect(validateBuildingPlacement(rt.economy,0,"wonder_singularity_core",14,15)).toMatchObject({ok:false,reason:"wonders disabled"});
  });
});

describe("fort infantry and existing Garrison orders",()=>{
  it.each([["timber_fort","copper_axeman"],["castle_keep","heavy_crossbow"],["citadel_fort","pulse_vanguard"],
    ["star_fort","matchlock_gunner"],["bunker_fort","trench_rifleman"],["future_fortress","exo_trooper"]])(
    "honors the secondary producer %s", (fort,unit)=>{
      const rt=game(),slot=build(rt,fort,32,32);
      for(let r=0;r<6;r++)setPlayerStock(rt.world,0,r,10000);
      expect(trainsHere(registry,fort,registry.unitsById.get(unit!)!,18)).toBe(true);
      expect(enqueueTrain(rt.economy,0,slot,unit!).ok).toBe(true);
      expect(enqueueTrain(rt.economy,0,slot,"medium_ap_tank").ok).toBe(false);
      expect(enqueueTrain(rt.economy,0,slot,"civilian").ok).toBe(false);
  });

  function enter(){
    const rt=game(),w=rt.world;
    for(let r=0;r<6;r++)setPlayerStock(w,0,r,10000);
    let slot=-1;
    for(let x=15;x<65 && slot<0;x++)for(let y=18;y<55 && slot<0;y++){
      if(w.match.occupied[(y-1)*rt.mapWidth+x] || w.match.tiles[(y-1)*rt.mapWidth+x]===1)continue;
      slot=placeBuildingFoundation(rt.economy,0,"timber_fort",x,y).slot??-1;
    }
    expect(slot).toBeGreaterThanOrEqual(0);
    completeBuilding(rt.economy,slot);
    const troop=spawnCatalogUnit(rt.session,{contentId:"copper_axeman",owner:0,x:fx(w.buildings.tileX[slot]!)+32768,
      y:fx(w.buildings.tileY[slot]!)-32768});
    w.entities.hp[troop]=48;
    const other=add(rt,"medium_ap_tank",30);
    const enemy=add(rt,"shortbowman",59,1);
    enqueueCommand(w,{type:"populate",tick:0,playerId:0,entityIds:[troop,troop,other,enemy],buildingSlot:slot});
    for(let t=0;t<10 && !embarked(w.entities,troop);t++)stepDawnRuntime(rt,"none");
    expect(embarked(w.entities,troop)).toBe(true);
    expect(w.entities.orderTarget[troop]).toBe(fortTarget(slot));
    expect(w.entities.alive[other]).toBe(1);
    expect(w.entities.alive[enemy]).toBe(1);
    return {rt,w,slot,troop};
  }
  it("keeps a real soldier slot in a save and releases the same wounded soldier",()=>{
    const {rt,w,slot,troop}=enter();
    const next=game();
    restoreDawnGame(next,serializeSimWorld(w),structuredClone(saveHistory(rt)));
    expect(add(next,"clubman",21)).not.toBe(troop);
    enqueueCommand(next.world,{type:"populate",playerId:0,entityIds:[],buildingSlot:slot,tick:w.tick});
    stepDawnRuntime(next,"none");
    const e=next.world.entities;
    expect(e.alive[troop]).toBe(1);
    expect(e.hp[troop]).toBe(48);
    expect(registry.units[e.typeIndex[troop]!]!.id).toBe("copper_axeman");
    expect(next.world.match.occupied[(e.posY[troop]!>>16)*rt.mapWidth+(e.posX[troop]!>>16)]).toBe(0);
  });
  it("does not strand population when a fort is destroyed",()=>{
    const {w,slot,troop}=enter();
    const pop=w.players.pop[0]!;
    resolveLoss(w,slot,true);
    expect(embarked(w.entities,troop)).toBe(false);
    expect(w.entities.hp[troop]).toBe(0);
    expect(w.players.pop[0]).toBe(pop-registry.unitsById.get("copper_axeman")!.pop);
  });
});
