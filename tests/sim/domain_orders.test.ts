import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decodeRenderSnapshot } from "../../src/render/snapshot";
import { applyFogToSnapshot } from "../../src/render/visibleSnapshot";
import { perceiveWorld } from "../../src/sim/ai/perception";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromJsonNumber as fx } from "../../src/sim/math/fixed";
import { attachCombatPathing, spawnCatalogBuilding, spawnCatalogUnit } from "../../src/sim/pathing";
import { speedPerTick } from "../../src/sim/pathing/fxUtil";
import { ORDER_HOLD, ORDER_MOVE, ORDER_NONE, STANCE_AGGRESSIVE } from "../../src/sim/pathing/session";
import { createDawnRuntime, restoreDawnGame, saveHistory, serializeSnapshot, stepDawnRuntime } from "../../src/sim/simWorker";
import { encodeLmr1Snapshot } from "../../src/sim/serialization/renderSnapshot";
import { saveEraHistory,restoreEraHistory } from "../../src/sim/serialization/eraHistory";
import { stepMatch } from "../../src/sim/step";
import { refreshResearch } from "../../src/sim/systems/advancement";
import { airfieldHangarUsed, hangarSlotsFor } from "../../src/sim/systems/airNaval";
import { bindModernSim } from "../../src/sim/systems/powerGrid";
import { attachShieldAnchors } from "../../src/sim/systems/shieldAnchor";
import { enqueueTrain, stepProduction } from "../../src/sim/systems/production";
import { SIM_TICK_HZ } from "../../src/sim/world/clock";
import { wrapEconomySession } from "../../src/sim/world/session";
import { Terrain } from "../../src/sim/world/tileMap";
import { completeBuilding, placeBuildingFoundation } from "../../src/sim/world/placement";
import { EntityFlag, computeSimStateHash64, createSimWorld, deserializeSimWorld, enqueueCommand, serializeSimWorld } from "../../src/sim/worldState";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);
const docs = {
  gameDesignDocument: readFileSync("docs/GAME_DESIGN_DOCUMENT.md", "utf8"),
  buildPlan: readFileSync("docs/BUILD_PLAN.md", "utf8"),
};

function arena(age = 13) {
  const world = createSimWorld({ registry, seed: 734, playerCount: 2 });
  const session = attachCombatPathing(world, registry, { width: 40, height: 40, docs });
  const economy = wrapEconomySession(world, registry);
  const { entities: e, buildings: b, match: m } = world;
  world.players.stock.fill(2000);
  world.players.popCap.fill(200);
  world.players.age.fill(age);
  const unit = (contentId: string, owner: number, x: number, y: number) =>
    spawnCatalogUnit(session, { contentId, owner, x: fx(x), y: fx(y) });
  const building = (contentId: string, owner: number, tileX: number, tileY: number) => {
    const id = spawnCatalogBuilding(session, { contentId, owner, tileX, tileY });
    m.buildingComplete[id] = 1;
    b.buildProgress[id] = fx(1);
    return id;
  };
  const tick = () => stepMatch(economy, { aiMode: "none" });
  const move = (slot: number, x: number, y: number) => enqueueCommand(world, {
    type: "move", tick: world.tick, playerId: 0, entityIds: [slot], x: fx(x), y: fx(y),
  });
  const attack = (slot: number, targetId: number, targetKind: "unit" | "building") => enqueueCommand(world, {
    type: "attack", tick: world.tick, playerId: 0, entityIds: [slot], targetId, targetKind,
  });
  const index = (x: number, y: number) => y * m.mapWidth + x;
  const water = (x: number, y: number) => m.tiles[index(x, y)] = Terrain.Water;
  const cell = (slot: number) => index(e.posX[slot]! >> 16, e.posY[slot]! >> 16);
  return { world, session, economy, e, b, m, tick, move, attack, unit, building, index, water, cell };
}

describe("combined air, shore and ground orders", () => {
  it("distinguishes equal unit and structure ids, waits one cooldown and frees population", () => {
    const { world, unit, building, attack, tick, e, b } = arena();
    const target = unit("assault_marine", 1, 12, 11);
    const friendly = building("power_plant", 0, 12, 10);
    expect(target).toBe(friendly);
    const pilot = unit("attack_heli", 0, 9, 10);
    const hp = b.hp[friendly];
    world.players.pop[1] = registry.unitsById.get("assault_marine")!.pop;
    attack(pilot, target, "unit");
    tick();
    expect(e.hp[target]).toBeLessThan(e.hpMax[target]!);
    expect(e.posX[pilot]).toBe(fx(9));
    expect(e.posY[pilot]).toBe(fx(10));
    const ticks = Math.round(registry.unitsById.get("attack_heli")!.attack_cooldown_s * SIM_TICK_HZ);
    expect(e.cooldown[pilot]).toBe(ticks);
    e.hp[target] = 1;
    for (let i = 1; i < ticks; i++) tick();
    expect(e.alive[target]).toBe(1);
    tick();
    expect(e.alive[target]).toBe(0);
    expect(world.players.pop[1]).toBe(0);
    expect(b.hp[friendly]).toBe(hp);
  });

  it("flies over terrain at one step per tick, respects hold and goes around an energy barrier", () => {
    const { world, unit, building, tick, move, e, m, index, cell, water } = arena();
    const pilot = unit("attack_heli", 0, 8.5, 20.5);
    for (let y = 0; y < 40; y++) water(10, y);
    building("dwelling", 0, 12, 20);
    move(pilot, 26.5, 20.5);
    tick();
    expect(e.posX[pilot]! - fx(8.5)).toBe(speedPerTick(registry.unitsById.get("attack_heli")!.speedTilesFx, SIM_TICK_HZ));
    expect(m.movedThisTick[pilot]).toBe(1);
    enqueueCommand(world, { type: "holdPosition", tick: world.tick, playerId: 0, entityIds: [pilot] });
    const px = e.posX[pilot];
    tick();
    expect(e.orderType[pilot]).toBe(ORDER_HOLD);
    expect(e.posX[pilot]).toBe(px);
    move(pilot, 26.5, 20.5);
    const visited = new Set<number>();
    for (let i = 0; i < 85; i++) {
      if (i === 14) building("energy_wall", 1, 18, 20);
      tick();
      visited.add(cell(pilot));
    }
    expect(visited.has(index(10, 20))).toBe(true);
    expect(visited.has(index(12, 20))).toBe(true);
    expect(visited.has(index(18, 20))).toBe(false);
    expect(e.posX[pilot]).toBe(fx(26.5));
    expect(e.posY[pilot]).toBe(fx(20.5));
    expect(e.orderType[pilot]).toBe(ORDER_NONE);
  });

  it("launches from a wet slip and follows a bent river and ford without cutting across land", () => {
    const { economy, building, move, tick, e, m, water, index, cell } = arena(3);
    const dock = building("dockyard", 0, 7, 10);
    // No open slip. A paid vessel must wait rather than appear on land.
    water(7, 11);
    m.occupied[index(7, 11)] = 1;
    expect(enqueueTrain(economy, 0, dock, "river_galley").ok).toBe(true);
    economy.queues[dock]![0]!.remainingFx = 0;
    stepProduction(economy);
    expect(e.count).toBe(0);
    expect(economy.queues[dock]).toHaveLength(1);
    for (let x = 6; x <= 22; x++) water(x, 19);
    for (let y = 11; y < 19; y++) { water(6, y); water(22, y); }
    m.tiles[index(11, 19)] = Terrain.Ford;
    stepProduction(economy);
    expect(e.count).toBe(1);
    expect(m.tiles[cell(0)]).toBe(Terrain.Water);
    move(0, 22.5, 11.5);
    const terrain = new Set<number>();
    for (let t = 0; t < 180; t++) {
      tick();
      terrain.add(m.tiles[cell(0)]!);
    }
    expect(terrain).toEqual(new Set([Terrain.Water, Terrain.Ford]));
    expect(e.posX[0]).toBe(fx(22.5));
    expect(e.posY[0]).toBe(fx(11.5));
    expect(e.orderType[0]).toBe(ORDER_NONE);
    // Disconnected water and land project to this component's nearest shore.
    water(28, 16);
    move(0, 28.5, 16.5);
    for (let i = 0; i < 35; i++) tick();
    expect(cell(0)).toBe(index(22, 16));
    expect(e.orderType[0]).toBe(ORDER_NONE);
  });

  it("uses a reachable firing position for shore bombardment and removes the destroyed footprint", () => {
    const { unit, building, tick, attack, e, b, m, water, index } = arena(3);
    for (let x = 4; x <= 24; x++) water(x, 6);
    const ship = unit("river_galley", 0, 5.5, 6.5);
    const dock = building("dockyard", 1, 19, 8);
    b.hp[dock] = 1;
    m.occupied[index(19, 8)] = 1;
    attack(ship, dock, "building");
    for (let i = 0; b.alive[dock] && i < 70; i++) tick();
    expect(b.alive[dock]).toBe(0);
    expect(m.occupied[index(19, 8)]).toBe(0);
    expect(e.posY[ship]).toBe(fx(6.5));
    expect(e.posX[ship]).toBeGreaterThan(fx(10));
  });

  it("returns to a real hangar after three sorties without rewriting the player's stance", () => {
    const { economy, unit, building, tick, attack, e } = arena(11);
    const home = building("airfield", 0, 2, 8);
    const other = building("airfield", 0, 2, 22);
    const target = building("home_base", 1, 19, 8);
    const bomber = unit("dive_bomber", 0, 7, 10);
    const cap = hangarSlotsFor(economy, 0);
    for (let i = 0; i < cap; i++) unit("biplane_fighter", 0, 3 + i, 7);
    unit("obs_balloon", 0, 4, 6);
    const state = bindModernSim(economy);
    attack(bomber, target, "building");
    for (let i = 0; i < 350 && !state.airReturning[bomber]; i++) tick();
    expect(airfieldHangarUsed(economy, home)).toBe(cap);
    expect(airfieldHangarUsed(economy, other)).toBe(1);
    expect(e.stance[bomber]).toBe(STANCE_AGGRESSIVE);
    expect(state.airSorties[bomber]).toBe(3);
    for (let i = 0; i < 90 && !state.airRearmTicks[bomber]; i++) tick();
    expect(e.posX[bomber]).toBe(fx(4));
    expect(e.posY[bomber]).toBe(fx(10));
    const wait = state.airRearmTicks[bomber]!;
    expect(wait).toBeGreaterThan(0);
    for (let i = 0; i < wait; i++) tick();
    expect(state.airSorties[bomber]).toBe(0);
    expect(state.airReturning[bomber]).toBe(0);
  });

  it("selects a reachable alternate airfield when its original return route has become sealed",()=>{
    const {world,economy,unit,tick,attack,e}=arena(18);
    attachShieldAnchors(world,registry);
    world.players.stock.fill(100000);
    const place=(id:string,owner:number,x:number,y:number)=>{
      const result=placeBuildingFoundation(economy,owner,id,x,y);
      expect(result.ok).toBe(true);completeBuilding(economy,result.slot!);return result.slot!;
    };
    const oldHome=place("airfield",0,2,8);
    const other=place("airfield",0,25,8);
    const target=place("home_base",1,19,8);
    const pilot=unit("dive_bomber",0,7,10);
    const state=bindModernSim(economy);
    attack(pilot,target,"building");
    for(let i=0;i<350&&!state.airReturning[pilot];i++)tick();
    expect(state.airReturning[pilot]).toBe(1);
    expect(state.airHome[pilot]).toBe(oldHome);
    expect(e.posX[pilot]).toBeGreaterThan(fx(7));
    // A real enemy barrier seals the original airfield on the other side.
    for(let y=0;y<40;y++)place("energy_wall",1,6,y);
    tick();
    expect(state.airHome[pilot]).toBe(other);
    const restored=arena(18);
    const history=saveEraHistory(economy);
    expect(history).toBeDefined();
    deserializeSimWorld(serializeSimWorld(world),restored.world,registry);
    attachCombatPathing(restored.world,registry,{width:40,height:40,docs});
    attachShieldAnchors(restored.world,registry);
    // Native local saves hold later-era timers in the separate era history.
    restoreEraHistory(restored.economy,structuredClone(history));
    for(let i=0;i<200&&!state.airRearmTicks[pilot];i++){tick();restored.tick();}
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(world));
    expect(saveEraHistory(restored.economy)).toEqual(saveEraHistory(economy));
    expect(state.airRearmTicks[pilot]).toBeGreaterThan(0);
    expect(e.posX[pilot]).toBe(fx(27));
    expect(e.posY[pilot]).toBe(fx(10));
  });

  it("does not rearm on a projected barrier tile, then uses a newly reachable service slot",()=>{
    const {world,economy,unit,tick,attack,e}=arena(18);
    world.players.stock.fill(100000);
    const place=(id:string,owner:number,x:number,y:number)=>{
      const result=placeBuildingFoundation(economy,owner,id,x,y);
      expect(result.ok).toBe(true);completeBuilding(economy,result.slot!);return result.slot!;
    };
    const home=place("airfield",0,2,8);
    const target=place("home_base",1,19,8);
    const pilot=unit("dive_bomber",0,7,10);
    const state=bindModernSim(economy);
    attack(pilot,target,"building");
    for(let i=0;i<350&&!state.airReturning[pilot];i++)tick();
    expect(state.airReturning[pilot]).toBe(1);
    expect(state.airHome[pilot]).toBe(home);
    for(let y=0;y<40;y++)place("energy_wall",1,6,y);
    for(let i=0;i<100;i++)tick();
    expect(state.airHome[pilot]).toBe(-1);
    expect(state.airReturning[pilot]).toBe(1);
    expect(state.airRearmTicks[pilot]).toBe(0);
    expect(state.airSorties[pilot]).toBe(3);
    const other=place("airfield",0,25,8);
    for(let i=0;i<200&&!state.airRearmTicks[pilot];i++)tick();
    expect(state.airHome[pilot]).toBe(other);
    expect(state.airRearmTicks[pilot]).toBeGreaterThan(0);
    expect(e.posX[pilot]).toBe(fx(27));
    expect(e.posY[pilot]).toBe(fx(10));
  });

  it("continues a live aircraft move identically after a worker save and restore", () => {
    const game = () => createDawnRuntime(registry, 734, 2, {
      lobby: { mapSizeId: "tiny", mapTypeId: "river_valley", startAge: 16, endAge: 18 },
    });
    const rt = game();
    const pilot = spawnCatalogUnit(rt.session, { contentId: "merc_void_corsair", owner: 0, x: fx(25), y: fx(25) });
    enqueueCommand(rt.world, { type: "move", playerId: 0, tick: 0, entityIds: [pilot], x: fx(49), y: fx(25) });
    for (let t = 0; t < 8; t++) stepDawnRuntime(rt, "none");
    expect(rt.world.entities.orderType[pilot]).toBe(ORDER_MOVE);
    expect(rt.world.entities.posX[pilot]).toBeGreaterThan(fx(25));
    const resumed = game();
    restoreDawnGame(resumed, serializeSimWorld(rt.world), saveHistory(rt));
    for (let t = 0; t < 65; t++) {
      stepDawnRuntime(rt, "none");
      stepDawnRuntime(resumed, "none");
    }
    expect(computeSimStateHash64(resumed.world)).toBe(computeSimStateHash64(rt.world));
    expect(resumed.world.entities.posX[pilot]).toBe(fx(49));
  });
});

describe("field visibility and research in a live mixed force", () => {
  it("extends detector reach only for the player who learned Keen Watch", () => {
    const { session, economy, index, unit, tick } = arena(4);
    unit("trail_scout", 0, 4.5, 21.5);
    unit("trail_scout", 1, 34.5, 21.5);
    economy.researched[0]!.add("tech_crucible_keen_watch");
    tick();
    expect(session.detectors[0]![index(15, 21)]).toBe(1);
    expect(session.detectors[1]![index(23, 21)]).toBe(0);
    expect(session.detectors[1]![index(26, 21)]).toBe(1);
  });

  it("redacts cloaked foes in worker output and AI sight until the local detector covers the tile", () => {
    const rt = createDawnRuntime(registry, 734, 2, {
      lobby: { mapSizeId: "tiny", mapTypeId: "river_valley", startAge: 13, endAge: 18 },
    });
    const enemy = spawnCatalogUnit(rt.session, { contentId: "modern_sniper", owner: 1, x: fx(23), y: fx(28) });
    const owner = spawnCatalogUnit(rt.session, { contentId: "modern_sniper", owner: 0, x: fx(23), y: fx(28) });
    const tile = rt.session.grid.index(23, 28);
    const detectors = rt.session.detectors[0]!;
    const fog = rt.ai.fogByPlayer[0]!.cells;
    fog[tile] = 2;
    detectors[tile] = 1;
    const visible = decodeRenderSnapshot(serializeSnapshot(rt).snapshot);
    expect(visible.entities.some(u => u.slot === enemy)).toBe(true);
    expect(perceiveWorld(rt.world, 0).scoutedEnemies.some(u => u.slot === enemy)).toBe(true);
    detectors[tile] = 0;
    const packet = decodeRenderSnapshot(serializeSnapshot(rt).snapshot);
    const hidden = applyFogToSnapshot(packet, fog, rt.mapWidth, 0, visible);
    expect(hidden.entities.some(u => u.slot === enemy)).toBe(false);
    expect(hidden.confirmedDeaths?.has(enemy)).toBe(false);
    expect(hidden).not.toHaveProperty("concealedSlots");
    expect(hidden.entities.find(u => u.slot === owner)!.flags & EntityFlag.Stealthed).toBeTruthy();
    expect(perceiveWorld(rt.world, 0).scoutedEnemies.some(u => u.slot === enemy)).toBe(false);
    const replay = decodeRenderSnapshot(encodeLmr1Snapshot(rt.world));
    expect(replay.entities.some(u => u.slot === enemy)).toBe(true);
  });

  it.each(["sharpshooter", "phase_sniper"])("trains %s cloaked, breaks on fire and re-cloaks after 5 seconds", id => {
    const { e, economy, building, tick, unit, attack } = arena(18);
    const range = building("sling_grounds", 0, 6, 6);
    expect(enqueueTrain(economy, 0, range, id)).toEqual({ ok: true });
    economy.queues[range]![0]!.remainingFx = 0;
    stepProduction(economy);
    const cloak = () => !!(e.stateFlags[0]! & EntityFlag.Stealthed);
    expect(cloak()).toBe(true);
    const victim = unit("civilian", 1, 10, 9);
    attack(0, victim, "unit");
    tick();
    expect(cloak()).toBe(false);
    expect(e.alive[victim]).toBe(0);
    for (let t = 1; t < 5 * SIM_TICK_HZ; t++) tick();
    expect(cloak()).toBe(false);
    tick();
    expect(cloak()).toBe(true);
  });

  it("keeps mobile AA from finding an undetected bomber until its first drop", () => {
    const { e, b, unit, attack, building, tick } = arena();
    const bomber = unit("stealth_bomber", 0, 16, 16);
    const aa = unit("mobile_sam", 1, 9, 16);
    const target = building("home_base", 1, 17, 14);
    const hp = e.hp[bomber];
    tick();
    expect(e.hp[bomber]).toBe(hp);
    expect(e.cooldown[aa]).toBe(0);
    attack(bomber, target, "building");
    tick();
    expect(e.stateFlags[bomber]! & EntityFlag.Stealthed).toBe(0);
    expect(b.hp[target]).toBeLessThan(b.hpMax[target]!);
    expect(e.hp[bomber]).toBeLessThan(hp!);
    expect(e.cooldown[aa]).toBeGreaterThan(0);
  });

  it("allows reduced mobile anti-air damage on land without a second shot or cooldown step", () => {
    const { session, e, unit, attack, tick } = arena(12);
    const aa = unit("aa_gun_squad", 0, 3.5, 12.5);
    const enemy = unit("main_battle_tank", 1, 9.5, 12.5);
    const gun = session.statsForSlot(aa)!;
    const hp = e.hp[enemy]!;
    attack(aa, enemy, "unit");
    tick();
    const wait = e.cooldown[aa]!;
    expect(wait).toBeGreaterThan(0);
    expect(hp - e.hp[enemy]!).toBe(Math.round(gun.attack * registry.damageMultiplierFx("anti_air", "heavy_armor") / fx(1)));
    const bomber = unit("obs_balloon", 1, 7, 9);
    const prior = e.hp[enemy];
    tick();
    expect(e.cooldown[aa]).toBe(wait - 1);
    for (let i = 1; i < wait; i++) tick();
    expect(e.hp[bomber]).toBeLessThan(e.hpMax[bomber]!);
    expect(e.hp[enemy]).toBe(prior);
    expect(e.cooldown[aa]).toBe(wait);
  });

  it("uses researched AA range and attack and researched speed in both movement domains", () => {
    const { session, economy, e, unit, move, tick, water } = arena(16);
    const aa = unit("mobile_sam", 0, 3.5, 12.5);
    const target = unit("obs_balloon", 1, 20.5, 12.5);
    const ship = unit("war_galleon", 0, 5.5, 30.5);
    const pilot = unit("attack_heli", 0, 5.5, 24.5);
    for (let x = 3; x <= 26; x++) water(x, 30);
    const hp = e.hp[target] = e.hpMax[target] = 3000;
    tick();
    expect(e.hp[target]).toBe(hp);
    const base = session.statsForSlot(aa)!;
    for (const id of ["tech_a10_flak", "tech_a12_util", "tech_a16_mil", "tech_a7_util"]) economy.researched[0]!.add(id);
    refreshResearch(economy, 0);
    move(ship, 24.5, 30.5);
    move(pilot, 24.5, 24.5);
    tick();
    const gun = session.statsForSlot(aa)!;
    expect(gun.attack).toBe(Math.round(base.attack * 1.35));
    expect(gun.rangeFx).toBe(Math.round(base.rangeFx * 1.35));
    expect(hp - e.hp[target]!).toBe(Math.round(gun.attack * registry.damageMultiplierFx("anti_air", "air_unit") / fx(1)));
    for (const id of [ship, pilot]) {
      const speed = registry.units[e.typeIndex[id]!]!.speedTilesFx;
      expect(e.posX[id]! - fx(5.5)).toBe(speedPerTick(Math.round(speed * 1.15), SIM_TICK_HZ));
    }
  });
});
