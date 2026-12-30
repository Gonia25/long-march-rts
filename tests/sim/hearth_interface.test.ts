import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import { SCALE } from "../../src/sim/math/fixed";
import { saveWorldBinary } from "../../src/sim/serialization/saveLoad";
import {
  createDawnRuntime, localMatchEnded, restoreDawnGame, saveHistory, serializeSnapshot, stepDawnRuntime, type DawnRuntime,
} from "../../src/sim/simWorker";
import { beginResearch } from "../../src/sim/systems/tech";
import { enqueueTrain } from "../../src/sim/systems/production";
import { getLobbyMatch, setPlayerStance } from "../../src/sim/serialization/matchRules";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { collectMatchStatistics } from "../../src/sim/serialization/stats";
import { killUnit, killBuilding } from "../../src/sim/systems/casualties";
import { canRecover, type LocalMatch } from "../../src/ui/singlePlayer";
import { DeliveryLog } from "../../src/sim/world/playerLedger";
import { ObservedTiles } from "../../src/sim/world/siteDisplay";
import { computeSimStateHash64, enqueueCommand } from "../../src/sim/worldState";
import { Exploration } from "../../src/input/exploration";
import { decodeRenderSnapshot } from "../../src/render/snapshot";
import { applyFogToSnapshot } from "../../src/render/visibleSnapshot";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(file=>[
  file.slice(0,-5), JSON.parse(readFileSync("data/"+file,"utf8")) as unknown,
])) as unknown as DataBundleInput);

function start(seed=1): DawnRuntime {
  return createDawnRuntime(registry,seed,2,{
    mapType:"river_valley",mapSize:"tiny",lobby:{mapTypeId:"river_valley",mapSizeId:"tiny",seed,startAge:1,endAge:1},
  });
}

function fastForward(runtime:DawnRuntime,frames:number) {
  for(let i=0;i<frames;i++) stepDawnRuntime(runtime,"none");
}

describe("Hearth Age saved state",()=>{
  it("counts delivered cargo once and expires it exactly one minute later",()=>{
    const log=new DeliveryLog();
    log.record(5,0,15);
    log.record(600,0,20);
    log.record(610,2,8);
    expect(log.income(1204,0)).toBe(35);
    expect(log.income(1205,0)).toBe(20);
    expect(log.income(1800,0)).toBe(0);
    expect(log.income(1800,2)).toBe(8);
    expect(log.recent(1810)).toEqual([]);
  });

  it("keeps the replay hash separate when two sessions have the same tick",()=>{
    const a=start(21),b=start(22);
    const packet=serializeSnapshot(a);
    const other=serializeSnapshot(b);
    expect([packet.hashLo,packet.hashHi]).not.toEqual([other.hashLo,other.hashHi]);
    expect(serializeSnapshot(a).hashLo).toBe(packet.hashLo);
  });

  it("resumes a busy Hearth, active civilian, rally, actual income and statistics",()=>{
    const rt=start();
    const {world:w,economy}=rt;
    const site=decodeRenderSnapshot(serializeSnapshot(rt).snapshot).resources.filter(s=>s.siteKind===6)
      .sort((a,b)=>Math.hypot(a.tileX-rt.homeTileX,a.tileY-rt.homeTileY)-Math.hypot(b.tileX-rt.homeTileX,b.tileY-rt.homeTileY))[0]!;
    enqueueCommand(w,{type:"gather",tick:0,playerId:0,siteId:site.slot,entityIds:[0]});
    fastForward(rt,680);
    expect(enqueueTrain(economy,0,0,"civilian").ok).toBe(true);
    expect(beginResearch(economy,0,0,"tech_a1_util").ok).toBe(true);
    enqueueCommand(w,{type:"rally",tick:w.tick,playerId:0,buildingSlot:0,
      x:rt.homeTileX*SCALE,y:(rt.homeTileY+6)*SCALE});
    fastForward(rt,40);
    const state=serializeSnapshot(rt);
    expect(state.hud.incomePerMin.food).toBeGreaterThan(0);
    expect(state.hud.report?.jobs).toEqual({0:0});
    expect(state.hud.report?.workshops[0]?.queue.map(row=>row.id)).toEqual(["civilian","tech_a1_util"]);
    expect(state.hud.report?.workshops[0]?.rally).toBeDefined();
    const snapshot=decodeRenderSnapshot(state.snapshot);
    expect(snapshot.resources.find(s=>s.slot===site.slot)?.workers).toBe(1);
    const saved=saveWorldBinary(w);
    const recovered=start();
    restoreDawnGame(recovered,saved,saveHistory(rt));
    expect(serializeSnapshot(recovered).hud).toEqual(state.hud);
    expect(recovered.timeline).toEqual(rt.timeline);
    expect(saveHistory(recovered).totals).toEqual(saveHistory(rt).totals);
    expect(saveHistory(recovered).totals?.[0]?.delivered[0]).toBeGreaterThan(0);
    expect(computeSimStateHash64(recovered.world)).toBe(computeSimStateHash64(w));
    fastForward(rt,870);
    fastForward(recovered,870);
    expect(serializeSnapshot(recovered).hud).toEqual(serializeSnapshot(rt).hud);
    expect(serializeSnapshot(recovered).hud.report?.learned).toContain("tech_a1_util");
    const final=collectMatchStatistics(recovered.world,registry,recovered.timeline,saveHistory(recovered).totals);
    expect(final.tech.find(row=>row.label==="Technologies")?.values[0]).toBe("1");
    expect(final.score.find(row=>row.label==="Food")?.values[0]).toBe(String(saveHistory(rt).totals![0]!.delivered[0]));
  });

  it("launches the active civilization in a sparse lobby and remembers diplomatic and scenario state",()=>{
    const lobby=defaultSkirmishLobbyConfig(registry);
    lobby.slots[1]!.kind="closed";
    lobby.slots[1]!.occupied=false;
    lobby.slots[2]!.kind="ai";
    lobby.slots[2]!.occupied=true;
    const run=()=>createDawnRuntime(registry,1,2,{lobby:{...lobby,mapSizeId:"tiny",mapTypeId:"river_valley"}});
    const live=run();
    const rules=getLobbyMatch(live.world)!;
    expect(live.world.players.count).toBe(2);
    expect(rules.config.slots[1]!.civId).toBe(lobby.slots[2]!.civId);
    expect(registry.civilizations[live.world.players.civIndex[1]!]!.id).toBe(lobby.slots[2]!.civId);
    rules.holdTicks[0]=800;
    rules.firedTriggers.add("first_contact");
    expect(setPlayerStance(live.world,1,"Neutral")).toBe(true);
    expect(lobby.slots[2]!.stance).toBe("Enemy");
    const fresh=run();
    restoreDawnGame(fresh,saveWorldBinary(live.world),saveHistory(live));
    const restored=getLobbyMatch(fresh.world)!;
    expect(restored.holdTicks[0]).toBe(800);
    expect(restored.config.slots[1]?.stance).toBe("Neutral");
    expect(restored.firedTriggers.has("first_contact")).toBe(true);
  });

  it("a diplomatic truce in a duel survives reload without awarding a free victory",()=>{
    const live=start();
    expect(setPlayerStance(live.world,1,"Ally")).toBe(true);
    fastForward(live,4);
    expect(localMatchEnded(live.world)).toBe(false);
    const reload=start();
    restoreDawnGame(reload,saveWorldBinary(live.world),saveHistory(live));
    fastForward(reload,4);
    expect(localMatchEnded(reload.world)).toBe(false);
  });

  it("ends a three-player local Sovereign game on the player's elimination, even after reload",()=>{
    const lobby=defaultSkirmishLobbyConfig(registry);
    lobby.slots[2]!.kind="ai";
    lobby.slots[2]!.occupied=true;
    const run=()=>createDawnRuntime(registry,1,3,{lobby:{...lobby,gameModeId:"sovereign_hero",
      startAge:1,endAge:1,mapSizeId:"small",mapTypeId:"river_valley"}});
    const live=run();
    const e=live.world.entities;
    const king=e.owner.findIndex((owner,i)=>owner===0 && live.unitIds[e.typeIndex[i]!] === "hero_a1");
    expect(king).toBeGreaterThanOrEqual(0);
    killUnit(live.session,king);
    fastForward(live,1);
    expect(localMatchEnded(live.world)).toBe(true);
    expect(live.world.match.winner).toBe(-1);
    const reload=run();
    restoreDawnGame(reload,saveWorldBinary(live.world),saveHistory(live));
    expect(localMatchEnded(reload.world)).toBe(true);
    expect(enqueueTrain(reload.economy,0,0,"civilian").reason).toBe("defeated");
    expect(enqueueCommand(reload.world,{type:"train",playerId:0,buildingSlot:0,unitId:"civilian",
      tick:reload.world.tick}).reason).toBe("defeated");
  });

  it("finishes a duel if both rulers fall on the same tick",()=>{
    const live=createDawnRuntime(registry,1,2,{lobby:{gameModeId:"sovereign_hero",
      startAge:1,endAge:1,mapSizeId:"tiny",mapTypeId:"river_valley"}});
    const e=live.world.entities;
    for(let i=0;i<e.count;i++)if(live.unitIds[e.typeIndex[i]!] === "hero_a1")killUnit(live.session,i);
    fastForward(live,1);
    expect(localMatchEnded(live.world)).toBe(true);
    expect(live.world.match.winner).toBe(-1);
    expect(Array.from(live.world.players.defeated.slice(0,2))).toEqual([1,1]);
  });

  it("counts losses once and carries them across a saved match",()=>{
    const live=start();
    killUnit(live.session,0);
    killUnit(live.session,0);
    killBuilding(live.session,1);
    killBuilding(live.session,1);
    const history=saveHistory(live);
    expect(history.totals?.[0]?.unitLosses).toBe(1);
    expect(history.totals?.[1]?.buildingsLost).toBe(1);
    const resumed=start();
    restoreDawnGame(resumed,saveWorldBinary(live.world),history);
    expect(saveHistory(resumed).totals).toEqual(history.totals);
    const report=collectMatchStatistics(resumed.world,registry,[],history.totals,true);
    expect(report.military.find(r=>r.label==="Status")?.values[0]).toBe("Resigned");
    expect(report.winner).toBe(-1);
  });

  it("only offers newer checkpoints of the same game and preserves other manual slots",()=>{
    const manual={run:"one",tick:715,savedAt:500} as LocalMatch;
    expect(canRecover(manual,null)).toBe(false);
    expect(canRecover(manual,{...manual})).toBe(false);
    expect(canRecover(manual,{...manual,tick:711})).toBe(false);
    expect(canRecover(manual,{...manual,tick:900,savedAt:700})).toBe(true);
    expect(canRecover(manual,{...manual,tick:422,run:"two"})).toBe(true);
  });
});

describe("Player vision",()=>{
  it("reveals blocked tiles and harvested trees only when seen",()=>{
    const map={tiles:Uint8Array.of(0,0,3),occupied:Uint8Array.of(0,0,0)};
    const seen=new ObservedTiles(map);
    map.occupied[1]=1;
    map.tiles[2]=0;
    expect(seen.changes(map,Uint8Array.of(2,0,1))).toEqual([]);
    const recovered=new ObservedTiles(seen.snapshot());
    expect(recovered.changes(map,Uint8Array.of(2,1,2))).toEqual([2,0,0]);
    expect(recovered.changes(map,Uint8Array.of(2,2,2))).toEqual([1,0,1]);
    expect(recovered.changes(map,Uint8Array.of(2,2,2))).toEqual([]);
  });

  it("remembers stationary deposits, forgets mobile herds and hides shots in fog",()=>{
    const rt=start();
    const view=new Exploration(rt.mapWidth,rt.mapHeight,rt.world.match.tiles);
    const full=decodeRenderSnapshot(serializeSnapshot(rt).snapshot);
    const fog=new Uint8Array(rt.mapWidth*rt.mapHeight).fill(2);
    const shooter=full.entities.find(e=>e.owner===0)!.slot;
    const victim=full.entities.find(e=>e.owner===1)!.slot;
    full.slingReleases=[{tick:1,due:5,from:shooter,target:victim,building:false}];
    const visible=applyFogToSnapshot(full,fog,rt.mapWidth,0);
    expect(visible.slingReleases).toHaveLength(1);
    view.update(visible,undefined,fog);
    expect([...view.deposits.values()].some(s=>s.siteKind===10)).toBe(true);
    const dim=fog.map(()=>1);
    const hidden=applyFogToSnapshot({...full,tick:2},dim,rt.mapWidth,0,visible);
    view.update(hidden,visible,dim);
    expect(hidden.slingReleases).toHaveLength(0);
    expect(hidden.confirmedDeaths?.has(victim)).toBe(false);
    expect([...view.deposits.values()].some(s=>s.siteKind===10)).toBe(false);
    expect([...view.deposits.values()].some(s=>s.siteKind===6)).toBe(true);
    view.update({...hidden,tick:3},hidden,fog);
    expect(view.deposits.size).toBe(0);
  });
});

describe("Hearth Age crossings",()=>{
  it.each([["archipelago",1],["large_islands",1],["twin_continents",2]] as const)(
    "links isolated home shores on %s only in a single-age game",(mapTypeId,seed)=>{
      function game(endAge:number){
        return createDawnRuntime(registry,seed,2,{lobby:{mapTypeId,mapSizeId:"tiny",seed,startAge:1,endAge}});
      }
      function connected(rt:DawnRuntime){
        const {grid}=rt.session, w=rt.mapWidth;
        const [start,target]=rt.economy.generated!.starts.map(s=>(s.tileY+1)*w+s.tileX+4);
        const queue=[start!], seen=new Set(queue);
        for(let i=0;i<queue.length;i++){
          const cell=queue[i]!;
          if(cell===target)return true;
          for(const d of [1,-1,w,-w]){
            const j=cell+d;
            if(seen.has(j) || Math.abs(j%w-cell%w)>1 || !grid.isWalkable(j%w,Math.floor(j/w),0))continue;
            seen.add(j);
            queue.push(j);
          }
        }
        return false;
      }
      const hearth=game(1),unlocked=game(2);
      expect(connected(unlocked)).toBe(false);
      expect(connected(hearth)).toBe(true);
      expect(hearth.economy.generated!.fordTiles.length).toBeGreaterThan(unlocked.economy.generated!.fordTiles.length);
      expect(hearth.economy.generated!.sites).toEqual(unlocked.economy.generated!.sites);
      fastForward(hearth,20);
      const reload=game(1);
      restoreDawnGame(reload,saveWorldBinary(hearth.world),saveHistory(hearth));
      expect(connected(reload)).toBe(true);
      expect(computeSimStateHash64(reload.world)).toBe(computeSimStateHash64(hearth.world));
    });
});
